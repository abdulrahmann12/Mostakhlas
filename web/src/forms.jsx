import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import * as c from '../../shared/index.js';
import { Combo, Confirm, Field, Num, Sheet, Tabs, fmtDate, go, name, toPiasters, today, typed, useApp } from './ui.jsx';

const text = (f, v) => (f.type === 'money' ? (v ? String(v / 100) : '') : f.type === 'percent' ? (v ?? '') : v);

/** Builds a form from field descriptions in shared/entities.js. */
export function SmartForm({ title, fields, initial = {}, old, submit, action = 'حفظ', onClose }) {
  const { s, run, say } = useApp();
  const [v, setV] = useState(() => Object.fromEntries(fields.map((f) => [f.key, text(f, initial[f.key])])));
  const [err, setErr] = useState({}), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false);
  const set = (k, x) => { setDirty(true); setV((o) => ({ ...o, [k]: x })); setErr((e) => ({ ...e, [k]: undefined })); };
  const shown = fields.filter((f) => !(f.createOnly && old) && (!f.when || f.when(v)));
  async function send(e) {
    e.preventDefault(); setBusy(true);
    const values = Object.fromEntries(fields.map((f) => [f.key, f.type === 'money' ? toPiasters(v[f.key] || 0) : f.type === 'percent' ? (v[f.key] === '' ? '' : Number(v[f.key])) : v[f.key]]));
    try { await submit(values); onClose(); } catch (x) { setErr(x.fields || { form: x.message }); setBusy(false); }
  }
  const loose = Object.entries(err).find(([k, m]) => m && !shown.some((f) => f.key === k))?.[1];
  return (
    <Sheet title={title} dirty={dirty} onClose={onClose}>
      <form onSubmit={send} noValidate>
        <div className="sheet-body">
          {shown.map((f, i) => {
            const id = 'f-' + f.key, lock = old && f.lock?.(s, old), val = v[f.key];
            const opts = f.options?.(s, old?.[f.key]);
            if (f.type === 'bool') return <div key={f.key} className="field"><label className="switch"><input id={id} type="checkbox" checked={!!val} disabled={!!lock} onChange={(e) => set(f.key, e.target.checked)} /><span>{f.label}</span></label>{(err[f.key] || lock) && <small>{err[f.key] || lock}</small>}</div>;
            const hint = lock || f.hint;
            return (
              <Field key={f.key} id={id} label={f.label} error={err[f.key]} hint={hint}>
                {f.type === 'choice' ? (lock ? <p>{opts.find((o) => o[0] === val)?.[1]}</p> : <Tabs label={f.label} value={val} onChange={(x) => set(f.key, x)} options={opts} />)
                  : f.type === 'many' ? <div className="chips">{opts.map(([o, t]) => <button key={o} type="button" aria-pressed={(val || []).includes(o)} onClick={() => set(f.key, (val || []).includes(o) ? val.filter((x) => x !== o) : [...(val || []), o])}>{t}</button>)}</div>
                  : f.type === 'select' ? <Combo id={id} value={val} disabled={!!lock} onChange={(x) => set(f.key, x)} options={opts} onCreate={f.create && (async (t) => { try { return (await run('save', { entity: f.create, values: { name: t } })).lastId; } catch (e) { say(e.message); throw e; } })} />
                  : f.type === 'money' ? <input id={id} dir="ltr" inputMode={f.signed ? 'text' : 'decimal'} autoComplete="off" className="money" placeholder="0" disabled={!!lock} value={val} onChange={(e) => set(f.key, typed(e.target.value, f.signed))} />
                  : f.type === 'percent' ? <input id={id} type="number" min="0" max="100" step="any" inputMode="decimal" disabled={!!lock} value={val} onChange={(e) => set(f.key, e.target.value)} />
                  : <input id={id} type={f.type === 'text' ? 'text' : f.type} dir={f.type === 'tel' ? 'ltr' : undefined} className={f.type === 'tel' ? 'money' : undefined} maxLength={200} autoFocus={i === 0} value={val || ''} onChange={(e) => set(f.key, e.target.value)} />}
              </Field>
            );
          })}
          {loose && <p className="form-error" role="alert">{loose}</p>}
        </div>
        <footer><button className="primary" disabled={busy}>{action}</button></footer>
      </form>
    </Sheet>
  );
}

