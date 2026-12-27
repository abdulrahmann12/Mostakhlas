import { DATASET_KEYS, type DatasetKey, READY_REPORTS, type ReportDefinition, type ReportOptions, type ReportResult, type SavedReportDetail, PERIODS, fieldErrors, fieldsOf, isReady, newReport, reportSchema } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Printer, RotateCcw, Save, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, errorCode } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { today } from '../../shared/text.ts';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty, LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { DRAFT } from './links.ts';
import { ReportChart } from './ReportChart.tsx';
import { ReportPeriod } from './ReportPeriod.tsx';
import { ReportSettings } from './ReportSettings.tsx';
import { ReportTable } from './ReportTable.tsx';
import { SaveDialog } from './SaveDialog.tsx';
import { isActive, useReportText } from './useReportText.ts';
import './reports.css';

/** What a new report shows before anything is chosen. */
const STARTS: Record<DatasetKey, string[]> = {
  movements: ['date', 'type', 'project', 'description', 'received', 'spent'], ledger: READY_REPORTS.statement.columns, cash: READY_REPORTS.custody.columns, projects: ['project', 'client', 'value', 'paid', 'cost', 'profit'], costs: ['project', 'workItem', 'expected', 'cost', 'left'], contracts: READY_REPORTS.contractors.columns, suppliers: READY_REPORTS.suppliers.columns,
};

export function ReadyReportPage() {
  const { t } = useI18n(), { key = '' } = useParams();
  return isReady(key) ? <Report key={key} base={READY_REPORTS[key]} title={t.report.readyMade[key].title} view={'ready:' + key} /> : <Gone />;
}
export function SavedReportPage() {
  const id = Number(useParams().id), query = useQuery({ queryKey: ['reports', 'saved', id], queryFn: () => api.get<SavedReportDetail>(`/reports/saved/${id}`) });
  if (query.error && errorCode(query.error) === 'not_found') return <Gone />;
  return <Loaded query={query}>{(saved) => <Report key={`${id}:${saved.version}`} base={saved.definition} title={saved.name} view={'saved:' + id} saved={saved} />}</Loaded>;
}
export function BlankReportPage() {
  const { t } = useI18n(), dataset = DATASET_KEYS.find((d) => d === useParams().dataset), base = useMemo(() => dataset && newReport({ dataset, columns: STARTS[dataset] }), [dataset]);
  return base ? <Report key={dataset} base={base} title={`${t.report.add}: ${t.report.datasets[base.dataset].name}`} isNew /> : <Gone />;
}
function Gone() {
  const { t } = useI18n();
  return <Empty text={t.report.gone}><Link className="button" to="/reports">{t.report.title}</Link></Empty>;
}

/** An old or broken link opens the original report. A half-finished one, such as a filter with nothing chosen yet, is kept. */
function isUsable(draft: ReportDefinition, dataset: DatasetKey): boolean {
  const fields = fieldsOf(dataset), used = [...draft.columns, ...draft.group, ...draft.filters.map((f) => f.field), ...(draft.across ? [draft.across] : []), ...(draft.sort ? [draft.sort.field] : [])];
  return draft.dataset === dataset && PERIODS.includes(draft.period.preset) && used.every((key) => Object.hasOwn(fields, key)) && draft.filters.every((f) => f.values === undefined || Array.isArray(f.values));
}
/** The report as it is being changed. It lives in the address: a link, or Back from a project, opens the same thing. */
function useDraft(base: ReportDefinition) {
  const [params, setParams] = useSearchParams(), text = params.get(DRAFT);
  const def = useMemo(() => {
    if (!text) return base;
    try { const draft = JSON.parse(text) as ReportDefinition; return isUsable(draft, base.dataset) ? draft : base; } catch { return base; }
  }, [text, base]);
  const set = (next: ReportDefinition) => setParams((old) => { const p = new URLSearchParams(old), draft = JSON.stringify(next); if (draft === JSON.stringify(base)) p.delete(DRAFT); else p.set(DRAFT, draft); return p; }, { replace: true });
  return { def, set, changed: def !== base };
}

