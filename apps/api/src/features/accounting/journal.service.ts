import type { EntryInput, JournalEntryView, JournalPage, LedgerAccount, accountSchema, journalListSchema } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { closedUntil, inClosed } from '../../core/books.ts';
import { DUPLICATE, type Db, STILL_USED, db, many, one, pgError, sql } from '../../core/db.ts';
import { AppError, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { TODAY, toMoney, toPiasters } from '../../core/money.ts';

/* ---------- accounts ---------- */

/** Bank, cash box and expense categories can be used too. Custody cannot: its holder sees only their own transactions. */
const USABLE = sql`(a.manual OR EXISTS (SELECT 1 FROM cash_accounts c WHERE c.account_id = a.id AND c.type <> 'SUB_CUSTODY') OR EXISTS (SELECT 1 FROM admin_categories k WHERE k.account_id = a.id AND k.archived_at IS NULL))`;
export const listLedgerAccounts = (on: Db = db) => many<LedgerAccount>(on, sql`SELECT a.id, a.version, a.code, a.name, a.name_en AS "nameEn", a.type, ${USABLE} AS manual, a.own FROM accounts a
  WHERE NOT EXISTS (SELECT 1 FROM accounts x WHERE x.parent_id = a.id) AND a.code NOT IN ('1120', '6000') ORDER BY a.code`);

type AccountInput = z.output<typeof accountSchema>;
const CODES = { ASSET: '18', LIABILITY: '28', EQUITY: '38', REVENUE: '48', EXPENSE: '68' };
const uniqueName = async <T>(run: () => Promise<T>): Promise<T> => { try { return await run(); } catch (e) { if (pgError(e)?.constraint === 'accounts_name' && pgError(e)?.code === DUPLICATE) throw invalid({ name: 'duplicate' }); throw e; } };
async function ownAccount(on: Db, id: number) {
  const account = await one<AccountInput & { version: number }>(on, sql`SELECT name, name_en AS "nameEn", type, version FROM accounts WHERE id = ${id} AND own FOR UPDATE`);
  if (!account) throw notFound();
  return account;
}
export const addAccount = (actor: Actor, input: AccountInput): Promise<{ id: number }> => uniqueName(() => db.transaction(async (tx) => {
  const row = await one<{ id: number }>(tx, sql`INSERT INTO accounts (code, name, name_en, type, manual, own) VALUES (${CODES[input.type]} || lpad(nextval('own_account_codes')::text, 3, '0'), ${input.name}, ${input.nameEn}, ${input.type}, true, true) RETURNING id`);
  await audit(tx, actor.id, 'create', 'accounts', row!.id, input.name);
  return row!;
}));
/** The type decides where old entries appear in the statements, so it stays as it was. */
export const renameAccount = (actor: Actor, id: number, input: AccountInput, version: number): Promise<void> => uniqueName(() => db.transaction(async (tx) => {
  const before = await ownAccount(tx, id);
  if (before.version !== version) throw new AppError(409, 'stale');
  if (before.type !== input.type) throw invalid({ type: 'locked' });
  await tx.execute(sql`UPDATE accounts SET name = ${input.name}, name_en = ${input.nameEn}, version = version + 1 WHERE id = ${id}`);
  await audit(tx, actor.id, 'update', 'accounts', id, input.name, diff({ name: before.name, nameEn: before.nameEn }, { name: input.name, nameEn: input.nameEn }));
}));
export async function removeAccount(actor: Actor, id: number): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const { name } = await ownAccount(tx, id);
      await tx.execute(sql`DELETE FROM accounts WHERE id = ${id}`);
      await audit(tx, actor.id, 'delete', 'accounts', id, name);
    });
  } catch (error) { if (pgError(error)?.code === STILL_USED) throw new AppError(409, 'account_used'); throw error; }
}

/* ---------- manual entries ---------- */

