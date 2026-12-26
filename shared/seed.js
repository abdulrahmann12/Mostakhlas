// Sample data only. Every name here is fictional.
// Amounts are written in thousands of EGP and stored as integer piasters.
const K = (n) => Math.round(n * 100000);

const base = {
  users: [
    { id: 'u1', name: 'حسام', role: 'ADMIN' },
    { id: 'u2', name: 'منى', role: 'ACCOUNTANT' },
    { id: 'u3', name: 'كريم', role: 'CUSTODY', accountId: 'k1' },
    { id: 'u4', name: 'ياسر', role: 'ENGINEER', projectIds: ['p1', 'p3'] },
  ],
  accounts: [
    { id: 'bank', name: 'البنك', type: 'BANK', code: '1100', opening: K(850) },
    { id: 'cash', name: 'الخزنة', type: 'MAIN_CASH', code: '1110', opening: K(45) },
    { id: 'k1', name: 'عهدة كريم', type: 'SUB_CUSTODY', code: '1121', opening: 0 },
    { id: 'k2', name: 'عهدة محمود', type: 'SUB_CUSTODY', code: '1122', opening: 0 },
  ],
  clients: [
    { id: 'cl1', name: 'سامي فؤاد' },
    { id: 'cl2', name: 'نادية رشدي' },
    { id: 'cl3', name: 'شركة أفق للاستشارات' },
    { id: 'cl4', name: 'طارق منير' },
  ],
  workItems: [
    ['w1', 'مباني'], ['w2', 'تكسير'], ['w3', 'محارة'], ['w4', 'كهرباء'], ['w5', 'سباكة'], ['w6', 'تكييف'], ['w7', 'دهانات'],
    ['w8', 'مازيكو'], ['w9', 'رخام'], ['w10', 'ألوميتال'], ['w11', 'نجارة'], ['w12', 'جبس'], ['w13', 'أخرى'],
  ].map(([id, name]) => ({ id, name })),
  categories: [
    ['a1', 'إيجار', '6100'], ['a2', 'مرتبات', '6200'], ['a3', 'انتقالات', '6300'], ['a4', 'بوفيه ونظافة', '6400'],
    ['a5', 'كهرباء ومياه', '6500'], ['a6', 'إنترنت وتليفونات', '6600'], ['a7', 'رسوم حكومية', '6700'],
  ].map(([id, name, code]) => ({ id, name, code })),
  parties: [
    { id: 'c-ragab', name: 'رجب للمحارة', type: 'CONTRACTOR' },
    { id: 'c-adel', name: 'عادل للكهرباء', type: 'CONTRACTOR' },
    { id: 'c-ashraf', name: 'أشرف للدهانات', type: 'CONTRACTOR' },
    { id: 'c-saeed', name: 'سعيد للسباكة', type: 'CONTRACTOR' },
    { id: 's-amal', name: 'مخزن مواد البناء', type: 'SUPPLIER' },
    { id: 's-noor', name: 'معرض الرخام', type: 'SUPPLIER' },
    { id: 's-delta', name: 'مخزن الأدوات الصحية', type: 'SUPPLIER' },
  ],
};

const boq = (...v) => v.map(([kind, date, amount, note]) => ({ kind, date, amount: K(amount), note }));
const prog = (...v) => v.map(([date, percent]) => ({ date, percent, by: 'u4' }));
const budget = (o) => Object.entries(o).map(([w, [m, l]]) => ({ workItemId: w, materials: K(m), labour: K(l) }));

