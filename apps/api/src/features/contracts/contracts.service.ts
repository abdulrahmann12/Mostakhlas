import { type ContractDetail, type ContractLine, type ContractOptions, type DatedStatement, type contractSchema, linesAt, type statementInputSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { audit, diff } from '../../core/audit.ts';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { AppError, invalid, notFound } from '../../core/errors.ts';
import type { Actor } from '../../core/http.ts';
import { toMoney } from '../../core/money.ts';
import { lockOpenProject, notFuture } from '../projects/access.ts';
import { transactionsByIds } from '../transactions/transactions.queries.ts';
import { PAYMENTS, contractRows, linesOf, statementsOf } from './contracts.queries.ts';

type ContractInput = z.output<typeof contractSchema>;
type StatementInput = z.output<typeof statementInputSchema>;

/** Locks the project first and the contract second, the same order as a payment, so the two never wait for each other. */
async function lockContract(on: Db, id: number, version?: number) {
  const found = await one<{ projectId: number }>(on, sql`SELECT project_id AS "projectId" FROM contracts WHERE id = ${id}`);
  if (!found) throw notFound();
  await lockOpenProject(on, found.projectId);
  const row = await one<{ version: number }>(on, sql`SELECT version FROM contracts WHERE id = ${id} FOR UPDATE`);
  if (!row) throw notFound();
  if (version !== undefined && row.version !== version) throw new AppError(409, 'stale');
  return (await contractRows(sql`k.id = ${id}`, on))[0]!;
}
/** Drafts and cancelled payments count too: they still show this contractor and work item. */
const hasPayments = async (on: Db, id: number) => !!(await one(on, sql`SELECT t.id FROM transactions t JOIN contracts k ON k.id = ${id} WHERE ${PAYMENTS} AND t.status IN ('DRAFT', 'POSTED', 'CANCELLED') LIMIT 1`));
const label = (c: { partyName: string; projectName: string }) => `${c.partyName}، ${c.projectName}`;
const written = (lines: Omit<ContractLine, 'id'>[]) => lines.map((l) => `${l.description}: ${l.qty} ${l.unit ?? ''} × ${l.rate / 100}`).join(' | ');

export async function saveContract(actor: Actor, input: ContractInput, id: number | null, version?: number): Promise<{ id: number }> {
  return db.transaction(async (tx) => {
    const old = id === null ? null : await lockContract(tx, id, version);
    if (!old) await lockOpenProject(tx, input.projectId).catch((e: unknown) => { throw e instanceof AppError ? invalid({ projectId: e.code === 'project_closed' ? 'project_closed' : 'invalid' }) : e; });
    const before = id === null ? [] : await linesOf(id, tx), used = new Map((id === null ? [] : await statementsOf(id, tx)).flatMap((s) => s.lines).map((l) => [l.lineId, true]));
    const errors: Parameters<typeof invalid>[0] = {};
    const moved = (['projectId', 'partyId', 'workItemId'] as const).filter((key) => old && old[key] !== input[key]);
    if (moved.length && (used.size || (await hasPayments(tx, id!)))) for (const key of moved) errors[key] = 'locked';
    if (moved.includes('projectId') && !errors.projectId) await lockOpenProject(tx, input.projectId).catch(() => { errors.projectId = 'invalid'; });
    if (input.partyId !== old?.partyId && !(await one(tx, sql`SELECT id FROM parties WHERE id = ${input.partyId} AND type = 'CONTRACTOR' AND archived_at IS NULL FOR SHARE`))) errors.partyId ??= 'invalid';
    if (input.workItemId !== old?.workItemId && !(await one(tx, sql`SELECT id FROM work_items WHERE id = ${input.workItemId} AND archived_at IS NULL FOR SHARE`))) errors.workItemId ??= 'invalid';
    const twin = await one(tx, sql`SELECT id FROM contracts WHERE project_id = ${input.projectId} AND party_id = ${input.partyId} AND work_item_id = ${input.workItemId} AND id IS DISTINCT FROM ${id}::int`);
    if (twin) errors.partyId ??= 'duplicate';
    const kept = new Set(input.lines.map((l) => l.id).filter((x) => x !== null));
    if (before.some((l) => used.has(l.id) && !kept.has(l.id))) errors.lines = 'line_used';
    if ([...kept].some((x) => !before.some((l) => l.id === x)) || kept.size !== input.lines.filter((l) => l.id !== null).length) errors.lines = 'invalid';
    if (Object.keys(errors).length) throw invalid(errors);

    const contractId = old?.id ?? (await one<{ id: number }>(tx, sql`INSERT INTO contracts (project_id, party_id, work_item_id) VALUES (${input.projectId}, ${input.partyId}, ${input.workItemId}) RETURNING id`))!.id;
    if (old) await tx.execute(sql`UPDATE contracts SET project_id = ${input.projectId}, party_id = ${input.partyId}, work_item_id = ${input.workItemId}, version = version + 1 WHERE id = ${id}`);
    for (const l of before) if (!kept.has(l.id)) await tx.execute(sql`DELETE FROM contract_lines WHERE id = ${l.id}`);
    for (const [i, l] of input.lines.entries()) await tx.execute(l.id === null
      ? sql`INSERT INTO contract_lines (contract_id, position, description, unit, qty, rate) VALUES (${contractId}, ${i}, ${l.description}, ${l.unit}, ${l.qty}, ${toMoney(l.rate)})`
      : sql`UPDATE contract_lines SET position = ${i}, description = ${l.description}, unit = ${l.unit}, qty = ${l.qty}, rate = ${toMoney(l.rate)} WHERE id = ${l.id}`);
    const after = (await contractRows(sql`k.id = ${contractId}`, tx))[0]!;
    const logged = (c: typeof after, lines: Omit<ContractLine, 'id'>[]) => ({ projectId: c.projectName, partyId: c.partyName, workItemId: c.workItemName, lines: written(lines) });
    await audit(tx, actor.id, old ? 'update' : 'create', 'contracts', contractId, label(after), old ? diff(logged(old, before), logged(after, input.lines)) : undefined);
    return { id: contractId };
  });
}
export async function removeContract(actor: Actor, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const old = await lockContract(tx, id);
    if (await hasPayments(tx, id)) throw new AppError(409, 'contract_paid');
    await tx.execute(sql`DELETE FROM contracts WHERE id = ${id}`);
    await audit(tx, actor.id, 'delete', 'contracts', id, label(old));
  });
}

