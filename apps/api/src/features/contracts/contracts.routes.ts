import { type ContractPage, contractListSchema, contractSchema, id as idSchema, statementInputSchema, version } from '@mostakhlas/shared';
import { type Request, Router } from 'express';
import { z } from 'zod';
import { db, one, sql } from '../../core/db.ts';
import { notFound } from '../../core/errors.ts';
import { actorOf, idParam, need, needAny, parse } from '../../core/http.ts';
import { CONTRACTS, contractRows } from './contracts.queries.ts';
import { contractDetail, contractOptions, removeContract, removeStatement, saveContract, saveStatement } from './contracts.service.ts';

export const contractsRoutes = Router();
const edit = need('contracts.edit');
const versionOf = (req: Request) => parse(z.object({ version }), req.body).version;
const statementId = (req: Request) => { const r = idSchema.max(2_147_483_647).safeParse(Number(req.params.statementId)); if (!r.success) throw notFound(); return r.data; };

contractsRoutes.get('/', need('contracts.view'), async (req, res) => {
  const { q, projectId, partyId, page, pageSize } = parse(contractListSchema, req.query);
  const where = sql`position(plain_text(${q}) in plain_text(concat_ws(' ', y.name, p.name, w.name, w.name_en))) > 0 AND (${projectId ?? null}::int IS NULL OR k.project_id = ${projectId ?? null}) AND (${partyId ?? null}::int IS NULL OR k.party_id = ${partyId ?? null})`;
  const [items, count] = await Promise.all([contractRows(where, db, sql`, k.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`), one<{ total: number }>(db, sql`SELECT count(*)::int AS total ${CONTRACTS} WHERE ${where}`)]);
  res.json({ items, total: count!.total } satisfies ContractPage);
});
contractsRoutes.get('/options', needAny('contracts.create', 'contracts.edit'), async (_req, res) => { res.json(await contractOptions()); });
contractsRoutes.post('/', need('contracts.create'), async (req, res) => { res.status(201).json(await saveContract(actorOf(req), parse(contractSchema, req.body), null)); });
contractsRoutes.get('/:id', need('contracts.view'), async (req, res) => { res.json(await contractDetail(actorOf(req), idParam(req))); });
contractsRoutes.put('/:id', edit, async (req, res) => { res.json(await saveContract(actorOf(req), parse(contractSchema, req.body), idParam(req), versionOf(req))); });
contractsRoutes.delete('/:id', need('contracts.delete'), async (req, res) => { await removeContract(actorOf(req), idParam(req)); res.status(204).end(); });
contractsRoutes.post('/:id/statements', edit, async (req, res) => { res.status(201).json(await saveStatement(actorOf(req), idParam(req), parse(statementInputSchema, req.body), null)); });
contractsRoutes.put('/:id/statements/:statementId', edit, async (req, res) => { res.json(await saveStatement(actorOf(req), idParam(req), parse(statementInputSchema, req.body), statementId(req), versionOf(req))); });
contractsRoutes.delete('/:id/statements/:statementId', edit, async (req, res) => { await removeStatement(actorOf(req), idParam(req), statementId(req)); res.status(204).end(); });