function Report({ base, title, view, saved, isNew = false }: { base: ReportDefinition; title: string; /** How it is remembered in "recent". */ view?: string; saved?: SavedReportDetail; isNew?: boolean }) {
  const { t, dateTime } = useI18n(), r = t.report, { can } = useSession(), toast = useToast(), navigate = useNavigate(), refresh = useSaved(), { def, set, changed } = useDraft(base), words = useReportText(def.dataset);
  const [customising, setCustomising] = useState(isNew), [dialog, setDialog] = useState<'save' | 'copy' | 'delete' | null>(null), [all, setAll] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (view) void api.post('/reports/recent', { key: view }).catch(() => {}); }, [view]);

  // Printing from the browser's own menu, too, prints every row.
  useEffect(() => { const showAll = () => flushSync(() => setAll(true)); addEventListener('beforeprint', showAll); return () => removeEventListener('beforeprint', showAll); }, []);

  const checked = useMemo(() => reportSchema.safeParse({ ...def, filters: def.filters.filter(isActive) }), [def]), ready = checked.success ? checked.data : null, wrong = checked.success ? {} : fieldErrors(checked.error);
  const settled = useSettled(ready ? JSON.stringify(ready) : null);
  const result = useQuery({ queryKey: ['reports', 'run', settled], queryFn: async () => { const sent = JSON.parse(settled!) as ReportDefinition; return { def: sent, ...(await api.post<ReportResult>('/reports/run', sent)) }; }, enabled: settled !== null, placeholderData: keepPreviousData });
  const options = useQuery({ queryKey: ['reports', 'options', def.dataset], queryFn: () => api.get<ReportOptions>('/reports/options/' + def.dataset), staleTime: 60_000 }).data;
  const { data, error } = result, filters = def.filters.filter(isActive), named = !!options || !filters.some((f) => fieldsOf(def.dataset)[f.field]!.source), waiting = !named || !ready || result.isPlaceholderData || settled !== JSON.stringify(ready);
  const facts = data ? [words.range(data), ...data.def.filters.map((f) => `${words.label(f.field)}: ${words.filter(f, options)}`)] : [];

  const excel = async () => {
    setBusy(true);
    try { const { downloadExcel } = await import('./excel.ts'); await downloadExcel({ title, facts, notes: data!.notes.map((n) => r.notes[n]), result: data!, across: data!.def.across, grouped: data!.def.group.length > 0, none: r.none, words, rtl: document.documentElement.dir === 'rtl', total: r.total, fileName: `${title} ${today()}` }); toast(r.exported); }
    catch (e) { console.error(e); toast(t.errors.internal); } finally { setBusy(false); }
  };
  return (
    <div className="report-page">
      <PageHead title={title} about={saved?.note ?? (isNew ? r.datasets[def.dataset].about : r.datasets[def.dataset].name)} back={{ to: '/reports', label: r.title }}>
        {saved?.mine && can('reports.create') && <button className="icon" aria-label={t.common.deleteTitle(saved.name)} title={t.common.delete} onClick={() => setDialog('delete')}><Trash2 /></button>}
        <button disabled={!data?.rows.length || waiting || busy} onClick={() => void excel()}><FileSpreadsheet />{r.excel}</button>
        <button disabled={!data?.rows.length || waiting} onClick={() => window.print()}><Printer />{r.print}</button>
        {can('reports.create') && saved?.mine && <button disabled={!ready} onClick={() => setDialog('copy')}>{r.saveCopy}</button>}
        {can('reports.create') && <button className="primary" disabled={!ready} onClick={() => setDialog('save')}><Save />{saved?.mine ? r.save : r.saveAs}</button>}
      </PageHead>
      <div className={customising ? 'report-layout open' : 'report-layout'}>
        {customising && <ReportSettings def={def} set={set} options={options} words={words} wrong={wrong} onClose={() => setCustomising(false)} />}
        <section className="card report">
          <div className="toolbar">
            <ReportPeriod def={def} set={set} words={words} error={wrong.period} />
            {filters.map((f) => <span className="chip" key={f.field}><span>{words.label(f.field)}: <strong>{words.filter(f, options)}</strong></span><button aria-label={`${r.remove}: ${words.label(f.field)}`} onClick={() => set({ ...def, filters: def.filters.filter((x) => x.field !== f.field) })}><X /></button></span>)}
            <span className="grow" />
            {changed && <button onClick={() => set(base)}><RotateCcw />{r.reset}</button>}
            {!customising && <button onClick={() => setCustomising(true)}><SlidersHorizontal />{r.customise}</button>}
          </div>
          <p className="print-only report-facts">{[...facts, r.made(dateTime(new Date().toISOString()))].join(' · ')}</p>
          {error && !result.isFetching ? <LoadError error={error} retry={() => void result.refetch()} /> : !data ? (ready ? <Skeleton /> : <Empty text={t.fieldErrors[Object.values(wrong)[0]!]} />) : !data.rows.length ? <Empty text={r.blank} /> : (
            <div className={waiting ? 'waiting' : undefined}>
              {data.def.chart && <ReportChart result={data} across={data.def.across} words={words} />}
              {data.notes.map((n) => <p key={n} className="note above">{r.notes[n]}</p>)}
              <ReportTable result={data} across={data.def.across} words={words} grouped={data.def.group.length > 0} all={all} onShowAll={() => setAll(true)} />
            </div>
          )}
        </section>
      </div>
      {(dialog === 'save' || dialog === 'copy') && ready && <SaveDialog definition={ready} saved={dialog === 'save' && saved?.mine ? saved : null} name={saved ? '' : changed || isNew ? '' : title} onClose={() => setDialog(null)} onDone={(id) => { setDialog(null); refresh(); void navigate(`/reports/saved/${id}`, { replace: true }); }} />}
      {dialog === 'delete' && saved && <ConfirmDialog danger title={t.common.deleteTitle(saved.name)} note={r.removeNote} action={t.common.delete} onClose={() => setDialog(null)} onConfirm={async () => { await api.delete('/reports/saved/' + saved.id); refresh(t.common.deleted, { deleted: true }); void navigate('/reports'); }} />}
    </div>
  );
}
/** The same value a moment later, so typing a number does not ask the server for every digit. */
function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), 250); return () => clearTimeout(timer); }, [value]);
  return settled;
}
