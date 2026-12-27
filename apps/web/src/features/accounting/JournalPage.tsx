import { JOURNAL_KINDS, type JournalEntryView, type JournalPage as Entries } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BookOpen, ListTree, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { PageHead, Pager, SearchBox, useListState } from '../../shared/ui/page.tsx';
import { PeriodPicker } from '../../shared/ui/PeriodPicker.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';
import { EntryForm } from './EntryForm.tsx';
import { useAccounts } from './useAccounts.ts';
import './accounting.css';

const PAGE_SIZE = 20;

/** Every entry in the books. A link from a statement opens it on one account. */
export function JournalPage() {
  const { t, pick } = useI18n(), a = t.accounting, { can } = useSession(), list = useListState(), saved = useSaved(), accounts = useAccounts().data ?? [];
  const [adding, setAdding] = useState(false), [cancelling, setCancelling] = useState<JournalEntryView | null>(null);
  const path = '/accounting/journal' + queryString({ q: list.q, kind: list.get('kind'), accountId: list.get('account'), from: list.get('from'), to: list.get('to'), page: list.page, pageSize: PAGE_SIZE });
  const query = useQuery({ queryKey: ['accounting', path], queryFn: () => api.get<Entries>(path), placeholderData: keepPreviousData });
  return (
    <>
      <PageHead title={t.modules.journal} about={t.about.journal}><Link className="button" to="/journal/accounts"><ListTree />{a.accounts}</Link>{can('journal.create') && <button className="primary" onClick={() => setAdding(true)}><Plus />{a.add}</button>}</PageHead>
      <section className="card">
        <div className="toolbar">
          <PeriodPicker list={list} />
          <select aria-label={t.fields.kind} value={list.get('kind')} onChange={(e) => list.set({ kind: e.target.value })}><option value="">{a.allKinds}</option>{JOURNAL_KINDS.map((k) => <option key={k} value={k}>{a.kinds[k]}</option>)}</select>
          <select aria-label={a.account} value={list.get('account')} onChange={(e) => list.set({ account: e.target.value })}><option value="">{a.allAccounts}</option>{accounts.map((x) => <option key={x.id} value={x.id}>{x.code} {pick(x.name, x.nameEn)}</option>)}</select>
          <SearchBox list={list} placeholder={a.search} />
        </div>
        <Loaded query={query}>{(data) => (data.items.length ? <ul className={query.isPlaceholderData ? 'entries dim' : 'entries'}>{data.items.map((e) => <Entry key={e.id} entry={e} onCancel={can('journal.delete') && e.kind === 'MANUAL' && !e.reversesId && !e.reversedById ? () => setCancelling(e) : undefined} />)}</ul> : <Empty icon={BookOpen} text={a.empty} />)}</Loaded>
        {query.data && <Pager list={list} total={query.data.total} pageSize={PAGE_SIZE} />}
      </section>
      {adding && <EntryForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); saved(); }} />}
      {cancelling && <ConfirmDialog danger title={a.cancelTitle} note={a.cancelNote} action={a.cancel} onClose={() => setCancelling(null)} onConfirm={async () => { await api.post(`/accounting/journal/${cancelling.id}/cancel`); setCancelling(null); saved(a.cancelled); }} />}
    </>
  );
}
function Entry({ entry: e, onCancel }: { entry: JournalEntryView; onCancel?: () => void }) {
  const { t, pick, date } = useI18n(), a = t.accounting, { can } = useSession(), { open } = useTransactionDialogs();
  const title = e.description ?? (e.type ? t.types[e.type] : a.kinds[e.kind]);
  return (
    <li>
      <header>
        <div>{e.transactionId && can('transactions.view') ? <button className="name-button" onClick={() => open(e.transactionId!)}><span>{title}</span></button> : <strong>{title}</strong>}
          <span className="sub">{[`#${e.id}`, date(e.date), e.byName, e.reversesId && `${a.reversalOf} #${e.reversesId}`].filter(Boolean).join(' · ')}</span></div>
        <div className="row">{e.reversedById && <span className="badge CANCELLED">{a.wasCancelled}</span>}{title !== a.kinds[e.kind] && <span className="badge">{a.kinds[e.kind]}</span>}{onCancel && <button aria-label={`${a.cancel}: ${title}`} onClick={onCancel}>{a.cancel}</button>}</div>
      </header>
      <table>
        <thead><tr><th scope="col">{a.account}</th><th scope="col" className="number">{a.debit}</th><th scope="col" className="number">{a.credit}</th></tr></thead>
        <tbody>{e.lines.map((l, i) => <tr key={i} className={l.credit ? 'to' : undefined}><td>{pick(l.name, l.nameEn)}{(l.projectName || l.partyName) && <small> · {[l.projectName, l.partyName].filter(Boolean).join(' · ')}</small>}</td><td className="number">{l.debit > 0 && <Money value={l.debit} />}</td><td className="number">{l.credit > 0 && <Money value={l.credit} />}</td></tr>)}</tbody>
      </table>
    </li>
  );
}
