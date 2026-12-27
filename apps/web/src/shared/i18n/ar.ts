import { accountingAr } from './accounting.ts';
import { reportsAr } from './reports.ts';

const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`);

/** The parts of an alert's second line, already written as text. */
interface AlertWords { name: string; project: string; amount: string; other: string; days: number; percent: number }

export const ar = {
  brand: 'مستخلص',
  language: 'English',
  common: {
    add: 'إضافة', save: 'حفظ', cancel: 'إلغاء', delete: 'حذف', edit: 'تعديل', restore: 'استرجاع', close: 'إغلاق', back: 'رجوع', search: 'بحث', all: 'الكل', none: 'بدون', retry: 'حاول تاني',
    active: 'نشط', archived: 'الأرشيف', optional: 'اختياري', choose: 'اختار', copy: 'نسخ', copied: 'تم النسخ', actions: 'إجراءات', loading: 'جاري التحميل',
    results: (n: number) => (n ? count(n, 'نتيجة واحدة', 'نتيجتين', 'نتائج', 'نتيجة') : 'مفيش نتائج'),
    page: (page: number, pages: number) => `صفحة ${page} من ${pages}`, previous: 'السابق', next: 'التالي',
    saved: 'تم الحفظ', deleted: 'تم الحذف', movedToArchive: 'مستخدم في بيانات تانية، فاتنقل للأرشيف', restored: 'تم الاسترجاع',
    noMatches: 'مفيش نتائج للبحث ده', clearSearch: 'امسح البحث', emptyArchive: 'الأرشيف فاضي',
    unsaved: 'في تعديلات لسه متحفظتش. تقفل من غير حفظ؟', discard: 'اقفل من غير حفظ', keepEditing: 'كمّل تعديل',
    deleteTitle: (name: string) => `حذف «${name}»؟`, deleteNote: 'لو مستخدم في بيانات تانية هيتنقل للأرشيف بدل ما يتحذف، وتقدر ترجعه.',
    never: 'لسه', notFound: 'الصفحة دي مش موجودة', broken: 'الصفحة دي حصل فيها عطل. اتبعت لنا، وبياناتك المحفوظة زي ما هي.', reload: 'افتح الصفحة تاني', goHome: 'ارجع للرئيسية', openMenu: 'افتح القائمة',
  },
  groups: { main: '', money: 'الفلوس', books: 'الحسابات', records: 'السجلات', setup: 'الإعدادات', admin: 'الإدارة' },
  modules: { home: 'الرئيسية', ownProjects: 'مشاريعي', alerts: 'التنبيهات', reports: 'التقارير', statements: 'القوائم المالية', journal: 'دفتر القيود', periods: 'قفل الفترات', contracts: 'عقود المقاولين', transactions: 'الحركات', cashAccounts: 'الخزنة والعهد', ownCustody: 'عهدتي', openings: 'الأرصدة الافتتاحية', projects: 'المشاريع', clients: 'العملاء', parties: 'المقاولين والموردين', workItems: 'بنود الأعمال', categories: 'بنود المصاريف', users: 'المستخدمين', roles: 'الأدوار والصلاحيات', audit: 'سجل النشاط' },
  about: {
    transactions: 'كل جنيه دخل أو خرج، مرة واحدة', cashAccounts: 'مين معاه كام، والمصروفات المستنية اعتماد', openings: 'الأرصدة قبل 1 يناير 2026', projects: 'المواقع اللي شغالين فيها', ownProjects: 'سجّل نسبة الإنجاز كل ما الشغل يتقدم', contracts: 'المتفق عليه، والمستخلصات، والمستحق لكل مقاول', journal: 'كل قيد في الحسابات، وتحته حركته', periods: 'سجل الإيراد واقفل كل ربع سنة عشان أرقامه متتغيرش', alerts: 'حاجات محتاجة مراجعة منك', reports: 'افتح تقرير جاهز، أو اعمل واحد على مقاسك',
    clients: 'أصحاب المشاريع والعقود', parties: 'كل اللي بتتعامل معاهم في الشغل', workItems: 'التقسيمة اللي بتتحسب عليها تكلفة المشروع', categories: 'المصاريف اللي مش على مشروع',
    users: 'مين يقدر يدخل على النظام', roles: 'كل دور يشوف إيه ويعمل إيه', audit: 'مين عمل إيه وإمتى',
  },
  addNew: { projects: 'مشروع جديد', contracts: 'عقد جديد', clients: 'عميل جديد', parties: 'إضافة جديد', workItems: 'بند جديد', categories: 'بند جديد', users: 'مستخدم جديد', roles: 'دور جديد' },
  editTitle: { projects: 'تعديل مشروع', contracts: 'تعديل العقد', clients: 'تعديل عميل', parties: 'تعديل البيانات', workItems: 'تعديل بند', categories: 'تعديل بند' },
  empty: { contracts: 'لسه مفيش عقود. ضيف عقد عشان تقدر تسجل مستخلصات ودفعات للمقاول.', projects: 'لسه مفيش مشاريع. ضيف أول مشروع عشان تسجل عليه مصروفات.', clients: 'لسه مفيش عملاء. ضيف أول عميل عشان تعمله مشروع.', parties: 'لسه مفيش مقاولين أو موردين.', workItems: 'لسه مفيش بنود أعمال.', categories: 'لسه مفيش بنود مصاريف.' },
  fields: {
    name: 'الاسم', nameAr: 'الاسم بالعربي', nameEn: 'الاسم بالإنجليزي', phone: 'التليفون', notes: 'ملاحظات', type: 'النوع', parentId: 'البند الرئيسي', email: 'البريد الإلكتروني', password: 'كلمة السر', roleId: 'الدور', role: 'الدور',
    locale: 'لغة النظام', isActive: 'الحالة', lastLogin: 'آخر دخول', current: 'كلمة السر الحالية', next: 'كلمة السر الجديدة', confirm: 'أعد كتابة كلمة السر الجديدة', permissions: 'الصلاحيات',
    amount: 'المبلغ', date: 'التاريخ', documentNo: 'رقم المستند', description: 'البيان', projectId: 'المشروع', workItemId: 'البند', costType: 'خامات أو مصنعيات', categoryId: 'نوع المصروف', partyId: 'الطرف', fromId: 'الصرف من', toId: 'إلى', custodyId: 'صاحب العهدة', holderUserId: 'صاحب العهدة',
    clientId: 'العميل', location: 'المكان', contractType: 'نوع العقد', supervisionFee: 'أتعاب الإشراف', supervisionRate: 'نسبة الإشراف %', vatEnabled: 'عليه ضريبة قيمة مضافة 14%', code: 'الكود', balance: 'الرصيد',
    kind: 'النوع', note: 'البيان', materials: 'خامات متوقعة', labour: 'مصنعيات متوقعة', reason: 'السبب', percent: 'نسبة الإنجاز %', engineers: 'المهندسين', lines: 'الأعمال', unit: 'الوحدة', qty: 'الكمية', rate: 'الفئة', payout: 'نسبة الصرف %', supervision: 'الإشراف',
    revenue: 'الإيراد', yearProfit: 'ربح السنة', duplicateDays: 'أيام البحث عن المكرر', custodyDays: 'أيام العهدة المفتوحة', budgetPercent: 'نسبة التنبيه من المتوقع %', progressGap: 'فرق المصروف عن الإنجاز %', unusualTimes: 'مبلغ أكبر من المعتاد بكام مرة',
  },
  partyTypes: { CONTRACTOR: 'مقاول', SUPPLIER: 'مورد', EMPLOYEE: 'موظف' },
  locales: { ar: 'العربية', en: 'الإنجليزية' },
  contractTypes: { FIXED: 'قيمة ثابتة', PERCENTAGE: 'نسبة من التكلفة' },
  costTypes: { MATERIALS: 'خامات', LABOUR: 'مصنعيات' },
  types: { PROJECT_EXPENSE: 'مصروف مشروع', CONTRACTOR_PAYMENT: 'دفعة مقاول', SUPPLIER_PAYMENT: 'سداد مورد', ADMIN_EXPENSE: 'مصروف إداري', BANK_FEE: 'رسوم بنك', CLIENT_RECEIPT: 'دفعة من عميل', BANK_TO_CASH: 'من البنك للخزنة', CUSTODY_ISSUE: 'صرف عهدة', CUSTODY_RETURN: 'رد عهدة', SUPPLIER_INVOICE: 'فاتورة مورد آجلة' },
  statuses: { DRAFT: 'مستنية اعتماد', POSTED: 'معتمدة', CANCELLED: 'ملغية', REJECTED: 'مرفوضة', WITHDRAWN: 'محذوفة' },
  tx: {
    add: 'حركة جديدة', edit: 'تعديل الحركة', addExpense: 'تسجيل مصروف', kind: 'نوع الحركة', groups: { out: 'صرف', in: 'قبض', move: 'تحويل', credit: 'شراء آجل' }, currency: 'جنيه',
    save: 'تسجيل الحركة', send: 'إرسال للاعتماد', again: 'تسجيل وإضافة تاني', savedOne: 'الحركة اتسجلت', sent: 'اتبعت للاعتماد', savedAgain: (n: number) => `اتسجل ${n}، والمشروع والتاريخ زي ما هم`,
    contractor: 'المقاول', supplier: 'المورد', supplierDebt: 'المورد والمبلغ المستحق', noProject: 'رصيد افتتاحي', due: 'المستحق له', contract: 'المقاول والشغل', noContracts: 'مفيش عقود مقاولين. ضيف عقد للمقاول الأول.', overpaid: (n: string) => `أكتر من المستحق للمقاول بـ ${n}`, over_budget: (n: string) => `البند هيعدّي المتوقع بـ ${n}`, only: 'عرض', noDebts: 'مفيش مبالغ مستحقة لموردين. سجل فاتورة آجلة الأول.',
    photo: 'إضافة صورة الفاتورة', photoN: (n: number) => `صورة ${n}`, removePhoto: 'شيل الصورة', photoFailed: 'الحركة اتسجلت لكن الصورة مترفعتش. افتح الحركة وضيفها تاني.', photoBad: 'الصورة دي مش مدعومة',
    after: (n: string) => `رصيد ${n} بعد الحركة`, vat: 'منها ضريبة قيمة مضافة 14%', negative: 'الرصيد هيبقى بالسالب', similar: 'في حركة بنفس المبلغ على نفس المشروع خلال 3 أيام. اتأكد إنها مش متكررة.', future: 'التاريخ ده لسه مجاش',
    replaceNote: 'لو غيرت المبلغ أو الحساب، الأصل هيتعمله قيد عكسي ويتسجل مكانه حركة جديدة، والاتنين هيفضلوا في السجل.',
    cancel: 'إلغاء الحركة', cancelTitle: 'إلغاء الحركة دي؟', cancelNote: 'هيتعمل قيد عكسي بتاريخ النهارده، والحركة الأصلية هتفضل ظاهرة.', cancelled: 'الحركة اتلغت بقيد عكسي', withdraw: 'حذف المصروف', withdrawTitle: 'حذف المصروف ده؟', withdrawNote: 'لسه متعتمدش، فحذفه مش هيأثر على الحسابات.', withdrawn: 'المصروف اتحذف',
    approve: 'اعتماد', reject: 'رفض', approved: 'تم الاعتماد', rejected: 'المصروف اترفض', duplicate: 'تكرار', by: 'سجلها', approvedBy: 'اعتمدها', from: 'من', to: 'إلى', cancelledOn: 'تاريخ الإلغاء', history: 'سجل الحركة', reversal: 'قيد عكسي',
    allAccounts: 'كل الحسابات', allProjects: 'كل المشاريع', allTypes: 'كل الأنواع', account: 'الحساب', search: 'بيان أو مستند أو مبلغ', empty: 'مفيش حركات بالاختيارات دي', none: 'لسه مفيش حركات. سجل أول حركة وهتظهر هنا.', total: 'الإجمالي',
    opening: 'رصيد أول المدة', in: 'إيداعات', out: 'مصروفات', closing: 'رصيد آخر المدة',
  },
  period: { label: 'الفترة', all: 'كل الفترات', thisMonth: 'الشهر ده', lastMonth: 'الشهر اللي فات', thisQuarter: 'الربع ده', lastQuarter: 'الربع اللي فات', thisYear: 'السنة دي', lastYear: 'السنة اللي فاتت', custom: 'تواريخ محددة', from: 'من تاريخ', to: 'إلى تاريخ' },
  custody: {
    add: 'عهدة جديدة', edit: 'تعديل العهدة', issue: 'صرف عهدة', giveBack: 'رد عهدة', waiting: 'مستنية اعتماد', changed: 'في مصروف اتعدّل بعد ما فتحت الصفحة. راجع القايمة واعتمد تاني.', nothingWaiting: 'مفيش مصروفات مستنية اعتماد', approveSelected: (n: number) => `اعتماد المحدد (${n})`, select: 'تحديد', balances: 'الأرصدة', pending: 'تحت الاعتماد', last: 'آخر حركة', statement: 'كشف الحساب',
    withMe: 'معاك من العهدة', afterPending: (n: string) => `بعد خصم ${n} مستني اعتماد`, entries: 'حركاتي', noAccount: 'مفيش عهدة مربوطة بحسابك. كلم المسؤول يضيفها.', holderNote: 'الشخص لازم يكون له حساب على النظام', deleteNote: 'لو عليها حركات هتتقفل بدل ما تتحذف. لازم رصيدها يكون صفر.', closed: 'العهدة اتقفلت',
  },
  boqKinds: { ORIGINAL: 'المقايسة الأصلية', ADDENDUM: 'ملحق', AMENDMENT: 'تعديل' },
  project: {
    tabs: { costs: 'التكلفة', value: 'قيمة العقد', progress: 'الإنجاز', contracts: 'المقاولين والموردين' }, closed: 'مقفول', all: 'كل الحركات', client: 'العميل',
    value: 'قيمة العقد', paid: 'دفع العميل', noVat: 'بدون الضريبة', remaining: 'باقي على العقد', cost: 'التكلفة الفعلية', costPlus: 'التكلفة + الإشراف', profit: 'الربح لحد دلوقتي', owes: 'مستحق على العميل', held: 'باقي من فلوس العميل', byCost: 'حسب التكلفة', total: 'الإجمالي', vat: 'عليه ضريبة 14%',
    progress: 'نسبة الإنجاز', spent: 'المصروف من المتوقع', noValue: 'سجل المقايسة عشان يظهر الباقي والربح.', opening: (n: string) => `المشروع عليه رصيد افتتاحي ${n} من قبل 2026. الرصيد ده مش داخل في المدفوع ولا في الربح هنا.`,
    item: 'البند', materials: 'خامات', labour: 'مصنعيات', actual: 'الفعلي', expected: 'المتوقع', left: 'الباقي', of: (n: string) => `من ${n}`, setBudget: 'بند متوقع', editBudget: 'تعديل المتوقع', noItems: 'حدد التكلفة المتوقعة لكل بند عشان النظام ينبهك قبل ما المصروف يعدّيها.', drill: 'اضغط على أي رقم عشان تشوف حركاته.',
    history: 'سجل تعديلات المتوقع', historyLine: (m: string, l: string) => `خامات ${m}، مصنعيات ${l}`, before: 'قبل', after: 'بعد', nothing: 'مفيش', removeBudget: 'حذف المتوقع؟', removeBudgetNote: 'المصروف الفعلي هيفضل زي ما هو، والحذف هيتسجل في السجل.',
    addBoq: 'ملحق أو تعديل', firstBoq: 'تسجيل المقايسة', editBoq: 'تعديل المقايسة', amendmentNote: 'اكتب الفرق بس. لو العقد قلّ اكتبه بالسالب.', noBoq: 'لسه مفيش مقايسة للمشروع ده.', fee: 'أتعاب الإشراف', removeBoq: 'الحذف من قيمة العقد؟', removeBoqNote: 'قيمة العقد والربح هيتحسبوا من جديد.',
    addProgress: 'تسجيل إنجاز', editProgress: 'تعديل الإنجاز', noProgress: 'لسه مفيش نسبة إنجاز مسجلة.', progressNote: 'نسبة الشغل اللي خلص من المشروع كله، مش من آخر مرة', removeProgress: 'حذف نسبة الإنجاز؟', removeProgressNote: 'النسبة اللي قبلها هي اللي هتتحسب.',
    team: 'المهندسين', noTeam: 'مفيش مهندس على المشروع', editTeam: 'اختيار المهندسين', teamNote: 'المهندس بيشوف المشاريع اللي عليها اسمه بس، من غير قيمة العقد والربح.', noEngineers: 'مفيش مستخدمين بدور مهندس. ضيفهم من صفحة المستخدمين.',
    suppliers: 'مستحق للموردين', noOwn: 'مفيش مشاريع عليها اسمك. كلم المسؤول يضيفك على مشروع.', none: 'مفيش مشاريع للعميل ده.',
  },
  contract: {
    agreed: 'قيمة العقد', value: 'المستحق عن الأعمال', paid: 'المدفوع', due: 'المستحق الآن', over: 'مدفوع بالزيادة', site: 'الموقع', pay: 'دفعة', works: 'الأعمال', addLine: 'سطر جديد', removeLine: 'شيل السطر', lineTotal: 'الإجمالي', noneFound: 'مفيش عقود هنا لسه.',
    statement: 'مستخلص', statementN: (n: number) => `مستخلص ${n}`, newStatement: 'مستخلص جديد', editStatement: 'تعديل المستخلص', statements: 'المستخلصات', noStatements: 'سجل الكميات المنفذة عشان يتحسب المستحق للمقاول.', payments: 'الدفعات', noPayments: 'لسه مفيش دفعات.',
    previous: 'سابق', current: 'حالي', total: 'إجمالي', payout: 'نسبة الصرف', amount: 'المستحق', contracted: (n: string) => `المتعاقد عليه ${n}`, paidUntil: 'اتدفع لحد تاريخه', dueNow: 'المستحق صرفه', last: 'آخر مستخلص', print: 'طباعة', sign: { by: 'المهندس', accounts: 'الحسابات', contractor: 'المقاول' },
    removeTitle: 'حذف العقد؟', removeNote: 'العقد ومستخلصاته هيتحذفوا. لو عليه دفعات مش هينفع يتحذف.', removeStatement: 'حذف المستخلص؟', removeStatementNote: 'المستحق للمقاول هيتحسب من جديد من غيره.',
  },
  supplierCard: { invoiced: 'فواتير', paid: 'مدفوع', due: 'المستحق له', opening: 'رصيد من قبل 2026', none: 'مفيش فواتير للمورد ده.', invoice: 'فاتورة آجلة', pay: 'سداد' },
  alerts: {
    none: 'مفيش تنبيهات. كله تمام.', dismiss: 'تجاهل', dismissTitle: 'تجاهل التنبيه', dismissNote: 'لو الموضوع زاد التنبيه هيظهر تاني.', dismissed: 'التنبيه اتجاهل', hidden: 'اللي اتجاهلت قبل كده', limits: 'حدود التنبيهات', open: 'مراجعة',
    limitHints: { duplicateDays: 'مصروفين بنفس المبلغ في المدة دي', custodyDays: 'من آخر حركة على العهدة', budgetPercent: 'ينبهك لما البند يوصل للنسبة دي', progressGap: 'لو المصروف سابق الإنجاز بأكتر من كده', unusualTimes: 'بالمقارنة بمتوسط نفس البند' },
    titles: {
      negative: (n: string) => `رصيد ${n} بالسالب`, custody_old: (n: string) => `${n} لسه مفتوحة`, duplicate: () => 'مصروف ممكن يكون متكرر', edited: () => 'حركة معتمدة اتعدلت', unusual: (n: string) => `مبلغ أكبر من المعتاد في ${n}`,
      overpaid: (n: string) => `${n} قبض أكتر من المستحق`, budget_near: (n: string) => `بند ${n} قرّب يخلص`, budget_over: (n: string) => `بند ${n} عدّى المتوقع`, client_exhausted: () => 'فلوس العميل خلصت', spending_ahead: () => 'المصروف أسرع من الإنجاز',
    },
    details: {
      negative: (x: AlertWords) => `الرصيد ${x.amount}`, custody_old: (x: AlertWords) => `باقي ${x.amount} من غير حركة من ${x.days} يوم`, duplicate: (x: AlertWords) => `${x.amount} مرتين في ${x.name}`, edited: (x: AlertWords) => `${x.name}: ${x.amount}`, unusual: (x: AlertWords) => `${x.project}: ${x.amount}، والمتوسط ${x.other}`,
      overpaid: (x: AlertWords) => `زيادة ${x.amount} في ${x.project}`, budget_near: (x: AlertWords) => `${x.project}: ${x.amount} من ${x.other}`, budget_over: (x: AlertWords) => `${x.project}: ${x.amount} من ${x.other}`, client_exhausted: (x: AlertWords) => `${x.name}: مستحق عليه ${x.amount}`, spending_ahead: (x: AlertWords) => `${x.name}: اتصرف ${x.percent}% والإنجاز ${x.days}%`,
    },
  },
  projects: { closed: 'المقفولة', reopen: 'إعادة فتح', reopened: 'المشروع اتفتح', deleteNote: 'لو عليه حركات هيتقفل بدل ما يتحذف، وتقدر تفتحه تاني.', wasClosed: 'المشروع عليه حركات، فاتقفل', noClosed: 'مفيش مشاريع مقفولة', feeNote: 'مبلغ ثابت بيضاف على قيمة المقايسة', rateNote: 'بتتحسب على كل مصروف في المشروع' },
  openings: { kinds: { CASH: 'البنك والخزنة والعهد', CLIENT: 'العملاء', SUPPLIER: 'الموردين', FIXED_ASSETS: 'الأصول الثابتة', VAT: 'ضريبة مستحقة' }, hints: { CASH: 'الرصيد الموجود', CLIENT: 'موجب لو العميل عليه فلوس، وسالب لو دافع مقدم', SUPPLIER: 'المبلغ المستحق للمورد', FIXED_ASSETS: 'قيمة الأصول', VAT: 'المبلغ المستحق للضرايب' }, change: 'تعديل الرصيد', capital: 'رأس المال والأرباح المرحلة', capitalNote: 'بيتحسب لوحده: اللي عندك ناقص اللي عليك' },
  auth: {
    welcome: 'تسجيل الدخول', intro: 'اكتب بريدك وكلمة السر', signIn: 'دخول', signOut: 'خروج', show: 'إظهار كلمة السر', hide: 'إخفاء كلمة السر', forgot: 'نسيت كلمة السر؟ اطلب من المسؤول يعملك واحدة جديدة.',
    choosePassword: 'اختار كلمة سر جديدة', chooseIntro: 'كلمة السر اللي معاك مؤقتة. اختار واحدة تعرفها أنت بس.', passwordHint: '10 حروف على الأقل', changePassword: 'تغيير كلمة السر', passwordChanged: 'اتغيرت كلمة السر، وتم الخروج من الأجهزة التانية',
    profile: 'حسابي', myDetails: 'بياناتي',
  },
  home: { morning: (n: string) => `صباح الخير يا ${n}`, evening: (n: string) => `مساء الخير يا ${n}`, latest: 'آخر النشاط', seeAll: 'عرض الكل', records: 'السجلات', nothing: 'لسه مفيش نشاط.' },
  users: {
    edit: 'تعديل مستخدم', stopped: 'موقوف', stoppedTab: 'الموقوفين', waiting: 'مستني أول دخول', created: 'المستخدم اتضاف', newPassword: 'كلمة سر جديدة', resetTitle: (n: string) => `كلمة سر جديدة لـ ${n}؟`,
    resetNote: 'كلمة السر القديمة هتقف، وهيتعمله خروج من كل الأجهزة.', reset: 'اعمل كلمة سر', temporary: 'ابعت كلمة السر دي للمستخدم. مش هتظهر تاني، وهيتطلب منه يغيرها أول ما يدخل.', done: 'تم', canSignIn: 'يقدر يدخل على النظام',
    emptyStopped: 'مفيش مستخدمين موقوفين',
  },
  roles: {
    people: (n: number) => (n ? count(n, 'مستخدم واحد', 'مستخدمين', 'مستخدمين', 'مستخدم') : 'مفيش مستخدمين'), everything: 'كل الصلاحيات', system: 'أساسي', edit: 'تعديل الدور', module: 'القسم',
    adminNote: 'الدور ده عنده كل الصلاحيات دايماً، ومش بيتعدل.', cannotEdit: 'ينفع تعدل بس الأدوار اللي صلاحياتها مش أكتر من صلاحياتك.', allOf: (m: string) => `كل صلاحيات ${m}`, count: (n: number) => count(n, 'صلاحية واحدة', 'صلاحيتين', 'صلاحيات', 'صلاحية'),
    hints: { periods: 'اعتماد = قفل الربع، تعديل = إعادة فتحه', journal: 'إضافة = قيد يدوي، حذف = إلغاؤه بقيد عكسي' } as Partial<Record<string, string>>,
    actions: { view: 'عرض', create: 'إضافة', edit: 'تعديل', delete: 'حذف', approve: 'اعتماد' },
  },
  activity: {
    system: 'النظام', from: 'من', to: 'إلى', empty: 'فاضي', yes: 'نعم', no: 'لا', details: 'التفاصيل', added: 'اتضاف', removed: 'اتشال', search: 'ابحث باسم الشخص أو السجل',
    verbs: { create: 'ضاف', update: 'عدّل', delete: 'حذف', archive: 'نقل للأرشيف', restore: 'استرجع', login: 'دخل على النظام', reset_password: 'عمل كلمة سر جديدة لـ', change_password: 'غيّر كلمة السر', approve: 'اعتمد', reject: 'رفض', cancel: 'لغى', withdraw: 'حذف', dismiss: 'تجاهل', close: 'قفل', reopen: 'فتح تاني' },
    entities: { accounts: 'الحساب', journal: 'القيد', periods: 'الربع', reports: 'التقرير', boq: 'مقايسة', budgets: 'المتوقع في', progress: 'إنجاز', contracts: 'عقد', statements: 'مستخلص', alerts: 'التنبيه', alertLimits: 'حدود التنبيهات', transactions: 'الحركة', projects: 'المشروع', cashAccounts: 'العهدة', openings: 'الرصيد الافتتاحي', clients: 'العميل', parties: 'السجل', workItems: 'بند الأعمال', categories: 'بند المصاريف', users: 'المستخدم', roles: 'الدور' },
  },
  accounting: accountingAr,
  report: reportsAr,
  fieldErrors: {
    required: 'الخانة دي مطلوبة', too_long: 'النص أطول من المسموح', invalid: 'القيمة دي مش صحيحة', invalid_email: 'اكتب بريد صحيح، زي name@company.com', invalid_phone: 'رقم التليفون مش صحيح', password_short: 'لازم 10 حروف على الأقل', password_mismatch: 'كلمتين السر مش زي بعض',
    password_same: 'اختار كلمة سر غير القديمة', password_wrong: 'كلمة السر الحالية غلط', duplicate: 'موجود قبل كده', date_used: 'في تسجيل بنفس التاريخ. غيّر التاريخ أو عدّل التسجيل ده.', permission_unknown: 'صلاحية غير معروفة', parent_invalid: 'مينفعش يكون ده البند الرئيسي', date_range: 'التاريخ لازم يكون من 1 يناير 2026', amount_invalid: 'اكتب مبلغ صحيح', project_closed: 'المشروع ده مقفول', locked: 'مينفعش يتغير بعد ما اتسجل عليه شغل', date_future: 'التاريخ ده لسه مجاش', no_contract: 'المقاول ده مالوش عقد على البند ده. ضيف العقد الأول.', boq_exists: 'المقايسة الأصلية موجودة. اختار ملحق أو تعديل.', boq_first: 'سجل المقايسة الأصلية الأول', boq_negative: 'قيمة العقد كده هتبقى بالسالب', line_used: 'في سطر عليه كميات منفذة ومينفعش يتشال', period_closed: 'التاريخ ده في فترة مقفولة', fee_locked: 'الأتعاب دخلت في إيراد اتقفل. سجل الفرق كتعديل في قيمة العقد.', one_side: 'اكتب مدين أو دائن', unbalanced: 'المدين لازم يساوي الدائن', number_needed: 'اختار رقم واحد على الأقل', period_order: 'تاريخ البداية بعد تاريخ النهاية', statement_empty: 'اكتب كمية جديدة أو غيّر نسبة الصرف في سطر واحد على الأقل',
  },
  errors: {
    validation: 'راجع الخانات اللي عليها ملاحظات', unauthenticated: 'سجل دخولك تاني عشان تكمل', bad_credentials: 'البريد أو كلمة السر غلط', locked_out: 'محاولات كتير غلط. استنى 15 دقيقة وجرب تاني.', forbidden: 'مالكش صلاحية تعمل ده', not_found: 'السجل ده مبقاش موجود',
    conflict: 'في سجل تاني بنفس البيانات', stale: 'حد تاني عدّل السجل ده بعد ما فتحته. اقفل وافتحه تاني.', password_change_required: 'غيّر كلمة السر الأول', role_in_use: 'في مستخدمين على الدور ده. انقلهم لدور تاني الأول.', role_system: 'الدور ده أساسي ومينفعش يتحذف أو يتغير',
    last_admin: 'لازم يفضل مستخدم واحد على الأقل بكل الصلاحيات', own_account: 'مينفعش تعمل ده على حسابك أنت', too_large: 'البيانات أكبر من المسموح', bad_origin: 'الطلب جاي من موقع غير معروف', internal: 'حصلت مشكلة عندنا. جرب تاني كمان شوية.', network: 'مفيش اتصال بالسيرفر. راجع الإنترنت وجرب تاني.',
    balance_not_zero: 'الرصيد لازم يكون صفر الأول', drafts_waiting: 'في مصروفات مستنية اعتماد. راجعها الأول.', account_system: 'الحساب ده أساسي ومينفعش يتحذف', no_custody: 'مفيش عهدة مربوطة بحسابك', project_closed: 'المشروع ده مقفول. افتحه الأول.', already_saved: 'الحركة دي اتسجلت فعلاً بالبيانات الأولى، والتعديل اللي بعدها ماتسجلش. اقفل وعدّلها من القايمة.', boq_first: 'احذف الملاحق والتعديلات الأول', boq_negative: 'قيمة العقد كده هتبقى بالسالب', period_closed: 'الفترة دي مقفولة. لتصحيح حركة قديمة: الغيها (بتاريخ النهارده) وسجلها من جديد.', period_not_ended: 'الفترة لسه مخلصتش', old_projects: 'راجع المشاريع اللي بدأت قبل 2026 الأول', account_used: 'الحساب عليه قيود ومينفعش يتحذف', too_many_rows: 'البيانات كتير على تقرير واحد. قصّر الفترة، أو ضيف فلتر، أو اعمل تجميع.', report_outdated: 'التقرير ده محفوظ بأعمدة اتغيرت. اعمله من جديد.', contract_paid: 'العقد عليه دفعات ومينفعش يتحذف', photo_invalid: 'الصورة لازم تكون JPG أو PNG أو WebP، وبحد أقصى 6 صور',
  },
};
export type Dictionary = typeof ar;