const projects = [
  {
    id: 'p1', name: 'فيلا التجمع', clientId: 'cl1', location: 'التجمع الخامس', contractType: 'FIXED', fee: K(260), rate: 0, vat: false, status: 'ACTIVE',
    boq: boq(['ORIGINAL', '2026-01-10', 2400, 'المقايسة الأصلية'], ['ADDENDUM', '2026-07-05', 180, 'ملحق: تشطيب الروف']),
    progress: prog(['2026-02-28', 12], ['2026-04-30', 30], ['2026-06-30', 46], ['2026-09-30', 65], ['2026-12-15', 78]),
    budget: budget({ w2: [0, 45], w1: [180, 95], w3: [120, 170], w4: [190, 115], w5: [170, 90], w9: [310, 80], w7: [140, 130], w11: [260, 60] }),
  },
  {
    id: 'p2', name: 'شقة الشيخ زايد', clientId: 'cl2', location: 'الشيخ زايد', contractType: 'PERCENTAGE', fee: 0, rate: 15, vat: false, status: 'ACTIVE',
    boq: [], progress: prog(['2026-08-31', 40], ['2026-12-10', 75]),
    budget: budget({ w2: [0, 20], w3: [45, 60], w5: [95, 35], w8: [160, 45], w7: [70, 60], w10: [110, 15] }),
  },
  {
    id: 'p3', name: 'مقر إداري مدينة نصر', clientId: 'cl3', location: 'مدينة نصر', contractType: 'FIXED', fee: K(320), rate: 0, vat: true, status: 'ACTIVE',
    boq: boq(['ORIGINAL', '2026-05-12', 3300, 'المقايسة الأصلية'], ['AMENDMENT', '2026-09-20', -100, 'تعديل: إلغاء قواطيع زجاج']),
    progress: prog(['2026-07-31', 8], ['2026-09-30', 20], ['2026-12-18', 35]),
    budget: budget({ w2: [0, 90], w1: [320, 180], w12: [240, 210], w4: [380, 240], w6: [620, 90], w7: [170, 160] }),
  },
  {
    id: 'p4', name: 'شقة المعادي', clientId: 'cl1', location: 'المعادي', contractType: 'FIXED', fee: K(60), rate: 0, vat: false, status: 'CLOSED',
    boq: boq(['ORIGINAL', '2026-01-05', 620, 'المقايسة الأصلية']),
    progress: prog(['2026-03-31', 55], ['2026-06-20', 100]),
    budget: budget({ w3: [60, 55], w5: [85, 40], w8: [130, 45], w7: [60, 55], w11: [50, 0] }),
  },
  {
    id: 'p5', name: 'كافيه المهندسين', clientId: 'cl4', location: 'المهندسين', contractType: 'PERCENTAGE', fee: 0, rate: 18, vat: false, status: 'ACTIVE',
    boq: [], progress: prog(['2026-12-05', 45]),
    budget: budget({ w2: [0, 18], w12: [55, 40], w4: [70, 35], w7: [40, 32], w10: [130, 20] }),
  },
];

const line = (id, description, unit, qty, rate, ...progress) => ({
  id, description, unit, qty, rate: Math.round(rate * 100),
  progress: progress.map(([date, q, payout]) => ({ date, qty: q, payout })),
});
const contracts = [
  { id: 'c1', projectId: 'p1', workItemId: 'w3', partyId: 'c-ragab', lines: [
    line('l1', 'محارة حوائط', 'م²', 1400, 85, ['2026-05-20', 1000, 85], ['2026-08-10', 400, 90]),
    line('l2', 'محارة أسقف', 'م²', 480, 110, ['2026-05-20', 300, 85], ['2026-08-10', 120, 90])] },
  { id: 'c2', projectId: 'p4', workItemId: 'w3', partyId: 'c-ragab', lines: [
    line('l1', 'محارة حوائط وأسقف', 'م²', 620, 85, ['2026-02-10', 400, 90], ['2026-03-12', 220, 100])] },
  { id: 'c3', projectId: 'p1', workItemId: 'w4', partyId: 'c-adel', lines: [
    line('l1', 'تأسيس كهرباء', 'نقطة', 210, 320, ['2026-04-15', 130, 90], ['2026-06-18', 80, 100]),
    line('l2', 'تشطيب كهرباء', 'نقطة', 210, 180, ['2026-12-08', 90, 80])] },
  { id: 'c4', projectId: 'p3', workItemId: 'w4', partyId: 'c-adel', lines: [
    line('l1', 'تأسيس كهرباء', 'نقطة', 340, 350, ['2026-10-12', 90, 90], ['2026-11-20', 60, 90])] },
  { id: 'c5', projectId: 'p1', workItemId: 'w7', partyId: 'c-ashraf', lines: [
    line('l1', 'دهانات حوائط 3 أوجه', 'م²', 2600, 48, ['2026-11-28', 900, 85])] },
  { id: 'c6', projectId: 'p2', workItemId: 'w5', partyId: 'c-saeed', lines: [
    line('l1', 'تأسيس وتشطيب سباكة', 'نقطة', 64, 450, ['2026-07-22', 40, 90], ['2026-09-15', 24, 95])] },
  { id: 'c7', projectId: 'p5', workItemId: 'w7', partyId: 'c-ashraf', lines: [
    line('l1', 'دهانات داخلية', 'م²', 540, 55, ['2026-12-02', 540, 100])] },
];

