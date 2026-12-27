import { CUSTODY_TYPES, type Preview, type Transaction, type TransactionDetail, type TransactionInput, netOfVat } from '@mostakhlas/shared';
import { audit, diff } from '../../core/audit.ts';
import { DUPLICATE, type Db, db, many, one, pgError, sql } from '../../core/db.ts';
import { AppError, forbidden, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { closedUntil, inClosed } from '../../core/books.ts';
import { TODAY, toMoney, toPiasters } from '../../core/money.ts';
import { contractRows } from '../contracts/contracts.queries.ts';
import { costItems } from '../projects/figures.ts';
import { post, reverse } from './journal.ts';
import { custodyOf, historyOf, transactionById } from './transactions.queries.ts';

/** What is stored, after the type has decided the accounts. */
type Row = Omit<TransactionInput, 'custodyId'> & { toId: number | null };
const MONEY_FIELDS = ['type', 'date', 'amount', 'fromId', 'toId', 'projectId', 'workItemId', 'costType', 'categoryId', 'partyId'] as const;
const label = (t: { id: number; description: string | null }) => `#${t.id} ${t.description ?? ''}`.trim();
/** Office staff may use every type and account. Anyone else works from their own custody only. */
export const isOffice = (actor: Actor, action: 'create' | 'edit') => actor.permissions.includes(`transactions.${action}`);

async function unique<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (error) {
    const e = pgError(error);
    if (e?.code === DUPLICATE && e.constraint === 'transactions_document_no') throw invalid({ documentNo: 'duplicate' });
    throw error;
  }
}

/** Checks every choice against the database and fills in the accounts. Something archived can stay on an old entry, but cannot be chosen again. */
async function resolve(on: Db, actor: Actor, office: boolean, input: TransactionInput, old: Transaction | null): Promise<Row> {
  const { custodyId, ...row } = input;
  if (!office) {
    const own = await custodyOf(on, actor.id);
    if (!own) throw new AppError(409, 'no_custody');
    if (!CUSTODY_TYPES.includes(input.type)) throw forbidden();
    row.fromId = own.id;
  }
  const errors: Parameters<typeof invalid>[0] = {};
  if (row.date !== old?.date && inClosed(await closedUntil(on), row.date)) errors.date = 'period_closed';
  const active = async (table: string, id: number | null, field: string, was: number | null | undefined, condition = sql`true`) => {
    if (id === null) return;
    if (!(await one(on, sql`SELECT id FROM ${sql.identifier(table)} WHERE id = ${id} AND ${condition} AND (archived_at IS NULL OR id = ${was ?? null}::int) FOR SHARE`))) errors[field] = 'invalid';
  };
  const main = async (type: string) => (await one<{ id: number }>(on, sql`SELECT id FROM cash_accounts WHERE type = ${type}`))!.id;

  await active('cash_accounts', row.fromId, 'fromId', old?.fromId);
  await active('cash_accounts', custodyId, 'custodyId', input.type === 'CUSTODY_ISSUE' ? old?.toId : old?.fromId, sql`type = 'SUB_CUSTODY'`);
  await active('work_items', row.workItemId, 'workItemId', old?.workItemId);
  await active('admin_categories', row.categoryId, 'categoryId', old?.categoryId);
  await active('parties', row.partyId, 'partyId', old?.partyId, sql`type = ${row.type === 'CONTRACTOR_PAYMENT' ? 'CONTRACTOR' : 'SUPPLIER'}`);
  if (row.projectId !== null) await openProject(on, row.projectId, errors);
  // A contractor is paid for agreed work. The lock keeps the contract from being deleted while this is saved.
  if (row.type === 'CONTRACTOR_PAYMENT' && !Object.keys(errors).length && !(await one(on, sql`SELECT id FROM contracts WHERE project_id = ${row.projectId} AND party_id = ${row.partyId} AND work_item_id = ${row.workItemId} FOR SHARE`))) errors.partyId = 'no_contract';
  if (Object.keys(errors).length) throw invalid(errors);

  let toId: number | null = null;
  switch (row.type) {
    case 'CLIENT_RECEIPT': toId = await main('BANK'); break; // clients only pay through the bank
    case 'BANK_TO_CASH': row.fromId = await main('BANK'); toId = await main('MAIN_CASH'); break;
    case 'CUSTODY_ISSUE': row.fromId = await main('MAIN_CASH'); toId = custodyId; break;
    case 'CUSTODY_RETURN': row.fromId = custodyId; toId = await main('MAIN_CASH'); break;
    case 'BANK_FEE': row.fromId = await main('BANK'); break;
    case 'CONTRACTOR_PAYMENT': row.costType = 'LABOUR'; break;
    case 'SUPPLIER_INVOICE': row.costType = 'MATERIALS'; break;
  }
  return { ...row, toId };
}
/** Locks the project, so it cannot be closed while something is being recorded on it. */
async function openProject(on: Db, id: number, errors: Parameters<typeof invalid>[0]): Promise<void> {
  const project = await one<{ closed: boolean }>(on, sql`SELECT archived_at IS NOT NULL AS closed FROM projects WHERE id = ${id} FOR SHARE`);
  if (!project) errors.projectId = 'invalid'; else if (project.closed) errors.projectId = 'project_closed';
}
async function assertProjectOpen(on: Db, t: Transaction): Promise<void> {
  const errors = {};
  if (t.projectId !== null) await openProject(on, t.projectId, errors);
  if (Object.keys(errors).length) throw new AppError(409, 'project_closed');
}

