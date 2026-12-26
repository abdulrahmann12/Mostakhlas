import { type Client, PARTY_TYPES, type Page, type Party, type PartyType, type Stored, type TreeItem, clientSchema, partySchema, workItemSchema } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { ChoiceField, SelectField, TextArea, TextField } from '../../shared/ui/fields.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from './RecordDialog.tsx';

export interface FormProps<T> { row: T | null; onDone: () => void; onClose: () => void }

const save = (endpoint: string, row: Stored | null, values: object) => (row ? api.put(`${endpoint}/${row.id}`, { ...values, version: row.version }) : api.post(endpoint, values));

export function ClientForm({ row, onDone, onClose }: FormProps<Client>) {
  const { t } = useI18n();
  const f = useForm(clientSchema, { name: row?.name ?? '', phone: row?.phone ?? '', notes: row?.notes ?? '' }, async (v) => { await save('/clients', row, v); onDone(); });
  return (
    <RecordDialog title={row ? t.editTitle.clients : t.addNew.clients} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.name} autoFocus />
      <TextField {...f.field('phone')} label={t.fields.phone} optional type="tel" dir="ltr" />
      <TextArea {...f.field('notes')} label={t.fields.notes} optional />
    </RecordDialog>
  );
}
export function PartyForm({ row, onDone, onClose, defaultType }: FormProps<Party> & { defaultType: PartyType }) {
  const { t } = useI18n();
  const f = useForm(partySchema, { name: row?.name ?? '', type: row?.type ?? defaultType, phone: row?.phone ?? '', notes: row?.notes ?? '' }, async (v) => { await save('/parties', row, v); onDone(); });
  return (
    <RecordDialog title={row ? t.editTitle.parties : t.addNew.parties} state={f} onClose={onClose}>
      <ChoiceField {...f.field('type')} label={t.fields.type} options={PARTY_TYPES.map((value) => ({ value, label: t.partyTypes[value] }))} />
      <TextField {...f.field('name')} label={t.fields.name} autoFocus />
      <TextField {...f.field('phone')} label={t.fields.phone} optional type="tel" dir="ltr" />
      <TextArea {...f.field('notes')} label={t.fields.notes} optional />
    </RecordDialog>
  );
}

/** Every item of a two-level list, archived ones too, because an active item can have an archived parent. */
export function useTree(endpoint: string): TreeItem[] {
  const load = async () => (await Promise.all([false, true].map((archived) => api.get<Page<TreeItem>>(`${endpoint}?pageSize=200&archived=${archived}`)))).flatMap((page) => page.items);
  return useQuery({ queryKey: [endpoint, 'all'], queryFn: load }).data ?? [];
}
export function TreeForm({ row, onDone, onClose, module, endpoint }: FormProps<TreeItem> & { module: 'workItems' | 'categories'; endpoint: string }) {
  const { t, pick } = useI18n(), all = useTree(endpoint), hasChildren = !!row && all.some((x) => x.parentId === row.id);
  const f = useForm(workItemSchema, { name: row?.name ?? '', nameEn: row?.nameEn ?? '', parentId: row?.parentId ?? null }, async (v) => { await save(endpoint, row, v); onDone(); });
  const parents = all.filter((x) => x.id !== row?.id && x.parentId === null && (!x.archivedAt || x.id === row?.parentId)).map((x) => ({ value: x.id, label: pick(x.name, x.nameEn) }));
  return (
    <RecordDialog title={row ? t.editTitle[module] : t.addNew[module]} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.nameAr} autoFocus />
      <TextField {...f.field('nameEn')} label={t.fields.nameEn} optional dir="ltr" />
      {!hasChildren && <SelectField {...f.field('parentId')} label={t.fields.parentId} optional options={parents} emptyLabel={t.common.none} />}
    </RecordDialog>
  );
}