// [date, work item, M|L, amount, description, source]
// source: account id, 's:<supplier>' for a credit invoice, 'c:<contract>' for a contractor payment
const costs = {
  p1: [
    ['01-14', 'w2', 'L', 24, 'يوميات تكسير الدور الأرضي'], ['01-27', 'w2', 'L', 18, 'يوميات تكسير ونقل رتش'],
    ['02-04', 'w1', 'M', 96, 'طوب أحمر وأسمنت', 's:s-amal'], ['02-16', 'w1', 'L', 48, 'مصنعيات مباني'], ['03-03', 'w1', 'M', 71, 'فاتورة طوب ورمل'], ['03-18', 'w1', 'L', 41, 'مصنعيات مباني'],
    ['04-06', 'w3', 'M', 62, 'أسمنت ورمل محارة'], ['04-22', 'w3', 'L', 50, 'دفعة أولى محارة', 'c:c1'], ['05-25', 'w3', 'L', 40, 'دفعة ثانية محارة', 'c:c1'], ['06-09', 'w3', 'M', 46, 'أسمنت محارة'], ['08-12', 'w3', 'L', 30, 'دفعة ثالثة محارة', 'c:c1'],
    ['04-12', 'w4', 'M', 88, 'خراطيم وأسلاك كهرباء'], ['04-18', 'w4', 'L', 35, 'دفعة أولى كهرباء', 'c:c3'], ['06-20', 'w4', 'L', 30, 'دفعة ثانية كهرباء', 'c:c3'], ['10-05', 'w4', 'M', 57, 'مفاتيح وبرايز'], ['12-09', 'w4', 'L', 10, 'دفعة تشطيب كهرباء', 'c:c3'],
    ['05-11', 'w5', 'M', 104, 'مواسير ومحابس', 's:s-delta'], ['05-28', 'w5', 'L', 46, 'مصنعيات تأسيس سباكة'], ['09-14', 'w5', 'M', 87, 'خلاطات وأطقم حمام'], ['10-19', 'w5', 'L', 44, 'مصنعيات تشطيب سباكة'],
    ['07-15', 'w9', 'M', 168, 'رخام أرضيات', 's:s-noor'], ['08-24', 'w9', 'M', 94, 'رخام سلم'], ['09-08', 'w9', 'L', 52, 'مصنعيات تركيب رخام'],
    ['10-26', 'w11', 'M', 132, 'خشب وأبواب'], ['11-17', 'w11', 'L', 28, 'مصنعيات نجارة'],
    ['11-24', 'w7', 'M', 58, 'معجون ودهانات'], ['12-01', 'w7', 'L', 25, 'دفعة أولى دهانات', 'c:c5'],
    ['12-21', 'w7', 'M', 6.4, 'فاتورة دهانات وسيلر'], ['12-22', 'w7', 'M', 6.4, 'فاتورة دهانات وسيلر'],
  ],
  p2: [
    ['06-08', 'w2', 'L', 17.5, 'يوميات تكسير'], ['06-24', 'w3', 'M', 39, 'أسمنت ورمل'], ['07-06', 'w3', 'L', 54, 'مصنعيات محارة'],
    ['07-14', 'w5', 'M', 88, 'أدوات صحية', 's:s-delta'], ['07-25', 'w5', 'L', 12, 'دفعة أولى سباكة', 'c:c6'], ['09-18', 'w5', 'L', 8, 'دفعة ثانية سباكة', 'c:c6'],
    ['09-02', 'w8', 'M', 142, 'سيراميك وبورسلين'], ['09-28', 'w8', 'L', 43, 'مصنعيات تركيب سيراميك'],
    ['10-21', 'w7', 'M', 46, 'دهانات ومعجون'], ['11-08', 'w7', 'L', 38, 'مصنعيات دهانات'], ['11-26', 'w10', 'M', 104, 'دفعة شبابيك ألوميتال'],
  ],
  p3: [
    ['06-02', 'w2', 'L', 48, 'يوميات تكسير وتشوين'], ['06-22', 'w2', 'L', 36, 'يوميات تكسير'],
    ['07-08', 'w1', 'M', 154, 'طوب وأسمنت', 's:s-amal'], ['07-29', 'w1', 'L', 88, 'مصنعيات مباني'], ['08-18', 'w1', 'M', 98, 'فاتورة طوب خفيف'], ['09-10', 'w1', 'L', 62, 'مصنعيات مباني'],
    ['10-07', 'w4', 'M', 136, 'كابلات ولوحات'], ['10-14', 'w4', 'L', 35, 'دفعة أولى كهرباء', 'c:c4'], ['11-22', 'w4', 'L', 25, 'دفعة ثانية كهرباء', 'c:c4'],
    ['11-04', 'w12', 'M', 118, 'ألواح جبس وقطاعات'], ['11-25', 'w12', 'L', 74, 'مصنعيات أسقف جبس'], ['12-14', 'w6', 'M', 165, 'دفعة وحدات تكييف مركزي'],
  ],
  p4: [
    ['01-12', 'w3', 'M', 56, 'أسمنت ورمل'], ['02-12', 'w3', 'L', 30, 'دفعة أولى محارة', 'c:c2'], ['03-15', 'w3', 'L', 22.7, 'تصفية محارة', 'c:c2'],
    ['02-20', 'w5', 'M', 81, 'أدوات صحية'], ['03-05', 'w5', 'L', 38, 'مصنعيات سباكة'], ['04-08', 'w8', 'M', 124, 'سيراميك'], ['04-26', 'w8', 'L', 43, 'مصنعيات سيراميك'],
    ['05-17', 'w7', 'M', 52, 'دهانات'], ['06-03', 'w7', 'L', 51, 'مصنعيات دهانات'], ['06-10', 'w11', 'M', 46, 'أبواب خشب'],
  ],
  p5: [
    ['10-12', 'w2', 'L', 16, 'يوميات تكسير'], ['10-28', 'w4', 'M', 54, 'كابلات وإضاءة'], ['11-05', 'w4', 'L', 27, 'مصنعيات كهرباء'], ['11-16', 'w12', 'M', 47, 'ألواح جبس'],
    ['11-29', 'w7', 'M', 31, 'دهانات'], ['12-04', 'w7', 'L', 29.7, 'تصفية دهانات', 'c:c7'], ['12-12', 'w12', 'L', 33, 'مصنعيات جبس'],
  ],
};
const receipts = [
  ['01-08', 'p4', 300], ['01-12', 'p1', 500], ['03-20', 'p4', 250], ['04-10', 'p1', 450], ['06-01', 'p2', 250], ['05-20', 'p3', 570], ['06-22', 'p4', 130],
  ['07-12', 'p1', 480], ['08-30', 'p2', 250], ['10-02', 'p3', 570], ['10-08', 'p5', 400], ['10-15', 'p1', 420], ['11-03', 'p2', 175], ['12-07', 'p1', 300],
];
const supplierPayments = [
  ['03-10', 's-amal', 'p1', 96], ['06-15', 's-delta', 'p1', 104], ['08-05', 's-delta', 'p2', 50], ['08-20', 's-noor', 'p1', 100], ['09-03', 's-amal', 'p3', 154],
];
const custody = [
  ['CUSTODY_ISSUE', '10-20', 'k2', 20, 'عهدة موقع المهندسين'], ['CUSTODY_ISSUE', '11-30', 'k1', 25, 'عهدة موقع التجمع'], ['CUSTODY_ISSUE', '12-13', 'k1', 15, 'تعزيز عهدة'],
  ['CUSTODY_RETURN', '12-10', 'k1', 4, 'رد باقي عهدة'],
];
const custodySpend = [
  ['10-29', 'p5', 'w13', 'M', 5.2, 'مستلزمات موقع', 'k2'], ['11-09', 'p5', 'w13', 'L', 3.6, 'يوميات تشوين', 'k2'],
  ['12-03', 'p1', 'w13', 'M', 4.35, 'مواد لصق ومسامير', 'k1'], ['12-08', 'p1', 'w13', 'L', 6.2, 'يوميات نظافة ونقل', 'k1'], ['12-17', 'p3', 'w13', 'M', 3.9, 'عدة ومستلزمات', 'k1'],
];
const drafts = [
  ['12-23', 'p1', 'w7', 'M', 1.85, 'رولات وفرش دهان', 'k1'], ['12-24', 'p3', 'w12', 'L', 2.6, 'يوميات عمال جبس', 'k1'], ['12-24', 'p1', 'w13', 'M', 0.74, 'أكياس رتش', 'k1'],
];

