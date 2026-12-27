import { type DatasetKey, DATASETS, DATASET_KEYS, READY_REPORTS, type ReadyKey, type ReportsHome, STATEMENTS, type StatementKey, mayRead } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, type LucideIcon, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession, useSignedIn } from '../../shared/session.tsx';
import { LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { range } from '../../shared/ui/PeriodPicker.tsx';
import { DATASET_ICONS, READY_ICONS, STATEMENT_ICONS } from './icons.ts';
import { useReportText } from './useReportText.ts';
import './reports.css';

/** Statements open on this year. The balance sheet is read on one day: today. */
const statementLink = (key: StatementKey) => `/reports/statements/${key}` + (key === 'balance' ? '' : queryString(range('thisYear')));

/** The reports centre: ready-made ones, and beside them what this person saved and opened last. */
export function ReportsPage() {
  const { t, date } = useI18n(), r = t.report, { permissions } = useSignedIn(), { can } = useSession();
  const { data, error, refetch } = useQuery({ queryKey: ['reports'], queryFn: () => api.get<ReportsHome>('/reports') });
  const ready = (Object.keys(READY_REPORTS) as ReadyKey[]).filter((key) => mayRead(READY_REPORTS[key].dataset, permissions));
  const titleOf = (key: string, name: string | null) => name ?? r.readyMade[key.slice('ready:'.length) as ReadyKey].title;
  const list = (title: string, empty: string, items: ReactNode[] | undefined) => <section className="card"><div className="bar"><h2>{title}</h2></div>{error && !data ? <LoadError error={error} retry={() => void refetch()} /> : !items ? <Skeleton rows={3} /> : items.length ? <ul className="rows">{items}</ul> : <p className="muted quiet">{empty}</p>}</section>;
  return (
    <div className="report-page">
      <PageHead title={r.title} about={t.about.reports}><Link className="button primary" to="/reports/new"><Plus />{r.add}</Link></PageHead>
      <div className="reports-home">
        <section>
          {can('statements.view') && <><h2>{t.accounting.statements}</h2><div className="cards statements">{STATEMENTS.map((key) => <Tile key={key} to={statementLink(key)} icon={STATEMENT_ICONS[key]} title={t.accounting.statement[key].title} about={t.accounting.statement[key].who} />)}</div></>}
          <h2>{r.ready}</h2><div className="cards">{ready.map((key) => <ReadyCard key={key} id={key} />)}</div>
        </section>
        <aside>
          {list(r.saved, r.noSaved, data?.saved.map((s) => <li key={s.id}><div><Link className="link" to={`/reports/saved/${s.id}`}>{s.name}</Link><span className="sub">{[r.datasets[s.dataset].name, !s.mine && r.by(s.ownerName)].filter(Boolean).join(' · ')}</span></div></li>))}
          {list(r.recent, r.noRecent, data?.recent.map((v) => <li key={v.key}><Link to={'/reports/' + v.key.replace(':', '/')}>{titleOf(v.key, v.name)}</Link><small>{date(v.at)}</small></li>))}
        </aside>
      </div>
    </div>
  );
}
function ReadyCard({ id }: { id: ReadyKey }) {
  const { t } = useI18n(), r = t.report, { dataset, period } = READY_REPORTS[id], { preset } = useReportText(dataset);
  return <Tile to={`/reports/ready/${id}`} icon={READY_ICONS[id]} title={r.readyMade[id].title} about={r.readyMade[id].who} footer={`${r.datasets[dataset].name} · ${preset(period.preset)}`} />;
}
function Tile({ to, icon: Icon, title, about, footer }: { to: string; icon: LucideIcon; title: string; about: string; footer?: string }) {
  const { t, locale } = useI18n(), Go = locale === 'ar' ? ChevronLeft : ChevronRight;
  return <Link className="card report-tile" to={to}><span className="tile"><Icon /></span><div><h3>{title}</h3><p className="muted">{about}</p></div>{footer && <footer><span>{footer}</span><span className="go">{t.report.open}<Go /></span></footer>}</Link>;
}
/** A new report starts from its data. */
export function NewReportPage() {
  const { t } = useI18n(), r = t.report, { permissions } = useSignedIn(), allowed: DatasetKey[] = DATASET_KEYS.filter((d) => DATASETS[d] && mayRead(d, permissions));
  return (
    <div className="report-page">
      <PageHead title={r.pickData} about={r.pickNote} back={{ to: '/reports', label: r.title }} />
      <div className="cards">{allowed.map((d) => <Tile key={d} to={`/reports/new/${d}`} icon={DATASET_ICONS[d]} title={r.datasets[d].name} about={r.datasets[d].about} />)}</div>
    </div>
  );
}
