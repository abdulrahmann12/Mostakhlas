import { useState } from 'react';
import * as c from '../../shared/index.js';
import { ImagePlus } from 'lucide-react';
import { Combo, Field, Num, Select, Sheet, Tabs, toPiasters, today, typed, useApp } from './ui.jsx';

const GROUPS = [['out', 'صرف'], ['in', 'قبض'], ['move', 'تحويل'], ['credit', 'شراء آجل']];
const typesIn = (g) => Object.entries(c.TYPES).filter(([, t]) => t.group === g).map(([id, t]) => [id, t.label]);

/** Shrinks an invoice photo so it is quick to save from a phone. */
async function readPhoto(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.7);
}

/** What the form needs to show an existing transaction, for editing or copying. */
export const fromTx = (t) => ({ ...t, custodyId: t.type === 'CUSTODY_ISSUE' ? t.to : t.type === 'CUSTODY_RETURN' ? t.from : undefined, amountText: String(t.amount / 100) });

export default function TxForm({ preset, edit, onClose }) {
  const { s, user, run, say } = useApp();
  const custody = user.role === 'CUSTODY';
  const [f, setF] = useState({ type: 'PROJECT_EXPENSE', date: today(), costType: 'MATERIALS', from: 'cash', amountText: '', description: '', documentNo: '', ...preset, ...(edit && fromTx(edit)) });
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(0);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (patch) => { setDirty(true); setF((x) => ({ ...x, ...patch })); setErrors((e) => { const n = { ...e }; for (const k in patch) delete n[k === 'amountText' ? 'amount' : k]; return n; }); };

  const input = { ...f, amount: toPiasters(f.amountText) };
  const look = c.preview(s, input, user, today(), edit);
  const active = s.projects.filter((p) => p.status === 'ACTIVE');
  const is = (...t) => t.includes(f.type);

  async function submit(e) {
    e.preventDefault();
    const again = e.nativeEvent.submitter?.value === 'again';
    setBusy(true);
    try {
      await run(edit ? 'editTransaction' : 'addTransaction', input);
      say(edit ? 'التعديل اتحفظ' : custody ? 'اتبعت للمراجعة' : 'الحركة اتسجلت');
      if (!again) return onClose();
      // Keep the project, item and date: the next receipt is usually from the same pile.
      setF((x) => ({ ...x, amountText: '', description: '', documentNo: '', photo: undefined }));
      setDirty(false); setErrors({}); setBusy(false); setSaved((n) => n + 1);
      document.getElementById('amount').focus();
    } catch (err) {
      setErrors(err.fields || { form: err.message });
      setBusy(false);
    }
  }
  const create = (entity, extra) => async (text) => { try { return (await run('save', { entity, values: { name: text, ...extra } })).lastId; } catch (e) { say(e.message); throw e; } };
  const pairs = (list, keep) => c.live(list, keep).map((x) => [x.id, x.name]);
  // Payments pick "who and where" together, so the amount due is visible and nothing is typed twice.
  const contracts = s.contracts.map((x) => c.contractCard(s, x)).filter((x) => x.project.status === 'ACTIVE');
  const dues = s.parties.filter((p) => p.type === 'SUPPLIER').flatMap((p) => active.map((pr) => ({ p, pr, due: c.supplierDue(s, p.id, pr.id) }))).filter((x) => x.due > 0 || (edit?.partyId === x.p.id && edit.projectId === x.pr.id));
  const contract = contracts.find((x) => x.id === f.contractId);
  // The project's own items come first.
  const planned = new Set(s.projects.find((p) => p.id === f.projectId)?.budget.map((b) => b.workItemId));
  const items = c.live(s.workItems, edit?.workItemId).map((w) => [w.id, w.name, planned.has(w.id) ? 'من بنود المشروع' : '']).sort((a, b) => !!b[2] - !!a[2]);
  const due = dues.find((x) => x.p.id === f.partyId && x.pr.id === f.projectId);

  const loose = errors.form || errors.role || errors.id || errors.type || errors.action || (is('CONTRACTOR_PAYMENT') && errors.projectId);

  return (
    <Sheet title={edit ? 'تعديل الحركة' : custody ? 'تسجيل مصروف' : 'حركة جديدة'} dirty={dirty} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="sheet-body">
          {!!saved && <p className="saved" role="status">اتسجل {saved}، والمشروع والتاريخ زي ما هم</p>}
          {!custody && <Tabs label="نوع الحركة" value={c.TYPES[f.type].group} onChange={(g) => set({ type: typesIn(g)[0][0] })} options={GROUPS} />}
          {(custody || typesIn(c.TYPES[f.type].group).length > 1) && (
            <div className="chips" role="group" aria-label="تفاصيل النوع">
              {(custody ? c.CUSTODY_TYPES.map((t) => [t, c.TYPES[t].label]) : typesIn(c.TYPES[f.type].group)).map(([id, t]) => (
                <button type="button" key={id} aria-pressed={f.type === id} onClick={() => { set({ type: id }); setErrors({}); }}>{t}</button>
              ))}
            </div>
          )}

          <div className={'amount' + (errors.amount ? ' bad' : '')}>
            <label htmlFor="amount">المبلغ</label>
            <div><input id="amount" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" autoFocus value={f.amountText}
              onChange={(e) => set({ amountText: typed(e.target.value) })} /><span>جنيه</span></div>
            {errors.amount && <small role="alert">{errors.amount}</small>}
          </div>

          {is('CONTRACTOR_PAYMENT') && (
            <Field id="contract" label="المقاول والمشروع" error={errors.contractId} hint={contract && <>المستحق له حسب المستخلص <Num v={contract.due} /></>}>
              <Combo id="contract" value={f.contractId} onChange={(v) => set({ contractId: v })} options={contracts.filter((x) => !x.party.archived || x.id === edit?.contractId).map((x) => [x.id, x.party.name, `${x.project.name}، ${x.workItem.name}`])} />
            </Field>
          )}
          {is('SUPPLIER_PAYMENT') && (
            <Field id="due" label="المورد والمشروع" error={errors.partyId || errors.projectId} hint={due && <>المستحق له <Num v={due.due} /></>}>
              <Combo id="due" value={due ? `${f.partyId}|${f.projectId}` : ''} onChange={(v) => { const [partyId, projectId] = v.split('|'); set({ partyId, projectId }); }}
                options={dues.map((x) => [`${x.p.id}|${x.pr.id}`, x.p.name, x.pr.name])} />
            </Field>
          )}
          {is('PROJECT_EXPENSE', 'SUPPLIER_INVOICE', 'CLIENT_RECEIPT') && (
            <Field id="project" label="المشروع" error={errors.projectId}>
              <Combo id="project" value={f.projectId} onChange={(v) => set({ projectId: v })} options={active.map((p) => [p.id, p.name, s.clients.find((x) => x.id === p.clientId)?.name])} />
            </Field>
          )}
          {is('PROJECT_EXPENSE', 'SUPPLIER_INVOICE') && (
            <div className="two">
              <Field id="item" label="البند" error={errors.workItemId}>
                <Combo id="item" value={f.workItemId} onChange={(v) => set({ workItemId: v })} options={items} onCreate={custody ? null : create('workItems')} />
              </Field>
              {is('PROJECT_EXPENSE')
                ? <div className="field"><span className="label">النوع</span><Tabs label="خامات أو مصنعيات" value={f.costType} onChange={(v) => set({ costType: v })} options={[['MATERIALS', 'خامات'], ['LABOUR', 'مصنعيات']]} /></div>
                : <Field id="supplier" label="المورد" error={errors.partyId}><Combo id="supplier" value={f.partyId} onChange={(v) => set({ partyId: v })} options={pairs(s.parties.filter((p) => p.type === 'SUPPLIER'), edit?.partyId)} onCreate={create('parties', { type: 'SUPPLIER' })} /></Field>}
            </div>
          )}
          {is('ADMIN_EXPENSE') && <Field id="category" label="نوع المصروف" error={errors.categoryId}><Combo id="category" value={f.categoryId} onChange={(v) => set({ categoryId: v })} options={pairs(s.categories, edit?.categoryId)} onCreate={custody ? null : create('categories')} /></Field>}
          {is('CUSTODY_ISSUE', 'CUSTODY_RETURN') && <Field id="holder" label="صاحب العهدة" error={errors.custodyId}><Select id="holder" value={f.custodyId} onChange={(v) => set({ custodyId: v })} options={pairs(s.accounts.filter((a) => a.type === 'SUB_CUSTODY'), f.custodyId)} /></Field>}

          {!custody && is('PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_PAYMENT', 'ADMIN_EXPENSE') && (
            <Field id="from" label="الصرف من" error={errors.from}><Select id="from" value={f.from} onChange={(v) => set({ from: v })} options={pairs(s.accounts, edit?.from)} /></Field>
          )}
          <Field id="desc" label="البيان"><input id="desc" value={f.description} maxLength={200} onChange={(e) => set({ description: e.target.value })} /></Field>
          <div className="two">
            <Field id="date" label="التاريخ" error={errors.date}><input id="date" type="date" min="2026-01-01" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field id="doc" label="رقم المستند" error={errors.documentNo}><input id="doc" dir="ltr" value={f.documentNo} maxLength={30} onChange={(e) => set({ documentNo: e.target.value })} /></Field>
          </div>
          <label className="photo">
            <input type="file" accept="image/*" onChange={async (e) => { const file = e.target.files[0]; if (!file) return; try { set({ photo: await readPhoto(file) }); } catch { setErrors({ form: 'الصورة دي مش مدعومة' }); } }} />
            {f.photo ? <><img src={f.photo} alt="صورة الفاتورة" /><span>تغيير الصورة</span></> : <><ImagePlus /><span>إضافة صورة الفاتورة</span></>}
          </label>

          {look && (
            <div className="effect" aria-live="polite">
              {look.accounts.map((a) => <p key={a.id}><span>رصيد {a.name} بعد الحركة</span><Num v={a.after} className={a.after < 0 ? 'neg' : ''} /></p>)}
              {!!look.vat && <p><span>منها ضريبة قيمة مضافة 14%</span><Num v={look.vat} /></p>}
              {look.warnings.map((w) => <p key={w.id} className="warn"><span><b>{w.title}</b> {w.detail}</span></p>)}
            </div>
          )}
          {loose && <p className="form-error" role="alert">{loose}</p>}
        </div>
        <footer>
          {edit?.status === 'POSTED' && <p className="muted">لو غيّرت المبلغ أو الحساب، الأصل بيتعكس وبيتسجل بدله، والاتنين بيفضلوا في السجل.</p>}
          <button className="primary" disabled={busy}>{edit ? 'حفظ التعديل' : custody ? 'إرسال للمراجعة' : 'تسجيل الحركة'}</button>
          {!edit && <button value="again" disabled={busy}>تسجيل وإضافة تاني</button>}
        </footer>
      </form>
    </Sheet>
  );
}

