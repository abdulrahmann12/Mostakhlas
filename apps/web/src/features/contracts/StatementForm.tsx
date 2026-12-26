import { type ContractDetail, type ContractStatement, linesAt, percent, quantity, statementInputSchema } from '@mostakhlas/shared';
import { z } from 'zod';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { today } from '../../shared/text.ts';
import { TextField } from '../../shared/ui/fields.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { NumberField } from '../../shared/ui/MoneyField.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';

/** An empty quantity means nothing new was done. */
const formSchema = statementInputSchema.extend({ lines: z.array(z.object({ lineId: z.number(), qty: quantity.nullable().transform((v) => v ?? 0), payout: percent })) });

export function StatementForm({ contract, statement, onDone, onClose }: { contract: ContractDetail; statement: ContractStatement | null; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), c = t.contract, others = contract.statements.filter((s) => s.id !== statement?.id);
  const latest = linesAt(contract.lines, others, statement?.date ?? today());
  const start = { date: statement?.date ?? today(), lines: contract.lines.map((l, i) => { const mine = statement?.lines.find((x) => x.lineId === l.id); return { lineId: l.id, qty: mine?.qty || null, payout: (mine?.payout ?? (latest[i]!.total ? latest[i]!.payout : 100)) as number | null }; }) };
  const f = useForm(formSchema, start, async (v) => { const path = `/contracts/${contract.id}/statements`; await (statement ? api.put(`${path}/${statement.id}`, { ...v, version: statement.version }) : api.post(path, v)); onDone(); });
  const { lines, date } = f.values, change = (i: number, more: object) => f.patch({ lines: lines.map((l, n) => (n === i ? { ...l, ...more } : l)) });
  // The same sums as the server, on what is typed so far.
  const rows = linesAt(contract.lines, [...others, { id: 0, date, version: 0, lines: lines.map((l) => ({ lineId: l.lineId, qty: l.qty ?? 0, payout: l.payout ?? 0 })) }], date);
  const value = rows.reduce((sum, r) => sum + r.value, 0), paid = contract.payments.filter((p) => p.date <= date).reduce((sum, p) => sum + p.amount, 0);
  return (
    <RecordDialog wide title={statement ? `${c.editStatement} ${statement.number}` : c.newStatement} state={f} onClose={onClose}
      summary={<p className="sum"><span>{c.value} <strong><Money value={value} /></strong></span><span>{c.paidUntil} <strong><Money value={paid} /></strong></span><span>{c.dueNow} <strong><Money value={value - paid} /></strong></span></p>}>
      <div className="two"><TextField {...f.field('date')} label={t.fields.date} type="date" min="2026-01-01" max={today()} /></div>
      <div className="lines statement">
        {contract.lines.map((l, i) => {
          const row = rows[i]!, over = row.total > l.qty;
          return (
            <div className="line" key={l.id}>
              <div className="what"><strong>{l.description}</strong><span className="sub">{c.contracted(`${l.qty} ${l.unit ?? ''}`)}</span></div>
              <div className="out"><span>{c.previous}</span><bdi>{row.previous}</bdi></div>
              <NumberField name={`lines.${i}.qty`} value={lines[i]!.qty} error={f.fields[`lines.${i}.qty`]} onBlur={() => {}} onChange={(qty) => change(i, { qty })} label={c.current} decimals={3} hint={over ? `${c.total} ${row.total}` : undefined} />
              <NumberField name={`lines.${i}.payout`} value={lines[i]!.payout} error={f.fields[`lines.${i}.payout`]} onBlur={() => {}} onChange={(payout) => change(i, { payout })} label={t.fields.payout} />
              <div className="out"><span>{c.amount}</span><strong><Money value={row.value} /></strong></div>
            </div>
          );
        })}
        {f.fields.lines && !Object.keys(f.fields).some((k) => k.startsWith('lines.')) && <p className="field-error" role="alert">{t.fieldErrors[f.fields.lines]}</p>}
      </div>
    </RecordDialog>
  );
}
