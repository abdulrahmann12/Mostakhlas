import { accountSchema, closeSchema, entrySchema, isStatement, journalListSchema, reopenSchema, statementQuerySchema, version } from '@mostakhlas/shared';
import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../../core/errors.ts';
import { actorOf, idParam, need, parse } from '../../core/http.ts';
import { closeQuarter, listPeriods, reopenQuarter } from './closing.service.ts';
import { addAccount, addEntry, cancelEntry, listJournal, listLedgerAccounts, removeAccount, renameAccount } from './journal.service.ts';
import { financialStatement } from './statements.service.ts';

export const accountingRoutes = Router();

accountingRoutes.get('/journal', need('journal.view'), async (req, res) => { res.json(await listJournal(parse(journalListSchema, req.query))); });
accountingRoutes.post('/journal', need('journal.create'), async (req, res) => {
  const { requestKey } = parse(z.object({ requestKey: z.uuid({ error: 'invalid' }) }), req.body);
  res.status(201).json(await addEntry(actorOf(req), parse(entrySchema, req.body), requestKey));
});
accountingRoutes.post('/journal/:id/cancel', need('journal.delete'), async (req, res) => { await cancelEntry(actorOf(req), idParam(req)); res.status(204).end(); });

accountingRoutes.get('/accounts', need('journal.view'), async (_req, res) => { res.json(await listLedgerAccounts()); });
accountingRoutes.post('/accounts', need('journal.create'), async (req, res) => { res.status(201).json(await addAccount(actorOf(req), parse(accountSchema, req.body))); });
accountingRoutes.put('/accounts/:id', need('journal.create'), async (req, res) => { await renameAccount(actorOf(req), idParam(req), parse(accountSchema, req.body), parse(z.object({ version }), req.body).version); res.status(204).end(); });
accountingRoutes.delete('/accounts/:id', need('journal.create'), async (req, res) => { await removeAccount(actorOf(req), idParam(req)); res.status(204).end(); });

accountingRoutes.get('/periods', need('periods.view'), async (_req, res) => { res.json(await listPeriods()); });
accountingRoutes.post('/periods/close', need('periods.approve'), async (req, res) => { await closeQuarter(actorOf(req), parse(closeSchema, req.body)); res.status(204).end(); });
accountingRoutes.post('/periods/reopen', need('periods.edit'), async (req, res) => { await reopenQuarter(actorOf(req), parse(reopenSchema, req.body)); res.status(204).end(); });

accountingRoutes.get('/statements/:key', need('statements.view'), async (req, res) => {
  const key = String(req.params.key), { from = null, to = null } = parse(statementQuerySchema, req.query);
  if (!isStatement(key)) throw notFound();
  res.json(await financialStatement(key, { from, to }));
});
