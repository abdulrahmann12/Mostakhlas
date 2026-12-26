// Every change to the data goes through apply(). The old state is never modified.
import { CUSTODY_TYPES, TYPES, alerts, balance, find, fmt, netOfVat, pendingOf } from './core.js';
import { BOQ_KINDS, ENTITIES, OFFICE, PROJECT_FORMS, RuleError, clean, isDate, nextCode, showValue, usage } from './entities.js';

export const VERSION = 2;
/** Brings older saved data up to date. */
export function migrate(s) {
  if (s.version === VERSION) return s;
  s.retiredCodes ??= [];
  for (const p of s.projects) { p.budgetHistory ??= []; for (const x of [...p.boq, ...p.progress]) x.id ??= 'n' + s.nextId++; }
  s.version = VERSION;
  return s;
}

const fail = (key, message) => { throw new RuleError({ [key]: message }); };
const must = (list, id, message = 'السجل مش موجود، حدّث الصفحة') => find(list, id) || fail('id', message);
const openProject = (s, id) => { const p = must(s.projects, id); if (p.status === 'CLOSED') fail('projectId', 'المشروع ده مقفول. افتحه الأول'); return p; };

/* ---------- transactions ---------- */

/** Turns form input into a clean transaction, or reports the fields that are wrong. */
export function buildTx(s, input, user, old) {
  const err = {};
  const { type } = input;
  if (!Object.hasOwn(TYPES, type || '')) fail('type', 'اختار نوع الحركة');
  const custody = user.role === 'CUSTODY';
  const t = { type, date: input.date, amount: input.amount, description: String(input.description || '').trim().slice(0, 200), documentNo: String(input.documentNo || '').trim().slice(0, 30) };
  // Archived records can stay on an old transaction but cannot be chosen again.
  const get = (list, id, key = '') => { const x = find(list, id); return x && (!x.archived || id === old?.[key]) ? x : null; };
  if (!Number.isSafeInteger(t.amount) || t.amount <= 0) err.amount = 'اكتب المبلغ';
  if (!isDate(t.date) || t.date < '2026-01-01') err.date = 'التاريخ لازم يكون من 1 يناير 2026';
  const spendFrom = () => { t.from = custody ? user.accountId : input.from; if (!get(s.accounts, t.from, 'from')) err.from = 'اختار هتصرف منين'; };
  const project = (withItem) => {
    const p = find(s.projects, input.projectId);
    if (!p) err.projectId = 'اختار المشروع'; else if (p.status === 'CLOSED') err.projectId = 'المشروع ده مقفول'; else t.projectId = p.id;
    if (withItem) { if (get(s.workItems, input.workItemId, 'workItemId')) t.workItemId = input.workItemId; else err.workItemId = 'اختار البند'; }
  };
  const sub = (key) => { if (get(s.accounts, input.custodyId, key)?.type === 'SUB_CUSTODY') return input.custodyId; err.custodyId = 'اختار صاحب العهدة'; };
  switch (type) {
    case 'CLIENT_RECEIPT': project(); t.to = 'bank'; break;
    case 'BANK_TO_CASH': t.from = 'bank'; t.to = 'cash'; break;
    case 'CUSTODY_ISSUE': t.from = 'cash'; t.to = sub('to'); break;
    case 'CUSTODY_RETURN': t.from = sub('from'); t.to = 'cash'; break;
    case 'PROJECT_EXPENSE': project(true); spendFrom(); t.costType = input.costType === 'LABOUR' ? 'LABOUR' : 'MATERIALS'; break;
    case 'CONTRACTOR_PAYMENT': {
      const c = find(s.contracts, input.contractId);
      if (!c) err.contractId = 'اختار المقاول';
      else if (find(s.projects, c.projectId).status === 'CLOSED') err.contractId = 'المشروع ده مقفول';
      else Object.assign(t, { contractId: c.id, projectId: c.projectId, workItemId: c.workItemId, partyId: c.partyId, costType: 'LABOUR' });
      spendFrom(); break;
    }
    case 'SUPPLIER_INVOICE': case 'SUPPLIER_PAYMENT':
      project(type === 'SUPPLIER_INVOICE');
      if (get(s.parties, input.partyId, 'partyId')?.type === 'SUPPLIER') t.partyId = input.partyId; else err.partyId = 'اختار المورد';
      if (type === 'SUPPLIER_PAYMENT') spendFrom(); else t.costType = 'MATERIALS';
      break;
    case 'ADMIN_EXPENSE': if (get(s.categories, input.categoryId, 'categoryId')) t.categoryId = input.categoryId; else err.categoryId = 'اختار نوع المصروف'; spendFrom(); break;
    case 'BANK_FEE': t.from = 'bank'; break;
  }
  if (custody && !CUSTODY_TYPES.includes(type)) err.type = 'غير مسموح لصاحب العهدة';
  if (t.documentNo && s.transactions.some((x) => x.documentNo === t.documentNo && x.id !== old?.id && ['DRAFT', 'POSTED'].includes(x.status))) err.documentNo = 'رقم المستند ده متسجل قبل كده';
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(input.photo || '')) t.photo = input.photo;
  if (Object.keys(err).length) throw new RuleError(err);
  return t;
}
const LABELS = { type: 'النوع', date: 'التاريخ', amount: 'المبلغ', description: 'البيان', documentNo: 'المستند', projectId: 'المشروع', workItemId: 'البند', categoryId: 'المصروف', partyId: 'الطرف', costType: 'خامات أو مصنعيات', from: 'من', to: 'إلى', contractId: 'العقد' };
const LISTS = { projectId: 'projects', workItemId: 'workItems', categoryId: 'categories', partyId: 'parties', from: 'accounts', to: 'accounts' };
const txValue = (s, k, v) => (k === 'amount' ? fmt(v) : k === 'type' ? TYPES[v].label : k === 'costType' ? { LABOUR: 'مصنعيات', MATERIALS: 'خامات' }[v] || '' : LISTS[k] ? find(s[LISTS[k]], v)?.name || '' : v || '');
const txDiff = (s, a, b) => Object.keys(LABELS).filter((k) => (a[k] || '') !== (b[k] || '')).map((k) => ({ label: LABELS[k], from: txValue(s, k, a[k]), to: txValue(s, k, b[k]) }));
const COSMETIC = ['description', 'documentNo'];
const describe = (t) => `${t.description || TYPES[t.type].label} (${fmt(t.amount)})`;
const pick = (s, id, ...status) => { const t = find(s.transactions, id); return t && status.includes(t.status) ? t : fail('id', 'الحركة اتغيرت، حدّث الصفحة'); };
const own = (t, user) => { if (user.role === 'CUSTODY' && t.createdBy !== user.id) fail('role', 'الحركة دي مش بتاعتك'); };

