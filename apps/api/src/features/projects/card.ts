import type { BudgetChange, OwnProject, ProgressEntry, ProjectCard, ProjectFigures } from '@mostakhlas/shared';
import { db, many, sql } from '../../core/db.ts';
import type { Actor } from '../../core/http.ts';
import { toPiasters } from '../../core/money.ts';
import { contractRows } from '../contracts/contracts.queries.ts';
import { projectAccess } from './access.ts';
import { boqOf, engineersOf } from './details.service.ts';
import { costItems, projectFigures, supplierDues } from './figures.ts';

/** Named one by one: a new figure stays hidden from engineers until someone adds it here. */
const own = ({ id, code, name, clientName, location, closed, progress, cost, expected }: ProjectFigures): OwnProject => ({ id, code, name, clientName, location, closed, progress, cost, expected });

export async function ownProjects(actor: Actor): Promise<OwnProject[]> {
  return (await projectFigures(sql`p.archived_at IS NULL AND EXISTS (SELECT 1 FROM project_engineers e WHERE e.project_id = p.id AND e.user_id = ${actor.id})`)).map(own);
}
export async function projectCard(actor: Actor, id: number): Promise<ProjectCard> {
  const access = await projectAccess(actor, id), this_ = sql`p.id = ${id}`, may = (p: Actor['permissions'][number]) => actor.permissions.includes(p);
  const [figures, items, progress] = await Promise.all([
    projectFigures(this_), costItems(this_),
    many<Omit<ProgressEntry, 'canEdit'> & { createdBy: number }>(db, sql`SELECT r.id, r.version, r.date::text, r.percent::float8, r.created_by AS "createdBy", u.name AS "byName" FROM progress_entries r JOIN users u ON u.id = r.created_by WHERE r.project_id = ${id} ORDER BY r.date DESC`),
  ]);
  const project = figures[0]!, engineers = await engineersOf(id), edit = !project.closed && access === 'office' && may('projects.edit');
  const record = !project.closed && may('ownProjects.create') && engineers.some((e) => e.id === actor.id);
  return {
    ...own(project), items: items.map(({ projectId: _, ...item }) => item),
    progressEntries: progress.map(({ createdBy, ...entry }) => ({ ...entry, canEdit: edit || (record && createdBy === actor.id) })),
    can: { edit, progress: edit || record },
    office: access === 'office' ? { figures: project, boq: await boqOf(id), contracts: may('contracts.view') ? await contractRows(sql`k.project_id = ${id}`) : null, suppliers: await supplierDues(sql`l.project_id = ${id}`), engineers } : null,
  };
}
export async function budgetHistory(projectId: number): Promise<BudgetChange[]> {
  type Raw = Omit<BudgetChange, 'before' | 'after'> & Record<'bm' | 'bl' | 'am' | 'al', number | null>;
  const rows = await many<Raw>(db, sql`SELECT h.id, h.at, u.name AS "userName", w.name AS "workItemName", w.name_en AS "workItemNameEn", h.reason,
    ${toPiasters(sql`h.before_materials`)} AS bm, ${toPiasters(sql`h.before_labour`)} AS bl, ${toPiasters(sql`h.after_materials`)} AS am, ${toPiasters(sql`h.after_labour`)} AS al
    FROM budget_history h JOIN users u ON u.id = h.user_id JOIN work_items w ON w.id = h.work_item_id WHERE h.project_id = ${projectId} ORDER BY h.id DESC LIMIT 200`);
  return rows.map(({ bm, bl, am, al, ...row }) => ({ ...row, before: bm === null ? null : { materials: bm, labour: bl! }, after: am === null ? null : { materials: am, labour: al! } }));
}
