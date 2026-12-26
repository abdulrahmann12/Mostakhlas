import type { AuditEntry, MyCustody, Transaction, TransactionOptions, TransactionPage, transactionListSchema } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { toPiasters } from '../../core/money.ts';
import { contractRows } from '../contracts/contracts.queries.ts';

const SELECT = sql`SELECT t.id, t.version, t.type, t.status, t.date::text, ${toPiasters(sql`t.amount`)} AS amount, t.from_id AS "fromId", f.name AS "fromName", t.to_id AS "toId", o.name AS "toName",
  t.project_id AS "projectId", p.name AS "projectName", p.archived_at IS NOT NULL AS "projectClosed", t.work_item_id AS "workItemId", w.name AS "workItemName", w.name_en AS "workItemNameEn", t.cost_type AS "costType",
  t.category_id AS "categoryId", k.name AS "categoryName", k.name_en AS "categoryNameEn", t.party_id AS "partyId", y.name AS "partyName", t.document_no AS "documentNo", t.description,
  t.created_by AS "createdBy", u.name AS "createdByName", v.name AS "approvedByName", t.cancelled_on::text AS "cancelledOn", t.replaces_id AS "replacesId", r.id AS "replacedById",
  ARRAY(SELECT h.id FROM photos h WHERE h.transaction_id = t.id ORDER BY h.id) AS "photoIds"`;
const FROM = sql`FROM transactions t JOIN users u ON u.id = t.created_by LEFT JOIN users v ON v.id = t.approved_by LEFT JOIN cash_accounts f ON f.id = t.from_id LEFT JOIN cash_accounts o ON o.id = t.to_id
  LEFT JOIN projects p ON p.id = t.project_id LEFT JOIN work_items w ON w.id = t.work_item_id LEFT JOIN admin_categories k ON k.id = t.category_id LEFT JOIN parties y ON y.id = t.party_id LEFT JOIN transactions r ON r.replaces_id = t.id`;

export const transactionById = (on: Db, id: number) => one<Transaction>(on, sql`${SELECT} ${FROM} WHERE t.id = ${id}`);
export async function transactionsByIds(on: Db, ids: number[]): Promise<Map<number, Transaction>> {
  const rows = await many<Transaction>(on, sql`${SELECT} ${FROM} WHERE t.id = ANY(${`{${ids.join(',')}}`}::int[])`);
  return new Map(rows.map((t) => [t.id, t]));
}

type ListQuery = z.output<typeof transactionListSchema>;
/** "own" limits the list to one custody account. */
export async function listTransactions(query: ListQuery, own?: number): Promise<TransactionPage> {
  const where: SQL[] = [query.status ? sql`t.status = ${query.status}` : own ? sql`t.status <> 'WITHDRAWN'` : sql`t.status IN ('POSTED', 'CANCELLED')`, sql`r.id IS NULL`];
  const account = own ?? query.accountId;
  if (account) where.push(sql`${account} IN (t.from_id, t.to_id)`);
  if (query.type) where.push(sql`t.type = ${query.type}`);
  if (query.projectId) where.push(sql`t.project_id = ${query.projectId}`);
  if (query.workItemId) where.push(sql`t.work_item_id = ${query.workItemId}`);
  if (query.partyId) where.push(sql`t.party_id = ${query.partyId}`);
  if (query.costType) where.push(sql`t.cost_type = ${query.costType}`);
  if (query.from) where.push(sql`t.date >= ${query.from}`);
  if (query.to) where.push(sql`t.date <= ${query.to}`);
  if (query.q) where.push(sql`position(plain_text(${query.q.replaceAll(',', '')}) in plain_text(concat_ws(' ', t.description, t.document_no, p.name, w.name, w.name_en, k.name, k.name_en, y.name, t.amount, '#' || t.id))) > 0`);
  const condition = sql.join(where, sql` AND `);
  const [items, sums] = await Promise.all([
    many<Transaction>(db, sql`${SELECT} ${FROM} WHERE ${condition} ORDER BY t.date DESC, t.id DESC LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`),
    one<{ total: number; sum: number }>(db, sql`SELECT count(*)::int AS total, ${toPiasters(sql`coalesce(sum(t.amount) FILTER (WHERE t.status <> 'CANCELLED'), 0)`)} AS sum ${FROM} WHERE ${condition}`),
  ]);
  return { items, total: sums!.total, sum: sums!.sum };
}