const TX = {
  addTransaction: { roles: [...OFFICE, 'CUSTODY'], run(s, input, user) {
    const draft = user.role === 'CUSTODY';
    const t = { ...buildTx(s, input, user), id: s.nextId++, status: draft ? 'DRAFT' : 'POSTED', createdBy: user.id, approvedBy: draft ? null : user.id };
    s.transactions.push(t); s.lastId = t.id;
    return { text: 'سجّل ' + describe(t) };
  } },
  editTransaction: { roles: [...OFFICE, 'CUSTODY'], run(s, input, user) {
    const old = pick(s, input.id, 'DRAFT', ...(user.role === 'CUSTODY' ? [] : ['POSTED']));
    own(old, user);
    if (old.projectId) openProject(s, old.projectId);
    const next = buildTx(s, input, user, old);
    const changes = txDiff(s, old, next);
    if (!changes.length && old.photo === next.photo) fail('form', 'مفيش حاجة اتغيرت');
    const minor = Object.keys(LABELS).every((k) => COSMETIC.includes(k) || (old[k] || '') === (next[k] || ''));
    s.lastId = old.id;
    if (old.status === 'DRAFT' || minor) {
      const keep = { id: old.id, status: old.status, createdBy: old.createdBy, approvedBy: old.approvedBy, replaces: old.replaces };
      s.transactions[s.transactions.indexOf(old)] = { ...next, ...keep };
    } else {
      // Reverse on the original date and post a linked replacement, so every period stays correct.
      const id = s.nextId++;
      Object.assign(old, { status: 'CANCELLED', cancelledOn: old.date, cancelledBy: user.id, replacedBy: id });
      s.transactions.push({ ...next, id, status: 'POSTED', createdBy: old.createdBy, approvedBy: user.id, replaces: old.id });
      s.lastId = id;
    }
    return { text: 'عدّل ' + describe(next), changes, ref: s.lastId };
  } },
  withdraw: { roles: [...OFFICE, 'CUSTODY'], run(s, { id }, user) { const t = pick(s, id, 'DRAFT'); own(t, user); t.status = 'WITHDRAWN'; return { text: 'حذف مسودة ' + describe(t) }; } },
  approve: { roles: OFFICE, run(s, { id, ids }, user) {
    const list = (Array.isArray(ids) ? [...new Set(ids)] : [id]).map((x) => pick(s, x, 'DRAFT'));
    if (!list.length) fail('id', 'اختار مصروف واحد على الأقل');
    for (const t of list) { if (t.projectId) openProject(s, t.projectId); t.status = 'POSTED'; t.approvedBy = user.id; }
    return { text: list.length === 1 ? 'اعتمد ' + describe(list[0]) : `اعتمد ${list.length} مصروفات` };
  } },
  reject: { roles: OFFICE, run(s, { id }) { const t = pick(s, id, 'DRAFT'); t.status = 'REJECTED'; return { text: 'رفض ' + describe(t) }; } },
  cancel: { roles: OFFICE, run(s, { id, today }, user) {
    const t = pick(s, id, 'POSTED');
    if (!isDate(today)) fail('id', 'تاريخ غير صحيح');
    if (t.projectId) openProject(s, t.projectId);
    Object.assign(t, { status: 'CANCELLED', cancelledOn: today < t.date ? t.date : today, cancelledBy: user.id });
    return { text: 'لغى ' + describe(t) };
  } },
};