/** Sending the same form twice returns the entry that was saved the first time. */
export async function addEntry(actor: Actor, input: EntryInput, requestKey: string): Promise<{ id: number }> {
  const already = () => one<{ id: number }>(db, sql`SELECT id FROM journal_entries WHERE request_key = ${requestKey} AND created_by = ${actor.id}`);
  try {
    return (await already()) ?? (await db.transaction(async (tx) => {
      if (inClosed(await closedUntil(tx), input.date)) throw invalid({ date: 'period_closed' });
      const usable = new Set((await many<{ id: number }>(tx, sql`SELECT a.id FROM accounts a WHERE ${USABLE}`)).map((a) => a.id)), wrong = input.lines.findIndex((l) => !usable.has(l.accountId));
      if (wrong >= 0) throw invalid({ [`lines.${wrong}.accountId`]: 'invalid' });
      const entry = await one<{ id: number }>(tx, sql`INSERT INTO journal_entries (date, kind, description, created_by, request_key) VALUES (${input.date}, 'MANUAL', ${input.description}, ${actor.id}, ${requestKey}) RETURNING id`);
      for (const l of input.lines) await tx.execute(sql`INSERT INTO journal_lines (entry_id, account_id, debit, credit) VALUES (${entry!.id}, ${l.accountId}, ${toMoney(l.debit)}, ${toMoney(l.credit)})`);
      await audit(tx, actor.id, 'create', 'journal', entry!.id, input.description);
      return entry!;
    }));
  } catch (error) {
    const twin = pgError(error)?.code === DUPLICATE ? await already() : null;
    if (twin) return twin;
    throw error;
  }
}
/** A manual entry is never changed. Its reversal is dated today, so a closed quarter keeps its numbers. */
export async function cancelEntry(actor: Actor, id: number): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const old = await one<{ description: string }>(tx, sql`SELECT description FROM journal_entries WHERE id = ${id} AND kind = 'MANUAL' AND reverses_id IS NULL`);
      if (!old) throw notFound();
      const entry = await one<{ id: number }>(tx, sql`INSERT INTO journal_entries (date, kind, description, created_by, reverses_id) SELECT greatest(date, ${TODAY}), 'MANUAL', description, ${actor.id}, id FROM journal_entries WHERE id = ${id} RETURNING id`);
      await tx.execute(sql`INSERT INTO journal_lines (entry_id, account_id, debit, credit) SELECT ${entry!.id}, account_id, credit, debit FROM journal_lines WHERE entry_id = ${id} ORDER BY id`);
      await audit(tx, actor.id, 'cancel', 'journal', id, old.description);
    });
  } catch (error) { if (pgError(error)?.code === DUPLICATE) throw new AppError(409, 'stale'); throw error; }
}

/* ---------- the journal ---------- */

export async function listJournal(query: z.output<typeof journalListSchema>): Promise<JournalPage> {
  const where: SQL[] = [sql`true`];
  if (query.kind) where.push(sql`e.kind = ${query.kind}`);
  if (query.from) where.push(sql`e.date >= ${query.from}`);
  if (query.to) where.push(sql`e.date <= ${query.to}`);
  if (query.accountId) where.push(sql`EXISTS (SELECT 1 FROM journal_lines l WHERE l.entry_id = e.id AND l.account_id = ${query.accountId})`);
  if (query.q) where.push(sql`position(plain_text(${query.q}) in plain_text(concat_ws(' ', e.description, t.description, t.document_no, '#' || e.transaction_id))) > 0`);
  const from = sql`FROM journal_entries e LEFT JOIN transactions t ON t.id = e.transaction_id WHERE ${sql.join(where, sql` AND `)}`;
  const [items, count] = await Promise.all([
    many<JournalEntryView>(db, sql`SELECT e.id, e.date::text, e.kind, t.type, coalesce(e.description, t.description) AS description, e.transaction_id AS "transactionId", e.reverses_id AS "reversesId", (SELECT r.id FROM journal_entries r WHERE r.reverses_id = e.id) AS "reversedById", (SELECT u.name FROM users u WHERE u.id = e.created_by) AS "byName", e.created_at AS at,
        (SELECT json_agg(json_build_object('accountId', a.id, 'code', a.code, 'name', a.name, 'nameEn', a.name_en, 'debit', ${toPiasters(sql`l.debit`)}, 'credit', ${toPiasters(sql`l.credit`)}, 'projectName', p.name, 'partyName', y.name) ORDER BY l.credit > 0, l.id)
          FROM journal_lines l JOIN accounts a ON a.id = l.account_id LEFT JOIN projects p ON p.id = l.project_id LEFT JOIN parties y ON y.id = l.party_id WHERE l.entry_id = e.id) AS lines
      ${from} ORDER BY e.date DESC, e.id DESC LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`),
    one<{ total: number }>(db, sql`SELECT count(*)::int AS total ${from}`),
  ]);
  return { items, total: count!.total };
}