/** All add, edit and delete dialogs, shared by every screen. */
export function useForms() {
  const { s, user, run, say, show } = useApp();
  const can = (entity) => c.ENTITIES[entity].roles.includes(user.role);
  const ask = (props) => show((close) => <Confirm {...props} onClose={close} />);
  const smart = (props) => show((close) => <SmartForm {...props} onClose={close} />);

  const editEntity = (entity, item, preset) => {
    const e = c.ENTITIES[entity];
    const label = entity === 'parties' ? c.PARTY_TYPES[(item || preset)?.type] || e.one : e.one;
    const start = item || { ...(entity === 'projects' && { contractType: 'FIXED', boqDate: today() }), ...(entity === 'parties' && { type: 'CONTRACTOR' }), ...(entity === 'users' && { role: 'CUSTODY' }), ...preset };
    smart({ title: item ? `تعديل ${item.name}` : `إضافة ${label}`, fields: e.fields, initial: start, old: item, action: item ? 'حفظ التعديل' : 'إضافة', async submit(values) {
      const next = await run('save', { entity, id: item?.id, values });
      say(item ? 'التعديل اتحفظ' : `اتضاف ${values.name}`);
      if (!item && entity === 'projects') go('project-' + next.lastId);
    } });
  };
  const removeEntity = (entity, item, after) => {
    const used = c.usage(s, entity, item.id), project = entity === 'projects';
    ask(used
      ? { title: project ? `إقفال ${item.name}؟` : `أرشفة ${item.name}؟`, action: project ? 'إقفال' : 'أرشفة', run: async () => { await run(project ? 'closeProject' : 'remove', { entity, id: item.id }); say(project ? 'المشروع اتقفل' : 'اتنقل للأرشيف'); },
        body: project ? 'المشروع عليه حسابات فمش هيتمسح. هيتقفل ومش هيقبل حركات جديدة، وتقدر تفتحه تاني.' : `مستخدم في ${used} سجل فمش هيتمسح. هيختفي من الاختيارات ويفضل في الحسابات القديمة، وتقدر ترجّعه.` }
      : { title: `حذف ${item.name}؟`, body: 'مش مستخدم في أي حسابات. هيتحذف نهائي.', action: 'حذف', danger: true, run: async () => { await run('remove', { entity, id: item.id }); say('اتحذف'); after?.(); } });
  };
  const restore = async (entity, item) => { try { await run('restore', { entity, id: item.id }); say(entity === 'projects' ? 'المشروع اتفتح' : 'رجع من الأرشيف'); } catch (e) { say(e.message); } };

  const forms = {
    boq: { save: 'saveBoq', remove: 'removeBoq', one: 'مقايسة أو ملحق', start: (p) => ({ kind: p.boq.length ? 'ADDENDUM' : 'ORIGINAL', date: today() }) },
    budget: { save: 'saveBudget', remove: 'removeBudget', one: 'بند متوقع', start: () => ({}) },
    progress: { save: 'saveProgress', remove: 'removeProgress', one: 'نسبة إنجاز', start: (p) => ({ percent: c.progressOf(p), date: today() }) },
  };
  const editPart = (kind, project, item, preset) => {
    const f = forms[kind], id = kind === 'budget' ? item?.workItemId : item?.id;
    const fields = c.PROJECT_FORMS[kind].filter((x) => !(kind === 'budget' && (item ? x.key === 'workItemId' : x.key === 'reason')));
    smart({ title: item ? (kind === 'budget' ? `المتوقع لبند ${name(s.workItems, id)}` : 'تعديل ' + f.one) : 'إضافة ' + f.one, fields, initial: item || { ...f.start(project), ...preset }, old: item, submit: async (values) => { await run(f.save, { projectId: project.id, id, values: item && kind === 'budget' ? { ...values, workItemId: id } : values }); say('اتحفظ'); } });
  };
  const removePart = (kind, project, item) => ask({ title: `حذف ${forms[kind].one}؟`, danger: true, action: 'حذف',
    body: kind === 'boq' ? 'قيمة العقد والربح هيتحسبوا من جديد.' : kind === 'budget' ? 'الأرقام المتوقعة للبند هتتشال. المصروفات الفعلية مش هتتأثر.' : 'هنرجع لآخر نسبة مسجلة قبلها.',
    run: async () => { await run(forms[kind].remove, { projectId: project.id, id: kind === 'budget' ? item.workItemId : item.id }); say('اتحذف'); } });

  return {
    can, ask, editEntity, removeEntity, restore, editPart, removePart,
    editContract: (contract, preset) => show((close) => <ContractForm contract={contract} preset={preset} onClose={close} />),
    removeContract: (k, after) => ask({ title: `حذف عقد ${k.party.name}؟`, body: 'العقد والمستخلصات بتاعته هيتحذفوا. لو عليه دفعات مش هيتحذف.', danger: true, action: 'حذف', run: async () => { await run('removeContract', { id: k.id }); say('العقد اتحذف'); after?.(); } }),
    editStatement: (k, date) => show((close) => <StatementForm k={k} original={date} onClose={close} />),
    removeStatement: (k, date) => ask({ title: `حذف مستخلص ${fmtDate(date)}؟`, body: 'الكميات اللي فيه هتتشال من المستحق للمقاول.', danger: true, action: 'حذف', run: async () => { await run('removeStatement', { contractId: k.id, date }); say('المستخلص اتحذف'); } }),
  };
}

