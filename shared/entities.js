// Master data described once: the API validates with it and the UI builds its forms from it.
import { balance, find, movements } from './core.js';

export class RuleError extends Error { constructor(fields) { super(Object.values(fields)[0]); this.fields = fields; } }
export const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
export const OFFICE = ['ADMIN', 'ACCOUNTANT'];
export const ROLES = { ADMIN: 'المالك', ACCOUNTANT: 'المحاسب', CUSTODY: 'صاحب عهدة', ENGINEER: 'مهندس' };
export const CONTRACT_TYPES = { FIXED: 'مقايسة + إشراف ثابت', PERCENTAGE: 'تكلفة + نسبة إشراف' };
export const PARTY_TYPES = { CONTRACTOR: 'مقاول', SUPPLIER: 'مورد', EMPLOYEE: 'موظف' };
export const BOQ_KINDS = { ORIGINAL: 'المقايسة الأصلية', ADDENDUM: 'ملحق', AMENDMENT: 'تعديل' };

export const live = (list, keep) => list.filter((x) => !x.archived || x.id === keep);
const names = (list, keep) => live(list, keep).map((x) => [x.id, x.name]);
const hasMoves = (s, p) => movements(s).some((m) => m.projectId === p.id);
const lockTerms = (s, p) => hasMoves(s, p) && 'مقفول لأن المشروع عليه حركات معتمدة، وتغييره هيغيّر حسابات قديمة';
const name = (label = 'الاسم') => ({ key: 'name', label, type: 'text', required: true });
const phone = { key: 'phone', label: 'التليفون', type: 'tel' };
const notes = { key: 'notes', label: 'ملاحظات', type: 'text' };

export const ENTITIES = {
  clients: { one: 'عميل', roles: OFFICE, fields: [name(), phone, notes], used: (s, id) => s.projects.filter((p) => p.clientId === id).length },
  parties: {
    one: 'طرف', roles: OFFICE,
    fields: [name(), { key: 'type', label: 'النوع', type: 'choice', required: true, options: () => Object.entries(PARTY_TYPES), lock: (s, x) => ENTITIES.parties.used(s, x.id) > 0 && 'مقفول لأن الطرف عليه حركات أو عقود' }, phone, notes],
    used: (s, id) => s.transactions.filter((t) => t.partyId === id).length + s.contracts.filter((c) => c.partyId === id).length,
  },
  workItems: {
    one: 'بند', roles: OFFICE, fields: [name('اسم البند')],
    used: (s, id) => s.transactions.filter((t) => t.workItemId === id).length + s.contracts.filter((c) => c.workItemId === id).length + s.projects.filter((p) => p.budget.some((b) => b.workItemId === id)).length,
  },
  categories: { one: 'نوع مصروف', roles: OFFICE, fields: [name('اسم المصروف')], used: (s, id) => s.transactions.filter((t) => t.categoryId === id).length, code: [6701, 6899] },
  accounts: {
    one: 'حساب', roles: ['ADMIN'], code: [1121, 1199],
    fields: [name('اسم الحساب'), { key: 'opening', label: 'رصيد أول المدة (1 يناير 2026)', type: 'money' }],
    used: (s, id) => s.transactions.filter((t) => t.from === id || t.to === id).length + s.users.filter((u) => u.accountId === id).length,
    guard(s, x) {
      if (x.type !== 'SUB_CUSTODY') return 'حساب أساسي مينفعش يتحذف';
      if (balance(s, x.id)) return 'العهدة لسه فيها رصيد. صفّيها الأول';
      if (s.transactions.some((t) => t.status === 'DRAFT' && t.from === x.id)) return 'العهدة عليها مصروفات مستنية اعتماد';
      if (s.users.some((u) => u.accountId === x.id && !u.archived)) return 'العهدة مربوطة بمستخدم شغال';
    },
  },
  users: {
    one: 'مستخدم', roles: ['ADMIN'],
    fields: [
      name(), { key: 'role', label: 'الصلاحية', type: 'choice', required: true, options: () => Object.entries(ROLES) },
      { key: 'accountId', label: 'العهدة', type: 'select', required: true, when: (v) => v.role === 'CUSTODY', options: (s, v) => names(s.accounts.filter((a) => a.type === 'SUB_CUSTODY'), v), create: 'accounts' },
      { key: 'projectIds', label: 'المشروعات', type: 'many', required: true, when: (v) => v.role === 'ENGINEER', options: (s) => s.projects.filter((p) => p.status === 'ACTIVE').map((p) => [p.id, p.name]) },
    ],
    used: (s, id) => s.transactions.filter((t) => [t.createdBy, t.approvedBy, t.cancelledBy].includes(id)).length + s.projects.filter((p) => p.progress.some((x) => x.by === id)).length + s.audit.filter((a) => a.userId === id).length,
    guard(s, x, user) {
      if (x.id === user.id) return 'مينفعش تحذف المستخدم اللي انت شغال بيه';
      if (x.role === 'ADMIN' && live(s.users).filter((u) => u.role === 'ADMIN').length < 2) return 'لازم يفضل مالك واحد على الأقل';
    },
    check(s, x, old) {
      if (x.role === 'CUSTODY' && live(s.users).some((u) => u.id !== old?.id && u.accountId === x.accountId)) return { accountId: 'العهدة دي مربوطة بمستخدم تاني' };
      if (old?.role === 'ADMIN' && x.role !== 'ADMIN' && live(s.users).filter((u) => u.role === 'ADMIN').length < 2) return { role: 'لازم يفضل مالك واحد على الأقل' };
    },
  },
  projects: {
    one: 'مشروع', roles: OFFICE,
    fields: [
      name('اسم المشروع'), { key: 'clientId', label: 'العميل', type: 'select', required: true, options: (s, v) => names(s.clients, v), create: 'clients' },
      { key: 'location', label: 'المكان', type: 'text' },
      { key: 'contractType', label: 'نوع التعاقد', type: 'choice', required: true, options: () => Object.entries(CONTRACT_TYPES), lock: lockTerms },
      { key: 'boqAmount', label: 'قيمة المقايسة', type: 'money', required: true, createOnly: true, when: (v) => v.contractType === 'FIXED' },
      { key: 'boqDate', label: 'تاريخ المقايسة', type: 'date', required: true, createOnly: true, when: (v) => v.contractType === 'FIXED' },
      { key: 'fee', label: 'أتعاب الإشراف', type: 'money', when: (v) => v.contractType === 'FIXED' },
      { key: 'rate', label: 'نسبة الإشراف %', type: 'percent', required: true, when: (v) => v.contractType === 'PERCENTAGE', lock: lockTerms },
      { key: 'vat', label: 'عليه ضريبة قيمة مضافة 14%', type: 'bool', lock: lockTerms },
    ],
    used: (s, id) => s.transactions.filter((t) => t.projectId === id).length + s.contracts.filter((c) => c.projectId === id).length + (find(s.projects, id)?.progress.length || 0),
  },
};

