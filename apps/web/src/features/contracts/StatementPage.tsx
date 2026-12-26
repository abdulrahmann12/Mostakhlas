import type { ContractDetail, ContractStatement } from '@mostakhlas/shared';
import { Printer } from 'lucide-react';
import { useParams } from 'react-router';
import { useI18n } from '../../shared/i18n/index.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable, PageHead } from '../../shared/ui/page.tsx';
import { useContract } from './ContractPage.tsx';

/** One statement as it stood on its date, ready to print and sign. */
export function StatementPage() {
  const { t } = useI18n(), params = useParams();
  return <Loaded query={useContract(Number(params.id))}>{(contract) => { const s = contract.statements.find((x) => x.id === Number(params.statementId)); return s ? <Sheet k={contract} s={s} /> : <Empty text={t.errors.not_found} />; }}</Loaded>;
}
function Sheet({ k, s }: { k: ContractDetail; s: ContractStatement }) {
  const { t, pick, date } = useI18n(), c = t.contract, rows = s.rows.map((r) => ({ ...r, ...k.lines.find((l) => l.id === r.lineId)!, done: r.qty })), payments = k.payments.filter((p) => p.date <= s.date);
  return (
    <>
      <PageHead title={`${c.statementN(s.number)}: ${k.partyName}`} about={`${k.projectName} · ${pick(k.workItemName, k.workItemNameEn)} · ${date(s.date)}`} back={{ to: `/contracts/${k.id}`, label: k.partyName }}><button className="primary" onClick={() => print()}><Printer />{c.print}</button></PageHead>
      <section className="card">
        <DataTable rows={rows} columns={[
          { key: 'description', label: t.fields.description, cell: (r) => r.description }, { key: 'unit', label: t.fields.unit, cell: (r) => r.unit }, { key: 'rate', label: t.fields.rate, number: true, cell: (r) => <Money value={r.rate} /> },
          { key: 'previous', label: c.previous, number: true, cell: (r) => <bdi>{r.previous}</bdi> }, { key: 'current', label: c.current, number: true, cell: (r) => <bdi>{r.done}</bdi> }, { key: 'total', label: c.total, number: true, cell: (r) => <bdi>{r.total}</bdi> },
          { key: 'payout', label: c.payout, number: true, cell: (r) => (r.total ? <bdi>{r.payout}%</bdi> : '–') }, { key: 'value', label: c.amount, number: true, cell: (r) => <strong><Money value={r.value} /></strong> },
        ]} />
        <dl className="figures"><div><dt>{c.value}</dt><dd><Money value={s.value} /></dd></div><div><dt>{c.paidUntil}</dt><dd><Money value={s.paid} /></dd></div><div><dt>{c.dueNow}</dt><dd><Money value={s.due} /></dd></div></dl>
      </section>
      {payments.length > 0 && <section className="section card"><div className="bar"><h2>{c.payments}</h2></div><ul className="rows">{payments.map((p) => <li key={p.id}><span>{date(p.date)}{(p.description || p.documentNo) && <span className="sub">{[p.description, p.documentNo].filter(Boolean).join(' · ')}</span>}</span><Money value={p.amount} /></li>)}</ul></section>}
      <div className="print-only signatures"><span>{c.sign.by}</span><span>{c.sign.accounts}</span><span>{c.sign.contractor}</span></div>
    </>
  );
}
