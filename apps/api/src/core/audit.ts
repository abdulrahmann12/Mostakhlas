import type { AuditEntry } from '@mostakhlas/shared';
import { type Db, sql } from './db.ts';

type Values = Record<string, unknown>;
const HIDDEN = new Set(['version', 'id']);

/** Only the fields that changed, as { field: [before, after] }. */
export function diff(before: Values, after: Values): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const key of Object.keys(after)) if (!HIDDEN.has(key) && JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)) out[key] = [before[key] ?? null, after[key] ?? null];
  return out;
}
export async function audit(on: Db, userId: number, action: AuditEntry['action'], entity: string, entityId: number | null, label: string | null, changes?: Values): Promise<void> {
  await on.execute(sql`INSERT INTO audit_log (user_id, action, entity, entity_id, label, changes)
    VALUES (${userId}, ${action}, ${entity}, ${entityId}, ${label}, ${changes && Object.keys(changes).length ? JSON.stringify(changes) : null}::jsonb)`);
}
