import crypto from 'node:crypto';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { config } from '../config.js';
import type { AuthUser, UserRole } from '../types.js';

export function createAccessToken(user: AuthUser): string {
  return jwt.sign({ role: user.role, email: user.email }, config.JWT_ACCESS_SECRET, {
    subject: user.id,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
    expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string): AuthUser {
  const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, {
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  }) as JwtPayload & { role?: UserRole; email?: string };
  if (!payload.sub || !payload.role || !payload.email) throw new Error('invalid token claims');
  return { id: payload.sub, role: payload.role, email: payload.email };
}

export function createRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