function ContractForm({ contract, preset, onClose }) {
  const { s, run, say } = useApp();
  const blank = () => ({ key: crypto.randomUUID?.() || String(Math.random()), description: '', unit: 'م²', qty: '', rate: '' });
  const [v, setV] = useState(() => (contract ? { projectId: contract.projectId, partyId: contract.partyId, workItemId: contract.workItemId } : { ...preset }));
  const [lines, setLines] = useState(() => (contract ? contract.lines.map((l) => ({ key: l.id, id: l.id, description: l.description, unit: l.unit, qty: String(l.qty), rate: String(l.rate / 100), used: l.progress.length > 0 })) : [blank()]));
  const [err, setErr] = useState({}), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false);
  const locked = contract && (contract.lines.some((l) => l.progress.length) || s.transactions.some((t) => t.contractId === contract.id));
  const set = (patch) => { setDirty(true); setV({ ...v, ...patch }); setErr({}); };
  const line = (i, patch) => { setDirty(true); setErr({}); setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l))); };
  const create = (entity, extra) => async (t) => { try { return (await run('save', { entity, values: { name: t, ...extra } })).lastId; } catch (e) { say(e.message); throw e; } };
  const total = lines.reduce((t, l) => t + Math.round((Number(l.qty) || 0) * toPiasters(l.rate)), 0);
  async function send(e) {
    e.preventDefault(); setBusy(true);
    try {
      const next = await run('saveContract', { id: contract?.id, values: { ...v, lines: lines.map((l) => ({ id: l.id, description: l.description, unit: l.unit, qty: Number(l.qty), rate: toPiasters(l.rate) })) } });
      say(contract ? 'التعديل اتحفظ' : 'العقد اتضاف'); onClose();
      if (!contract) go('statement-' + next.lastId);
    } catch (x) { setErr(x.fields || { form: x.message }); setBusy(false); }
  }
  const pairs = (list, keep) => c.live(list, keep).map((x) => [x.id, x.name]);
  return (
    <Sheet title={contract ? 'تعديل العقد' : 'عقد مقاول جديد'} dirty={dirty} onClose={onClose}>
      <form onSubmit={send} noValidate>
        <div className="sheet-body">
          <Field id="c-party" label="المقاول" error={err.partyId}><Combo id="c-party" disabled={locked} value={v.partyId} onChange={(x) => set({ partyId: x })} options={pairs(s.parties.filter((p) => p.type === 'CONTRACTOR'), v.partyId)} onCreate={create('parties', { type: 'CONTRACTOR' })} /></Field>
          <div className="two">
            <Field id="c-project" label="المشروع" error={err.projectId}><Combo id="c-project" disabled={locked} value={v.projectId} onChange={(x) => set({ projectId: x })} options={s.projects.filter((p) => p.status === 'ACTIVE' || p.id === v.projectId).map((p) => [p.id, p.name])} /></Field>
            <Field id="c-item" label="البند" error={err.workItemId}><Combo id="c-item" disabled={locked} value={v.workItemId} onChange={(x) => set({ workItemId: x })} options={pairs(s.workItems, v.workItemId)} onCreate={create('workItems')} /></Field>
          </div>
          {locked && <p className="muted">المقاول والمشروع والبند مقفولين لأن العقد عليه مستخلصات أو دفعات.</p>}
          <fieldset className="lines"><legend>الأعمال المتفق عليها</legend>
            {lines.map((l, i) => <div key={l.key} className="line">
              <div className="line-top"><input id={'ld' + i} aria-label="بيان الأعمال" placeholder="بيان الأعمال" value={l.description} onChange={(e) => line(i, { description: e.target.value })} />
                {lines.length > 1 && !l.used && <button type="button" className="icon" aria-label="حذف السطر" onClick={() => { setDirty(true); setLines(lines.filter((_, j) => j !== i)); }}><Trash2 /></button>}</div>
              <div className="three">
                <Field id={'lq' + i} label="الكمية"><input id={'lq' + i} type="number" min="0" step="any" inputMode="decimal" value={l.qty} onChange={(e) => line(i, { qty: e.target.value })} /></Field>
                <Field id={'lu' + i} label="الوحدة"><input id={'lu' + i} value={l.unit} maxLength={20} onChange={(e) => line(i, { unit: e.target.value })} /></Field>
                <Field id={'lr' + i} label="الفئة"><input id={'lr' + i} dir="ltr" className="money" inputMode="decimal" value={l.rate} onChange={(e) => line(i, { rate: typed(e.target.value) })} /></Field>
              </div></div>)}
            <button type="button" className="quiet" onClick={() => { setDirty(true); setLines([...lines, blank()]); }}><Plus /> سطر جديد</button>
          </fieldset>
          <div className="effect"><p><span>إجمالي العقد</span><Num v={total} /></p></div>
          {(err.lines || err.form || err.role) && <p className="form-error" role="alert">{err.lines || err.form || err.role}</p>}
        </div>
        <footer><button className="primary" disabled={busy}>{contract ? 'حفظ التعديل' : 'إضافة العقد'}</button></footer>
      </form>
    </Sheet>
  );
}

