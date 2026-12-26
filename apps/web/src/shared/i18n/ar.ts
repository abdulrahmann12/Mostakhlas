const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`);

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
    never: 'لسه', notFound: 'الصفحة دي مش موجودة', goHome: 'ارجع للرئيسية', openMenu: 'افتح القائمة',
  },
  groups: { main: '', records: 'السجلات', setup: 'الإعدادات', admin: 'الإدارة' },
  modules: { home: 'الرئيسية', clients: 'العملاء', parties: 'المقاولين والموردين', workItems: 'بنود الأعمال', categories: 'بنود المصاريف', users: 'المستخدمين', roles: 'الأدوار والصلاحيات', audit: 'سجل النشاط' },
  about: {
    clients: 'أصحاب المشاريع والعقود', parties: 'كل اللي بتتعامل معاهم في الشغل', workItems: 'التقسيمة اللي بتتحسب عليها تكلفة المشروع', categories: 'المصاريف اللي مش على مشروع',
    users: 'مين يقدر يدخل على النظام', roles: 'كل دور يشوف إيه ويعمل إيه', audit: 'مين عمل إيه وإمتى',
  },
  addNew: { clients: 'عميل جديد', parties: 'إضافة جديد', workItems: 'بند جديد', categories: 'بند جديد', users: 'مستخدم جديد', roles: 'دور جديد' },
  editTitle: { clients: 'تعديل عميل', parties: 'تعديل البيانات', workItems: 'تعديل بند', categories: 'تعديل بند' },
  empty: { clients: 'لسه مفيش عملاء. ضيف أول عميل عشان تعمله مشروع.', parties: 'لسه مفيش مقاولين أو موردين.', workItems: 'لسه مفيش بنود أعمال.', categories: 'لسه مفيش بنود مصاريف.' },
  fields: {
    name: 'الاسم', nameAr: 'الاسم بالعربي', nameEn: 'الاسم بالإنجليزي', phone: 'التليفون', notes: 'ملاحظات', type: 'النوع', parentId: 'البند الرئيسي', email: 'البريد الإلكتروني', password: 'كلمة السر', roleId: 'الدور', role: 'الدور',
    locale: 'لغة النظام', isActive: 'الحالة', lastLogin: 'آخر دخول', current: 'كلمة السر الحالية', next: 'كلمة السر الجديدة', confirm: 'أعد كتابة كلمة السر الجديدة', permissions: 'الصلاحيات',
  },
  partyTypes: { CONTRACTOR: 'مقاول', SUPPLIER: 'مورد', EMPLOYEE: 'موظف' },
  locales: { ar: 'العربية', en: 'الإنجليزية' },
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
    actions: { view: 'عرض', create: 'إضافة', edit: 'تعديل', delete: 'حذف' },
  },
  activity: {
    system: 'النظام', from: 'من', to: 'إلى', empty: 'فاضي', yes: 'نعم', no: 'لا', details: 'التفاصيل', added: 'اتضاف', removed: 'اتشال', search: 'ابحث باسم الشخص أو السجل',
    verbs: { create: 'ضاف', update: 'عدّل', delete: 'حذف', archive: 'نقل للأرشيف', restore: 'استرجع', login: 'دخل على النظام', reset_password: 'عمل كلمة سر جديدة لـ', change_password: 'غيّر كلمة السر' },
    entities: { clients: 'العميل', parties: 'السجل', workItems: 'بند الأعمال', categories: 'بند المصاريف', users: 'المستخدم', roles: 'الدور' },
  },
  fieldErrors: {
    required: 'الخانة دي مطلوبة', too_long: 'النص أطول من المسموح', invalid: 'القيمة دي مش صحيحة', invalid_email: 'اكتب بريد صحيح، زي name@company.com', invalid_phone: 'رقم التليفون مش صحيح', password_short: 'لازم 10 حروف على الأقل', password_mismatch: 'كلمتين السر مش زي بعض',
    password_same: 'اختار كلمة سر غير القديمة', password_wrong: 'كلمة السر الحالية غلط', duplicate: 'موجود قبل كده', permission_unknown: 'صلاحية غير معروفة', parent_invalid: 'مينفعش يكون ده البند الرئيسي',
  },
  errors: {
    validation: 'راجع الخانات اللي عليها ملاحظات', unauthenticated: 'سجل دخولك تاني عشان تكمل', bad_credentials: 'البريد أو كلمة السر غلط', locked_out: 'محاولات كتير غلط. استنى 15 دقيقة وجرب تاني.', forbidden: 'مالكش صلاحية تعمل ده', not_found: 'السجل ده مبقاش موجود',
    conflict: 'في سجل تاني بنفس البيانات', stale: 'حد تاني عدّل السجل ده بعد ما فتحته. اقفل وافتحه تاني.', password_change_required: 'غيّر كلمة السر الأول', role_in_use: 'في مستخدمين على الدور ده. انقلهم لدور تاني الأول.', role_system: 'الدور ده أساسي ومينفعش يتحذف أو يتغير',
    last_admin: 'لازم يفضل مستخدم واحد على الأقل بكل الصلاحيات', own_account: 'مينفعش تعمل ده على حسابك أنت', too_large: 'البيانات أكبر من المسموح', bad_origin: 'الطلب جاي من موقع غير معروف', internal: 'حصلت مشكلة عندنا. جرب تاني كمان شوية.', network: 'مفيش اتصال بالسيرفر. راجع الإنترنت وجرب تاني.',
  },
};
export type Dictionary = typeof ar;
