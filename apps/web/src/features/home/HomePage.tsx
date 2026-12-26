import type { AuditEntry, Page } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { type AppModule, MODULES } from '../../app/modules.ts';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession, useSignedIn } from '../../shared/session.tsx';
import { Empty, LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { AlertsSummary } from '../alerts/AlertsPage.tsx';
import { MyProjects } from '../projects/MyProjects.tsx';
import { Balances } from '../custody/Balances.tsx';
import { MyCustody } from '../transactions/MyCustody.tsx';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';
import { ActivityList } from '../activity/ActivityList.tsx';

export function HomePage() {
  const { t, date } = useI18n(), { can } = useSession(), { user } = useSignedIn(), now = new Date(), { create } = useTransactionDialogs();
  const counted = MODULES.filter((m) => m.group === 'records' && m.permission && can(m.permission));
  const greeting = now.getHours() < 12 ? t.home.morning : t.home.evening;
  return (
    <>
      <PageHead title={greeting(user.name.split(' ')[0]!)} about={date(now.toISOString())}>{can('transactions.create') && <button className="primary" onClick={() => create()}><Plus />{t.tx.add}</button>}</PageHead>
      {can('ownCustody.view') && !can('transactions.view') && <MyCustody />}
      {can('ownProjects.view') && !can('projects.view') && <MyProjects />}
      {can('cashAccounts.view') && <Balances />}
      {can('alerts.view') && <AlertsSummary />}
      {counted.length > 0 && <div className="cards section">{counted.map((m) => <CountCard key={m.key} module={m} />)}</div>}
      {can('audit.view') && <Latest />}
    </>
  );
}
function CountCard({ module: { key, path, icon: Icon } }: { module: AppModule }) {
  const { t } = useI18n(), { data } = useQuery({ queryKey: ['count', path], queryFn: () => api.get<Page<unknown>>(path + '?pageSize=1') });
  return <Link className="card home-card" to={path}><span className="tile"><Icon /></span><div><strong>{data?.total ?? '–'}</strong><span className="muted">{t.modules[key]}</span></div></Link>;
}
function Latest() {
  const { t } = useI18n(), { data, error, refetch } = useQuery({ queryKey: ['activity', 'latest'], queryFn: () => api.get<Page<AuditEntry>>('/activity?pageSize=5') });
  return (
    <section className="section">
      <header><h2>{t.home.latest}</h2><Link className="link" to="/activity">{t.home.seeAll}</Link></header>
      <div className="card">{error && !data ? <LoadError error={error} retry={() => void refetch()} /> : !data ? <Skeleton rows={4} /> : data.items.length ? <ActivityList items={data.items} /> : <Empty text={t.home.nothing} />}</div>
    </section>
  );
}
