import { clientSchema } from '@mostakhlas/shared';
import { resourceRouter } from '../../core/resource.ts';

export const clientsRoutes = resourceRouter({
  module: 'clients', table: 'clients', schema: clientSchema,
  columns: { name: 'name', phone: 'phone', notes: 'notes' }, search: ['name', 'phone'],
});
