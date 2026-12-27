import type { ContractType } from '@mostakhlas/shared';
import { type Db, many, sql } from '../../core/db.ts';
import { toPiasters, upTo } from '../../core/money.ts';
import { projectFigures } from '../projects/figures.ts';
import { ACCOUNT } from '../transactions/posting.ts';

export interface ProjectRevenue {
  id: number; name: string; contractType: ContractType; closed: boolean; progress: number; cost: number; paid: number; opening: number; /** A fixed project has no value until there is a BOQ. */ noValue: boolean;
  /** Earned since the start, up to the date. */ revenue: number; /** The part that is in the journal. */ posted: number; /** Waits for the next closing. */ unposted: number;
}

/** The revenue of every project up to a date: the one calculation behind closing and the financial statements. */
export async function revenueAt(on: Db, until: string | null): Promise<ProjectRevenue[]> {
  const projects = await projectFigures(sql`true`, on, until);
  const posted = await many<{ id: number; amount: number }>(on, sql`SELECT l.project_id AS id, ${toPiasters(sql`sum(l.credit - l.debit)`)} AS amount FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id
    WHERE a.code = ${ACCOUNT.revenue} AND e.kind = 'REVENUE' AND ${upTo(sql`e.date`, until)} GROUP BY 1`);
  const known = new Map(posted.map((p) => [p.id, p.amount]));
  return projects.map((p) => {
    const done = known.get(p.id) ?? 0, revenue = p.revenue ?? done;
    return { id: p.id, name: p.name, contractType: p.contractType, closed: p.closed, progress: p.progress, cost: p.cost, paid: p.paid, opening: p.opening, noValue: p.revenue === null, revenue, posted: done, unposted: revenue - done };
  });
}
/** Projects whose revenue cannot be worked out yet, although money moved on them. */
export const withoutValue = (projects: ProjectRevenue[]) => projects.filter((p) => p.noValue && (p.cost !== 0 || p.paid !== 0));
export const sumOf = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((sum, row) => sum + pick(row), 0);
