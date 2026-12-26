import { type Party, type PartyCard, partySchema } from '@mostakhlas/shared';
import { Router } from 'express';
import { db, one, sql } from '../../core/db.ts';
import { invalid, notFound } from '../../core/errors.ts';
import { actorOf, idParam, need } from '../../core/http.ts';
import { resourceRouter } from '../../core/resource.ts';
import { contractRows } from '../contracts/contracts.queries.ts';
import { supplierDues } from '../projects/figures.ts';

export const partiesRoutes = Router();

/** One contractor or supplier: what they did, were paid and are owed on each site. */
partiesRoutes.get('/:id/card', need('parties.view'), async (req, res) => {
  const id = idParam(req), { permissions } = actorOf(req);
  const party = await one<Party>(db, sql`SELECT id, version, archived_at AS "archivedAt", name, type, phone, notes FROM parties WHERE id = ${id}`);
  if (!party) throw notFound();
  res.json({
    party,
    contracts: party.type === 'CONTRACTOR' && permissions.includes('contracts.view') ? await contractRows(sql`k.party_id = ${id}`) : null,
    suppliers: party.type === 'SUPPLIER' && permissions.includes('transactions.view') ? await supplierDues(sql`l.party_id = ${id}`) : null,
  } satisfies PartyCard);
});
partiesRoutes.use(resourceRouter({
  module: 'parties', table: 'parties', schema: partySchema,
  columns: { name: 'name', type: 'type', phone: 'phone', notes: 'notes' }, search: ['name', 'phone'],
  filter: ({ type }) => (type ? sql`type = ${type}` : undefined),
  async check(on, values, before) {
    if (before && before.type !== values.type && (await one(on, sql`SELECT 1 FROM transactions WHERE party_id = ${before.id} UNION ALL SELECT 1 FROM contracts WHERE party_id = ${before.id} UNION ALL SELECT 1 FROM journal_lines WHERE party_id = ${before.id} LIMIT 1`))) throw invalid({ type: 'locked' });
  },
}));
