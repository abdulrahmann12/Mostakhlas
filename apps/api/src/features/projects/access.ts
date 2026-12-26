import { type Db, db, one, sql } from '../../core/db.ts';
import { AppError, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { TODAY } from '../../core/money.ts';

/** "office" sees everything, "own" is an engineer on an assigned project. Anyone else is told there is no such project. */
export async function projectAccess(actor: Actor, id: number, on: Db = db): Promise<'office' | 'own'> {
  const office = actor.permissions.includes('projects.view');
  const found = await one(on, sql`SELECT id FROM projects WHERE id = ${id} AND (${office} OR (${actor.permissions.includes('ownProjects.view')} AND EXISTS (SELECT 1 FROM project_engineers e WHERE e.project_id = projects.id AND e.user_id = ${actor.id})))`);
  if (!found) throw notFound();
  return office ? 'office' : 'own';
}
/** Locks a project that is about to change, so totals can be checked and it cannot be closed meanwhile. */
export async function lockOpenProject(on: Db, id: number): Promise<{ id: number; name: string; contractType: 'FIXED' | 'PERCENTAGE' }> {
  const project = await one<{ id: number; name: string; contractType: 'FIXED' | 'PERCENTAGE'; closed: boolean }>(on, sql`SELECT id, name, contract_type AS "contractType", archived_at IS NOT NULL AS closed FROM projects WHERE id = ${id} FOR UPDATE`);
  if (!project) throw notFound();
  if (project.closed) throw new AppError(409, 'project_closed');
  return project;
}
/** Progress and statements record what has happened, so they cannot be in the future. */
export async function notFuture(on: Db, date: string): Promise<void> {
  if ((await one<{ future: boolean }>(on, sql`SELECT ${date}::date > ${TODAY} AS future`))!.future) throw invalid({ date: 'date_future' });
}
