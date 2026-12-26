import { projectSchema } from '@mostakhlas/shared';
import { type Db, one, sql } from '../../core/db.ts';
import { AppError, invalid } from '../../core/errors.ts';
import { resourceRouter } from '../../core/resource.ts';

const clientName = async (on: Db, id: unknown) => (await one<{ name: string }>(on, sql`SELECT name FROM clients WHERE id = ${id}`))?.name ?? null;

/** An archived project is a closed one: nothing can be recorded on it until it is opened again. */
export const projectsRoutes = resourceRouter({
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
  },
  async guard(on, row) {
    if (await one(on, sql`SELECT id FROM transactions WHERE project_id = ${row.id} AND status = 'DRAFT' LIMIT 1`)) throw new AppError(409, 'drafts_waiting');
  },
  logged: async (on, values) => ({ ...values, clientId: await clientName(on, values.clientId) }),
});
