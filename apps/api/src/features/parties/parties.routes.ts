import { partySchema } from '@mostakhlas/shared';
import { sql } from '../../core/db.ts';
import { resourceRouter } from '../../core/resource.ts';

export const partiesRoutes = resourceRouter({
  module: 'parties', table: 'parties', schema: partySchema,
  columns: { name: 'name', type: 'type', phone: 'phone', notes: 'notes' }, search: ['name', 'phone'],
  filter: ({ type }) => (type ? sql`type = ${type}` : undefined),
});
