import { type Client, PARTY_TYPES, type Party, type PartyType, type TreeItem } from '@mostakhlas/shared';
import { BriefcaseBusiness, HardHat, Layers, type LucideIcon, ReceiptText } from 'lucide-react';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Tabs } from '../../shared/ui/page.tsx';
import { RecordsPage } from './RecordsPage.tsx';
import { ClientForm, PartyForm, TreeForm, useTree } from './forms.tsx';

const phone = (value: string | null) => value && <a href={`tel:${value.replace(/[\s-]/g, '')}`} dir="ltr">{value}</a>;

export function ClientsPage() {
  const { t } = useI18n(), { can } = useSession();
  return (
    <RecordsPage<Client> module="clients" endpoint="/clients" icon={BriefcaseBusiness} nameOf={(r) => r.name} href={(r) => (can('projects.view') ? `/clients/${r.id}` : null)}
      columns={[{ key: 'phone', label: t.fields.phone, cell: (r) => phone(r.phone) }, { key: 'notes', label: t.fields.notes, cell: (r) => r.notes }]}
      form={(props) => <ClientForm {...props} />} />
  );
}
export function PartiesPage() {
  const { t } = useI18n();
  const isType = (value: string): value is PartyType => (PARTY_TYPES as readonly string[]).includes(value);
  return (
    <RecordsPage<Party> module="parties" endpoint="/parties" icon={HardHat} nameOf={(r) => r.name} href={(r) => (r.type === 'EMPLOYEE' ? null : `/parties/${r.id}`)}
      columns={[
        { key: 'type', label: t.fields.type, cell: (r) => <span className="badge">{t.partyTypes[r.type]}</span> },
        { key: 'phone', label: t.fields.phone, cell: (r) => phone(r.phone) }, { key: 'notes', label: t.fields.notes, cell: (r) => r.notes },
      ]}
      filters={(list) => <Tabs label={t.fields.type} value={list.type} onChange={(type) => list.set({ type })} options={[{ value: '', label: t.common.all }, ...PARTY_TYPES.map((value) => ({ value, label: t.partyTypes[value] }))]} />}
      form={(props) => { const type = new URLSearchParams(location.search).get('type') ?? ''; return <PartyForm {...props} defaultType={isType(type) ? type : 'CONTRACTOR'} />; }} />
  );
}
function TreePage({ module, endpoint, icon }: { module: 'workItems' | 'categories'; endpoint: string; icon: LucideIcon }) {
  const { t, pick, locale } = useI18n(), all = useTree(endpoint);
  const parent = (id: number | null) => { const p = all.find((x) => x.id === id); return p && pick(p.name, p.nameEn); };
  return (
    <RecordsPage<TreeItem> module={module} endpoint={endpoint} icon={icon} nameOf={(r) => pick(r.name, r.nameEn)}
      columns={[
        { key: 'other', label: locale === 'ar' ? t.fields.nameEn : t.fields.nameAr, cell: (r) => (locale === 'ar' ? r.nameEn : r.name) },
        { key: 'parent', label: t.fields.parentId, cell: (r) => parent(r.parentId) },
      ]}
      form={(props) => <TreeForm {...props} module={module} endpoint={endpoint} />} />
  );
}
export const WorkItemsPage = () => <TreePage key="work" module="workItems" endpoint="/work-items" icon={Layers} />;
export const CategoriesPage = () => <TreePage key="cat" module="categories" endpoint="/categories" icon={ReceiptText} />;
