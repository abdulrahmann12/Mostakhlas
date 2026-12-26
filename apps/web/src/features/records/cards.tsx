import type { ClientCard, PartyCard } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Meter } from '../../shared/ui/Meter.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead } from '../../shared/ui/page.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { ContractForm } from '../contracts/ContractForm.tsx';
import { ContractTable } from '../contracts/ContractTable.tsx';
import { OpeningNotice } from '../projects/ProjectPage.tsx';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';

export function ClientPage() {
  const { t } = useI18n(), p = t.project, id = Number(useParams().id), query = useQuery({ queryKey: ['/clients', id], queryFn: () => api.get<ClientCard>(`/clients/${id}/card`) });
  return (
    <Loaded query={query}>{({ client, projects }) => {
      /** Left to collect: the rest of a fixed contract, or what is owed now on a percentage one. */
      const left = (x: (typeof projects)[number]) => (x.contractType === 'FIXED' ? x.remaining : Math.max(0, -x.clientBalance!)), sum = (of: (x: (typeof projects)[number]) => number | null) => projects.reduce((all, x) => all + (of(x) ?? 0), 0);
      return (
        <>
          <PageHead title={client.name} about={[client.phone, client.notes].filter(Boolean).join(' · ')} back={{ to: '/clients', label: t.modules.clients }} />
          <div className="stack"><OpeningNotice projects={projects} />
          <section className="card">{!projects.length ? <Empty text={p.none} /> : (
            <DataTable rows={projects} faded={() => false} columns={[
              { key: 'name', label: t.fields.projectId, cell: (x) => <><Link className="link" to={`/projects/${x.id}`}>{x.name}</Link><span className="sub">{[t.contractTypes[x.contractType], x.closed && p.closed].filter(Boolean).join(' · ')}</span></> },
              { key: 'value', label: p.value, number: true, cell: (x) => (x.value === null ? <span className="muted">{x.contractType === 'FIXED' ? '–' : p.byCost}</span> : <Money value={x.value} />) },
              { key: 'paid', label: p.paid, number: true, cell: (x) => <Money value={x.paid} /> }, { key: 'left', label: p.left, number: true, cell: (x) => { const v = left(x); return v === null ? '–' : <strong><Money value={v} /></strong>; } },
              { key: 'progress', label: p.progress, cell: (x) => <Meter value={x.progress} label={p.progress} /> },
            ]} totals={projects.length > 1 ? { name: p.total, value: <Money value={sum((x) => x.value)} />, paid: <Money value={sum((x) => x.paid)} />, left: <Money value={sum(left)} /> } : undefined} />
          )}{projects.some((x) => x.vatEnabled) && <p className="note">{p.paid}: {p.noVat}</p>}</section></div>
        </>
      );
    }}</Loaded>
  );
}
export function PartyPage() {
  const { t } = useI18n(), s = t.supplierCard, { can } = useSession(), { create } = useTransactionDialogs(), navigate = useNavigate(), saved = useSaved(), [adding, setAdding] = useState(false);
  const id = Number(useParams().id), query = useQuery({ queryKey: ['/parties', id], queryFn: () => api.get<PartyCard>(`/parties/${id}/card`) });
  return (
    <Loaded query={query}>{({ party, contracts, suppliers }) => {
      const active = !party.archivedAt, owed = suppliers?.filter((x) => x.due > 0), sum = (key: 'invoiced' | 'paid' | 'due') => suppliers!.reduce((all, x) => all + x[key], 0);
      return (
        <>
          <PageHead title={party.name} about={[t.partyTypes[party.type], party.phone, party.notes].filter(Boolean).join(' · ')} back={{ to: `/parties?type=${party.type}`, label: t.modules.parties }}>
            {can('transactions.view') && party.type !== 'EMPLOYEE' && <Link className="button" to={`/transactions?party=${party.id}`}>{t.project.all}</Link>}
            {active && party.type === 'SUPPLIER' && can('transactions.create') && <><button onClick={() => create({ type: 'SUPPLIER_PAYMENT', values: owed?.length === 1 ? { partyId: party.id, projectId: owed[0]!.projectId } : undefined })}><Wallet />{s.pay}</button><button className="primary" onClick={() => create({ type: 'SUPPLIER_INVOICE', values: { partyId: party.id } })}><Plus />{s.invoice}</button></>}
            {active && party.type === 'CONTRACTOR' && can('contracts.create') && <button className="primary" onClick={() => setAdding(true)}><Plus />{t.addNew.contracts}</button>}
          </PageHead>
          {contracts && <section className="card">{contracts.length ? <ContractTable rows={contracts} by="project" /> : <Empty text={t.contract.noneFound} />}</section>}
          {suppliers && <section className="card">{!suppliers.length ? <Empty text={s.none} /> : (
            <DataTable rows={suppliers.map((x) => ({ ...x, id: x.projectId ?? 0 }))} columns={[
              { key: 'name', label: t.fields.projectId, cell: (x) => (x.projectId === null ? s.opening : can('projects.view') ? <Link className="link" to={`/projects/${x.projectId}?tab=contracts`}>{x.projectName}</Link> : x.projectName) },
              { key: 'invoiced', label: s.invoiced, number: true, cell: (x) => <Money value={x.invoiced} /> }, { key: 'paid', label: s.paid, number: true, cell: (x) => <Money value={x.paid} /> }, { key: 'due', label: s.due, number: true, cell: (x) => <strong><Money value={x.due} /></strong> },
            ]} totals={suppliers.length > 1 ? { name: t.project.total, invoiced: <Money value={sum('invoiced')} />, paid: <Money value={sum('paid')} />, due: <Money value={sum('due')} /> } : undefined} />)}</section>}
          {adding && <ContractForm contract={null} partyId={party.id} onClose={() => setAdding(false)} onDone={(contractId) => { saved(); void navigate(`/contracts/${contractId}`); }} />}
        </>
      );
    }}</Loaded>
  );
}
