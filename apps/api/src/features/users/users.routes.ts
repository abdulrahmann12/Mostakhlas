import { listQuerySchema, userSchema, version } from '@mostakhlas/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf, idParam, need, parse } from '../../core/http.ts';
import { assignableRoles, createUser, listUsers, resetPassword, updateUser } from './users.service.ts';

export const usersRoutes = Router();

usersRoutes.get('/', need('users.view'), async (req, res) => { res.json(await listUsers(parse(listQuerySchema, req.query))); });
usersRoutes.get('/role-options', need('users.view'), async (req, res) => { res.json(await assignableRoles(actorOf(req))); });
usersRoutes.post('/', need('users.create'), async (req, res) => { res.status(201).json(await createUser(actorOf(req), parse(userSchema, req.body))); });
usersRoutes.put('/:id', need('users.edit'), async (req, res) => {
  await updateUser(actorOf(req), idParam(req), parse(userSchema, req.body), parse(z.object({ version }), req.body).version);
  res.status(204).end();
});
usersRoutes.post('/:id/reset-password', need('users.edit'), async (req, res) => { res.json(await resetPassword(actorOf(req), idParam(req))); });
