import { type AuditEntry, type Page, listQuerySchema } from '@mostakhlas/shared';
import { Router } from 'express';
import { db, many, one, sql } from '../../core/db.ts';
import { need, parse } from '../../core/http.ts';

export const activityRoutes = Router();

activityRoutes.get('/', need('audit.view'), async (req, res) => {
  const { q, page, pageSize } = parse(listQuerySchema, req.query);
  const from = sql`FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE position(plain_text(${q}) in plain_text(coalesce(u.name, '') || ' ' || coalesce(a.label, ''))) > 0`;
  const items = await many<AuditEntry>(db, sql`SELECT a.id::int, a.at, u.name AS "userName", a.action, a.entity, a.entity_id AS "entityId", a.label, a.changes ${from} ORDER BY a.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`);
  const count = await one<{ total: number }>(db, sql`SELECT count(*)::int AS total ${from}`);
  res.json({ items, total: count!.total } satisfies Page<AuditEntry>);
});
