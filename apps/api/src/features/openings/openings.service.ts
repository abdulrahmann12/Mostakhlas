import type { Opening, OpeningKind, openingSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit } from '../../core/audit.ts';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { AppError, invalid } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { closedUntil } from '../../core/books.ts';
import { toPiasters } from '../../core/money.ts';
import { writeLines } from '../transactions/journal.ts';
import { ACCOUNT } from '../transactions/posting.ts';

/** Suppliers and VAT are money we owe, so a positive number there is a credit. */
const SIGN: Record<OpeningKind, 1 | -1> = { CASH: 1, CLIENT: 1, FIXED_ASSETS: 1, SUPPLIER: -1, VAT: -1 };

/** Every balance that can be entered, with its value now. The journal is the only place they are kept. */
export async function listOpenings(on: Db = db): Promise<Opening[]> {
  const rows = await many<Opening>(on, sql`
    WITH o AS (SELECT a.code, l.account_id, l.project_id, l.party_id, l.debit - l.credit AS net FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id AND e.kind = 'OPENING' JOIN accounts a ON a.id = l.account_id),
    targets AS (
      SELECT 1 AS place, 'CASH' AS kind, id AS "targetId", name, NULL AS detail, (SELECT sum(net) FROM o WHERE o.account_id = c.account_id) AS net FROM cash_accounts c WHERE archived_at IS NULL
      UNION ALL SELECT 2, 'CLIENT', p.id, p.name, k.name, (SELECT sum(net) FROM o WHERE o.code = ${ACCOUNT.clients} AND o.project_id = p.id) FROM projects p JOIN clients k ON k.id = p.client_id WHERE p.archived_at IS NULL
      UNION ALL SELECT 3, 'SUPPLIER', y.id, y.name, NULL, (SELECT sum(net) FROM o WHERE o.code = ${ACCOUNT.suppliers} AND o.party_id = y.id) FROM parties y WHERE y.type = 'SUPPLIER' AND y.archived_at IS NULL
      UNION ALL SELECT 4, 'FIXED_ASSETS', NULL, NULL, NULL, (SELECT sum(net) FROM o WHERE o.code = ${ACCOUNT.fixedAssets})
      UNION ALL SELECT 5, 'VAT', NULL, NULL, NULL, (SELECT sum(net) FROM o WHERE o.code = ${ACCOUNT.vat}))
    SELECT kind, "targetId", name, detail, ${toPiasters(sql`coalesce(net, 0)`)} AS amount FROM targets ORDER BY place, name`);
  return rows.map((r) => ({ ...r, amount: r.amount * SIGN[r.kind] || 0 }));
}

/** Posts only the difference from the current value, against capital. */
export async function setOpening(actor: Actor, input: z.output<typeof openingSchema>): Promise<void> {
  await db.transaction(async (tx) => {
    if (await closedUntil(tx)) throw new AppError(409, 'period_closed');
    await tx.execute(sql`SELECT pg_advisory_xact_lock(727275)`);
    const now = (await listOpenings(tx)).find((o) => o.kind === input.kind && o.targetId === input.targetId);
    if (!now) throw invalid({ targetId: 'invalid' });
    if (now.amount !== input.was) throw new AppError(409, 'stale');
    const change = (input.amount - now.amount) * SIGN[input.kind];
    if (!change) return;
    const code = input.kind === 'CASH' ? (await one<{ code: string }>(tx, sql`SELECT a.code FROM cash_accounts c JOIN accounts a ON a.id = c.account_id WHERE c.id = ${input.targetId}`))!.code
      : { CLIENT: ACCOUNT.clients, SUPPLIER: ACCOUNT.suppliers, FIXED_ASSETS: ACCOUNT.fixedAssets, VAT: ACCOUNT.vat }[input.kind];
    const [debit, credit] = change > 0 ? [code, ACCOUNT.capital] : [ACCOUNT.capital, code], amount = Math.abs(change);
    const entry = await one<{ id: number }>(tx, sql`INSERT INTO journal_entries (date, kind, created_by) VALUES ('2025-12-31', 'OPENING', ${actor.id}) RETURNING id`);
    await writeLines(tx, entry!.id, [{ code: debit, debit: amount, credit: 0 }, { code: credit, debit: 0, credit: amount }], input.kind === 'CLIENT' ? input.targetId : null, input.kind === 'SUPPLIER' ? input.targetId : null);
    await audit(tx, actor.id, 'update', 'openings', input.targetId, now.name, { amount: [now.amount, input.amount] });
  });
}
