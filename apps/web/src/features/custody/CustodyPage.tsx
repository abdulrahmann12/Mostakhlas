import { type CashAccount, type TransactionPage, cashAccountSchema } from '@mostakhlas/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, errorCode } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty, LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { SelectField, TextField } from '../../shared/ui/fields.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';
import { useTransactionText } from '../transactions/labels.ts';
import { useCashAccounts } from './Balances.tsx';

export function CustodyPage() {
  const { t } = useI18n(), { can } = useSession(), { create } = useTransactionDialogs();
  return (
    <>
      <PageHead title={t.modules.cashAccounts} about={t.about.cashAccounts}>{can('transactions.create') && <><button onClick={() => create({ type: 'CUSTODY_RETURN' })}>{t.custody.giveBack}</button><button className="primary" onClick={() => create({ type: 'CUSTODY_ISSUE' })}><Plus />{t.custody.issue}</button></>}</PageHead>
      {can('transactions.approve') && <Waiting />}
      <Accounts />
    </>
  );
}

/** Expenses from custody holders. Everything is selected at first, because most are fine. */
function Waiting() {
  const { t, date } = useI18n(), { open } = useTransactionDialogs(), text = useTransactionText(), client = useQueryClient(), toast = useToast(), [skipped, setSkipped] = useState<number[]>([]), [busy, setBusy] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: ['transactions', 'waiting'], queryFn: () => api.get<TransactionPage>('/transactions?status=DRAFT&pageSize=200') });
  const items = (data?.items ?? []).filter((x) => !skipped.includes(x.id)).map(({ id, version }) => ({ id, version }));
  const approve = async () => { setBusy(true); try { await api.post('/transactions/approve', { items }); toast(t.tx.approved); } catch (e) { const code = errorCode(e); toast(code === 'stale' ? t.custody.changed : t.errors[code]); } setBusy(false); void client.invalidateQueries(); };
  return (
    <section className="card">
      <div className="toolbar" style={{ justifyContent: 'space-between' }}><h2>{t.custody.waiting}</h2>{!!data?.items.length && <button className="primary" disabled={!items.length || busy} onClick={approve}><CheckCheck />{t.custody.approveSelected(items.length)}</button>}</div>
      {!data ? (error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton rows={3} />) : !data.items.length ? <p className="muted" style={{ padding: '18px 16px' }}>{t.custody.nothingWaiting}</p> : (
        <DataTable rows={data.items} columns={[
          { key: 'title', label: t.fields.description, cell: (x) => <div className="row" style={{ flexWrap: 'nowrap', gap: 12 }}><input type="checkbox" aria-label={`${t.custody.select}: ${text.title(x)}`} checked={!skipped.includes(x.id)} onChange={() => setSkipped(skipped.includes(x.id) ? skipped.filter((id) => id !== x.id) : [...skipped, x.id])} /><button className="name-button" onClick={() => open(x.id)}><span>{text.title(x)}<span className="sub">{text.detail(x)}</span></span></button></div> },
          { key: 'by', label: t.tx.by, cell: (x) => x.createdByName }, { key: 'date', label: t.fields.date, cell: (x) => date(x.date) }, { key: 'amount', label: t.fields.amount, number: true, cell: (x) => <strong><Money value={x.amount} /></strong> },
        ]} />
      )}
    </section>
  );
}

function Accounts() {
  const { t, date } = useI18n(), { can } = useSession(), client = useQueryClient(), toast = useToast(), { data, error, refetch } = useCashAccounts();
  const [editing, setEditing] = useState<CashAccount | 'new' | null>(null), [closing, setClosing] = useState<CashAccount | null>(null);
  const done = (message: string) => { setEditing(null); setClosing(null); void client.invalidateQueries(); toast(message); };
  return (
    <section className="section">
      <header><h2>{t.custody.balances}</h2>{can('cashAccounts.create') && <button onClick={() => setEditing('new')}><Plus />{t.custody.add}</button>}</header>
      <div className="card">
        {!data ? (error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton rows={4} />) : !data.length ? <Empty text={t.common.noMatches} /> : (
          <DataTable rows={data.filter((a) => !a.archivedAt)} columns={[
            { key: 'name', label: t.fields.name, cell: (a) => <Link className="link" to={`/transactions?account=${a.id}`}>{a.name}{a.holderName && <span className="sub">{a.holderName}</span>}</Link> },
            { key: 'last', label: t.custody.last, cell: (a) => a.lastDate && date(a.lastDate) },
            { key: 'pending', label: t.custody.pending, number: true, cell: (a) => a.pending > 0 && <Money value={a.pending} /> },
            { key: 'balance', label: t.fields.balance, number: true, cell: (a) => <strong><Money value={a.balance} /></strong> },
          ]} actions={can('cashAccounts.edit') || can('cashAccounts.delete') ? (a) => (
            <>{can('cashAccounts.edit') && <button className="icon" aria-label={`${t.common.edit}: ${a.name}`} onClick={() => setEditing(a)}><Pencil /></button>}{can('cashAccounts.delete') && a.type === 'SUB_CUSTODY' && <button className="icon" aria-label={`${t.common.delete}: ${a.name}`} onClick={() => setClosing(a)}><Trash2 /></button>}</>
          ) : undefined} />
        )}
      </div>
      {editing && <AccountForm account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={() => done(t.common.saved)} />}
      {closing && <ConfirmDialog danger title={t.common.deleteTitle(closing.name)} note={t.custody.deleteNote} action={t.common.delete} onClose={() => setClosing(null)} onConfirm={async () => { const { result } = await api.delete<{ result: string }>(`/cash-accounts/${closing.id}`); done(result === 'deleted' ? t.common.deleted : t.custody.closed); }} />}
    </section>
  );
}
function AccountForm({ account, onDone, onClose }: { account: CashAccount | null; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), custody = !account || account.type === 'SUB_CUSTODY';
  const people = useQuery({ queryKey: ['cash-accounts', 'holders'], queryFn: () => api.get<{ id: number; name: string }[]>('/cash-accounts/holder-options'), enabled: custody }).data ?? [];
  const options = [...(account?.holderUserId ? [{ id: account.holderUserId, name: account.holderName! }] : []), ...people].map((p) => ({ value: p.id, label: p.name }));
  const f = useForm(cashAccountSchema, { name: account?.name ?? '', holderUserId: account?.holderUserId ?? null }, async (v) => { await (account ? api.put(`/cash-accounts/${account.id}`, { ...v, version: account.version }) : api.post('/cash-accounts', v)); onDone(); });
  return (
    <RecordDialog title={account ? t.custody.edit : t.custody.add} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.name} autoFocus />
      {custody && <SelectField {...f.field('holderUserId')} label={t.fields.holderUserId} hint={t.custody.holderNote} options={options} />}
    </RecordDialog>
  );
}
