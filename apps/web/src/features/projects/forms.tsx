import { BOQ_KINDS, type BoqKind, type BoqVersion, type CostItem, type ProgressEntry, type ProjectOptions, boqSchema, budgetSchema, engineersSchema, progressSchema } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { today } from '../../shared/text.ts';
import { ComboField } from '../../shared/ui/ComboField.tsx';
import { ChoiceField, TextField } from '../../shared/ui/fields.tsx';
import { MoneyField, NumberField } from '../../shared/ui/MoneyField.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';

interface Props<T> { projectId: number; row: T | null; onDone: () => void; onClose: () => void }
const save = (path: string, id: number | null | undefined, version: number | null | undefined, values: object) => (id ? api.put(`${path}/${id}`, { ...values, version }) : api.post(path, values));
const useOptions = () => useQuery({ queryKey: ['/projects', 'options'], queryFn: () => api.get<ProjectOptions>('/projects/options') }).data;

export function BoqForm({ projectId, row, onDone, onClose, first }: Props<BoqVersion> & { /** Nothing is recorded yet, so this is the original. */ first: boolean }) {
  const { t } = useI18n(), p = t.project;
  const f = useForm(boqSchema, { kind: (row?.kind ?? (first ? 'ORIGINAL' : 'ADDENDUM')) as BoqKind, amount: row?.amount ?? null, date: row?.date ?? today(), note: row?.note ?? '' }, async (v) => { await save(`/projects/${projectId}/boq`, row?.id, row?.version, v); onDone(); });
  const amendment = f.values.kind === 'AMENDMENT';
  return (
    <RecordDialog title={row ? p.editBoq : first ? p.firstBoq : p.addBoq} state={f} onClose={onClose}>
      {!first && row?.kind !== 'ORIGINAL' && <ChoiceField {...f.field('kind')} label={t.fields.kind} options={BOQ_KINDS.filter((k) => k !== 'ORIGINAL').map((value) => ({ value, label: t.boqKinds[value] }))} />}
      <MoneyField {...f.field('amount')} label={t.fields.amount} large autoFocus unit={t.tx.currency} signed={amendment} hint={amendment ? p.amendmentNote : undefined} />
      <TextField {...f.field('date')} label={t.fields.date} type="date" />
      <TextField {...f.field('note')} label={t.fields.note} optional />
    </RecordDialog>
  );
}
export function BudgetForm({ projectId, row, onDone, onClose }: Props<CostItem>) {
  const { t, pick } = useI18n(), items = useOptions()?.workItems ?? [];
  const f = useForm(budgetSchema, { workItemId: row?.workItemId ?? null, materials: (row?.expectedMaterials ?? 0) as number | null, labour: (row?.expectedLabour ?? 0) as number | null, reason: '' }, async (v) => { await save(`/projects/${projectId}/budget`, row?.budgetId, row?.budgetVersion, v); onDone(); });
  return (
    <RecordDialog title={row ? `${row.budgetId ? t.project.editBudget : t.project.setBudget}: ${pick(row.name, row.nameEn)}` : t.project.setBudget} state={f} onClose={onClose}>
      {!row && <ComboField {...f.field('workItemId')} label={t.fields.workItemId} options={items.map((x) => ({ value: x.id, label: pick(x.name, x.nameEn) }))} />}
      <MoneyField {...f.field('materials')} label={t.fields.materials} unit={t.tx.currency} />
      <MoneyField {...f.field('labour')} label={t.fields.labour} unit={t.tx.currency} />
      {row?.budgetId && <TextField {...f.field('reason')} label={t.fields.reason} optional />}
    </RecordDialog>
  );
}
export function ProgressForm({ projectId, row, onDone, onClose }: Props<ProgressEntry>) {
  const { t } = useI18n();
  const f = useForm(progressSchema, { percent: row?.percent ?? null, date: row?.date ?? today() }, async (v) => { await save(`/projects/${projectId}/progress`, row?.id, row?.version, v); onDone(); });
  return (
    <RecordDialog title={row ? t.project.editProgress : t.project.addProgress} state={f} onClose={onClose}>
      <NumberField {...f.field('percent')} label={t.fields.percent} hint={t.project.progressNote} large autoFocus unit="%" />
      <TextField {...f.field('date')} label={t.fields.date} type="date" min="2026-01-01" max={today()} />
    </RecordDialog>
  );
}
export function EngineersForm({ projectId, chosen, onDone, onClose }: { projectId: number; chosen: { id: number; name: string }[]; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), options = useOptions()?.engineers ?? [], all = [...options, ...chosen.filter((c) => !options.some((o) => o.id === c.id))];
  const f = useForm(engineersSchema, { userIds: chosen.map((c) => c.id) }, async (v) => { await api.put(`/projects/${projectId}/engineers`, v); onDone(); }), { userIds } = f.values;
  return (
    <RecordDialog title={t.project.editTeam} state={f} onClose={onClose}>
      <p className="muted">{t.project.teamNote}</p>
      {all.length ? <div className="checks">{all.map((u) => <label key={u.id}><input type="checkbox" checked={userIds.includes(u.id)} onChange={(e) => f.set('userIds', e.target.checked ? [...userIds, u.id] : userIds.filter((id) => id !== u.id))} />{u.name}</label>)}</div> : <p>{t.project.noEngineers}</p>}
    </RecordDialog>
  );
}