import { migrate } from './actions.js';

export function createSeed() {
  const txs = [];
  const add = (type, date, amount, rest) => txs.push({
    type, date: '2026-' + date, amount: K(amount), description: '', documentNo: '', status: 'POSTED', createdBy: 'u2', approvedBy: 'u2', ...rest,
  });
  let doc = 1040;
  for (const [projectId, rows] of Object.entries(costs)) for (const [date, workItemId, t, amount, description, src = 'cash'] of rows) {
    const [kind, ref] = src.split(':');
    const common = { projectId, workItemId, costType: t === 'M' ? 'MATERIALS' : 'LABOUR', description };
    if (kind === 's') add('SUPPLIER_INVOICE', date, amount, { ...common, partyId: ref, documentNo: String(++doc) });
    else if (kind === 'c') add('CONTRACTOR_PAYMENT', date, amount, { ...common, contractId: ref, partyId: contracts.find((c) => c.id === ref).partyId, from: 'cash' });
    else add('PROJECT_EXPENSE', date, amount, { ...common, from: kind, documentNo: t === 'M' ? String(++doc) : '' });
  }
  for (const [date, projectId, workItemId, t, amount, description, from] of custodySpend)
    add('PROJECT_EXPENSE', date, amount, { projectId, workItemId, costType: t === 'M' ? 'MATERIALS' : 'LABOUR', description, from, createdBy: 'u3' });
  for (const [date, projectId, amount] of receipts) add('CLIENT_RECEIPT', date, amount, { projectId, to: 'bank', description: 'دفعة من العميل' });
  for (const [date, partyId, projectId, amount] of supplierPayments) add('SUPPLIER_PAYMENT', date, amount, { partyId, projectId, from: 'cash', description: 'سداد فاتورة آجلة' });
  for (const [type, date, k, amount, description] of custody)
    add(type, date, amount, { from: type === 'CUSTODY_ISSUE' ? 'cash' : k, to: type === 'CUSTODY_ISSUE' ? k : 'cash', description });

  for (let m = 1; m <= 12; m++) {
    const d = (day) => `${String(m).padStart(2, '0')}-${day}`;
    const w = (m * 7) % 5; // small, repeatable variation between months
    add('ADMIN_EXPENSE', d('03'), 12, { categoryId: 'a1', from: 'cash', description: 'إيجار المكتب' });
    if (m < 12) add('ADMIN_EXPENSE', d('28'), 28, { categoryId: 'a2', from: 'bank', description: 'مرتبات الشهر' });
    add('ADMIN_EXPENSE', d('11'), 2.1 + w * 0.35, { categoryId: 'a3', from: 'cash', description: 'انتقالات مهندسين' });
    add('ADMIN_EXPENSE', d('19'), 1.2 + w * 0.15, { categoryId: 'a4', from: 'cash', description: 'بوفيه ونظافة المكتب' });
    add('ADMIN_EXPENSE', d('13'), 0.9 + w * 0.2, { categoryId: 'a5', from: 'cash', description: 'فاتورة كهرباء ومياه' });
    add('ADMIN_EXPENSE', d('06'), 0.65, { categoryId: 'a6', from: 'cash', description: 'إنترنت وتليفونات' });
    if (m % 3 === 0) add('ADMIN_EXPENSE', d('16'), 3.4, { categoryId: 'a7', from: 'bank', description: 'رسوم وتأمينات' });
    if (m < 12) add('BANK_FEE', d('28'), 0.12 + w * 0.02, { from: 'bank', description: 'عمولات بنكية' });

    // The bank tops up the cash box twice a month to cover what is spent from it.
    for (const [from, to] of [['01', '14'], ['15', '31']]) {
      const out = txs.filter((t) => t.from === 'cash' && t.date >= '2026-' + d(from) && t.date <= '2026-' + d(to)).reduce((s, t) => s + t.amount, 0);
      const amount = Math.ceil(out / K(10)) * 10;
      if (amount) add('BANK_TO_CASH', d(from), amount, { from: 'bank', to: 'cash', description: 'تحويل من البنك للخزنة' });
    }
  }
  const order = { BANK_TO_CASH: 0, CLIENT_RECEIPT: 0 };
  txs.sort((a, b) => a.date.localeCompare(b.date) || (order[a.type] ?? 1) - (order[b.type] ?? 1));
  for (const [date, projectId, workItemId, t, amount, description, from] of drafts)
    add('PROJECT_EXPENSE', date, amount, { projectId, workItemId, costType: t === 'M' ? 'MATERIALS' : 'LABOUR', description, from, status: 'DRAFT', createdBy: 'u3', approvedBy: null });
  txs.forEach((t, i) => { t.id = i + 1; });
  return migrate(structuredClone({ ...base, projects, contracts, transactions: txs, dismissed: {}, audit: [], nextId: txs.length + 1 }));
}