interface Stamp { status: 'DRAFT' | 'POSTED'; createdBy: number; approvedBy: number | null; replacesId?: number; requestKey?: string }
async function insert(on: Db, r: Row, s: Stamp): Promise<number> {
  const row = await one<{ id: number }>(on, sql`INSERT INTO transactions (type, status, date, amount, from_id, to_id, project_id, work_item_id, cost_type, category_id, party_id, document_no, description, created_by, approved_by, replaces_id, request_key)
    VALUES (${r.type}, ${s.status}, ${r.date}, ${toMoney(r.amount)}, ${r.fromId}, ${r.toId}, ${r.projectId}, ${r.workItemId}, ${r.costType}, ${r.categoryId}, ${r.partyId}, ${r.documentNo}, ${r.description}, ${s.createdBy}, ${s.approvedBy}, ${s.replacesId ?? null}, ${s.requestKey ?? null}) RETURNING id`);
  return row!.id;
}
/** Names instead of ids, so the log can still be read years later. */
const logged = (t: Transaction) => ({ type: t.type, date: t.date, amount: t.amount, fromId: t.fromName, toId: t.toName, projectId: t.projectName, workItemId: t.workItemName, costType: t.costType, categoryId: t.categoryName, partyId: t.partyName, documentNo: t.documentNo, description: t.description });

/** Locks a transaction for a change, and makes sure it is still what the person saw. */
async function lock(on: Db, id: number, version?: number): Promise<Transaction> {
  await on.execute(sql`SELECT id FROM transactions WHERE id = ${id} FOR UPDATE`);
  const t = await transactionById(on, id);
  if (!t) throw notFound();
  if (version !== undefined && t.version !== version) throw new AppError(409, 'stale');
  return t;
}
/** What this person may do with this transaction. */
async function rights(on: Db, actor: Actor, t: Transaction): Promise<TransactionDetail['can'] & { see: boolean }> {
  const has = (action: 'view' | 'edit' | 'delete' | 'approve') => actor.permissions.includes(`transactions.${action}`);
  const custody = actor.permissions.includes('ownCustody.view') ? await custodyOf(on, actor.id) : null;
  const theirs = !!custody && (t.fromId === custody.id || t.toId === custody.id);
  const draft = t.status === 'DRAFT', ownDraft = draft && theirs && t.createdBy === actor.id && actor.permissions.includes('ownCustody.create');
  const open = !t.projectClosed;
  return { see: has('view') || theirs, edit: open && ((has('edit') && (draft || t.status === 'POSTED')) || ownDraft), cancel: open && has('delete') && t.status === 'POSTED', withdraw: ownDraft, approve: open && has('approve') && draft };
}

/** Whether a form that arrives again still says what was saved the first time. Accounts the type decides are not in the form. */
const sameForm = (t: Transaction, input: TransactionInput) => (['type', 'date', 'amount', 'projectId', 'workItemId', 'partyId', 'categoryId', 'documentNo', 'description'] as const).every((k) => t[k] === input[k])
  && (input.fromId === null || input.fromId === t.fromId) && (input.costType === null || input.costType === t.costType) && (input.custodyId === null || input.custodyId === (t.type === 'CUSTODY_ISSUE' ? t.toId : t.fromId));

/** Office staff post at once. A custody holder's entry waits for approval. Sending the same form twice returns the first one, but never hides a change made in between. */
export async function createTransaction(actor: Actor, input: TransactionInput, requestKey: string): Promise<{ id: number }> {
  const already = async () => {
    const twin = await one<{ id: number }>(db, sql`SELECT id FROM transactions WHERE request_key = ${requestKey} AND created_by = ${actor.id}`);
    if (twin && !sameForm((await transactionById(db, twin.id))!, input)) throw new AppError(409, 'already_saved');
    return twin;
  };
  const before = await already();
  if (before) return before;
  try {
    return await unique(() => db.transaction(async (tx) => {
      const posted = isOffice(actor, 'create'), row = await resolve(tx, actor, posted, input, null);
      const id = await insert(tx, row, { status: posted ? 'POSTED' : 'DRAFT', createdBy: actor.id, approvedBy: posted ? actor.id : null, requestKey });
      if (posted) await post(tx, id, actor.id);
      await audit(tx, actor.id, 'create', 'transactions', id, label({ id, description: row.description }));
      return { id };
    }));
  } catch (error) {
    const twin = await already(); // both copies arrived at the same moment
    if (twin) return twin;
    throw error;
  }
}

