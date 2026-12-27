import { type ClosingPreview, type ClosingProject, type Periods, type Quarter, START_DATE, type closeSchema, nextQuarter, quarterDates, type reopenSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit } from '../../core/audit.ts';
import { lockBooks } from '../../core/books.ts';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { AppError } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { TODAY, toMoney, toPiasters } from '../../core/money.ts';
import { listAlerts } from '../alerts/alerts.service.ts';
import { ACCOUNT } from '../transactions/posting.ts';
import { revenueAt, sumOf } from './revenue.ts';

const nameOf = ({ year, quarter }: Quarter) => `${year} / ${quarter}`;
const closedQuarters = (on: Db) => many<Quarter & { closedAt: string; closedBy: string }>(on, sql`SELECT q.year, q.quarter, q.closed_at AS "closedAt", u.name AS "closedBy" FROM closed_quarters q JOIN users u ON u.id = q.closed_by ORDER BY q.ends DESC`);

/** Income and expenses since the last year-end entry: what is moved to retained earnings when a year closes. */
const resultAccounts = (on: Db, until: string) => many<{ accountId: number; balance: number }>(on, sql`SELECT a.id AS "accountId", ${toPiasters(sql`sum(l.credit - l.debit)`)} AS balance FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id
  WHERE a.type IN ('REVENUE', 'EXPENSE') AND e.date <= ${until}::date GROUP BY a.id HAVING sum(l.credit - l.debit) <> 0 ORDER BY a.id`);

/** What closing this quarter would do, and what to check first. */
async function preview(on: Db, q: Quarter): Promise<Omit<ClosingPreview, 'alerts'>> {
  const { from, to } = quarterDates(q);
  const revenue = await revenueAt(on, to);
  const state = await one<{ ended: boolean; drafts: number }>(on, sql`SELECT ${to}::date < ${TODAY} AS ended, (SELECT count(*)::int FROM transactions WHERE status = 'DRAFT' AND date <= ${to}::date) AS drafts`);
  const facts = await many<{ id: number; recent: boolean; old: boolean }>(on, sql`SELECT p.id, EXISTS (SELECT 1 FROM progress_entries r WHERE r.project_id = p.id AND r.date BETWEEN ${from} AND ${to}) AS recent,
    EXISTS (SELECT 1 FROM boq_versions b WHERE b.project_id = p.id AND b.date < ${START_DATE}) AS old FROM projects p`);
  const byId = new Map(facts.map((f) => [f.id, f]));
  const projects = revenue.flatMap((p): ClosingProject[] => {
    const fact = byId.get(p.id)!, checks: ClosingProject['checks'] = [], fixed = p.contractType === 'FIXED';
    if (p.noValue && (p.cost !== 0 || p.paid !== 0)) checks.push('noValue');
    if (fixed && !p.noValue && !p.closed && p.progress < 100 && !fact.recent) checks.push('noProgress');
    // Its progress covers work done before 2026, so its first revenue would include that work.
    if (fixed && !p.posted && p.unposted && (fact.old || p.opening !== 0)) checks.push('startedBefore');
    return p.unposted || checks.length ? [{ id: p.id, name: p.name, contractType: p.contractType, progress: p.progress, revenue: p.revenue, posted: p.posted, amount: p.unposted, checks }] : [];
  });
  const total = sumOf(projects, (p) => p.amount);
  return { ...q, from, to, ...state!, projects, total, yearProfit: q.quarter === 4 ? sumOf(await resultAccounts(on, to), (a) => a.balance) + total : null };
}

export async function listPeriods(): Promise<Periods> {
  const closed = (await closedQuarters(db)).map((q) => ({ ...q, ...quarterDates(q) }));
  const [next, alerts] = await Promise.all([preview(db, nextQuarter(closed[0] ?? null)), listAlerts()]);
  return { closed, next: { ...next, alerts: alerts.items.length } };
}

async function entry(on: Db, actor: Actor, kind: 'REVENUE' | 'CLOSING', date: string): Promise<number> {
  return (await one<{ id: number }>(on, sql`INSERT INTO journal_entries (date, kind, created_by) VALUES (${date}, ${kind}, ${actor.id}) RETURNING id`))!.id;
}
const accountId = async (on: Db, code: string) => (await one<{ id: number }>(on, sql`SELECT id FROM accounts WHERE code = ${code}`))!.id;
/** "amount" above zero is a debit. */
const line = (on: Db, entryId: number, account: number, amount: number, projectId: number | null = null) =>
  on.execute(sql`INSERT INTO journal_lines (entry_id, account_id, debit, credit, project_id) VALUES (${entryId}, ${account}, ${toMoney(Math.max(amount, 0))}, ${toMoney(Math.max(-amount, 0))}, ${projectId})`);

/** Posts the revenue that is not in the books yet, moves the profit when a year ends, then locks the quarter. Closing again after a reopen posts only what changed. */
export async function closeQuarter(actor: Actor, input: z.output<typeof closeSchema>): Promise<void> {
  await db.transaction(async (tx) => {
    await lockBooks(tx);
    await tx.execute(sql`SELECT id FROM projects ORDER BY id FOR SHARE`); // the fee cannot change meanwhile
    const next = nextQuarter((await closedQuarters(tx))[0] ?? null);
    if (next.year !== input.year || next.quarter !== input.quarter) throw new AppError(409, 'stale');
    const p = await preview(tx, next);
    if (!p.ended) throw new AppError(409, 'period_not_ended');
    if (p.drafts) throw new AppError(409, 'drafts_waiting');
    if (p.total !== input.total) throw new AppError(409, 'stale');
    if (!input.oldProjects && p.projects.some((x) => x.checks.includes('startedBefore'))) throw new AppError(409, 'old_projects');

    const due = p.projects.filter((x) => x.amount);
    if (due.length) {
      const id = await entry(tx, actor, 'REVENUE', p.to), clients = await accountId(tx, ACCOUNT.clients), revenue = await accountId(tx, ACCOUNT.revenue);
      for (const x of due) { await line(tx, id, clients, x.amount, x.id); await line(tx, id, revenue, -x.amount, x.id); }
    }
    const results = p.yearProfit === null ? [] : await resultAccounts(tx, p.to);
    if (results.length) {
      const id = await entry(tx, actor, 'CLOSING', p.to), profit = sumOf(results, (a) => a.balance);
      for (const a of results) await line(tx, id, a.accountId, a.balance);
      if (profit) await line(tx, id, await accountId(tx, ACCOUNT.capital), -profit);
    }
    await tx.execute(sql`INSERT INTO closed_quarters (year, quarter, closed_by) VALUES (${next.year}, ${next.quarter}, ${actor.id})`);
    await audit(tx, actor.id, 'close', 'periods', null, nameOf(next), { revenue: [null, p.total], ...(p.yearProfit !== null && { yearProfit: [null, p.yearProfit] }) });
  });
}

/** Only opens the lock. What was posted stays, because closing again adds just the difference. */
export async function reopenQuarter(actor: Actor, { year, quarter, reason }: z.output<typeof reopenSchema>): Promise<void> {
  await db.transaction(async (tx) => {
    await lockBooks(tx);
    const last = (await closedQuarters(tx))[0];
    if (last?.year !== year || last.quarter !== quarter) throw new AppError(409, 'stale');
    await tx.execute(sql`DELETE FROM closed_quarters WHERE year = ${year} AND quarter = ${quarter}`);
    await audit(tx, actor.id, 'reopen', 'periods', null, nameOf(last), { reason: [null, reason] });
  });
}
