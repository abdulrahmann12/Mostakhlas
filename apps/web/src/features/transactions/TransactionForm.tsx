import { COST_TYPES, CUSTODY_TYPES, START_DATE, TRANSACTION_TYPES, TYPE_RULES, type Transaction, type TransactionGroup, type TransactionOptions, type TransactionType, transactionSchema } from '@mostakhlas/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { today } from '../../shared/text.ts';
import { type ComboOption, ComboField } from '../../shared/ui/ComboField.tsx';
import { Dialog } from '../../shared/ui/Dialog.tsx';
import { ErrorNote, LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { ChoiceField, SelectField, TextField } from '../../shared/ui/fields.tsx';
import { MoneyField } from '../../shared/ui/MoneyField.tsx';
import { Tabs } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { Effect } from './Effect.tsx';
import { PhotoPicker } from './PhotoPicker.tsx';
import type { Preset } from './TransactionDialogs.tsx';
import { upload } from './photos.ts';

const GROUPS: TransactionGroup[] = ['out', 'in', 'move', 'credit'];
const typesIn = (group: TransactionGroup) => TRANSACTION_TYPES.filter((type) => TYPE_RULES[type].group === group);

export function TransactionForm({ preset, onClose }: { preset: Preset; onClose: () => void }) {
  const { t } = useI18n(), { data, error, refetch } = useQuery({ queryKey: ['transactions', 'options'], queryFn: () => api.get<TransactionOptions>('/transactions/options'), staleTime: 0 });
  if (data) return <Loaded preset={preset} options={data} onClose={onClose} />;
  return <Dialog title={preset.edit ? t.tx.edit : t.tx.add} onClose={onClose}>{error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton rows={5} />}</Dialog>;
}

const EMPTY = { type: 'PROJECT_EXPENSE' as TransactionType, date: '', amount: null as number | null, fromId: null as number | null, custodyId: null as number | null, projectId: null as number | null, workItemId: null as number | null, partyId: null as number | null, categoryId: null as number | null, costType: 'MATERIALS' as 'MATERIALS' | 'LABOUR', documentNo: '', description: '' };
const fromTransaction = (x: Transaction) => ({ type: x.type, date: x.date, amount: x.amount, fromId: x.fromId, custodyId: x.type === 'CUSTODY_ISSUE' ? x.toId : x.type === 'CUSTODY_RETURN' ? x.fromId : null, projectId: x.projectId, workItemId: x.workItemId, partyId: x.partyId, categoryId: x.categoryId, costType: x.costType ?? 'MATERIALS', documentNo: x.documentNo ?? '', description: x.description ?? '' });

function Loaded({ preset: { type, copy, edit, values: given }, options, onClose }: { preset: Preset; options: TransactionOptions; onClose: () => void }) {
  const { t, pick, money } = useI18n(), { can } = useSession(), client = useQueryClient(), toast = useToast();
  const office = can(edit ? 'transactions.edit' : 'transactions.create');
  const [photos, setPhotos] = useState<Blob[]>([]), [saved, setSaved] = useState(0), again = useRef(false), requestKey = useRef(crypto.randomUUID());
  const source = edit ?? copy;
  const start = { ...EMPTY, date: today(), fromId: options.accounts[0]?.id ?? null, ...(type && { type }), ...given, ...(source && fromTransaction(source)), ...(copy && { date: today(), documentNo: '' }) };

  const f = useForm(transactionSchema, start, async (values) => {
    const { id } = await (edit ? api.put<{ id: number }>(`/transactions/${edit.id}`, { ...values, version: edit.version }) : api.post<{ id: number }>('/transactions', { ...values, requestKey: requestKey.current }));
    requestKey.current = crypto.randomUUID();
    const uploads = await Promise.allSettled(photos.map((photo) => upload(id, photo)));
    void client.invalidateQueries();
    toast(uploads.some((u) => u.status === 'rejected') ? t.tx.photoFailed : edit ? t.common.saved : office ? t.tx.savedOne : t.tx.sent);
    if (!again.current) return onClose();
    // The next receipt is usually from the same pile: keep the project, item, account and date.
    f.reset({ ...f.values, amount: null, documentNo: '', description: '' }); setPhotos([]); setSaved((n) => n + 1);
  });
  const v = f.values, rule = TYPE_RULES[v.type], needs = (field: string) => (rule.needs as string[]).includes(field);

  /** Keeps a choice in the list even if it was archived after this entry was made. */
  const withOld = (list: ComboOption[], id: number | null | undefined, label: string | null | undefined): ComboOption[] => (id && label && !list.some((o) => o.value === id) ? [...list, { value: id, label }] : list);
  const named = (list: { id: number; name: string; nameEn?: string | null }[]) => list.map((x) => ({ value: x.id, label: pick(x.name, x.nameEn ?? null) }));
  const projects = withOld(options.projects.map((p) => ({ value: p.id, label: p.name, detail: p.clientName })), source?.projectId, source?.projectName);
  const accounts = withOld(named(options.accounts), source?.fromId, source?.fromName), holders = options.accounts.filter((a) => a.type === 'SUB_CUSTODY');

  // A supplier is paid for one project, so both are chosen together with the amount owed.
  const debts = [...options.supplierDues, ...(edit?.type === 'SUPPLIER_PAYMENT' && !options.supplierDues.some((d) => d.partyId === edit.partyId && d.projectId === edit.projectId) ? [{ partyId: edit.partyId!, projectId: edit.projectId, amount: 0 }] : [])];
  const debtOptions = debts.map((d, i) => ({ value: i + 1, label: options.suppliers.find((s) => s.id === d.partyId)?.name ?? edit?.partyName ?? '', detail: `${options.projects.find((p) => p.id === d.projectId)?.name ?? t.tx.noProject} · ${t.tx.due} ${money(d.amount)}` }));
  const debt = debts.findIndex((d) => d.partyId === v.partyId && d.projectId === v.projectId) + 1 || null;

  // A contractor is paid for a contract, which already says the project and the work item.
  const contracts = options.contracts.map((c) => ({ value: c.id, label: c.partyName, detail: [c.projectName, pick(c.workItemName, c.workItemNameEn), c.due !== null && `${t.tx.due} ${money(c.due)}`].filter(Boolean).join(' · ') }));
  const contract = options.contracts.find((c) => c.partyId === v.partyId && c.projectId === v.projectId && c.workItemId === v.workItemId);
  // The contract of an older entry may be hidden now, because the contractor or item was archived.
  const oldContract = !contract && source?.type === 'CONTRACTOR_PAYMENT' && v.partyId === source.partyId ? [{ value: -1, label: source.partyName!, detail: source.projectName ?? '' }] : [];

  const chooseType = (next: TransactionType) => f.patch({ type: next, partyId: null, ...(next === 'SUPPLIER_PAYMENT' && { projectId: null }) });
  const choices = office ? typesIn(rule.group) : CUSTODY_TYPES;
  return (
    <Dialog title={edit ? t.tx.edit : office ? t.tx.add : t.tx.addExpense} dirty={f.dirty || photos.length > 0} onClose={onClose}>
      <form className="fields" {...f.form}>
        {saved > 0 && <p className="muted" role="status">{t.tx.savedAgain(saved)}</p>}
        {office && <Tabs full label={t.tx.kind} value={rule.group} options={GROUPS.map((value) => ({ value, label: t.tx.groups[value] }))} onChange={(group) => chooseType(typesIn(group)[0]!)} />}
        {choices.length > 1 && <div className="chips" role="group" aria-label={t.tx.kind}>{choices.map((x) => <button key={x} type="button" aria-pressed={v.type === x} onClick={() => chooseType(x)}>{t.types[x]}</button>)}</div>}
        <MoneyField key={saved} {...f.field('amount')} label={t.fields.amount} large autoFocus unit={t.tx.currency} />

        {v.type === 'SUPPLIER_PAYMENT'
          ? <ComboField name="debt" value={debt} error={f.fields.partyId} onBlur={() => {}} onChange={(i) => { const d = i ? debts[i - 1] : null; f.patch({ partyId: d?.partyId ?? null, projectId: d?.projectId ?? null }); }} label={t.tx.supplierDebt} hint={debts.length ? undefined : t.tx.noDebts} options={debtOptions} />
          : v.type === 'CONTRACTOR_PAYMENT'
          ? <ComboField name="contract" value={contract?.id ?? oldContract[0]?.value ?? null} error={f.fields.partyId ?? f.fields.projectId} onBlur={() => {}} onChange={(id) => { const c = options.contracts.find((x) => x.id === id); f.patch(c ? { partyId: c.partyId, projectId: c.projectId, workItemId: c.workItemId } : { partyId: null, projectId: null, workItemId: null }); }} label={t.tx.contract} hint={contracts.length ? undefined : t.tx.noContracts} options={[...oldContract, ...contracts]} />
          : needs('projectId') && <ComboField {...f.field('projectId')} label={t.fields.projectId} options={projects} />}
        {v.type === 'SUPPLIER_INVOICE' && <ComboField {...f.field('partyId')} label={t.tx.supplier} options={withOld(named(options.suppliers), source?.type === v.type ? source?.partyId : null, source?.partyName)} />}
        {needs('workItemId') && v.type !== 'CONTRACTOR_PAYMENT' && <ComboField {...f.field('workItemId')} label={t.fields.workItemId} options={withOld(named(options.workItems), source?.workItemId, source?.workItemName)} />}
        {needs('costType') && <ChoiceField {...f.field('costType')} label={t.fields.costType} options={COST_TYPES.map((value) => ({ value, label: t.costTypes[value] }))} />}
        {needs('categoryId') && <ComboField {...f.field('categoryId')} label={t.fields.categoryId} options={withOld(named(options.categories), source?.categoryId, source?.categoryName)} />}
        {needs('custodyId') && <SelectField {...f.field('custodyId')} label={t.fields.custodyId} options={named(holders)} />}
        {office && needs('fromId') && <SelectField {...f.field('fromId')} label={t.fields.fromId} options={accounts} />}

        <TextField {...f.field('description')} label={t.fields.description} optional />
        <div className="two">
          <TextField {...f.field('date')} label={t.fields.date} type="date" min={START_DATE} />
          <TextField {...f.field('documentNo')} label={t.fields.documentNo} optional dir="ltr" />
        </div>
        <PhotoPicker photos={photos} onChange={setPhotos} />
        {edit?.status === 'POSTED' && <p className="hint">{t.tx.replaceNote}</p>}
        <ErrorNote code={f.error} />
        <footer>
          <Effect values={v} editing={edit?.id ?? null} />
          <button className="primary" disabled={f.busy} onClick={() => { again.current = false; }}>{edit ? t.common.save : office ? t.tx.save : t.tx.send}</button>
          {!edit && <button disabled={f.busy} onClick={() => { again.current = true; }}>{t.tx.again}</button>}
        </footer>
      </form>
    </Dialog>
  );
}
