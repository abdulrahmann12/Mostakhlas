import { type ContractDetail, type ContractOptions, contractSchema, lineValue } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { type ComboOption, ComboField } from '../../shared/ui/ComboField.tsx';
import { TextField } from '../../shared/ui/fields.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { MoneyField, NumberField } from '../../shared/ui/MoneyField.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';

interface Line { key: number; id: number | null; description: string; unit: string; qty: number | null; rate: number | null }
let keys = 0;
const blank = (): Line => ({ key: ++keys, id: null, description: '', unit: '', qty: null, rate: null });
const valueOf = (l: { qty: number | null; rate: number | null }) => (l.qty !== null && l.rate !== null ? lineValue(l.qty, l.rate) : 0);

/** Who does what, for how much. The lines come back in every statement. */
export function ContractForm({ contract, projectId, partyId, onDone, onClose }: { contract: ContractDetail | null; projectId?: number; partyId?: number; onDone: (id: number) => void; onClose: () => void }) {
  const { t, pick } = useI18n(), options = useQuery({ queryKey: ['/contracts', 'options'], queryFn: () => api.get<ContractOptions>('/contracts/options') }).data;
  const start = { projectId: contract?.projectId ?? projectId ?? null, partyId: contract?.partyId ?? partyId ?? null, workItemId: contract?.workItemId ?? null, lines: contract ? contract.lines.map((l): Line => ({ ...l, key: ++keys, unit: l.unit ?? '' })) : [blank()] };
  const f = useForm(contractSchema, start, async (v) => { onDone((await (contract ? api.put<{ id: number }>(`/contracts/${contract.id}`, { ...v, version: contract.version }) : api.post<{ id: number }>('/contracts', v))).id); });
  const { lines } = f.values, change = (i: number, more: Partial<Line>) => f.patch({ lines: lines.map((l, n) => (n === i ? { ...l, ...more } : l)) });
  const cell = <K extends keyof Line>(i: number, name: K) => ({ name: `lines.${i}.${name}`, value: lines[i]![name], error: f.fields[`lines.${i}.${name}`], onBlur: () => {}, onChange: (value: Line[K]) => change(i, { [name]: value }) });
  /** Keeps the current choice even if it was archived since. */
  const keep = (list: ComboOption[], id: number | undefined, label: string | undefined) => (id && !list.some((o) => o.value === id) ? [...list, { value: id, label: label! }] : list);
  return (
    <RecordDialog wide title={contract ? t.editTitle.contracts : t.addNew.contracts} state={f} onClose={onClose} summary={<p className="sum"><span>{t.contract.agreed} <strong><Money value={lines.reduce((sum, l) => sum + valueOf(l), 0)} /></strong></span></p>}>
      <div className="two">
        <ComboField {...f.field('partyId')} label={t.tx.contractor} options={keep((options?.contractors ?? []).map((x) => ({ value: x.id, label: x.name })), contract?.partyId, contract?.partyName)} />
        <ComboField {...f.field('projectId')} label={t.fields.projectId} options={keep((options?.projects ?? []).map((x) => ({ value: x.id, label: x.name, detail: x.clientName })), contract?.projectId, contract?.projectName)} />
        <ComboField {...f.field('workItemId')} label={t.fields.workItemId} options={keep((options?.workItems ?? []).map((x) => ({ value: x.id, label: pick(x.name, x.nameEn) })), contract?.workItemId, contract?.workItemName)} />
      </div>
      <div className="lines contract">
        {lines.map((l, i) => (
          <div className="line" key={l.key}>
            <TextField {...cell(i, 'description')} label={t.fields.description} />
            <TextField {...cell(i, 'unit')} label={t.fields.unit} />
            <NumberField {...cell(i, 'qty')} label={t.fields.qty} decimals={3} />
            <MoneyField {...cell(i, 'rate')} label={t.fields.rate} />
            <div className="out"><span>{t.contract.lineTotal}</span><strong><Money value={valueOf(l)} /></strong></div>
            <button type="button" className="icon" aria-label={`${t.contract.removeLine} ${i + 1}`} title={t.contract.removeLine} disabled={lines.length === 1} onClick={() => f.set('lines', lines.filter((x) => x !== l))}><Trash2 /></button>
          </div>
        ))}
        {f.fields.lines && !lines.some((_, i) => Object.keys(f.fields).some((k) => k.startsWith(`lines.${i}.`))) && <p className="field-error">{t.fieldErrors[f.fields.lines]}</p>}
        <div><button type="button" onClick={() => f.set('lines', [...lines, blank()])}><Plus />{t.contract.addLine}</button></div>
      </div>
    </RecordDialog>
  );
}
