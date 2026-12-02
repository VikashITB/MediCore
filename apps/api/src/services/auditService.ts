import { pool } from '../db.js';
import type { PoolClient } from 'pg';

export async function recordAudit(input: {
  actorUserId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  requestId: string;
  client?: PoolClient;
}): Promise<void> {
  await (input.client ?? pool).query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, request_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [input.actorUserId ?? null, input.action, input.entityType, input.entityId ?? null, input.requestId],
  );
}

export function auditAction(action: string, entityType: string) {
  return async (req: { id: string; user?: { id: string } }, entityId?: string) => {
    await recordAudit({ actorUserId: req.user?.id, action, entityType, entityId, requestId: req.id });
  };
}
