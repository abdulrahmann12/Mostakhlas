import type { ContractDetail, ContractStatement } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead } from '../../shared/ui/page.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';
import { useTransactionColumns } from '../transactions/TransactionsPage.tsx';
import { ContractForm } from './ContractForm.tsx';
import { StatementForm } from './StatementForm.tsx';

export const useContract = (id: number) => useQuery({ queryKey: ['/contracts', id], queryFn: () => api.get<ContractDetail>(`/contracts/${id}`) });

export function ContractPage() {
  const id = Number(useParams().id);
  return <Loaded query={useContract(id)}>{(contract) => <Contract key={id} k={contract} />}</Loaded>;
}
function Contract({ k }: { k: ContractDetail }) {
  const { t, pick, date } = useI18n(), c = t.contract, { can } = useSession(), { create } = useTransactionDialogs(), navigate = useNavigate(), saved = useSaved(), [dialog, setDialog] = useState<ReactNode>(null);
  const columns = useTransactionColumns<ContractDetail['payments'][number]>((x) => x), close = () => setDialog(null), done = () => { close(); saved(); };
  const editStatement = (s: ContractStatement | null) => setDialog(<StatementForm contract={k} statement={s} onClose={close} onDone={done} />);
  const removeStatement = (s: ContractStatement) => setDialog(<ConfirmDialog danger title={c.removeStatement} note={c.removeStatementNote} action={t.common.delete} onClose={close} onConfirm={async () => { await api.delete(`/contracts/${k.id}/statements/${s.id}`); done(); }} />);
  const remove = () => setDialog(<ConfirmDialog danger title={c.removeTitle} note={c.removeNote} action={t.common.delete} onClose={close} onConfirm={async () => { await api.delete(`/contracts/${k.id}`); saved(t.common.deleted, { deleted: true }); void navigate('/contracts'); }} />);
  const add = k.can.edit && <button className="primary" onClick={() => editStatement(null)}><Plus />{c.newStatement}</button>;
  return (
    <>
      <PageHead title={k.partyName} about={`${k.projectName} · ${pick(k.workItemName, k.workItemNameEn)}`} back={{ to: '/contracts', label: t.modules.contracts }}>
        {k.can.delete && <button className="icon" aria-label={c.removeTitle} title={t.common.delete} onClick={remove}><Trash2 /></button>}
        {k.can.edit && <button onClick={() => setDialog(<ContractForm contract={k} onClose={close} onDone={done} />)}><Pencil />{t.common.edit}</button>}
        {!k.projectClosed && can('transactions.create') && <button onClick={() => create({ type: 'CONTRACTOR_PAYMENT', values: { projectId: k.projectId, partyId: k.partyId, workItemId: k.workItemId, ...(k.due > 0 && { amount: k.due }) } })}><Wallet />{c.pay}</button>}
        {add}
      </PageHead>
      <section className="card">
        <dl className="figures"><div><dt>{c.agreed}</dt><dd><Money value={k.agreed} /></dd></div><div><dt>{c.value}</dt><dd><Money value={k.value} /></dd></div><div><dt>{c.paid}</dt><dd><Money value={k.paid} /></dd></div><div><dt>{k.due < 0 ? c.over : c.due}</dt><dd className={k.due < 0 ? 'negative' : undefined}><Money value={Math.abs(k.due)} /></dd></div></dl>
      </section>
      <section className="section card">
        <div className="bar"><h2>{c.statements}</h2></div>
        {!k.statements.length ? <Empty icon={ClipboardList} text={c.noStatements} /> : (
          <DataTable rows={k.statements} columns={[
            { key: 'number', label: c.statement, cell: (s) => <><Link className="link" to={`/contracts/${k.id}/statements/${s.id}`}>{c.statementN(s.number)}</Link><span className="sub">{date(s.date)}</span></> },
            { key: 'value', label: c.value, number: true, cell: (s) => <Money value={s.value} /> }, { key: 'paid', label: c.paidUntil, number: true, cell: (s) => <Money value={s.paid} /> }, { key: 'due', label: c.dueNow, number: true, cell: (s) => <strong><Money value={s.due} /></strong> },
          ]} actions={k.can.edit ? (s) => <><button className="icon" aria-label={`${t.common.edit}: ${c.statementN(s.number)}`} onClick={() => editStatement(s)}><Pencil /></button><button className="icon" aria-label={`${t.common.delete}: ${c.statementN(s.number)}`} onClick={() => removeStatement(s)}><Trash2 /></button></> : undefined} />
        )}
      </section>
      <section className="section card">
        <div className="bar"><h2>{c.works}</h2></div>
        <DataTable rows={k.lines} columns={[
          { key: 'description', label: t.fields.description, cell: (l) => l.description }, { key: 'qty', label: t.fields.qty, number: true, cell: (l) => <><bdi>{l.qty}</bdi> {l.unit}</> }, { key: 'rate', label: t.fields.rate, number: true, cell: (l) => <Money value={l.rate} /> },
          { key: 'done', label: c.total, number: true, cell: (l) => <bdi>{k.statements[0]?.rows.find((r) => r.lineId === l.id)?.total ?? 0}</bdi> },
        ]} />
      </section>
      <section className="section card">
        <div className="bar"><h2>{c.payments}</h2></div>
        {k.payments.length ? <DataTable rows={k.payments} columns={[...columns, { key: 'amount', label: t.fields.amount, number: true, cell: (x) => <strong><Money value={x.amount} /></strong> }]} /> : <Empty text={c.noPayments} />}
      </section>
      {dialog}
    </>
  );
}
