import { type CashAccount, cashAccountSchema, statementSchema } from '@mostakhlas/shared';
import { Router } from 'express';
import { type Db, many, one, sql, db } from '../../core/db.ts';
import { AppError, invalid } from '../../core/errors.ts';
import { idParam, need, parse } from '../../core/http.ts';
import { resourceRouter } from '../../core/resource.ts';
import { listAccounts, statement } from './cash-accounts.service.ts';

export const cashAccountsRoutes = Router();

cashAccountsRoutes.get('/balances', need('cashAccounts.view'), async (_req, res) => { res.json(await listAccounts() satisfies CashAccount[]); });
cashAccountsRoutes.get('/:id/statement', need('cashAccounts.view'), async (req, res) => { res.json(await statement(idParam(req), parse(statementSchema, req.query))); });
/** People who can hold a custody: they do not have one yet. */
cashAccountsRoutes.get('/holder-options', need('cashAccounts.view'), async (_req, res) => {
  res.json(await many(db, sql`SELECT id, name FROM users u WHERE is_active AND NOT EXISTS (SELECT 1 FROM cash_accounts c WHERE c.holder_user_id = u.id AND c.archived_at IS NULL) ORDER BY name`));
});

const typeOf = async (on: Db, id: unknown) => (await one<{ type: string }>(on, sql`SELECT type FROM cash_accounts WHERE id = ${id}`))!.type;

/** New accounts are always custody. The bank and the main cash box come with the system and can only be renamed. */
cashAccountsRoutes.use(resourceRouter({
  module: 'cashAccounts', table: 'cash_accounts', schema: cashAccountSchema, columns: { name: 'name', holderUserId: 'holder_user_id' }, search: ['name'],
  async check(on, values, before) {
    const custody = !before || (await typeOf(on, before.id)) === 'SUB_CUSTODY';
    if (custody && values.holderUserId === null) throw invalid({ holderUserId: 'required' });
    if (!custody && values.holderUserId !== null) throw invalid({ holderUserId: 'invalid' });
    if (before && before.holderUserId !== values.holderUserId && (await one(on, sql`SELECT id FROM transactions WHERE ${before.id} IN (from_id, to_id) LIMIT 1`))) throw invalid({ holderUserId: 'locked' });
    if (custody && !(await one(on, sql`SELECT id FROM users WHERE id = ${values.holderUserId} AND (is_active OR id = ${before?.holderUserId ?? null}::int)`))) throw invalid({ holderUserId: 'invalid' });
  },
  async guard(on, row) {
    const [account] = await listAccounts(on, row.id);
    if (account!.type !== 'SUB_CUSTODY') throw new AppError(409, 'account_system');
    if (account!.pending) throw new AppError(409, 'drafts_waiting');
    if (account!.balance) throw new AppError(409, 'balance_not_zero');
  },
  logged: async (on, values) => ({ ...values, holderUserId: (await one<{ name: string }>(on, sql`SELECT name FROM users WHERE id = ${values.holderUserId ?? null}`))?.name ?? null }),
}));