/* ---------- master data ---------- */

const entity = (key, user) => { const e = Object.hasOwn(ENTITIES, key || '') ? ENTITIES[key] : fail('entity', 'طلب غير معروف'); if (!e.roles.includes(user.role)) fail('role', 'مش من صلاحياتك'); return e; };
const MASTER = {
  save: { roles: OFFICE, run(s, { entity: key, id, values }, user) {
    const e = entity(key, user), list = s[key];
    const old = id ? must(list, id) : null;
    const v = clean(s, e.fields, values || {}, old);
    if (list.some((x) => x.id !== id && !x.archived && x.name === v.name && (key !== 'parties' || x.type === v.type))) fail('name', 'الاسم ده موجود قبل كده');
    const bad = e.check?.(s, v, old);
    if (bad) throw new RuleError(bad);
    if (old) {
      const changes = e.fields.filter((f) => f.key in v && JSON.stringify(old[f.key] || null) !== JSON.stringify(v[f.key] || null)).map((f) => ({ label: f.label, from: showValue(s, f, old[f.key]), to: showValue(s, f, v[f.key]) }));
      Object.assign(old, v); s.lastId = id;
      return { text: `عدّل ${e.one}: ${v.name}`, changes };
    }
    const x = { ...v, id: 'n' + s.nextId++ };
    if (e.code) x.code = nextCode(s, e.code);
    if (key === 'accounts') x.type = 'SUB_CUSTODY';
    if (key === 'projects') {
      const { boqAmount, boqDate } = x; delete x.boqAmount; delete x.boqDate;
      Object.assign(x, { status: 'ACTIVE', budget: [], budgetHistory: [], progress: [], boq: x.contractType === 'FIXED' ? [{ id: 'n' + s.nextId++, kind: 'ORIGINAL', date: boqDate, amount: boqAmount, note: BOQ_KINDS.ORIGINAL }] : [] });
    }
    list.push(x); s.lastId = x.id;
    return { text: `أضاف ${e.one}: ${v.name}` };
  } },
  /** Unused records are deleted. Used ones are archived, so old entries keep their names. */
  remove: { roles: OFFICE, run(s, { entity: key, id }, user) {
    const e = entity(key, user), x = must(s[key], id);
    const no = e.guard?.(s, x, user);
    if (no) fail('id', no);
    if (usage(s, key, id)) {
      if (key === 'projects') x.status = 'CLOSED'; else x.archived = true;
      return { text: `${key === 'projects' ? 'قفل' : 'أرشف'} ${e.one}: ${x.name}` };
    }
    s[key] = s[key].filter((y) => y !== x);
    if (x.code) s.retiredCodes.push(x.code);
    if (key === 'projects') for (const u of s.users) if (u.projectIds) u.projectIds = u.projectIds.filter((p) => p !== id);
    return { text: `حذف ${e.one}: ${x.name}` };
  } },
  restore: { roles: OFFICE, run(s, { entity: key, id }, user) {
    const e = entity(key, user), x = must(s[key], id);
    if (key !== 'projects' && s[key].some((y) => y !== x && !y.archived && y.name === x.name)) fail('id', 'فيه سجل شغال بنفس الاسم');
    const bad = key === 'users' && e.check(s, x, x);
    if (bad) throw new RuleError(bad);
    if (key === 'projects') x.status = 'ACTIVE'; else delete x.archived;
    return { text: `رجّع ${e.one}: ${x.name}` };
  } },
  closeProject: { roles: OFFICE, run(s, { id }) {
    const p = openProject(s, id);
    if (s.transactions.some((t) => t.status === 'DRAFT' && t.projectId === id)) fail('id', 'المشروع عليه مصروفات مستنية اعتماد');
    p.status = 'CLOSED';
    return { text: 'قفل مشروع: ' + p.name };
  } },
};