export async function saveStatement(actor: Actor, contractId: number, input: StatementInput, id: number | null, version?: number): Promise<{ id: number }> {
  return db.transaction(async (tx) => {
    const contract = await lockContract(tx, contractId), lines = await linesOf(contractId, tx), all = await statementsOf(contractId, tx);
    const old = id === null ? null : all.find((s) => s.id === id), others = all.filter((s) => s.id !== id);
    if (id !== null && !old) throw notFound();
    if (old && old.version !== version) throw new AppError(409, 'stale');
    await notFuture(tx, input.date);
    if (others.some((s) => s.date === input.date)) throw invalid({ date: 'date_used' });
    if (input.lines.some((x) => !lines.some((l) => l.id === x.lineId)) || new Set(input.lines.map((x) => x.lineId)).size !== input.lines.length) throw invalid({ lines: 'invalid' });
    // A line that nothing was ever done on is left out. A statement must add work or change a payout.
    const before = new Map(linesAt(lines, others, input.date).map((l) => [l.lineId, l]));
    const kept = input.lines.filter((x) => x.qty > 0 || before.get(x.lineId)!.total > 0);
    if (!kept.some((x) => x.qty > 0 || x.payout !== before.get(x.lineId)!.payout)) throw invalid({ lines: 'statement_empty' });
    const statementId = old?.id ?? (await one<{ id: number }>(tx, sql`INSERT INTO statements (contract_id, date, created_by) VALUES (${contractId}, ${input.date}, ${actor.id}) RETURNING id`))!.id;
    if (old) await tx.execute(sql`UPDATE statements SET date = ${input.date}, version = version + 1 WHERE id = ${id}`);
    await tx.execute(sql`DELETE FROM statement_lines WHERE statement_id = ${statementId}`);
    for (const x of kept) await tx.execute(sql`INSERT INTO statement_lines (statement_id, line_id, qty, payout) VALUES (${statementId}, ${x.lineId}, ${x.qty}, ${x.payout})`);
    const text = (s: { lines: StatementInput['lines'] }) => s.lines.map((x) => `${lines.find((l) => l.id === x.lineId)!.description}: ${x.qty} (${x.payout}%)`).join(' | ');
    await audit(tx, actor.id, old ? 'update' : 'create', 'statements', contractId, label(contract), diff(old ? { date: old.date, lines: text(old) } : {}, { date: input.date, lines: text({ lines: kept }) }));
    return { id: statementId };
  });
}
export async function removeStatement(actor: Actor, contractId: number, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const contract = await lockContract(tx, contractId), row = await one<{ date: string }>(tx, sql`DELETE FROM statements WHERE id = ${id} AND contract_id = ${contractId} RETURNING date::text`);
    if (!row) throw notFound();
    await audit(tx, actor.id, 'delete', 'statements', contractId, label(contract), { date: [row.date, null] });
  });
}

export async function contractDetail(actor: Actor, id: number): Promise<ContractDetail> {
  const [row] = await contractRows(sql`k.id = ${id}`);
  if (!row) throw notFound();
  const [lines, statements, ids] = await Promise.all([linesOf(id), statementsOf(id), many<{ id: number }>(db, sql`SELECT t.id FROM transactions t JOIN contracts k ON k.id = ${id} WHERE ${PAYMENTS} AND t.status = 'POSTED' ORDER BY t.date DESC, t.id DESC`)]);
  const found = await transactionsByIds(db, ids.map((x) => x.id)), payments = ids.map((x) => found.get(x.id)!);
  // Each statement is shown as it stood on its own date.
  const shown = statements.map((s: DatedStatement, i) => {
    const rows = linesAt(lines, statements, s.date), value = rows.reduce((sum, l) => sum + l.value, 0), paid = payments.filter((p) => p.date <= s.date).reduce((sum, p) => sum + p.amount, 0);
    return { ...s, number: i + 1, rows, value, paid, due: value - paid };
  });
  const open = !row.projectClosed;
  return { ...row, lines, statements: shown.reverse(), payments, can: { edit: open && actor.permissions.includes('contracts.edit'), delete: open && actor.permissions.includes('contracts.delete') } };
}
export async function contractOptions(): Promise<ContractOptions> {
  const [projects, contractors, workItems] = await Promise.all([
    many<ContractOptions['projects'][number]>(db, sql`SELECT p.id, p.name, c.name AS "clientName" FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.archived_at IS NULL ORDER BY p.name`),
    many<ContractOptions['contractors'][number]>(db, sql`SELECT id, name FROM parties WHERE type = 'CONTRACTOR' AND archived_at IS NULL ORDER BY name`),
    many<ContractOptions['workItems'][number]>(db, sql`SELECT id, name, name_en AS "nameEn" FROM work_items WHERE archived_at IS NULL ORDER BY name`),
  ]);
  return { projects, contractors, workItems };
}