/** A draft, or the wording of a posted entry, is changed in place. Anything else is reversed on its own date and entered again. */
export async function updateTransaction(actor: Actor, id: number, input: TransactionInput, version: number): Promise<{ id: number }> {
  return unique(() => db.transaction(async (tx) => {
    const old = await lock(tx, id, version), can = await rights(tx, actor, old);
    if (!can.see) throw notFound();
    if (old.status !== 'DRAFT' && old.status !== 'POSTED') throw new AppError(409, 'stale');
    await assertProjectOpen(tx, old);
    if (!can.edit) throw forbidden();
    const next = await resolve(tx, actor, isOffice(actor, 'edit'), input, old);
    const moneyChanged = MONEY_FIELDS.some((k) => old[k] !== next[k]);
    if (!moneyChanged && old.description === next.description && old.documentNo === next.documentNo) return { id };
    // In a closed quarter only the wording can change. To correct it, cancel it (dated today) and enter it again.
    if (moneyChanged && inClosed(await closedUntil(tx), old.date)) throw new AppError(409, 'period_closed');
    let current = id;
    if (old.status === 'DRAFT' || !moneyChanged) {
      await tx.execute(sql`UPDATE transactions SET type = ${next.type}, date = ${next.date}, amount = ${toMoney(next.amount)}, from_id = ${next.fromId}, to_id = ${next.toId}, project_id = ${next.projectId}, work_item_id = ${next.workItemId}, cost_type = ${next.costType},
        category_id = ${next.categoryId}, party_id = ${next.partyId}, document_no = ${next.documentNo}, description = ${next.description}, version = version + 1 WHERE id = ${id}`);
    } else {
      await tx.execute(sql`UPDATE transactions SET status = 'CANCELLED', cancelled_on = date, cancelled_by = ${actor.id}, version = version + 1 WHERE id = ${id}`);
      await reverse(tx, id, actor.id);
      current = await insert(tx, next, { status: 'POSTED', createdBy: old.createdBy, approvedBy: actor.id, replacesId: id });
      await post(tx, current, actor.id);
      await tx.execute(sql`UPDATE photos SET transaction_id = ${current} WHERE transaction_id = ${id}`);
    }
    const after = (await transactionById(tx, current))!;
    await audit(tx, actor.id, 'update', 'transactions', current, label(after), diff(logged(old), logged(after)));
    return { id: current };
  }));
}

/** Approves all of them or none, and only as the approver saw them. */
export async function approve(actor: Actor, items: { id: number; version: number }[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const { id, version } of items.toSorted((a, b) => a.id - b.id)) {
      const t = await lock(tx, id, version);
      if (t.status !== 'DRAFT') throw new AppError(409, 'stale');
      await assertProjectOpen(tx, t);
      await tx.execute(sql`UPDATE transactions SET status = 'POSTED', approved_by = ${actor.id}, version = version + 1 WHERE id = ${id}`);
      await post(tx, id, actor.id);
      await audit(tx, actor.id, 'approve', 'transactions', id, label(t));
    }
  });
}
/** Reject is for the approver, withdraw for the person who wrote it. Neither touches the journal. */
export async function closeDraft(actor: Actor, id: number, action: 'reject' | 'withdraw'): Promise<void> {
  await db.transaction(async (tx) => {
    const t = await lock(tx, id), can = await rights(tx, actor, t);
    if (!can.see) throw notFound();
    if (t.status !== 'DRAFT') throw new AppError(409, 'stale');
    if (action === 'withdraw' ? !can.withdraw : !actor.permissions.includes('transactions.approve')) throw forbidden();
    await tx.execute(sql`UPDATE transactions SET status = ${action === 'reject' ? 'REJECTED' : 'WITHDRAWN'}, version = version + 1 WHERE id = ${id}`);
    await audit(tx, actor.id, action, 'transactions', id, label(t));
  });
}
/** Cancels with a reversing entry dated today. The original stays visible. */
export async function cancel(actor: Actor, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const t = await lock(tx, id);
    if (t.status !== 'POSTED') throw new AppError(409, 'stale');
    await assertProjectOpen(tx, t);
    await tx.execute(sql`UPDATE transactions SET status = 'CANCELLED', cancelled_on = greatest(date, ${TODAY}), cancelled_by = ${actor.id}, version = version + 1 WHERE id = ${id}`);
    await reverse(tx, id, actor.id);
    await audit(tx, actor.id, 'cancel', 'transactions', id, label(t));
  });
}

