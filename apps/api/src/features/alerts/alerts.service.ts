import type { Alert, AlertKind, AlertLimits, AlertList, CostType, alertLimitsSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { AppError, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { TODAY, toPiasters } from '../../core/money.ts';
import { listAccounts } from '../cash-accounts/cash-accounts.service.ts';
import { contractRows } from '../contracts/contracts.queries.ts';
import { costItems, projectFigures } from '../projects/figures.ts';

const limitsNow = async (on: Db = db, lock = sql``) => (await one<AlertLimits>(on, sql`SELECT duplicate_days AS "duplicateDays", custody_days AS "custodyDays", budget_percent AS "budgetPercent", progress_gap AS "progressGap", unusual_times AS "unusualTimes", version FROM alert_limits ${lock}`))!;
const SPENDING = sql`('PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE')`;

/** Everything worth a second look, worked out now. "weight" says how bad it is: a dismissed alert returns when it grows. */
async function findAlerts(limits: AlertLimits): Promise<Alert[]> {
  const open = sql`p.archived_at IS NULL`;
  const [accounts, projects, items, contracts, twins, edited, unusual, today] = await Promise.all([
    listAccounts(), projectFigures(open), costItems(open), contractRows(sql`p.archived_at IS NULL`),
    // Two entries of one kind for the same item, or a credit invoice and a cash expense for the same amount.
    many<{ a: number; b: number; amount: number; project: string }>(db, sql`
      SELECT a.id AS a, b.id AS b, ${toPiasters(sql`a.amount`)} AS amount, p.name AS project FROM transactions a JOIN transactions b ON b.id > a.id AND b.project_id = a.project_id AND b.amount = a.amount AND abs(b.date - a.date) <= ${limits.duplicateDays} JOIN projects p ON p.id = a.project_id
      WHERE a.status = 'POSTED' AND b.status = 'POSTED' AND ${open} AND a.type IN ${SPENDING} AND b.type IN ${SPENDING}
        AND CASE WHEN a.type = b.type THEN a.work_item_id = b.work_item_id AND a.cost_type = b.cost_type AND a.party_id IS NOT DISTINCT FROM b.party_id ELSE 'SUPPLIER_INVOICE' IN (a.type, b.type) END`),
    many<{ id: number; name: string; amount: number }>(db, sql`SELECT t.id, coalesce(t.description, p.name, '#' || t.id) AS name, ${toPiasters(sql`t.amount`)} AS amount FROM transactions t LEFT JOIN projects p ON p.id = t.project_id WHERE t.status = 'POSTED' AND t.replaces_id IS NOT NULL AND t.created_at > now() - interval '60 days'`),
    // Compared with the other entries of the same item and kind, once there are at least five of them.
    many<{ id: number; name: string; nameEn: string | null; amount: number; project: string; average: number; costType: CostType }>(db, sql`
      WITH others AS (SELECT t.*, count(*) OVER w - 1 AS n, (sum(t.amount) OVER w - t.amount) / nullif(count(*) OVER w - 1, 0) AS average FROM transactions t WHERE t.status = 'POSTED' AND t.type IN ${SPENDING} WINDOW w AS (PARTITION BY t.work_item_id, t.cost_type))
      SELECT o.id, w.name, w.name_en AS "nameEn", o.cost_type AS "costType", p.name AS project, ${toPiasters(sql`o.amount`)} AS amount, round(${toPiasters(sql`o.average`)}) AS average FROM others o JOIN projects p ON p.id = o.project_id JOIN work_items w ON w.id = o.work_item_id
      WHERE o.n >= 5 AND o.amount > o.average * ${limits.unusualTimes} AND ${open}`),
    one<{ today: string }>(db, sql`SELECT ${TODAY}::text AS today`),
  ]);
  const out: Alert[] = [], add = (kind: AlertKind, key: string | number, weight: number, link: Alert['link'], more: Omit<Alert, 'key' | 'kind' | 'weight' | 'link'>) => out.push({ key: `${kind}:${key}`, kind, weight, link, ...more });
  const days = (date: string) => Math.round((Date.parse(today!.today) - Date.parse(date)) / 86_400_000);

  for (const a of accounts) {
    if (a.balance < 0) add('negative', a.id, -a.balance, { to: 'account', id: a.id }, { name: a.name, amount: a.balance });
    if (a.type === 'SUB_CUSTODY' && a.balance > 0 && a.lastDate && days(a.lastDate) > limits.custodyDays) add('custody_old', `${a.id}:${a.lastDate}`, a.balance, { to: 'account', id: a.id }, { name: a.name, amount: a.balance, other: days(a.lastDate) });
  }
  for (const k of contracts) if (k.due < 0) add('overpaid', k.id, -k.due, { to: 'contract', id: k.id }, { name: k.partyName, project: k.projectName, amount: -k.due });
  const names = new Map(projects.map((p) => [p.id, p.name]));
  for (const i of items) {
    const expected = i.expectedMaterials + i.expectedLabour, actual = i.materials + i.labour, link = { to: 'project', id: i.projectId } as const, more = { name: i.name, nameEn: i.nameEn, project: names.get(i.projectId)!, amount: actual, other: expected };
    if (!expected) continue;
    if (actual > expected) add('budget_over', `${i.projectId}:${i.workItemId}`, actual - expected, link, more);
    else if (actual * 100 > expected * limits.budgetPercent) add('budget_near', `${i.projectId}:${i.workItemId}`, actual, link, more);
  }
  for (const p of projects) {
    const link = { to: 'project', id: p.id } as const, spent = p.expected ? (p.cost * 100) / p.expected : 0;
    if (p.contractType === 'PERCENTAGE' && p.cost > 0 && p.clientBalance! <= 0) add('client_exhausted', p.id, -p.clientBalance!, link, { name: p.name, amount: -p.clientBalance! });
    if (p.contractType === 'FIXED' && p.expected && spent - p.progress > limits.progressGap) add('spending_ahead', p.id, Math.round(spent - p.progress), link, { name: p.name, amount: Math.round(spent), other: p.progress });
  }
  for (const t of twins) add('duplicate', `${t.a}:${t.b}`, 0, { to: 'transaction', id: t.b }, { name: t.project, amount: t.amount });
  for (const t of unusual) add('unusual', t.id, 0, { to: 'transaction', id: t.id }, { name: t.name, nameEn: t.nameEn, project: t.project, amount: t.amount, other: t.average, costType: t.costType });
  for (const t of edited) add('edited', t.id, 0, { to: 'transaction', id: t.id }, { name: t.name, amount: t.amount });
  return out;
}

export async function listAlerts(): Promise<AlertList> {
  const limits = await limitsNow(), all = await findAlerts(limits);
  const dismissed = await many<AlertList['dismissed'][number] & { weight: number }>(db, sql`SELECT d.key, d.weight, d.reason, d.at, u.name AS "userName" FROM alert_dismissals d JOIN users u ON u.id = d.user_id ORDER BY d.at DESC`);
  return { items: all.filter((a) => !dismissed.some((d) => d.key === a.key && a.weight <= d.weight)), dismissed: dismissed.slice(0, 50).map(({ weight: _, ...d }) => d), limits };
}
export async function dismiss(actor: Actor, key: string, reason: string): Promise<void> {
  const alert = (await listAlerts()).items.find((a) => a.key === key);
  if (!alert) throw notFound();
  await db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO alert_dismissals (key, weight, reason, user_id) VALUES (${key}, ${alert.weight}, ${reason}, ${actor.id}) ON CONFLICT (key) DO UPDATE SET weight = excluded.weight, reason = excluded.reason, user_id = excluded.user_id, at = now()`);
    await audit(tx, actor.id, 'dismiss', 'alerts', null, [alert.name, alert.project, reason].filter(Boolean).join('، '));
  });
}
export async function saveLimits(actor: Actor, input: z.output<typeof alertLimitsSchema>, version: number): Promise<void> {
  await db.transaction(async (tx) => {
    const before = await limitsNow(tx, sql`FOR UPDATE`);
    if (before.version !== version) throw new AppError(409, 'stale');
    await tx.execute(sql`UPDATE alert_limits SET duplicate_days = ${input.duplicateDays}, custody_days = ${input.custodyDays}, budget_percent = ${input.budgetPercent}, progress_gap = ${input.progressGap}, unusual_times = ${input.unusualTimes}, version = version + 1`);
    await audit(tx, actor.id, 'update', 'alertLimits', null, null, diff({ ...before }, { ...input }));
  });
}
