import { Plus, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useRoles } from './useRoles.ts';

export function RolesPage() {
  const { t, pick } = useI18n(), { can } = useSession(), { data, error, refetch } = useRoles();
  return (
    <>
      <PageHead title={t.modules.roles} about={t.about.roles}>{can('roles.create') && <Link className="button primary" to="/roles/new"><Plus />{t.addNew.roles}</Link>}</PageHead>
      {error && !data ? <LoadError error={error} retry={() => void refetch()} /> : !data ? <Skeleton /> : (
        <div className="cards">
          {data.map((r) => (
            <Link className="card" key={r.id} to={`/roles/${r.id}`}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span className="tile"><ShieldCheck /></span>{r.key && <span className="badge">{t.roles.system}</span>}</div>
              <h2>{pick(r.nameAr, r.nameEn)}</h2>
              <footer><span>{r.isAdmin ? t.roles.everything : t.roles.count(r.permissions.length)}</span><span>{t.roles.people(r.userCount)}</span></footer>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
