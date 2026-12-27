import { entrySchema, entryTotals } from '@mostakhlas/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { today } from '../../shared/text.ts';
import { ComboField } from '../../shared/ui/ComboField.tsx';
import { TextField } from '../../shared/ui/fields.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { MoneyField } from '../../shared/ui/MoneyField.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import { useAccounts } from './useAccounts.ts';

interface Line { key: number; accountId: number | null; debit: number | null; credit: number | null }
let keys = 0;
const blank = (): Line => ({ key: ++keys, accountId: null, debit: null, credit: null });

/** An entry for what transactions do not cover. It is saved only when both sides are equal. */
export function EntryForm({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const { t, pick } = useI18n(), a = t.accounting, accounts = (useAccounts().data ?? []).filter((x) => x.manual), [requestKey] = useState(() => crypto.randomUUID());
  const f = useForm(entrySchema, { date: today(), description: '', lines: [blank(), blank()] }, async (v) => { await api.post('/accounting/journal', { ...v, requestKey }); onDone(); });
  const { lines } = f.values, { debit, credit } = entryTotals(lines), change = (i: number, more: Partial<Line>) => f.patch({ lines: lines.map((l, n) => (n === i ? { ...l, ...more } : l)) });
  const cell = <K extends keyof Line>(i: number, name: K) => ({ name: `lines.${i}.${name}`, value: lines[i]![name], error: f.fields[`lines.${i}.${name}`], onBlur: () => {} });
  const inLines = Object.keys(f.fields).some((k) => k.startsWith('lines.'));
  return (
    <RecordDialog wide title={a.add} state={f} onClose={onClose} summary={<p className="sum"><span>{a.debit} <strong><Money value={debit} /></strong></span><span>{a.credit} <strong><Money value={credit} /></strong></span>{debit !== credit && <span className="negative">{a.difference} <strong><Money value={Math.abs(debit - credit)} /></strong></span>}</p>}>
      <p className="muted">{a.entryNote}</p>
      <div className="two"><TextField {...f.field('date')} type="date" label={t.fields.date} /><TextField {...f.field('description')} label={t.fields.description} autoFocus /></div>
      <div className="lines entry-lines">
        {lines.map((l, i) => (
          <div className="line" key={l.key}>
            <ComboField {...cell(i, 'accountId')} onChange={(accountId) => change(i, { accountId })} label={a.account} options={accounts.map((x) => ({ value: x.id, label: pick(x.name, x.nameEn), detail: a.types[x.type] }))} />
            <MoneyField {...cell(i, 'debit')} onChange={(v) => change(i, { debit: v, ...(v && { credit: null }) })} label={a.debit} />
            <MoneyField {...cell(i, 'credit')} onChange={(v) => change(i, { credit: v, ...(v && { debit: null }) })} label={a.credit} />
            <button type="button" className="icon" aria-label={`${a.removeLine} ${i + 1}`} title={a.removeLine} disabled={lines.length <= 2} onClick={() => f.set('lines', lines.filter((x) => x !== l))}><Trash2 /></button>
          </div>
        ))}
        {f.fields.lines && !inLines && <p className="field-error" role="alert">{t.fieldErrors[f.fields.lines]}</p>}
        <div><button type="button" onClick={() => f.set('lines', [...lines, blank()])}><Plus />{a.addLine}</button></div>
      </div>
    </RecordDialog>
  );
}
