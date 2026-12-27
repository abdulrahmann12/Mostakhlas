import { DATASET_KEYS, recentSchema, reportSchema, savedReportSchema, version } from '@mostakhlas/shared';
import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../../core/errors.ts';
import { actorOf, idParam, need, parse } from '../../core/http.ts';
import { createReport, deleteReport, rememberView, reportOptions, reportsHome, runReport, savedReport, shareRoles, updateReport } from './reports.service.ts';

export const reportsRoutes = Router();
reportsRoutes.use(need('reports.view')); // and each data set asks for its own permission

reportsRoutes.get('/', async (req, res) => { res.json(await reportsHome(actorOf(req))); });
reportsRoutes.post('/run', async (req, res) => { res.json(await runReport(actorOf(req), parse(reportSchema, req.body))); });
reportsRoutes.post('/recent', async (req, res) => { await rememberView(actorOf(req), parse(recentSchema, req.body).key); res.status(204).end(); });
reportsRoutes.get('/options/:dataset', async (req, res) => {
  const dataset = DATASET_KEYS.find((d) => d === req.params.dataset);
  if (!dataset) throw notFound();
  res.json(await reportOptions(actorOf(req), dataset));
});
reportsRoutes.get('/roles', need('reports.create'), async (_req, res) => { res.json(await shareRoles()); });

reportsRoutes.post('/saved', need('reports.create'), async (req, res) => { res.status(201).json(await createReport(actorOf(req), parse(savedReportSchema, req.body))); });
reportsRoutes.get('/saved/:id', async (req, res) => { res.json(await savedReport(actorOf(req), idParam(req))); });
reportsRoutes.put('/saved/:id', need('reports.create'), async (req, res) => { res.json(await updateReport(actorOf(req), idParam(req), parse(savedReportSchema, req.body), parse(z.object({ version }), req.body).version)); });
reportsRoutes.delete('/saved/:id', need('reports.create'), async (req, res) => { await deleteReport(actorOf(req), idParam(req)); res.status(204).end(); });