function StatementForm({ k, original, onClose }) {
  const { run, say } = useApp();
  const [date, setDate] = useState(original || today());
  const [v, setV] = useState(() => k.lines.map((l) => { const x = l.progress.find((y) => y.date === original); return { id: l.id, qty: x ? String(x.qty) : '', payout: String(x?.payout ?? (l.payout || 90)) }; }));
  const [err, setErr] = useState(''), [dirty, setDirty] = useState(false);
  const set = (i, patch) => { setDirty(true); setErr(''); setV(v.map((x, j) => (j === i ? { ...x, ...patch } : x))); };
  const others = (l) => l.progress.filter((x) => x.date !== original).reduce((t, x) => t + x.qty, 0);
  return (
    <Sheet title={original ? 'تعديل مستخلص' : 'مستخلص جديد'} dirty={dirty} onClose={onClose}>
      <form noValidate onSubmit={async (e) => { e.preventDefault(); try { await run('saveStatement', { contractId: k.id, date, originalDate: original, lines: v }); say('المستخلص اتحفظ'); onClose(); } catch (x) { setErr(x.message); } }}>
        <div className="sheet-body">
          <Field id="sdate" label="تاريخ المستخلص"><input id="sdate" type="date" min="2026-01-01" value={date} onChange={(e) => { setDirty(true); setErr(''); setDate(e.target.value); }} /></Field>
          {k.lines.map((l, i) => { const done = others(l) + (Number(v[i].qty) || 0); return <fieldset key={l.id}><legend>{l.description}</legend><p className={done > l.qty ? 'neg' : 'muted'}>{done > l.qty ? `الكمية عدّت المتعاقد عليه: ${done} من ${l.qty} ${l.unit}` : `اتنفذ قبل كده ${others(l)} من ${l.qty} ${l.unit}`}</p><div className="two">
            <Field id={'q' + l.id} label="الكمية الحالية"><input id={'q' + l.id} type="number" min="0" step="any" inputMode="decimal" value={v[i].qty} onChange={(e) => set(i, { qty: e.target.value })} /></Field>
            <Field id={'p' + l.id} label="نسبة الصرف %"><input id={'p' + l.id} type="number" min="0" max="100" inputMode="numeric" value={v[i].payout} onChange={(e) => set(i, { payout: e.target.value })} /></Field>
          </div></fieldset>; })}
          {err && <p className="form-error" role="alert">{err}</p>}
        </div>
        <footer><button className="primary">حفظ المستخلص</button></footer>
      </form>
    </Sheet>
  );
}
