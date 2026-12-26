import { roleSchema, version } from '@mostakhlas/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf, idParam, need, parse } from '../../core/http.ts';
import { createRole, deleteRole, listRoles, updateRole } from './roles.service.ts';

export const rolesRoutes = Router();

rolesRoutes.get('/', need('roles.view'), async (_req, res) => { res.json(await listRoles()); });
rolesRoutes.post('/', need('roles.create'), async (req, res) => { res.status(201).json(await createRole(actorOf(req), parse(roleSchema, req.body))); });
rolesRoutes.put('/:id', need('roles.edit'), async (req, res) => {
  await updateRole(actorOf(req), idParam(req), parse(roleSchema, req.body), parse(z.object({ version }), req.body).version);
  res.status(204).end();
});
rolesRoutes.delete('/:id', need('roles.delete'), async (req, res) => {
  await deleteRole(actorOf(req), idParam(req));
  res.status(204).end();
});