export async function transactionDetail(actor: Actor, id: number): Promise<TransactionDetail> {
  const t = await transactionById(db, id);
  if (!t) throw notFound();
  const { see, ...can } = await rights(db, actor, t);
  if (!see) throw notFound();
  return { ...t, can, history: await historyOf(db, id) };
}

/** Paying a contractor more than the statements approve, or going over the expected cost of a work item. */
async function limitsPassed(row: Row, old: Transaction | null): Promise<Preview['warnings']> {
  const out: Preview['warnings'] = [];
  if (row.projectId === null || row.workItemId === null) return out;
  const before = old?.status === 'POSTED' && old.projectId === row.projectId && old.workItemId === row.workItemId ? old.amount : 0;
  if (row.type === 'CONTRACTOR_PAYMENT') {
    const [contract] = await contractRows(sql`k.project_id = ${row.projectId} AND k.party_id = ${row.partyId} AND k.work_item_id = ${row.workItemId}`);
    const over = row.amount - (contract!.due + (old?.type === row.type && old.partyId === row.partyId ? before : 0));
    if (over > 0) out.push({ code: 'overpaid', amount: over });
  }
  const item = (await costItems(sql`p.id = ${row.projectId}`)).find((i) => i.workItemId === row.workItemId), expected = item ? item.expectedMaterials + item.expectedLabour : 0;
  const over = item ? item.materials + item.labour - before + row.amount - expected : 0;
  if (expected && over > 0) out.push({ code: 'over_budget', amount: over });
  return out;
}

/** What would happen, without saving: the balances after it, the VAT part, and anything worth a second look. */
export async function preview(actor: Actor, input: TransactionInput, editing: number | null): Promise<Preview> {
  const old = editing ? await transactionById(db, editing) : null;
  if (old && !(await rights(db, actor, old)).see) throw notFound();
  const office = isOffice(actor, old ? 'edit' : 'create'), row = await resolve(db, actor, office, input, old), warnings: Preview['warnings'] = [];
  const ids = [...new Set([row.fromId, row.toId])].filter((x) => x !== null);
  const balances = await many<{ id: number; name: string; balance: number }>(db, sql`SELECT c.id, c.name, ${toPiasters(sql`(SELECT coalesce(sum(l.debit - l.credit), 0) FROM journal_lines l WHERE l.account_id = c.account_id)
    - (SELECT coalesce(sum(t.amount), 0) FROM transactions t WHERE t.from_id = c.id AND t.status = 'DRAFT' AND t.id IS DISTINCT FROM ${editing}::int)`)} AS balance FROM cash_accounts c WHERE c.id = ANY(${`{${ids.join(',')}}`}::int[])`);
  const effect = (t: { fromId: number | null; toId: number | null; amount: number }, id: number) => (t.toId === id ? t.amount : 0) - (t.fromId === id ? t.amount : 0);
  const accounts = balances.map((a) => ({ id: a.id, name: a.name, after: a.balance + effect(row, a.id) - (old?.status === 'POSTED' ? effect(old, a.id) : 0) }));
  if (accounts.some((a) => a.after < 0 && effect(row, a.id) < 0)) warnings.push({ code: 'negative' });
  if (row.projectId !== null && row.type !== 'CLIENT_RECEIPT') {
    // The same amount on the same project within three days: often one invoice entered twice.
    const twin = await one<{ id: number; date: string; description: string | null }>(db, sql`SELECT id, date::text, description FROM transactions WHERE status IN ('DRAFT', 'POSTED') AND project_id = ${row.projectId} AND amount = ${toMoney(row.amount)} AND type <> 'CLIENT_RECEIPT'
      AND abs(date - ${row.date}::date) <= 3 AND id IS DISTINCT FROM ${editing}::int ORDER BY id DESC LIMIT 1`);
    if (twin) warnings.push({ code: 'similar', transaction: office ? twin : undefined });
  }
  if (office) warnings.push(...(await limitsPassed(row, old)));
  if ((await one<{ future: boolean }>(db, sql`SELECT ${row.date}::date > ${TODAY} AS future`))!.future) warnings.push({ code: 'future' });
  const vat = row.type === 'CLIENT_RECEIPT' && (await one(db, sql`SELECT id FROM projects WHERE id = ${row.projectId} AND vat_enabled`)) ? row.amount - netOfVat(row.amount) : 0;
  return { accounts, vat, warnings };
}
