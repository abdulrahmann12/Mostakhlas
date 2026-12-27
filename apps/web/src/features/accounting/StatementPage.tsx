import { type FinancialLine, type FinancialStatement, type StatementKey, type StatementTable, isStatement } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { today } from '../../shared/text.ts';
import { Empty, useToast } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { type ListState, PageHead, useListState } from '../../shared/ui/page.tsx';
import { PeriodPicker } from '../../shared/ui/PeriodPicker.tsx';
import './accounting.css';

export function FinancialStatementPage() {
  const { t } = useI18n(), { key = '' } = useParams();
  return isStatement(key) ? <Page key={key} id={key} /> : <Empty text={t.report.gone}><Link className="button" to="/reports">{t.report.title}</Link></Empty>;
}
function useLabel() {
  const { t, pick } = useI18n();
  return (l: FinancialLine) => (l.label ? ((t.accounting.labels as Record<string, string>)[l.label] ?? (t.types as Record<string, string>)[l.label]!) : pick(l.name!, l.nameEn ?? null));
}
function Page({ id }: { id: StatementKey }) {
  const { t, date, dateTime, money } = useI18n(), a = t.accounting, r = t.report, list = useListState(), toast = useToast(), label = useLabel(), title = a.statement[id].title, asOf = id === 'balance', [busy, setBusy] = useState(false);
  const from = asOf ? '' : list.get('from'), to = list.get('to'), wrong = !!from && !!to && from > to, path = `/accounting/statements/${id}` + queryString({ from, to });
  const query = useQuery({ queryKey: ['accounting', path], queryFn: () => api.get<FinancialStatement>(path), placeholderData: keepPreviousData, enabled: !wrong }), { data } = query, stale = query.isPlaceholderData || wrong;
  const range = (s: FinancialStatement) => (s.from && s.to ? r.between(date(s.from), date(s.to)) : s.from ? r.since(date(s.from)) : s.to ? r.until(date(s.to)) : asOf ? r.now : t.period.all);
  const notes = (s: FinancialStatement) => [s.unposted !== 0 && a.unposted(money(s.unposted)), s.noValue.length > 0 && a.noValue(s.noValue.join('، ')), id === 'trial' && s.unposted === 0 && s.to?.endsWith('-12-31') && a.yearEnd].filter((n) => typeof n === 'string');
  const excel = async () => {
    setBusy(true);
    try {
      const { downloadStatement } = await import('../reports/excel.ts');
      await downloadStatement({ title, facts: [range(data!)], notes: notes(data!), rtl: document.documentElement.dir === 'rtl', fileName: `${title} ${today()}`, tables: data!.tables.map((x) => ({ headings: [x.key === 'projects' ? a.project : a.item, ...x.columns.map((c) => a.columns[c])], lines: x.lines.map((l) => ({ style: l.style, name: label(l), amounts: l.amounts })) })) });
      toast(r.exported);
    } catch (e) { console.error(e); toast(t.errors.internal); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={title} about={a.statement[id].who} back={{ to: '/reports', label: r.title }}><button disabled={!data || stale || busy} onClick={() => void excel()}><FileSpreadsheet />{r.excel}</button><button disabled={!data || stale} onClick={() => window.print()}><Printer />{r.print}</button></PageHead>
      <section className="card financial">
        <div className="toolbar"><PeriodPicker list={list} asOf={asOf} />{wrong && <p className="field-error" role="alert">{t.fieldErrors.period_order}</p>}</div>
        <Loaded query={query}>{(s) => (
          <div className={stale ? 'waiting' : undefined}>
            <p className="print-only report-facts">{[range(s), r.made(dateTime(new Date().toISOString()))].join(' · ')}</p>
            {notes(s).map((n) => <p className="note above" key={n}>{n}</p>)}
            {s.tables.map((x) => <Lines key={x.key} table={x} statement={s} list={list} />)}
          </div>)}</Loaded>
      </section>
    </>
  );
}
function Lines({ table: { key, columns, lines }, statement: s, list }: { table: StatementTable; statement: FinancialStatement; list: ListState }) {
  const { t } = useI18n(), a = t.accounting, { can } = useSession(), label = useLabel(), single = columns.length === 1;
  /** An account opens its entries, and a project its page. */
  const link = (l: FinancialLine) => (l.accountId && can('journal.view') ? `/journal${queryString({ account: l.accountId, from: s.key === 'balance' ? '' : list.get('from'), to: list.get('to') })}` : l.projectId && can('projects.view') ? `/projects/${l.projectId}` : null);
  return (
    <>
      {key === 'projects' && <div className="bar"><h2>{a.byProject}</h2></div>}
      <div className="table-scroll"><table className={single ? 'single' : undefined}>
        <thead className={single ? 'hidden-head' : undefined}><tr><th scope="col">{key === 'projects' ? a.project : a.item}</th>{columns.map((c) => <th key={c} scope="col" className="number">{a.columns[c]}</th>)}</tr></thead>
        <tbody>{lines.map((l, i) => { const to = link(l); return l.style === 'head' ? <tr key={i} className="head"><th scope="rowgroup" colSpan={columns.length + 1}>{label(l)}</th></tr> : (
          <tr key={i} className={l.style}><td>{to ? <Link className="number-link" to={to}>{label(l)}</Link> : label(l)}{l.code && !single && <small> {l.code}</small>}</td>{l.amounts.map((v, n) => <td key={n} className="number" data-label={single ? undefined : a.columns[columns[n]!]}>{v || single || l.style === 'total' ? <Money value={v} /> : '–'}</td>)}</tr>); })}</tbody>
      </table></div>
    </>
  );
}
