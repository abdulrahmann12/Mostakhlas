import { type Client, type ClientCard, clientSchema } from '@mostakhlas/shared';
import { Router } from 'express';
import { db, one, sql } from '../../core/db.ts';
import { notFound } from '../../core/errors.ts';
import { idParam, need } from '../../core/http.ts';
import { resourceRouter } from '../../core/resource.ts';
import { projectFigures } from '../projects/figures.ts';

export const clientsRoutes = Router();

/** One client and what they owe or paid on each project. */
clientsRoutes.get('/:id/card', need('clients.view'), need('projects.view'), async (req, res) => {
  const id = idParam(req), client = await one<Client>(db, sql`SELECT id, version, archived_at AS "archivedAt", name, phone, notes FROM clients WHERE id = ${id}`);
  if (!client) throw notFound();
  res.json({ client, projects: await projectFigures(sql`p.client_id = ${id}`) } satisfies ClientCard);
});
clientsRoutes.use(resourceRouter({
  module: 'clients', table: 'clients', schema: clientSchema,
  columns: { name: 'name', phone: 'phone', notes: 'notes' }, search: ['name', 'phone'],
}));
