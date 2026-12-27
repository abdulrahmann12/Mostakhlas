import type { DatasetKey, PeriodPreset, ReadyKey, ReportFieldKey, ReportNote } from '@mostakhlas/shared';

interface Words {
  title: string; add: string; ready: string; saved: string; recent: string; noSaved: string; noRecent: string; open: string; by: (name: string) => string; pickData: string; pickNote: string; gone: string;
  excel: string; print: string; customise: string; hide: string; reset: string; save: string; saveAs: string; saveCopy: string; saveTitle: string; editTitle: string; share: string; shareNote: string; cannotOpen: string; removeNote: string; exported: string; report: string;
  columns: string; numbers: string; number: string; addColumn: string; addNumber: string; up: string; down: string; remove: string; group: string; thenBy: string; noGroup: string; across: string; noAcross: string; filters: string; addFilter: string; anyValue: string; addValue: string; from: string; to: string; contains: string; sort: string; noSort: string; ascending: string; descending: string; chart: string; settings: string;
  total: string; blank: string; none: string; rows: (n: number) => string; showAll: (n: number) => string; others: (n: number) => string; between: (from: string, to: string) => string; since: (from: string) => string; until: (to: string) => string; now: string; made: (when: string) => string; atLeast: (n: string) => string; atMost: (n: string) => string;
  notes: Record<ReportNote, string>;
  periods: Record<Exclude<PeriodPreset, 'all' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'thisYear' | 'custom'>, string>;
  /** A position is read on one day: the end of the period. */
  positions: Record<PeriodPreset, string>; onDate: string;
  datasets: Record<DatasetKey, { name: string; about: string }>;
  readyMade: Record<ReadyKey, { title: string; who: string }>;
  fields: Record<ReportFieldKey, string>;
  /** Where the same field has another name in one data set. */
  special: Partial<Record<DatasetKey, Partial<Record<ReportFieldKey, string>>>>;
  entries: Record<'POSTED' | 'REVERSAL' | 'OPENING', string>; states: Record<'OPEN' | 'CLOSED', string>; accounts: Record<'BANK' | 'MAIN_CASH' | 'SUB_CUSTODY', string>; yesNo: Record<'YES' | 'NO', string>;
}
const arabicCount = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`);

export const reportsAr: Words = {
  title: 'التقارير', add: 'تقرير جديد', ready: 'تقارير جاهزة', saved: 'المحفوظة', recent: 'اتفتحت قريب', noSaved: 'عدّل أي تقرير واحفظه، هتلاقيه هنا.', noRecent: 'لسه مفتحتش تقارير.', open: 'افتح', by: (n) => `من ${n}`, pickData: 'التقرير عن إيه؟', pickNote: 'اختار البيانات، وبعدها حدد الأعمدة والفلاتر زي ما تحب.', gone: 'التقرير ده مش موجود، أو مالكش صلاحية عليه.',
  excel: 'Excel', print: 'طباعة أو PDF', customise: 'تخصيص', hide: 'إخفاء التخصيص', reset: 'ارجع للأصل', save: 'حفظ', saveAs: 'حفظ باسم', saveCopy: 'حفظ نسخة', saveTitle: 'حفظ التقرير', editTitle: 'تعديل التقرير المحفوظ', share: 'مشاركة مع', shareNote: 'كل واحد بيشوف الأرقام المسموح له بيها بس.', cannotOpen: 'مالوش صلاحية على البيانات دي', removeNote: 'هيتحذف من عندك ومن عند اللي متشارك معاهم. البيانات نفسها مش هتتأثر.', exported: 'ملف Excel نزل', report: 'تقرير',
  columns: 'الأعمدة', numbers: 'الأرقام', number: 'الرقم', addColumn: 'ضيف عمود', addNumber: 'ضيف رقم', up: 'لفوق', down: 'لتحت', remove: 'شيل', group: 'تجميع حسب', thenBy: 'وبعدين حسب', noGroup: 'من غير تجميع', across: 'رقم واحد يتوزع على', noAcross: 'من غير توزيع', filters: 'الفلاتر', addFilter: 'ضيف فلتر', anyValue: 'الكل', addValue: 'اختار', from: 'من', to: 'إلى', contains: 'فيه كلمة', sort: 'الترتيب', noSort: 'الترتيب العادي', ascending: 'من الصغير للكبير', descending: 'من الكبير للصغير', chart: 'رسم بياني', settings: 'تخصيص التقرير',
  total: 'الإجمالي', blank: 'مفيش بيانات في الفترة دي بالفلاتر دي.', none: 'بدون', rows: (n) => arabicCount(n, 'سطر واحد', 'سطرين', 'سطور', 'سطر'), showAll: (n) => `اعرض كل الـ ${n} سطر`, others: (n) => arabicCount(n, 'واحد غيرهم', 'اتنين غيرهم', 'غيرهم', 'غيرهم'), between: (a, b) => `من ${a} إلى ${b}`, since: (a) => `من ${a}`, until: (b) => `لحد ${b}`, now: 'لحد النهاردة', made: (w) => `اتعمل ${w}`, atLeast: (n) => `من ${n}`, atMost: (n) => `لحد ${n}`,
  notes: { gaps: 'الخانات اللي فيها – مش معروفة لسه أو مش بتنطبق على المشروع، ومش داخلة في الإجمالي.', opening: 'في مشاريع عليها رصيد من قبل 2026. الرصيد ده مش داخل في المدفوع ولا في الربح.', budget: 'التكلفة المتوقعة هي الحالية، مش اللي كانت في التاريخ ده.' },
  periods: { lastQuarter: 'الربع اللي فات', lastYear: 'السنة اللي فاتت' },
  positions: { all: 'لحد النهاردة', thisMonth: 'الشهر ده', lastMonth: 'آخر الشهر اللي فات', thisQuarter: 'الربع ده', lastQuarter: 'آخر الربع اللي فات', thisYear: 'السنة دي', lastYear: 'آخر السنة اللي فاتت', custom: 'تاريخ محدد' }, onDate: 'لحد تاريخ',
  datasets: {
    movements: { name: 'الحركات', about: 'كل قبض وصرف وفاتورة، حسب المشروع أو البند أو الشهر' }, ledger: { name: 'كشف حساب', about: 'الخزنة والبنك والعهد، سطر بسطر مع الرصيد' }, cash: { name: 'أرصدة الخزنة والعهد', about: 'رصيد أول المدة والداخل والخارج وآخر المدة' },
    projects: { name: 'المشاريع', about: 'قيمة العقد والمدفوع والتكلفة والربح' }, costs: { name: 'المتوقع والفعلي', about: 'تكلفة كل بند قصاد المتوقع' }, contracts: { name: 'عقود المقاولين', about: 'المستخلصات والمدفوع والمستحق' }, suppliers: { name: 'الموردين', about: 'الفواتير والسداد والمستحق' },
  },
  readyMade: {
    profit: { title: 'ربح المشاريع', who: 'لصاحب الشركة' }, budget: { title: 'المتوقع والفعلي', who: 'لمدير المشاريع' }, clients: { title: 'أرصدة العملاء', who: 'لمتابعة التحصيل' }, contractors: { title: 'مستحقات المقاولين', who: 'قبل صرف الدفعات' }, suppliers: { title: 'مستحقات الموردين', who: 'قبل السداد' }, spending: { title: 'المصروف حسب البند', who: 'لمدير المشاريع' },
    admin: { title: 'المصاريف الإدارية بالشهر', who: 'لصاحب الشركة' }, monthly: { title: 'الداخل والخارج بالشهر', who: 'لصاحب الشركة' }, custody: { title: 'موقف الخزنة والعهد', who: 'للمحاسب' }, statement: { title: 'كشف الخزنة والبنك', who: 'للمحاسب' }, vat: { title: 'ضريبة القيمة المضافة', who: 'للإقرار الضريبي' },
  },
  fields: {
    date: 'التاريخ', month: 'الشهر', type: 'نوع الحركة', entry: 'القيد', description: 'البيان', documentNo: 'رقم المستند', project: 'المشروع', client: 'العميل', workItem: 'البند', costType: 'خامات أو مصنعيات', category: 'نوع المصروف', party: 'الطرف', from: 'الصرف من', to: 'الدخول في', vatProject: 'مشروع عليه ضريبة',
    amount: 'المبلغ', received: 'المقبوض من العملاء', net: 'المقبوض بدون الضريبة', vat: 'الضريبة', spent: 'المدفوع', cost: 'التكلفة',
    account: 'الحساب', moneyIn: 'داخل', moneyOut: 'خارج', balance: 'الرصيد', accountType: 'نوع الحساب', holder: 'صاحب العهدة', opening: 'رصيد أول المدة', closing: 'رصيد آخر المدة',
    code: 'الكود', location: 'المكان', contractType: 'نوع العقد', state: 'حالة المشروع', value: 'قيمة العقد', paid: 'المدفوع', remaining: 'باقي على العقد', revenue: 'الإيراد', profit: 'الربح', margin: 'الربح %', clientBalance: 'رصيد العميل', progress: 'الإنجاز', expected: 'المتوقع', spentShare: 'المصروف من المتوقع', periodPaid: 'المقبوض في الفترة', periodCost: 'تكلفة الفترة', periodRevenue: 'إيراد الفترة', periodProfit: 'ربح الفترة',
    expectedMaterials: 'خامات متوقعة', materials: 'خامات', expectedLabour: 'مصنعيات متوقعة', labour: 'مصنعيات', left: 'الباقي', lastDate: 'آخر مستخلص', agreed: 'قيمة العقد', done: 'المستحق عن الأعمال', due: 'المستحق الآن', paidShare: 'المدفوع %', invoiced: 'فواتير',
  },
  special: { projects: { paid: 'دفع العميل بدون الضريبة', opening: 'رصيد من قبل 2026' }, contracts: { party: 'المقاول' }, suppliers: { party: 'المورد' } },
  entries: { POSTED: 'حركة', REVERSAL: 'إلغاء', OPENING: 'رصيد أول المدة' }, states: { OPEN: 'شغال', CLOSED: 'مقفول' }, accounts: { BANK: 'بنك', MAIN_CASH: 'خزنة', SUB_CUSTODY: 'عهدة' }, yesNo: { YES: 'نعم', NO: 'لا' },
};

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const reportsEn: Words = {
  title: 'Reports', add: 'New report', ready: 'Ready-made reports', saved: 'Saved', recent: 'Recent', noSaved: 'Change any report and save it. It will be here.', noRecent: 'You have not opened a report yet.', open: 'Open', by: (n) => `By ${n}`, pickData: 'What is the report about?', pickNote: 'Choose the data, then set the columns and filters you want.', gone: 'This report does not exist, or you do not have access to it.',
  excel: 'Excel', print: 'Print or PDF', customise: 'Customise', hide: 'Hide settings', reset: 'Back to original', save: 'Save', saveAs: 'Save as', saveCopy: 'Save a copy', saveTitle: 'Save report', editTitle: 'Edit saved report', share: 'Share with', shareNote: 'Everyone sees only the numbers they are allowed to see.', cannotOpen: 'Has no access to this data', removeNote: 'It goes away for you and for everyone it is shared with. The data itself is not touched.', exported: 'Excel file downloaded', report: 'Report',
  columns: 'Columns', numbers: 'Numbers', number: 'Number', addColumn: 'Add a column', addNumber: 'Add a number', up: 'Move up', down: 'Move down', remove: 'Remove', group: 'Group by', thenBy: 'Then by', noGroup: 'No grouping', across: 'Spread one number over', noAcross: 'Do not spread', filters: 'Filters', addFilter: 'Add a filter', anyValue: 'All', addValue: 'Choose', from: 'From', to: 'To', contains: 'Contains', sort: 'Sort', noSort: 'Usual order', ascending: 'Lowest first', descending: 'Highest first', chart: 'Chart', settings: 'Customise the report',
  total: 'Total', blank: 'Nothing in this period with these filters.', none: 'None', rows: (n) => count(n, 'row', 'rows'), showAll: (n) => `Show all ${n} rows`, others: (n) => count(n, 'other', 'others'), between: (a, b) => `${a} to ${b}`, since: (a) => `From ${a}`, until: (b) => `Until ${b}`, now: 'Until today', made: (w) => `Made ${w}`, atLeast: (n) => `from ${n}`, atMost: (n) => `up to ${n}`,
  notes: { gaps: 'Cells with – are not known yet, or do not apply to the project. They are not in the total.', opening: 'Some projects have a balance from before 2026. It is not part of what was paid or of the profit.', budget: 'Expected cost is the current one, not what it was on that date.' },
  periods: { lastQuarter: 'Last quarter', lastYear: 'Last year' },
  positions: { all: 'Until today', thisMonth: 'This month', lastMonth: 'End of last month', thisQuarter: 'This quarter', lastQuarter: 'End of last quarter', thisYear: 'This year', lastYear: 'End of last year', custom: 'On a date' }, onDate: 'Until date',
  datasets: {
    movements: { name: 'Transactions', about: 'Every receipt, payment and invoice, by project, work item or month' }, ledger: { name: 'Account statement', about: 'Cash, bank and custody, line by line with the balance' }, cash: { name: 'Cash and custody balances', about: 'Opening balance, in, out and closing balance' },
    projects: { name: 'Projects', about: 'Contract value, payments, cost and profit' }, costs: { name: 'Expected and actual', about: 'The cost of each work item against what was expected' }, contracts: { name: 'Contractor contracts', about: 'Statements, payments and what is due' }, suppliers: { name: 'Suppliers', about: 'Invoices, payments and what is due' },
  },
  readyMade: {
    profit: { title: 'Project profit', who: 'For the owner' }, budget: { title: 'Expected and actual', who: 'For project managers' }, clients: { title: 'Client balances', who: 'For collecting payments' }, contractors: { title: 'Owed to contractors', who: 'Before payment day' }, suppliers: { title: 'Owed to suppliers', who: 'Before payment day' }, spending: { title: 'Spending by work item', who: 'For project managers' },
    admin: { title: 'Admin expenses by month', who: 'For the owner' }, monthly: { title: 'Money in and out by month', who: 'For the owner' }, custody: { title: 'Cash and custody position', who: 'For the accountant' }, statement: { title: 'Cash and bank statement', who: 'For the accountant' }, vat: { title: 'VAT', who: 'For the tax return' },
  },
  fields: {
    date: 'Date', month: 'Month', type: 'Type', entry: 'Entry', description: 'Description', documentNo: 'Document no.', project: 'Project', client: 'Client', workItem: 'Work item', costType: 'Materials or labour', category: 'Expense category', party: 'Party', from: 'Paid from', to: 'Received in', vatProject: 'VAT project',
    amount: 'Amount', received: 'Received from clients', net: 'Received without VAT', vat: 'VAT', spent: 'Paid out', cost: 'Cost',
    account: 'Account', moneyIn: 'In', moneyOut: 'Out', balance: 'Balance', accountType: 'Account type', holder: 'Custody holder', opening: 'Opening balance', closing: 'Closing balance',
    code: 'Code', location: 'Location', contractType: 'Contract type', state: 'Project status', value: 'Contract value', paid: 'Paid', remaining: 'Left on the contract', revenue: 'Revenue', profit: 'Profit', margin: 'Profit %', clientBalance: 'Client balance', progress: 'Progress', expected: 'Expected', spentShare: 'Spent of expected', periodPaid: 'Received in the period', periodCost: 'Cost in the period', periodRevenue: 'Revenue in the period', periodProfit: 'Profit in the period',
    expectedMaterials: 'Expected materials', materials: 'Materials', expectedLabour: 'Expected labour', labour: 'Labour', left: 'Left', lastDate: 'Last statement', agreed: 'Contract value', done: 'Value of work done', due: 'Due now', paidShare: 'Paid %', invoiced: 'Invoiced',
  },
  special: { projects: { paid: 'Client paid, without VAT', opening: 'Balance from before 2026' }, contracts: { party: 'Contractor' }, suppliers: { party: 'Supplier' } },
  entries: { POSTED: 'Transaction', REVERSAL: 'Cancelled', OPENING: 'Opening balance' }, states: { OPEN: 'Open', CLOSED: 'Closed' }, accounts: { BANK: 'Bank', MAIN_CASH: 'Cash', SUB_CUSTODY: 'Custody' }, yesNo: { YES: 'Yes', NO: 'No' },
};