/* ---------- project details ---------- */

const mine = (s, p, user) => { if (user.role === 'ENGINEER' && !user.projectIds?.includes(p.id)) fail('projectId', 'المشروع مش متاح ليك'); };
const PROJECT = {
  saveBoq: { roles: OFFICE, run(s, { projectId, id, values }) {
    const p = openProject(s, projectId), old = id ? must(p.boq, id) : null;
    if (p.contractType !== 'FIXED') fail('form', 'المشروع ده بنسبة من التكلفة ومالوش مقايسة');
    const v = clean(s, PROJECT_FORMS.boq, values || {}, old);
    if (v.kind === 'ORIGINAL' && p.boq.some((b) => b.kind === 'ORIGINAL' && b.id !== id)) fail('kind', 'المقايسة الأصلية موجودة. اختار ملحق أو تعديل');
    if (v.amount < 0 && v.kind !== 'AMENDMENT') fail('amount', 'القيمة بالسالب للتعديل بس');
    if (p.boq.reduce((t, b) => t + (b.id === id ? 0 : b.amount), v.amount) < 0) fail('amount', 'إجمالي المقايسة مينفعش يبقى بالسالب');
    v.note ||= BOQ_KINDS[v.kind];
    if (old) Object.assign(old, v); else p.boq.push({ ...v, id: 'n' + s.nextId++ });
    p.boq.sort((a, b) => a.date.localeCompare(b.date));
    return { text: `${old ? 'عدّل' : 'أضاف'} ${v.note} في ${p.name} (${fmt(v.amount)})` };
  } },
  removeBoq: { roles: OFFICE, run(s, { projectId, id }) {
    const p = openProject(s, projectId), b = must(p.boq, id);
    if (b.kind === 'ORIGINAL' && p.boq.length > 1) fail('id', 'احذف الملاحق والتعديلات الأول');
    if (p.boq.reduce((t, x) => t + (x === b ? 0 : x.amount), 0) < 0) fail('id', 'إجمالي المقايسة هيبقى بالسالب');
    p.boq = p.boq.filter((x) => x !== b);
    return { text: `حذف ${b.note} من ${p.name} (${fmt(b.amount)})` };
  } },
  saveBudget: { roles: OFFICE, run(s, { projectId, id, values }, user) {
    const p = openProject(s, projectId), old = p.budget.find((b) => b.workItemId === id);
    const { reason, ...v } = clean(s, PROJECT_FORMS.budget, values || {}, old);
    if (id && v.workItemId !== id) fail('workItemId', 'البند مينفعش يتغير. ضيف بند جديد');
    if (!old && p.budget.some((b) => b.workItemId === v.workItemId)) fail('workItemId', 'البند ده موجود في المشروع');
    if (!v.materials && !v.labour) fail('materials', 'اكتب خامات أو مصنعيات');
    p.budgetHistory.push({ at: new Date().toISOString(), by: user.id, workItemId: v.workItemId, from: old ? { materials: old.materials, labour: old.labour } : null, to: { materials: v.materials, labour: v.labour }, reason });
    if (old) Object.assign(old, v); else p.budget.push(v);
    return { text: `${old ? 'عدّل' : 'أضاف'} ميزانية ${find(s.workItems, v.workItemId).name} في ${p.name}`, changes: old && [{ label: 'خامات', from: fmt(p.budgetHistory.at(-1).from.materials), to: fmt(v.materials) }, { label: 'مصنعيات', from: fmt(p.budgetHistory.at(-1).from.labour), to: fmt(v.labour) }].filter((c) => c.from !== c.to) };
  } },
  removeBudget: { roles: OFFICE, run(s, { projectId, id }, user) {
    const p = openProject(s, projectId), b = p.budget.find((x) => x.workItemId === id) || fail('id', 'البند مش موجود');
    p.budgetHistory.push({ at: new Date().toISOString(), by: user.id, workItemId: id, from: { materials: b.materials, labour: b.labour }, to: null, reason: '' });
    p.budget = p.budget.filter((x) => x !== b);
    return { text: `حذف ميزانية ${find(s.workItems, id).name} من ${p.name}` };
  } },
  saveProgress: { roles: [...OFFICE, 'ENGINEER'], run(s, { projectId, id, values }, user) {
    const p = openProject(s, projectId), old = id ? must(p.progress, id) : null;
    mine(s, p, user);
    if (old && user.role === 'ENGINEER' && old.by !== user.id) fail('role', 'النسبة دي سجلها حد تاني');
    const v = clean(s, PROJECT_FORMS.progress, values || {}, old);
    const same = p.progress.find((x) => x.date === v.date && x.id !== id);
    if (same && old) fail('date', 'فيه نسبة مسجلة في نفس اليوم');
    const target = old || (same && (user.role !== 'ENGINEER' || same.by === user.id) ? same : null);
    if (same && !target) fail('date', 'فيه نسبة مسجلة في نفس اليوم');
    if (target) Object.assign(target, v); else p.progress.push({ ...v, by: user.id, id: 'n' + s.nextId++ });
    return { text: `سجّل إنجاز ${p.name}: ${v.percent}%` };
  } },
  removeProgress: { roles: [...OFFICE, 'ENGINEER'], run(s, { projectId, id }, user) {
    const p = openProject(s, projectId), x = must(p.progress, id);
    mine(s, p, user);
    if (user.role === 'ENGINEER' && x.by !== user.id) fail('role', 'النسبة دي سجلها حد تاني');
    p.progress = p.progress.filter((y) => y !== x);
    return { text: `حذف نسبة إنجاز ${x.percent}% من ${p.name}` };
  } },
};