/** Forms that belong to a project. */
export const PROJECT_FORMS = {
  boq: [
    { key: 'kind', label: 'النوع', type: 'choice', required: true, options: () => Object.entries(BOQ_KINDS) },
    { key: 'amount', label: 'القيمة', type: 'money', required: true, signed: true, hint: 'في التعديل اكتب الفرق بس. لو العقد قلّ اكتب الرقم بالسالب' },
    { key: 'date', label: 'التاريخ', type: 'date', required: true }, { key: 'note', label: 'البيان', type: 'text' },
  ],
  budget: [
    { key: 'workItemId', label: 'البند', type: 'select', required: true, options: (s, v) => names(s.workItems, v), create: 'workItems' },
    { key: 'materials', label: 'خامات متوقعة', type: 'money' }, { key: 'labour', label: 'مصنعيات متوقعة', type: 'money' }, { key: 'reason', label: 'سبب التعديل', type: 'text' },
  ],
  progress: [{ key: 'percent', label: 'نسبة الإنجاز %', type: 'percent', required: true }, { key: 'date', label: 'التاريخ', type: 'date', required: true }],
};

/** Keeps only the described fields and reports the ones that are wrong. */
export function clean(s, fields, input, old) {
  const out = {}, err = {};
  for (const f of fields) {
    if (f.createOnly && old) continue;
    let v = input[f.key];
    if (f.when && !f.when(input)) { out[f.key] = f.type === 'money' || f.type === 'percent' ? 0 : f.type === 'many' ? [] : null; continue; }
    const wrong = (m) => { err[f.key] = m; };
    if (f.type === 'money') { v ||= 0; if (!Number.isSafeInteger(v) || (v < 0 && !f.signed)) wrong('اكتب مبلغ صحيح'); else if (f.required && !v) wrong('اكتب ' + f.label); }
    else if (f.type === 'percent') { if (v === '' || v == null) v = f.required ? NaN : 0; v = Number(v); if (!(v >= 0 && v <= 100)) wrong('النسبة من 0 لـ 100'); }
    else if (f.type === 'bool') v = v === true;
    else if (f.type === 'date') { if (!isDate(v) || v < '2026-01-01') wrong('التاريخ لازم يكون من 1 يناير 2026'); }
    else if (f.type === 'many') { const ids = f.options(s).map((o) => o[0]); v = Array.isArray(v) ? [...new Set(v)].filter((x) => ids.includes(x)) : []; if (f.required && !v.length) wrong('اختار واحد على الأقل'); }
    else if (f.options) { if (!f.options(s, old?.[f.key]).some((o) => o[0] === v)) { if (f.required || v) wrong('اختار ' + f.label); v = v || null; } }
    else { v = String(v ?? '').trim().slice(0, 200); if (f.required && !v) wrong('اكتب ' + f.label); }
    const locked = old && f.lock?.(s, old);
    if (locked && v !== (old[f.key] ?? null)) wrong(locked);
    out[f.key] = v;
  }
  if (Object.keys(err).length) throw new RuleError(err);
  return out;
}
export const showValue = (s, f, v) => (f.type === 'money' ? (v / 100).toLocaleString('en-US') : f.type === 'bool' ? (v ? 'نعم' : 'لا') : f.type === 'many' ? (v || []).map((id) => f.options(s).find((o) => o[0] === id)?.[1]).filter(Boolean).join('، ') : f.options ? f.options(s, v).find((o) => o[0] === v)?.[1] || '' : String(v ?? ''));
export const nextCode = (s, [from, to]) => { const used = new Set([...s.accounts, ...s.categories].map((x) => x.code).concat(s.retiredCodes)); for (let c = from; c <= to; c++) if (!used.has(String(c))) return String(c); throw new RuleError({ name: 'مفيش أكواد متاحة' }); };
export const usage = (s, entity, id) => ENTITIES[entity].used(s, id);
