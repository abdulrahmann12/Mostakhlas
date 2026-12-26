import type { ContractRow } from '@mostakhlas/shared';
import { Link } from 'react-router';
import { useI18n } from '../../shared/i18n/index.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable } from '../../shared/ui/page.tsx';

/** What is due to a contractor. Below zero they were paid too much. */
export function Due({ value }: { value: number }) {
  const { t } = useI18n();
  return value < 0 ? <span className="negative">{t.contract.over} <Money value={-value} /></span> : <Money value={value} />;
}
/** Contracts named by contractor on a project page, and by site on a contractor's page. */
export function ContractTable({ rows, by, dim, total = true }: { rows: ContractRow[]; by: 'party' | 'project' | 'both'; dim?: boolean; total?: boolean }) {
  const { t, pick } = useI18n(), c = t.contract, sum = (key: 'agreed' | 'value' | 'paid' | 'due') => rows.reduce((all, r) => all + r[key], 0);
  return (
    <DataTable rows={rows} dim={dim} over={(r) => r.due < 0} columns={[
      { key: 'name', label: by === 'project' ? c.site : t.tx.contractor, cell: (r) => <><Link className="link" to={`/contracts/${r.id}`}>{by === 'project' ? r.projectName : r.partyName}</Link><span className="sub">{[by === 'both' && r.projectName, pick(r.workItemName, r.workItemNameEn)].filter(Boolean).join(' · ')}</span></> },
      { key: 'agreed', label: c.agreed, number: true, cell: (r) => <Money value={r.agreed} /> },
      { key: 'value', label: c.value, number: true, cell: (r) => <Money value={r.value} /> },
      { key: 'paid', label: c.paid, number: true, cell: (r) => <Money value={r.paid} /> },
      { key: 'due', label: c.due, number: true, cell: (r) => <strong><Due value={r.due} /></strong> },
    ]} totals={total && rows.length > 1 ? { name: t.project.total, agreed: <Money value={sum('agreed')} />, value: <Money value={sum('value')} />, paid: <Money value={sum('paid')} />, due: <Due value={sum('due')} /> } : undefined} />
  );
}
