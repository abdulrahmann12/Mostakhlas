import { alertLimitsSchema, dismissSchema, version } from '@mostakhlas/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf, need, parse } from '../../core/http.ts';
import { dismiss, listAlerts, saveLimits } from './alerts.service.ts';

export const alertsRoutes = Router();

alertsRoutes.get('/', need('alerts.view'), async (_req, res) => { res.json(await listAlerts()); });
alertsRoutes.post('/dismiss', need('alerts.edit'), async (req, res) => { const { key, reason } = parse(dismissSchema, req.body); await dismiss(actorOf(req), key, reason); res.status(204).end(); });
alertsRoutes.put('/limits', need('alerts.edit'), async (req, res) => { await saveLimits(actorOf(req), parse(alertLimitsSchema, req.body), parse(z.object({ version }), req.body).version); res.status(204).end(); });
