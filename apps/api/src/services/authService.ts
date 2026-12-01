import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../utils/errors.js';
import { createAccessToken, createRefreshToken, hashRefreshToken } from '../utils/tokens.js';
import { recordAudit } from './auditService.js';
import type { AuthUser } from '../types.js';

const genericAuthError = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

export async function login(email: string, password: string, requestId: string) {
  const result = await pool.query('SELECT id, role, email, password_hash, active FROM users WHERE email = $1', [email]);
  const row = result.rows[0] as { id: string; role: AuthUser['role']; email: string; password_hash: string; active: boolean } | undefined;
  if (!row || !row.active || !(await bcrypt.compare(password, row?.password_hash ?? '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid'))) {
    await recordAudit({ action: 'LOGIN_FAILED', entityType: 'user', requestId });
    throw genericAuthError();
  }
  const user: AuthUser = { id: row.id, role: row.role, email: row.email };
  const refreshToken = createRefreshToken();
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + ($3 * interval '1 day'))`,
    [user.id, hashRefreshToken(refreshToken), config.REFRESH_TOKEN_TTL_DAYS],
  );
  await recordAudit({ actorUserId: user.id, action: 'LOGIN_SUCCESS', entityType: 'user', entityId: user.id, requestId });
  return { accessToken: createAccessToken(user), refreshToken, user: { id: user.id, role: user.role, email: user.email } };
}

export async function refresh(refreshToken: string, requestId: string) {
  const tokenHash = hashRefreshToken(refreshToken);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT rt.id, rt.user_id, rt.revoked_at, rt.expires_at, u.role, u.email, u.active
       FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id WHERE rt.token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const row = result.rows[0] as { id: string; user_id: string; revoked_at: string | null; expires_at: Date; role: AuthUser['role']; email: string; active: boolean } | undefined;
    if (!row || !row.active || row.revoked_at || new Date(row.expires_at) <= new Date()) {
      if (row) await client.query('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now()) WHERE user_id = $1 AND revoked_at IS NULL', [row.user_id]);
      await client.query('COMMIT');
      await recordAudit({ actorUserId: row?.user_id, action: 'REFRESH_REJECTED_OR_REUSED', entityType: 'refresh_token', requestId });
      throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }
    const user: AuthUser = { id: row.user_id, role: row.role, email: row.email };
    const nextToken = createRefreshToken();
    const inserted = await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + ($3 * interval '1 day')) RETURNING id`,
      [user.id, hashRefreshToken(nextToken), config.REFRESH_TOKEN_TTL_DAYS],
    );
    await client.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $1 WHERE id = $2', [inserted.rows[0].id, row.id]);
    await client.query('COMMIT');
    await recordAudit({ actorUserId: user.id, action: 'REFRESH_ROTATED', entityType: 'refresh_token', entityId: row.id, requestId });
    return { accessToken: createAccessToken(user), refreshToken: nextToken, user: { id: user.id, role: user.role, email: user.email } };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function logout(refreshToken: string | undefined, actorUserId: string | undefined, requestId: string): Promise<void> {
  if (refreshToken) {
    await pool.query('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now()) WHERE token_hash = $1', [hashRefreshToken(refreshToken)]);
  }
  await recordAudit({ actorUserId, action: 'LOGOUT', entityType: 'refresh_token', requestId });
}

export function newRequestId(): string { return randomUUID(); }
