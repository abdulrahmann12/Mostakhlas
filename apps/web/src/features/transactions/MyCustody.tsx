import type { MyCustody as Custody, Transaction, TransactionPage } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, WalletMinimal } from 'lucide-react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Empty, LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead, Pager, useListState } from '../../shared/ui/page.tsx';
import { useTransactionDialogs } from './TransactionDialogs.tsx';
import { useTransactionColumns } from './TransactionsPage.tsx';

const PAGE_SIZE = 25;

export function MyCustodyPage() {
  const { t } = useI18n();
  return <><PageHead title={t.modules.ownCustody} /><MyCustody /></>;
}
/** For the phone of someone on site: what is left with them, one button, and what they entered. */
export function MyCustody() {
  const { t, money } = useI18n(), { can } = useSession(), { create } = useTransactionDialogs();
  const { data, error, refetch } = useQuery({ queryKey: ['transactions', 'mine'], queryFn: () => api.get<Custody>('/transactions/my-custody') });
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton rows={3} />;
  if (!data.account) return <section className="card"><Empty icon={WalletMinimal} text={t.custody.noAccount} /></section>;
  return (
    <>
      <section className="card pad stack">
        <div><p className="muted">{t.custody.withMe}</p><p className="big"><Money value={data.balance - data.pending} /> <small>{t.tx.currency}</small></p>{data.pending > 0 && <p className="muted">{t.custody.afterPending(money(data.pending))}</p>}</div>
        {can('ownCustody.create') && <div><button className="primary" onClick={() => create()}><Plus />{t.tx.addExpense}</button></div>}
      </section>
      <section className="section"><header><h2>{t.custody.entries}</h2></header><div className="card"><Entries accountId={data.account.id} /></div></section>
    </>
  );
}
function Entries({ accountId }: { accountId: number }) {
  const { t } = useI18n(), list = useListState(), columns = useTransactionColumns<Transaction>((x) => x), path = `/transactions/my-custody/entries?page=${list.page}&pageSize=${PAGE_SIZE}`;
  const { data, error, refetch } = useQuery({ queryKey: ['transactions', path], queryFn: () => api.get<TransactionPage>(path) });
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton />;
  if (!data.items.length) return <Empty text={t.tx.none} />;
  return (
    <>
      <DataTable rows={data.items} faded={(x) => x.status === 'CANCELLED' || x.status === 'REJECTED'} columns={[...columns, { key: 'status', label: t.fields.isActive, cell: (x) => <span className={'badge ' + x.status}>{t.statuses[x.status]}</span> }, { key: 'amount', label: t.fields.amount, number: true, cell: (x) => <strong><Money signed value={x.toId === accountId ? x.amount : -x.amount} /></strong> }]} />
      <Pager list={list} total={data.total} pageSize={PAGE_SIZE} />
    </>
  );
}
