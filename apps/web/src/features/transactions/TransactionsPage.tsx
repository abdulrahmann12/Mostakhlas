import { type CashAccount, type CostType, type Page, type Project, type Statement, TRANSACTION_TYPES, type Transaction, type TransactionPage } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, FileSpreadsheet, Plus, X } from 'lucide-react';
import { Link } from 'react-router';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Empty, LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { type Column, DataTable, type ListState, PageHead, Pager, SearchBox, useListState } from '../../shared/ui/page.tsx';
import { PeriodPicker } from '../../shared/ui/PeriodPicker.tsx';
import { readyLink } from '../reports/links.ts';
import { useTransactionDialogs } from './TransactionDialogs.tsx';
import { useTransactionText } from './labels.ts';

const PAGE_SIZE = 25;

/** All movements, or the statement of one account when an account is chosen. */
export function TransactionsPage() {
  const { t } = useI18n(), { can } = useSession(), { create } = useTransactionDialogs(), list = useListState(), account = list.get('account');
  const accounts = useQuery({ queryKey: ['cash-accounts'], queryFn: () => api.get<CashAccount[]>('/cash-accounts/balances'), enabled: can('cashAccounts.view') }).data ?? [];
  return (
    <>
      <PageHead title={t.modules.transactions} about={t.about.transactions}>{can('transactions.create') && <button className="primary" onClick={() => create()}><Plus />{t.tx.add}</button>}</PageHead>
      <section className="card">
        <div className="toolbar">
          {accounts.length > 0 && <select aria-label={t.tx.account} value={account} onChange={(e) => list.set({ account: e.target.value, q: '', type: '', project: '' })}><option value="">{t.tx.allAccounts}</option>{accounts.filter((a) => !a.archivedAt || String(a.id) === account).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
          <PeriodPicker list={list} />
          {!account && <Filters list={list} />}
          {account && can('reports.view') && <Link className="button" to={readyLink('statement', [{ field: 'account', values: [Number(account)] }], { preset: list.get('from') || list.get('to') ? 'custom' : 'all', from: list.get('from') || null, to: list.get('to') || null })}><FileSpreadsheet />{t.report.report}</Link>}
        </div>
        {account ? <AccountStatement key={account} id={account} list={list} /> : <Movements list={list} />}
      </section>
    </>
  );
}
function Filters({ list }: { list: ListState }) {
  const { t } = useI18n(), { can } = useSession();
  const projects = useQuery({ queryKey: ['/projects', 'choices'], queryFn: () => api.get<Page<Project>>('/projects?pageSize=200'), enabled: can('projects.view') }).data?.items ?? [];
  return (
    <>
      <select aria-label={t.tx.kind} value={list.type} onChange={(e) => list.set({ type: e.target.value })}><option value="">{t.tx.allTypes}</option>{TRANSACTION_TYPES.map((x) => <option key={x} value={x}>{t.types[x]}</option>)}</select>
      {projects.length > 0 && <select aria-label={t.fields.projectId} value={list.get('project')} onChange={(e) => list.set({ project: e.target.value })}><option value="">{t.tx.allProjects}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      <SearchBox list={list} placeholder={t.tx.search} />
    </>
  );
}
/** The columns every list of transactions starts with. */
export function useTransactionColumns<T>(of: (row: T) => Transaction & { reversal?: boolean }): Column<T>[] {
  const { t, date } = useI18n(), { open } = useTransactionDialogs(), text = useTransactionText();
  return [
    { key: 'title', label: t.fields.description, cell: (row) => { const x = of(row); return <button className="name-button" onClick={() => open(x.id)}><span>{x.reversal && `${t.tx.reversal}: `}{text.title(x)}<span className="sub">{text.detail(x)}</span></span></button>; } },
    { key: 'date', label: t.fields.date, cell: (row) => date(of(row).date) },
    { key: 'doc', label: t.fields.documentNo, cell: (row) => { const no = of(row).documentNo; return no && <bdi>{no}</bdi>; } },
  ];
}
function Movements({ list }: { list: ListState }) {
  const { t, pick } = useI18n(), columns = useTransactionColumns<Transaction>((x) => x);
  const path = '/transactions' + queryString({ q: list.q, type: list.type, projectId: list.get('project'), workItemId: list.get('item'), partyId: list.get('party'), costType: list.get('cost'), from: list.get('from'), to: list.get('to'), page: list.page, pageSize: PAGE_SIZE });
  const { data, error, refetch, isPlaceholderData } = useQuery({ queryKey: ['transactions', path], queryFn: () => api.get<TransactionPage>(path), placeholderData: keepPreviousData });
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton />;
  // Set by a link from a card. They have no box of their own, so they are shown here and can be removed.
  const first = data.items[0], linked = [['item', first?.workItemName ? pick(first.workItemName, first.workItemNameEn) : t.fields.workItemId], ['party', first?.partyName ?? t.fields.partyId], ['cost', t.costTypes[list.get('cost') as CostType]]].filter(([key]) => list.get(key!)) as [string, string][];
  const chips = linked.length > 0 && <div className="toolbar chips"><span className="muted">{t.tx.only}</span>{linked.map(([key, label]) => <button key={key} aria-pressed onClick={() => list.set({ [key]: '' })}>{label}<X /></button>)}</div>;
  const filtered = linked.length || list.q || list.type || list.get('project') || list.get('from') || list.get('to');
  if (!data.items.length) return <>{chips}<Empty icon={ArrowLeftRight} text={filtered ? t.tx.empty : t.tx.none} /></>;
  return (
    <>
      {chips}
      {filtered && <dl className="figures"><div><dt>{t.tx.total}</dt><dd><Money value={data.sum} /></dd></div></dl>}
      <DataTable rows={data.items} dim={isPlaceholderData} faded={(x) => x.status === 'CANCELLED'} columns={[...columns, { key: 'status', label: t.fields.isActive, cell: (x) => x.status !== 'POSTED' && <span className={'badge ' + x.status}>{t.statuses[x.status]}</span> }, { key: 'amount', label: t.fields.amount, number: true, cell: (x) => <strong><Money value={x.amount} /></strong> }]} />
      <Pager list={list} total={data.total} pageSize={PAGE_SIZE} />
    </>
  );
}
type Row = Statement['items'][number] & { id: number };
function AccountStatement({ id, list }: { id: string; list: ListState }) {
  const { t } = useI18n(), path = `/cash-accounts/${id}/statement` + queryString({ from: list.get('from'), to: list.get('to'), page: list.page, pageSize: PAGE_SIZE });
  const { data, error, refetch, isPlaceholderData } = useQuery({ queryKey: ['cash-accounts', path], queryFn: () => api.get<Statement>(path), placeholderData: keepPreviousData });
  // A manual entry has no transaction behind it, only what the accountant wrote.
  const base = useTransactionColumns<Row>((row) => ({ ...row.transaction!, date: row.date, reversal: row.reversal }));
  const columns = base.map((c): Column<Row> => ({ ...c, cell: (row) => (row.transaction || c.key === 'date' ? c.cell(row) : c.key === 'title' && <>{row.reversal && `${t.tx.reversal}: `}{row.description}<span className="sub">{t.accounting.kinds.MANUAL}</span></>) }));
  if (!data) return error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton />;
  return (
    <>
      <dl className="figures">{(['opening', 'in', 'out', 'closing'] as const).map((key) => <div key={key}><dt>{t.tx[key]}</dt><dd><Money value={data[key]} /></dd></div>)}</dl>
      {data.items.length ? <DataTable rows={data.items.map((row) => ({ ...row, id: row.key }))} dim={isPlaceholderData} columns={[...columns,
        { key: 'in', label: t.tx.in, number: true, cell: (r) => r.change > 0 && <Money value={r.change} /> }, { key: 'out', label: t.tx.out, number: true, cell: (r) => r.change < 0 && <Money value={-r.change} /> },
        { key: 'balance', label: t.fields.balance, number: true, cell: (r) => <strong><Money value={r.balance} /></strong> }]} /> : <Empty text={t.tx.empty} />}
      <Pager list={list} total={data.total} pageSize={PAGE_SIZE} />
    </>
  );
}
