import type { OwnProject } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Meter } from '../../shared/ui/Meter.tsx';
import { PageHead } from '../../shared/ui/page.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { ProgressForm } from './forms.tsx';

export function MyProjectsPage() {
  const { t } = useI18n();
  return <><PageHead title={t.modules.ownProjects} about={t.about.ownProjects} /><MyProjects /></>;
}
/** For an engineer on site: each project they are on, and one button to record progress. */
export function MyProjects() {
  const { t } = useI18n(), p = t.project, { can } = useSession(), saved = useSaved(), [recording, setRecording] = useState<number | null>(null);
  const query = useQuery({ queryKey: ['/projects', 'mine'], queryFn: () => api.get<OwnProject[]>('/projects/mine') });
  return (
    <Loaded query={query}>{(projects) => (
      <>
        {!projects.length ? <section className="card"><Empty icon={Building2} text={p.noOwn} /></section> : (
          <div className="cards">{projects.map((x) => (
            <section key={x.id} className="card">
              <div><h2><Link className="link" to={`/projects/${x.id}`}>{x.name}</Link></h2><p className="muted">{[x.clientName, x.location].filter(Boolean).join(' · ')}</p></div>
              <div><small>{p.progress}</small><Meter value={x.progress} label={p.progress} /></div>
              {x.expected > 0 && <div><small>{p.spent}</small><Meter value={(x.cost / x.expected) * 100} label={p.spent} /></div>}
              {can('ownProjects.create') && <button onClick={() => setRecording(x.id)}><Plus />{p.addProgress}</button>}
            </section>))}</div>
        )}
        {recording && <ProgressForm projectId={recording} row={null} onClose={() => setRecording(null)} onDone={() => { setRecording(null); saved(); }} />}
      </>
    )}</Loaded>
  );
}
