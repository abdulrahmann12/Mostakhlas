import { type CostItem, type ProjectBasis, type ProjectFigures, type SupplierDue, projectResult } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import { type Db, db, many, sql } from '../../core/db.ts';
import { TODAY, toPiasters, upTo } from '../../core/money.ts';
import { ACCOUNT } from '../transactions/posting.ts';

export const idList = (ids: number[]) => sql`${`{${ids.join(',')}}`}::int[]`;

type Row = ProjectBasis & Omit<ProjectFigures, keyof ReturnType<typeof projectResult>>;
/** The main numbers of each project. "p" is the projects row in the condition. Cost and payments come from the journal, so they always agree with the accounts. "until" shows a project as it was on that date. */
export async function projectFigures(condition: SQL, on: Db = db, until: string | null = null): Promise<ProjectFigures[]> {
  const rows = await many<Row>(on, sql`
    WITH chosen AS (SELECT p.* FROM projects p WHERE ${condition}),
    posted AS (
      SELECT l.project_id, sum(l.debit - l.credit) FILTER (WHERE a.code IN (${ACCOUNT.materials}, ${ACCOUNT.labour})) AS cost,
        sum(l.credit - l.debit) FILTER (WHERE a.code = ${ACCOUNT.clients} AND e.kind IN ('TRANSACTION', 'REVERSAL')) AS paid,
        sum(l.debit - l.credit) FILTER (WHERE a.code = ${ACCOUNT.clients} AND e.kind = 'OPENING') AS opening
      FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id WHERE l.project_id IN (SELECT id FROM chosen) AND e.kind <> 'CLOSING' AND ${upTo(sql`e.date`, until)} GROUP BY l.project_id)
    SELECT p.id, p.version, p.code, p.name, p.client_id AS "clientId", c.name AS "clientName", p.location, p.vat_enabled AS "vatEnabled", p.archived_at IS NOT NULL AS closed,
      p.contract_type AS "contractType", ${toPiasters(sql`p.supervision_fee`)} AS "supervisionFee", p.supervision_rate::float8 AS "supervisionRate",
      ${toPiasters(sql`(SELECT sum(b.amount) FROM boq_versions b WHERE b.project_id = p.id AND ${upTo(sql`b.date`, until)})`)} AS boq,
      coalesce((SELECT r.percent FROM progress_entries r WHERE r.project_id = p.id AND r.date <= ${TODAY} AND ${upTo(sql`r.date`, until)} ORDER BY r.date DESC LIMIT 1), 0)::float8 AS progress,
      ${toPiasters(sql`coalesce((SELECT sum(b.materials + b.labour) FROM budget_lines b WHERE b.project_id = p.id), 0)`)} AS expected,
      ${toPiasters(sql`coalesce(j.cost, 0)`)} AS cost, ${toPiasters(sql`coalesce(j.paid, 0)`)} AS paid, ${toPiasters(sql`coalesce(j.opening, 0)`)} AS opening
    FROM chosen p JOIN clients c ON c.id = p.client_id LEFT JOIN posted j ON j.project_id = p.id ORDER BY p.name, p.id`);
  return rows.map((row) => ({ ...row, ...projectResult(row) }));
}

/** Expected against actual for each work item. */
export function costItems(condition: SQL, until: string | null = null): Promise<(CostItem & { projectId: number })[]> {
  return many(db, sql`
    WITH chosen AS (SELECT p.id FROM projects p WHERE ${condition}),
    spent AS (
      SELECT l.project_id, t.work_item_id, coalesce(sum(l.debit - l.credit) FILTER (WHERE a.code = ${ACCOUNT.materials}), 0) AS m, coalesce(sum(l.debit - l.credit) FILTER (WHERE a.code = ${ACCOUNT.labour}), 0) AS w
      FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN transactions t ON t.id = e.transaction_id JOIN accounts a ON a.id = l.account_id
      WHERE a.code IN (${ACCOUNT.materials}, ${ACCOUNT.labour}) AND l.project_id IN (SELECT id FROM chosen) AND ${upTo(sql`e.date`, until)} GROUP BY 1, 2),
    planned AS (SELECT * FROM budget_lines WHERE project_id IN (SELECT id FROM chosen))
    SELECT project_id AS "projectId", work_item_id AS "workItemId", w.name, w.name_en AS "nameEn", b.id AS "budgetId", b.version AS "budgetVersion",
      ${toPiasters(sql`coalesce(b.materials, 0)`)} AS "expectedMaterials", ${toPiasters(sql`coalesce(b.labour, 0)`)} AS "expectedLabour", ${toPiasters(sql`coalesce(s.m, 0)`)} AS materials, ${toPiasters(sql`coalesce(s.w, 0)`)} AS labour
    FROM planned b FULL JOIN spent s USING (project_id, work_item_id) JOIN work_items w ON w.id = work_item_id
    WHERE b.id IS NOT NULL OR s.m <> 0 OR s.w <> 0 ORDER BY w.name`);
}

/** What was bought on credit, paid, and is still owed. An opening debt has no project. */
export function supplierDues(condition: SQL): Promise<SupplierDue[]> {
  const bought = sql`coalesce(sum(l.credit - l.debit) FILTER (WHERE e.kind = 'OPENING' OR t.type = 'SUPPLIER_INVOICE'), 0)`, paid = sql`coalesce(sum(l.debit - l.credit) FILTER (WHERE t.type = 'SUPPLIER_PAYMENT'), 0)`;
  return many(db, sql`
    SELECT l.party_id AS "partyId", y.name AS "partyName", l.project_id AS "projectId", p.name AS "projectName", ${toPiasters(bought)} AS invoiced, ${toPiasters(paid)} AS paid, ${toPiasters(sql`sum(l.credit - l.debit)`)} AS due
    FROM journal_lines l JOIN accounts a ON a.id = l.account_id AND a.code = ${ACCOUNT.suppliers} JOIN journal_entries e ON e.id = l.entry_id LEFT JOIN transactions t ON t.id = e.transaction_id
      JOIN parties y ON y.id = l.party_id LEFT JOIN projects p ON p.id = l.project_id
    WHERE ${condition} GROUP BY l.party_id, y.name, l.project_id, p.name HAVING ${bought} <> 0 OR ${paid} <> 0 ORDER BY y.name, p.name NULLS FIRST`);
}
