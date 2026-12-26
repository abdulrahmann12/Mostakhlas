import { approveSchema, transactionListSchema, transactionSchema, version } from '@mostakhlas/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import { db } from '../../core/db.ts';
import { AppError } from '../../core/errors.ts';
import { type Actor, actorOf, idParam, need, needAny, parse } from '../../core/http.ts';
import { photosRoutes } from './photos.ts';
import { custodyOf, formOptions, listTransactions, myCustody } from './transactions.queries.ts';
import { approve, cancel, closeDraft, createTransaction, isOffice, preview, transactionDetail, updateTransaction } from './transactions.service.ts';

const see = needAny('transactions.view', 'ownCustody.view'), record = needAny('transactions.create', 'ownCustody.create'), change = needAny('transactions.edit', 'ownCustody.create');
async function ownAccount(actor: Actor) {
  const own = await custodyOf(db, actor.id);
  if (!own) throw new AppError(409, 'no_custody');
  return own;
}
/** A custody holder does not say where the money came from: it is always their own custody. */
async function readTransaction(req: Request, action: 'create' | 'edit') {
  const actor = actorOf(req), fromId = isOffice(actor, action) ? {} : { fromId: (await ownAccount(actor)).id };
  return parse(transactionSchema, { ...req.body, ...fromId });
}
export const transactionsRoutes = Router();

transactionsRoutes.get('/', need('transactions.view'), async (req, res) => { res.json(await listTransactions(parse(transactionListSchema, req.query))); });
transactionsRoutes.get('/options', needAny('transactions.create', 'transactions.edit', 'ownCustody.create'), async (req, res) => {
  const actor = actorOf(req), office = isOffice(actor, 'create') || isOffice(actor, 'edit');
  res.json(await formOptions(office ? null : await ownAccount(actor)));
});
transactionsRoutes.get('/my-custody', need('ownCustody.view'), async (req, res) => { res.json(await myCustody(actorOf(req).id)); });
transactionsRoutes.get('/my-custody/entries', need('ownCustody.view'), async (req, res) => { res.json(await listTransactions(parse(transactionListSchema, req.query), (await ownAccount(actorOf(req))).id)); });
transactionsRoutes.post('/preview', record, async (req, res) => {
  const { editing } = parse(z.object({ editing: z.number().int().positive().nullish() }), req.body);
  res.json(await preview(actorOf(req), await readTransaction(req, editing ? 'edit' : 'create'), editing ?? null));
});
transactionsRoutes.post('/approve', need('transactions.approve'), async (req, res) => { await approve(actorOf(req), parse(approveSchema, req.body).items); res.status(204).end(); });
transactionsRoutes.post('/', record, async (req, res) => {
  const { requestKey } = parse(z.object({ requestKey: z.uuid({ error: 'invalid' }) }), req.body);
  res.status(201).json(await createTransaction(actorOf(req), await readTransaction(req, 'create'), requestKey));
});
transactionsRoutes.get('/:id', see, async (req, res) => { res.json(await transactionDetail(actorOf(req), idParam(req))); });
transactionsRoutes.put('/:id', change, async (req, res) => { res.json(await updateTransaction(actorOf(req), idParam(req), await readTransaction(req, 'edit'), parse(z.object({ version }), req.body).version)); });
transactionsRoutes.post('/:id/reject', need('transactions.approve'), async (req, res) => { await closeDraft(actorOf(req), idParam(req), 'reject'); res.status(204).end(); });
transactionsRoutes.post('/:id/withdraw', need('ownCustody.create'), async (req, res) => { await closeDraft(actorOf(req), idParam(req), 'withdraw'); res.status(204).end(); });
transactionsRoutes.post('/:id/cancel', need('transactions.delete'), async (req, res) => { await cancel(actorOf(req), idParam(req)); res.status(204).end(); });
transactionsRoutes.use(photosRoutes);
