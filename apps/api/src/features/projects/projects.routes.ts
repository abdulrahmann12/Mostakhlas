import { type ProjectOptions, boqSchema, budgetSchema, engineersSchema, id as idSchema, progressSchema, projectSchema, version } from '@mostakhlas/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { AppError, invalid, notFound } from '../../core/errors.ts';
import { actorOf, idParam, need, needAny, parse } from '../../core/http.ts';
import { resourceRouter } from '../../core/resource.ts';
import { budgetHistory, ownProjects, projectCard } from './card.ts';
import { possibleEngineers, removeBoq, removeBudget, removeProgress, saveBoq, saveBudget, saveProgress, setEngineers } from './details.service.ts';

export const projectsRoutes = Router();
const see = needAny('projects.view', 'ownProjects.view'), edit = need('projects.edit'), record = needAny('projects.edit', 'ownProjects.create');
/** The id of the BOQ version, budget line or progress entry inside the project. */
const partId = (req: Request) => { const r = idSchema.max(2_147_483_647).safeParse(Number(req.params.partId)); if (!r.success) throw notFound(); return r.data; };
const versionOf = (req: Request) => parse(z.object({ version }), req.body).version;

projectsRoutes.get('/mine', need('ownProjects.view'), async (req, res) => { res.json(await ownProjects(actorOf(req))); });
projectsRoutes.get('/options', edit, async (_req, res) => {
  const [workItems, engineers] = await Promise.all([many<ProjectOptions['workItems'][number]>(db, sql`SELECT id, name, name_en AS "nameEn" FROM work_items WHERE archived_at IS NULL ORDER BY name`), possibleEngineers()]);
  res.json({ workItems, engineers } satisfies ProjectOptions);
});
projectsRoutes.get('/:id/card', see, async (req, res) => { res.json(await projectCard(actorOf(req), idParam(req))); });
projectsRoutes.get('/:id/budget-history', need('projects.view'), async (req, res) => { res.json(await budgetHistory(idParam(req))); });
projectsRoutes.put('/:id/engineers', edit, async (req, res) => { await setEngineers(actorOf(req), idParam(req), parse(engineersSchema, req.body).userIds); res.status(204).end(); });

/** Add, edit and delete for the lists inside a project. */
function part<S extends z.ZodType>(path: string, allowed: typeof edit, schema: S, save: (actor: ReturnType<typeof actorOf>, projectId: number, input: z.output<S>, id: number | null, version?: number) => Promise<unknown>, remove: (actor: ReturnType<typeof actorOf>, projectId: number, id: number) => Promise<void>) {
  projectsRoutes.post(`/:id/${path}`, allowed, async (req, res) => { await save(actorOf(req), idParam(req), parse(schema, req.body), null); res.status(204).end(); });
  projectsRoutes.put(`/:id/${path}/:partId`, allowed, async (req, res) => { await save(actorOf(req), idParam(req), parse(schema, req.body), partId(req), versionOf(req)); res.status(204).end(); });
  projectsRoutes.delete(`/:id/${path}/:partId`, allowed, async (req, res) => { await remove(actorOf(req), idParam(req), partId(req)); res.status(204).end(); });
}
part('boq', edit, boqSchema, saveBoq, removeBoq);
part('budget', edit, budgetSchema, saveBudget, removeBudget);
part('progress', record, progressSchema, saveProgress, removeProgress);

const clientName = async (on: Db, id: unknown) => (await one<{ name: string }>(on, sql`SELECT name FROM clients WHERE id = ${id}`))?.name ?? null;

/** An archived project is a closed one: nothing can be recorded on it until it is opened again. */
projectsRoutes.use(resourceRouter({
  module: 'projects', table: 'projects', schema: projectSchema,
  columns: {
    name: 'name', clientId: 'client_id', location: 'location', contractType: 'contract_type',
    supervisionFee: { column: 'supervision_fee', as: 'money' }, supervisionRate: { column: 'supervision_rate', as: 'number' }, vatEnabled: 'vat_enabled',
  },
  extra: sql`code, (SELECT c.name FROM clients c WHERE c.id = client_id) AS "clientName"`,
  search: ['name', 'code', 'location'],
  async check(on, values, before) {
    if (values.clientId !== before?.clientId && !(await one(on, sql`SELECT id FROM clients WHERE id = ${values.clientId} AND archived_at IS NULL FOR SHARE`))) throw invalid({ clientId: 'invalid' });
    // These decide how old entries were posted, so they cannot change under them.
    const changed = (['contractType', 'supervisionRate', 'vatEnabled'] as const).find((key) => before && before[key] !== values[key]);
    if (changed && (await one(on, sql`SELECT id FROM transactions WHERE project_id = ${before!.id} AND status IN ('POSTED', 'CANCELLED') LIMIT 1`))) throw invalid({ [changed]: 'locked' });
    // The fee has no date, so changing it would change revenue that is already in the accounts. An amendment does the same with a date.
    if (before && before.supervisionFee !== values.supervisionFee && (await one(on, sql`SELECT 1 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id WHERE l.project_id = ${before.id} AND e.kind = 'REVENUE' LIMIT 1`))) throw invalid({ supervisionFee: 'fee_locked' });
    if (changed === 'contractType' && (await one(on, sql`SELECT id FROM boq_versions WHERE project_id = ${before!.id} LIMIT 1`))) throw invalid({ contractType: 'locked' });
  },
  async guard(on, row) {
    if (await one(on, sql`SELECT id FROM transactions WHERE project_id = ${row.id} AND status = 'DRAFT' LIMIT 1`)) throw new AppError(409, 'drafts_waiting');
  },
  logged: async (on, values) => ({ ...values, clientId: await clientName(on, values.clientId) }),
}));