/* ---------- contracts and statements ---------- */

const CONTRACT = {
  saveContract: { roles: OFFICE, run(s, { id, values }) {
    const v = values || {}, old = id ? must(s.contracts, id) : null, err = {};
    const p = find(s.projects, v.projectId);
    if (!p) err.projectId = 'اختار المشروع'; else if (p.status === 'CLOSED') err.projectId = 'المشروع ده مقفول';
    const party = find(s.parties, v.partyId), item = find(s.workItems, v.workItemId);
    if (party?.type !== 'CONTRACTOR' || (party.archived && old?.partyId !== party.id)) err.partyId = 'اختار المقاول';
    if (!item || (item.archived && old?.workItemId !== item.id)) err.workItemId = 'اختار البند';
    const started = old && (old.lines.some((l) => l.progress.length) || s.transactions.some((t) => t.contractId === id));
    for (const k of ['projectId', 'partyId', 'workItemId']) if (started && v[k] !== old[k]) err[k] = 'مقفول لأن العقد عليه مستخلصات أو دفعات';
    if (!old && s.contracts.some((c) => c.projectId === v.projectId && c.partyId === v.partyId && c.workItemId === v.workItemId)) err.partyId = 'المقاول له عقد في نفس البند. عدّل العقد الموجود';
    const lines = (Array.isArray(v.lines) ? v.lines : []).map((l) => ({ id: l.id, description: String(l.description || '').trim().slice(0, 200), unit: String(l.unit || '').trim().slice(0, 20), qty: Number(l.qty), rate: l.rate }));
    if (!lines.length) err.lines = 'ضيف بند أعمال واحد على الأقل';
    else if (lines.some((l) => !l.description || !(l.qty > 0) || !Number.isSafeInteger(l.rate) || l.rate <= 0)) err.lines = 'كل سطر لازم له بيان وكمية وفئة';
    if (old?.lines.some((l) => l.progress.length && !lines.some((x) => x.id === l.id))) err.lines = 'فيه سطر عليه كميات منفذة ومينفعش يتحذف';
    if (Object.keys(err).length) throw new RuleError(err);
    const c = old || { id: 'n' + s.nextId++ };
    Object.assign(c, { projectId: v.projectId, partyId: v.partyId, workItemId: v.workItemId,
      lines: lines.map((l) => { const was = old && find(old.lines, l.id); return { ...l, id: was ? l.id : 'n' + s.nextId++, progress: was ? was.progress : [] }; }) });
    if (!old) s.contracts.push(c);
    s.lastId = c.id;
    return { text: `${old ? 'عدّل' : 'أضاف'} عقد ${party.name} في ${p.name}` };
  } },
  removeContract: { roles: OFFICE, run(s, { id }) {
    const c = must(s.contracts, id);
    openProject(s, c.projectId);
    if (s.transactions.some((t) => t.contractId === id)) fail('id', 'العقد عليه دفعات متسجلة ومينفعش يتحذف');
    s.contracts = s.contracts.filter((x) => x !== c);
    return { text: `حذف عقد ${find(s.parties, c.partyId).name} في ${find(s.projects, c.projectId).name}` };
  } },
  saveStatement: { roles: OFFICE, run(s, { contractId, date, originalDate, lines }) {
    const c = must(s.contracts, contractId);
    openProject(s, c.projectId);
    if (!isDate(date) || date < '2026-01-01') fail('date', 'التاريخ لازم يكون من 1 يناير 2026');
    const dates = new Set(c.lines.flatMap((l) => l.progress.map((x) => x.date)));
    if (originalDate && !dates.has(originalDate)) fail('date', 'المستخلص مش موجود');
    if (date !== originalDate && dates.has(date)) fail('date', 'فيه مستخلص بنفس التاريخ. عدّله بدل ما تضيف');
    const rows = (Array.isArray(lines) ? lines : []).map((x) => ({ line: find(c.lines, x.id), qty: Number(x.qty) || 0, payout: Number(x.payout) }));
    if (rows.some((x) => !x.line || x.qty < 0 || !(x.payout >= 0 && x.payout <= 100))) fail('lines', 'راجع الكميات ونسبة الصرف');
    const before = (l) => l.progress.filter((x) => x.date !== originalDate);
    const changed = rows.filter((x) => x.qty > 0 || x.payout !== (before(x.line).filter((y) => y.date <= date).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.payout ?? 0));
    if (!changed.some((x) => x.qty > 0 || before(x.line).length)) fail('lines', 'اكتب كمية جديدة في بند واحد على الأقل');
    for (const l of c.lines) l.progress = before(l);
    for (const x of changed) if (x.qty > 0 || x.line.progress.length) x.line.progress.push({ date, qty: x.qty, payout: x.payout });
    return { text: `${originalDate ? 'عدّل' : 'أضاف'} مستخلص ${find(s.parties, c.partyId).name} بتاريخ ${date}` };
  } },
  removeStatement: { roles: OFFICE, run(s, { contractId, date }) {
    const c = must(s.contracts, contractId);
    openProject(s, c.projectId);
    if (!c.lines.some((l) => l.progress.some((x) => x.date === date))) fail('date', 'المستخلص مش موجود');
    for (const l of c.lines) l.progress = l.progress.filter((x) => x.date !== date);
    return { text: `حذف مستخلص ${find(s.parties, c.partyId).name} بتاريخ ${date}` };
  } },
  dismiss: { roles: OFFICE, run(s, { id, reason }, user) {
    if (!String(reason || '').trim()) fail('reason', 'اكتب السبب');
    s.dismissed[String(id).slice(0, 60)] = { reason: String(reason).trim().slice(0, 200), by: user.id };
    return { text: 'تجاهل تنبيه: ' + String(reason).trim().slice(0, 200) };
  } },
};

