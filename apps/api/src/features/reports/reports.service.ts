import { DATASETS, DATASET_KEYS, type DatasetKey, type EntityCell, type OptionSource, type Permission, READY_REPORTS, type ReportDefinition, type ReportNote, type ReportOptions, type ReportResult, type ReportsHome, type SavedReport, type SavedReportDetail, type ShareRole, buildReport, fieldsOf, isReady, mayRead, reportSchema, resolvePeriod, type savedReportSchema } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { DUPLICATE, type Db, db, many, one, pgError, sql } from '../../core/db.ts';
import { AppError, forbidden, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { TODAY } from '../../core/money.ts';
import { effectivePermissions } from '../auth/sessions.ts';
import { SOURCES } from './sources.ts';

/** A longer table is refused with an explanation. It is never cut short. */
const MOST_RESULTS = 20_000;

export function assertMayRead(actor: Actor, dataset: DatasetKey): void {
  if (!mayRead(dataset, actor.permissions)) throw forbidden();
}
export async function runReport(actor: Actor, def: ReportDefinition): Promise<ReportResult> {
  assertMayRead(actor, def.dataset);
  const { today } = (await one<{ today: string }>(db, sql`SELECT ${TODAY}::text AS today`))!, period = resolvePeriod(def.period, today), asOf = DATASETS[def.dataset].time === 'asOf';
  // A position is never in the future, unless someone asks for that date.
  const range = asOf ? { from: null, to: def.period.preset !== 'custom' && period.to !== null && period.to > today ? today : period.to } : period;
  const source = await SOURCES[def.dataset](range), table = buildReport(def, source);
  if (table.rows.length > MOST_RESULTS) throw new AppError(422, 'too_many_rows');
  const notes: ReportNote[] = [];
  if (table.gaps) notes.push('gaps');
  if (def.dataset === 'projects' && source.some((r) => r.opening)) notes.push('opening');
  if (range.to !== null && range.to < today && table.columns.some((c) => ['expected', 'expectedMaterials', 'expectedLabour', 'left', 'spentShare'].includes(c.field))) notes.push('budget');
  return { ...table, ...range, notes };
}

const LISTS: Record<OptionSource, SQL> = {
  projects: sql`SELECT id, name FROM projects ORDER BY name`, clients: sql`SELECT id, name FROM clients ORDER BY name`, workItems: sql`SELECT id, name, name_en AS "nameEn" FROM work_items ORDER BY name`, categories: sql`SELECT id, name, name_en AS "nameEn" FROM admin_categories ORDER BY name`,
  parties: sql`SELECT id, name FROM parties ORDER BY name`, contractors: sql`SELECT id, name FROM parties WHERE type = 'CONTRACTOR' ORDER BY name`, suppliers: sql`SELECT id, name FROM parties WHERE type = 'SUPPLIER' ORDER BY name`, accounts: sql`SELECT id, name FROM cash_accounts ORDER BY name`,
};
/** Everything a data set can be filtered by, archived records included: old entries still use them. */
export async function reportOptions(actor: Actor, dataset: DatasetKey): Promise<ReportOptions> {
  assertMayRead(actor, dataset);
  const sources = [...new Set(Object.values(fieldsOf(dataset)).flatMap((f) => f.source ?? []))];
  return Object.fromEntries(await Promise.all(sources.map(async (s) => [s, await many<EntityCell>(db, LISTS[s])])));
}

/* Saved reports */

type SavedInput = z.output<typeof savedReportSchema>;
const SAVED = (actor: Actor) => sql`SELECT r.id, r.version, r.name, r.note, r.definition, u.name AS "ownerName", r.owner_id = ${actor.id} AS mine, CASE WHEN r.owner_id = ${actor.id} THEN ARRAY(SELECT s.role_id FROM report_shares s WHERE s.report_id = r.id ORDER BY 1) END AS "roleIds" FROM reports r JOIN users u ON u.id = r.owner_id`;
/** Their own, and those shared with their role. */
const visible = (actor: Actor) => sql`(r.owner_id = ${actor.id} OR EXISTS (SELECT 1 FROM report_shares s JOIN users me ON me.role_id = s.role_id WHERE s.report_id = r.id AND me.id = ${actor.id}))`;
const summary = ({ definition, ...r }: SavedReportDetail): SavedReport => ({ ...r, dataset: definition.dataset, period: definition.period.preset });
/** Someone who may not read the data does not see the report either. */
const readable = (actor: Actor) => (r: SavedReportDetail) => Object.hasOwn(DATASETS, r.definition.dataset) && mayRead(r.definition.dataset, actor.permissions);

export async function reportsHome(actor: Actor): Promise<ReportsHome> {
  const [saved, views] = await Promise.all([
    many<SavedReportDetail>(db, sql`${SAVED(actor)} WHERE ${visible(actor)} ORDER BY r.updated_at DESC, r.id DESC`),
    many<{ key: string; reportId: number | null; at: string }>(db, sql`SELECT key, report_id AS "reportId", at FROM report_views WHERE user_id = ${actor.id} ORDER BY at DESC LIMIT 30`),
  ]);
  const reports = saved.filter(readable(actor)).map(summary);
  const recent = views.flatMap(({ key, reportId, at }): ReportsHome['recent'] => {
    if (reportId !== null) { const r = reports.find((x) => x.id === reportId); return r ? [{ key, name: r.name, dataset: r.dataset, at }] : []; }
    const ready = key.slice('ready:'.length);
    return isReady(ready) && mayRead(READY_REPORTS[ready].dataset, actor.permissions) ? [{ key, name: null, dataset: READY_REPORTS[ready].dataset, at }] : [];
  });
  return { saved: reports, recent: recent.slice(0, 6) };
}
export async function savedReport(actor: Actor, id: number): Promise<SavedReportDetail> {
  const report = await one<SavedReportDetail>(db, sql`${SAVED(actor)} WHERE r.id = ${id} AND ${visible(actor)}`);
  if (!report || !readable(actor)(report)) throw notFound();
  // A column may have been renamed or removed since it was saved.
  const definition = reportSchema.safeParse(report.definition);
  if (!definition.success) throw new AppError(409, 'report_outdated');
  return { ...summary(report), definition: definition.data };
}
export async function rememberView(actor: Actor, key: string): Promise<void> {
  const [kind, name] = key.split(':') as ['ready' | 'saved', string];
  if (kind === 'ready' ? !isReady(name) : !(await savedReport(actor, Number(name)))) throw notFound();
  await db.execute(sql`INSERT INTO report_views (user_id, key, report_id) VALUES (${actor.id}, ${key}, ${kind === 'saved' ? Number(name) : null}) ON CONFLICT (user_id, key) DO UPDATE SET at = now()`);
}

async function share(on: Db, reportId: number, roleIds: number[]): Promise<void> {
  const ids = sql`${`{${roleIds.join(',')}}`}::int[]`;
  await on.execute(sql`DELETE FROM report_shares WHERE report_id = ${reportId}`);
  await on.execute(sql`INSERT INTO report_shares (report_id, role_id) SELECT ${reportId}, id FROM roles WHERE id = ANY(${ids})`);
}
async function unique<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (error) { if (pgError(error)?.code === DUPLICATE) throw invalid({ name: 'duplicate' }); throw error; }
}
export function createReport(actor: Actor, input: SavedInput): Promise<{ id: number }> {
  assertMayRead(actor, input.definition.dataset);
  return unique(() => db.transaction(async (tx) => {
    const row = await one<{ id: number }>(tx, sql`INSERT INTO reports (owner_id, name, note, definition) VALUES (${actor.id}, ${input.name}, ${input.note}, ${JSON.stringify(input.definition)}::jsonb) RETURNING id`);
    await share(tx, row!.id, input.roleIds);
    await audit(tx, actor.id, 'create', 'reports', row!.id, input.name);
    return row!;
  }));
}
/** Only the owner changes a report. Anyone else can save a copy. */
async function lockOwn(on: Db, actor: Actor, id: number): Promise<{ name: string; note: string | null; version: number }> {
  const report = await one<{ name: string; note: string | null; version: number }>(on, sql`SELECT name, note, version FROM reports WHERE id = ${id} AND owner_id = ${actor.id} FOR UPDATE`);
  if (!report) throw notFound();
  return report;
}
export async function updateReport(actor: Actor, id: number, input: SavedInput, version: number): Promise<{ id: number }> {
  assertMayRead(actor, input.definition.dataset);
  return unique(() => db.transaction(async (tx) => {
    const before = await lockOwn(tx, actor, id);
    if (before.version !== version) throw new AppError(409, 'stale');
    await tx.execute(sql`UPDATE reports SET name = ${input.name}, note = ${input.note}, definition = ${JSON.stringify(input.definition)}::jsonb, version = version + 1, updated_at = now() WHERE id = ${id}`);
    await share(tx, id, input.roleIds);
    await audit(tx, actor.id, 'update', 'reports', id, input.name, diff(before, { name: input.name, note: input.note }));
    return { id };
  }));
}
export async function deleteReport(actor: Actor, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const { name } = await lockOwn(tx, actor, id);
    await tx.execute(sql`DELETE FROM reports WHERE id = ${id}`);
    await audit(tx, actor.id, 'delete', 'reports', id, name);
  });
}
/** The roles a report can be shared with, and what each one is able to open. */
export async function shareRoles(): Promise<ShareRole[]> {
  const roles = await many<{ id: number; nameAr: string; nameEn: string; isAdmin: boolean; permissions: string[] }>(db, sql`SELECT id, name_ar AS "nameAr", name_en AS "nameEn", is_admin AS "isAdmin", permissions FROM roles ORDER BY key IS NULL, id`);
  return roles.map(({ isAdmin, permissions, ...role }) => { const all: Permission[] = effectivePermissions(isAdmin, permissions); return { ...role, datasets: all.includes('reports.view') ? DATASET_KEYS.filter((d) => mayRead(d, all)) : [] }; });
}