/** Log lines of a transaction and of the ones it replaced. */
export function historyOf(on: Db, id: number): Promise<AuditEntry[]> {
  return many(on, sql`WITH RECURSIVE chain AS (SELECT id, replaces_id FROM transactions WHERE id = ${id} UNION ALL SELECT t.id, t.replaces_id FROM transactions t JOIN chain c ON t.id = c.replaces_id)
    SELECT a.id::int, a.at, u.name AS "userName", a.action, a.entity, a.entity_id AS "entityId", a.label, a.changes FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.entity = 'transactions' AND a.entity_id IN (SELECT id FROM chain) ORDER BY a.id DESC`);
}

export const custodyOf = (on: Db, userId: number) => one<{ id: number; name: string }>(on, sql`SELECT id, name FROM cash_accounts WHERE holder_user_id = ${userId} AND archived_at IS NULL`);
export async function myCustody(userId: number): Promise<MyCustody> {
  const account = await custodyOf(db, userId);
  if (!account) return { account: null, balance: 0, pending: 0 };
  const sums = await one<{ balance: number; pending: number }>(db, sql`SELECT ${toPiasters(sql`(SELECT coalesce(sum(debit - credit), 0) FROM journal_lines WHERE account_id = c.account_id)`)} AS balance,
    ${toPiasters(sql`(SELECT coalesce(sum(amount), 0) FROM transactions WHERE from_id = c.id AND status = 'DRAFT')`)} AS pending FROM cash_accounts c WHERE c.id = ${account.id}`);
  return { account, ...sums! };
}

/** The choices in the form. A custody holder gets only their own account, and no supplier debts. */
export async function formOptions(own: { id: number; name: string } | null): Promise<TransactionOptions> {
  const [accounts, projects, workItems, categories, suppliers, contracts, supplierDues] = await Promise.all([
    many<TransactionOptions['accounts'][number]>(db, sql`SELECT id, name, type FROM cash_accounts WHERE archived_at IS NULL AND ${own ? sql`id = ${own.id}` : sql`true`} ORDER BY array_position('{MAIN_CASH,BANK,SUB_CUSTODY}', type), name`),
    many<TransactionOptions['projects'][number]>(db, sql`SELECT p.id, p.name, c.name AS "clientName", p.vat_enabled AS "vatEnabled" FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.archived_at IS NULL ORDER BY p.name`),
    many<TransactionOptions['workItems'][number]>(db, sql`SELECT id, name, name_en AS "nameEn" FROM work_items WHERE archived_at IS NULL ORDER BY name`),
    many<TransactionOptions['categories'][number]>(db, sql`SELECT id, name, name_en AS "nameEn" FROM admin_categories WHERE archived_at IS NULL ORDER BY name`),
    many<TransactionOptions['suppliers'][number]>(db, sql`SELECT id, name FROM parties WHERE archived_at IS NULL AND type = 'SUPPLIER' ORDER BY name`),
    contractRows(sql`p.archived_at IS NULL AND y.archived_at IS NULL AND w.archived_at IS NULL`),
    own ? [] : many<TransactionOptions['supplierDues'][number]>(db, sql`SELECT l.party_id AS "partyId", l.project_id AS "projectId", ${toPiasters(sql`sum(l.credit - l.debit)`)} AS amount
      FROM journal_lines l JOIN accounts a ON a.id = l.account_id AND a.code = '2100' LEFT JOIN projects p ON p.id = l.project_id WHERE p.archived_at IS NULL GROUP BY 1, 2 HAVING sum(l.credit - l.debit) > 0`),
  ]);
  return { accounts, projects, workItems, categories, suppliers, supplierDues,
    contracts: contracts.map(({ id, partyId, partyName, projectId, projectName, workItemId, workItemName, workItemNameEn, due }) => ({ id, partyId, partyName, projectId, projectName, workItemId, workItemName, workItemNameEn, due: own ? null : due })) };
}