const ACTIONS = { ...TX, ...MASTER, ...PROJECT, ...CONTRACT };

/** Applies one action and returns the new state. The old state is never changed. */
export function apply(state, name, payload, userId) {
  const user = find(state.users, userId);
  const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
  if (!user || user.archived || !action) fail('action', 'طلب غير معروف');
  if (!action.roles.includes(user.role)) fail('role', 'مش من صلاحياتك');
  const s = structuredClone(state);
  s.lastId = null;
  const done = action.run(s, payload || {}, user);
  s.audit.push({ at: new Date().toISOString(), userId, ...done });
  return s;
}

/** What would change if this transaction were posted: account balances and any new warnings. */
export function preview(s, input, user, today, old) {
  let t;
  try { t = buildTx(s, input, user, old); } catch { return null; }
  const rest = old ? s.transactions.filter((x) => x.id !== old.id) : s.transactions;
  const id = old?.id ?? s.nextId;
  const next = { ...s, transactions: [...rest, { ...t, id, status: 'POSTED' }] };
  const custody = user.role === 'CUSTODY';
  // A custody holder's own drafts are already spent from their point of view.
  const pending = custody ? pendingOf(s, t.from) - (old?.status === 'DRAFT' ? old.amount : 0) : 0;
  const accounts = [t.from, t.to].filter(Boolean).map((a) => ({ id: a, name: find(s.accounts, a).name, after: balance(next, a) - pending }));
  const before = new Set(alerts(s, today).map((a) => a.id));
  let warnings = alerts(next, today).filter((a) => !before.has(a.id));
  if (custody) { // never show them client or budget information
    warnings = warnings.filter((a) => a.id.startsWith('dup-'));
    if (accounts[0].after < 0) warnings.push({ id: 'neg', title: 'المبلغ أكبر من عهدتك', detail: 'راجع المحاسب قبل الصرف' });
  }
  return { accounts, warnings, vat: t.type === 'CLIENT_RECEIPT' && find(s.projects, t.projectId).vat ? t.amount - netOfVat(t.amount) : 0 };
}
