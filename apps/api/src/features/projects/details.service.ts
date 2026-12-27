import type { BoqVersion, boqSchema, budgetSchema, progressSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { DUPLICATE, type Db, db, many, one, pgError, sql } from '../../core/db.ts';
import { AppError, forbidden, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { closedUntil, inClosed } from '../../core/books.ts';
import { toMoney, toPiasters } from '../../core/money.ts';
import { lockOpenProject, notFuture, projectAccess } from './access.ts';
import { idList } from './figures.ts';

type Project = Awaited<ReturnType<typeof lockOpenProject>>;
/** Every change below runs on an open, locked project, together with its line in the activity log. */
const change = <T>(projectId: number, run: (tx: Db, project: Project, closed: string | null) => Promise<T>) => db.transaction(async (tx) => { const closed = await closedUntil(tx); return run(tx, await lockOpenProject(tx, projectId), closed); });
/** Contract value and progress decide the revenue, so what falls in a closed quarter stays as it is. */
function assertDatesOpen(closed: string | null, before: string | undefined, after?: string) {
  if (inClosed(closed, before)) throw new AppError(409, 'period_closed');
  if (inClosed(closed, after)) throw invalid({ date: 'period_closed' });
}
/** The record as it is now, and only if it is still what the person saw. */
function current<T extends { version: number }>(row: T | null, version: number): T {
  if (!row) throw notFound();
  if (row.version !== version) throw new AppError(409, 'stale');
  return row;
}

/* ---------- contract value ---------- */

const BOQ = sql`SELECT id, version, kind, date::text, ${toPiasters(sql`amount`)} AS amount, note FROM boq_versions`;
export const boqOf = (projectId: number, on: Db = db) => many<BoqVersion>(on, sql`${BOQ} WHERE project_id = ${projectId} ORDER BY kind <> 'ORIGINAL', date, id`);
type BoqInput = z.output<typeof boqSchema>;

export function saveBoq(actor: Actor, projectId: number, input: BoqInput, id: number | null, version = 0): Promise<{ id: number }> {
  return change(projectId, async (tx, project, closed) => {
    if (project.contractType !== 'FIXED') throw invalid({ kind: 'invalid' });
    const all = await boqOf(projectId, tx), old = id === null ? null : current(all.find((b) => b.id === id) ?? null, version), others = all.filter((b) => b.id !== id);
    assertDatesOpen(closed, old?.date, input.date);
    const original = others.some((b) => b.kind === 'ORIGINAL');
    if (input.kind === 'ORIGINAL' && original) throw invalid({ kind: 'boq_exists' });
    if (input.kind !== 'ORIGINAL' && !original) throw invalid({ kind: 'boq_first' });
    if (others.reduce((sum, b) => sum + b.amount, input.amount) < 0) throw invalid({ amount: 'boq_negative' });
    const row = old
      ? await one<{ id: number }>(tx, sql`UPDATE boq_versions SET kind = ${input.kind}, date = ${input.date}, amount = ${toMoney(input.amount)}, note = ${input.note}, version = version + 1 WHERE id = ${id} RETURNING id`)
      : await one<{ id: number }>(tx, sql`INSERT INTO boq_versions (project_id, kind, date, amount, note, created_by) VALUES (${projectId}, ${input.kind}, ${input.date}, ${toMoney(input.amount)}, ${input.note}, ${actor.id}) RETURNING id`);
    await audit(tx, actor.id, old ? 'update' : 'create', 'boq', projectId, project.name, diff(old ? { kind: old.kind, date: old.date, amount: old.amount, note: old.note } : {}, { ...input }));
    return row!;
  });
}
export function removeBoq(actor: Actor, projectId: number, id: number): Promise<void> {
  return change(projectId, async (tx, project, closed) => {
    const all = await boqOf(projectId, tx), old = all.find((b) => b.id === id);
    if (!old) throw notFound();
    assertDatesOpen(closed, old.date);
    if (old.kind === 'ORIGINAL' && all.length > 1) throw new AppError(409, 'boq_first');
    if (all.reduce((sum, b) => sum + (b === old ? 0 : b.amount), 0) < 0) throw new AppError(409, 'boq_negative');
    await tx.execute(sql`DELETE FROM boq_versions WHERE id = ${id}`);
    await audit(tx, actor.id, 'delete', 'boq', projectId, project.name, { amount: [old.amount, null], kind: [old.kind, null] });
  });
}

/* ---------- expected cost ---------- */

type Cost = { materials: number; labour: number };
const itemName = async (on: Db, id: number) => (await one<{ name: string }>(on, sql`SELECT name FROM work_items WHERE id = ${id}`))!.name;
async function logBudget(tx: Db, actor: Actor, project: Project, workItemId: number, before: Cost | null, after: Cost | null, reason: string | null) {
  const money = (c: Cost | null, key: keyof Cost) => (c ? toMoney(c[key]) : sql`NULL`);
  await tx.execute(sql`INSERT INTO budget_history (project_id, work_item_id, before_materials, before_labour, after_materials, after_labour, reason, user_id)
    VALUES (${project.id}, ${workItemId}, ${money(before, 'materials')}, ${money(before, 'labour')}, ${money(after, 'materials')}, ${money(after, 'labour')}, ${reason}, ${actor.id})`);
  const cost = (c: Cost | null) => ({ materials: c?.materials ?? null, labour: c?.labour ?? null });
  await audit(tx, actor.id, before ? (after ? 'update' : 'delete') : 'create', 'budgets', project.id, `${project.name}: ${await itemName(tx, workItemId)}`, diff(cost(before), cost(after)));
}
const budgetLine = (on: Db, projectId: number, id: number) => one<Cost & { version: number; workItemId: number }>(on, sql`SELECT version, work_item_id AS "workItemId", ${toPiasters(sql`materials`)} AS materials, ${toPiasters(sql`labour`)} AS labour FROM budget_lines WHERE id = ${id} AND project_id = ${projectId}`);

export function saveBudget(actor: Actor, projectId: number, input: z.output<typeof budgetSchema>, id: number | null, version = 0): Promise<void> {
  return change(projectId, async (tx, project) => {
    const old = id === null ? null : current(await budgetLine(tx, projectId, id), version);
    if (old && old.workItemId !== input.workItemId) throw invalid({ workItemId: 'locked' });
    if (old && old.materials === input.materials && old.labour === input.labour) return;
    if (old) await tx.execute(sql`UPDATE budget_lines SET materials = ${toMoney(input.materials)}, labour = ${toMoney(input.labour)}, version = version + 1 WHERE id = ${id}`);
    else {
      if (!(await one(tx, sql`SELECT id FROM work_items WHERE id = ${input.workItemId} AND archived_at IS NULL FOR SHARE`))) throw invalid({ workItemId: 'invalid' });
      if (await one(tx, sql`SELECT id FROM budget_lines WHERE project_id = ${projectId} AND work_item_id = ${input.workItemId}`)) throw invalid({ workItemId: 'duplicate' });
      await tx.execute(sql`INSERT INTO budget_lines (project_id, work_item_id, materials, labour) VALUES (${projectId}, ${input.workItemId}, ${toMoney(input.materials)}, ${toMoney(input.labour)})`);
    }
    await logBudget(tx, actor, project, input.workItemId, old, input, input.reason);
  });
}
export function removeBudget(actor: Actor, projectId: number, id: number): Promise<void> {
  return change(projectId, async (tx, project) => {
    const old = await budgetLine(tx, projectId, id);
    if (!old) throw notFound();
    await tx.execute(sql`DELETE FROM budget_lines WHERE id = ${id}`);
    await logBudget(tx, actor, project, old.workItemId, old, null, null);
  });
}

/* ---------- progress ---------- */

const progressRow = (on: Db, projectId: number, id: number) => one<{ version: number; date: string; percent: number; createdBy: number }>(on, sql`SELECT version, date::text, percent::float8, created_by AS "createdBy" FROM progress_entries WHERE id = ${id} AND project_id = ${projectId}`);
/** The office may correct any entry, an engineer only their own. */
async function assertMayRecord(on: Db, actor: Actor, projectId: number, createdBy: number | null) {
  const access = await projectAccess(actor, projectId, on);
  if (access === 'office' && actor.permissions.includes('projects.edit')) return;
  const assigned = await one(on, sql`SELECT 1 FROM project_engineers WHERE project_id = ${projectId} AND user_id = ${actor.id}`);
  if (!assigned || !actor.permissions.includes('ownProjects.create') || (createdBy !== null && createdBy !== actor.id)) throw forbidden();
}
export function saveProgress(actor: Actor, projectId: number, input: z.output<typeof progressSchema>, id: number | null, version = 0): Promise<void> {
  return change(projectId, async (tx, project, closed) => {
    const row = id === null ? null : await progressRow(tx, projectId, id);
    await assertMayRecord(tx, actor, projectId, row?.createdBy ?? null);
    const old = id === null ? null : current(row, version);
    assertDatesOpen(closed, old?.date, input.date);
    await notFuture(tx, input.date);
    try {
      await tx.transaction((inner) => inner.execute(old
        ? sql`UPDATE progress_entries SET date = ${input.date}, percent = ${input.percent}, version = version + 1 WHERE id = ${id}`
        : sql`INSERT INTO progress_entries (project_id, date, percent, created_by) VALUES (${projectId}, ${input.date}, ${input.percent}, ${actor.id})`));
    } catch (error) { if (pgError(error)?.code === DUPLICATE) throw invalid({ date: 'date_used' }); throw error; }
    await audit(tx, actor.id, old ? 'update' : 'create', 'progress', projectId, project.name, diff(old ? { date: old.date, percent: old.percent } : {}, { ...input }));
  });
}
export function removeProgress(actor: Actor, projectId: number, id: number): Promise<void> {
  return change(projectId, async (tx, project, closed) => {
    const old = await progressRow(tx, projectId, id);
    await assertMayRecord(tx, actor, projectId, old?.createdBy ?? null);
    if (!old) throw notFound();
    assertDatesOpen(closed, old.date);
    await tx.execute(sql`DELETE FROM progress_entries WHERE id = ${id}`);
    await audit(tx, actor.id, 'delete', 'progress', projectId, project.name, { date: [old.date, null], percent: [old.percent, null] });
  });
}

/* ---------- team ---------- */

/** People whose role works with assigned projects only. Others see every project already, or none. */
export const possibleEngineers = (on: Db = db) => many<{ id: number; name: string }>(on, sql`SELECT u.id, u.name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.is_active AND NOT r.is_admin AND 'ownProjects.view' = ANY(r.permissions) ORDER BY u.name`);
export const engineersOf = (projectId: number, on: Db = db) => many<{ id: number; name: string }>(on, sql`SELECT u.id, u.name FROM project_engineers e JOIN users u ON u.id = e.user_id WHERE e.project_id = ${projectId} ORDER BY u.name`);
export function setEngineers(actor: Actor, projectId: number, userIds: number[]): Promise<void> {
  return change(projectId, async (tx, project) => {
    const before = await engineersOf(projectId, tx), known = new Set([...before, ...(await possibleEngineers(tx))].map((u) => u.id));
    if (userIds.some((id) => !known.has(id))) throw invalid({ userIds: 'invalid' });
    await tx.execute(sql`DELETE FROM project_engineers WHERE project_id = ${projectId}`);
    await tx.execute(sql`INSERT INTO project_engineers (project_id, user_id) SELECT ${projectId}, unnest(${idList([...new Set(userIds)])})`);
    const names = (list: { name: string }[]) => list.map((u) => u.name).join('، ');
    const changes = diff({ engineers: names(before) }, { engineers: names(await engineersOf(projectId, tx)) });
    if (Object.keys(changes).length) await audit(tx, actor.id, 'update', 'projects', projectId, project.name, changes);
  });
}
