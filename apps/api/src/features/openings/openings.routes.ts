import { openingSchema } from '@mostakhlas/shared';
import { Router } from 'express';
import { actorOf, need, parse } from '../../core/http.ts';
import { listOpenings, setOpening } from './openings.service.ts';

export const openingsRoutes = Router();
openingsRoutes.get('/', need('openings.view'), async (_req, res) => { res.json(await listOpenings()); });
openingsRoutes.put('/', need('openings.edit'), async (req, res) => { await setOpening(actorOf(req), parse(openingSchema, req.body)); res.status(204).end(); });
