import { CONTRACT_TYPES, type Client, type Page, type Project, projectSchema } from '@mostakhlas/shared';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { ComboField } from '../../shared/ui/ComboField.tsx';
import { ChoiceField, SwitchField, TextField } from '../../shared/ui/fields.tsx';
import { MoneyField } from '../../shared/ui/MoneyField.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import { RecordsPage } from '../records/RecordsPage.tsx';
import type { FormProps } from '../records/forms.tsx';

export function ProjectsPage() {
  const { t } = useI18n(), p = t.projects;
  return (
    <RecordsPage<Project> module="projects" endpoint="/projects" icon={Building2} nameOf={(r) => r.name}
      words={{ archived: p.closed, restore: p.reopen, restored: p.reopened, deleteNote: p.deleteNote, movedToArchive: p.wasClosed, emptyArchive: p.noClosed }}
      columns={[
        { key: 'code', label: t.fields.code, cell: (r) => <bdi>{r.code}</bdi> }, { key: 'client', label: t.fields.clientId, cell: (r) => r.clientName }, { key: 'location', label: t.fields.location, cell: (r) => r.location },
        { key: 'type', label: t.fields.contractType, cell: (r) => <span className="badge">{t.contractTypes[r.contractType]}</span> },
      ]}
      form={(props) => <ProjectForm {...props} />} />
  );
}
/** The rate is typed as text. */
const formSchema = projectSchema.extend({ supervisionRate: z.string().transform((v) => (v ? Number(v) : null)).pipe(projectSchema.shape.supervisionRate) });

function ProjectForm({ row, onDone, onClose }: FormProps<Project>) {
  const { t } = useI18n();
  const clients = useQuery({ queryKey: ['/clients', 'choices'], queryFn: () => api.get<Page<Client>>('/clients?pageSize=200') }).data?.items ?? [];
  const options = [...(row && !clients.some((c) => c.id === row.clientId) ? [{ value: row.clientId, label: row.clientName }] : []), ...clients.map((c) => ({ value: c.id, label: c.name }))];
  const f = useForm(formSchema, { name: row?.name ?? '', clientId: row?.clientId ?? null, location: row?.location ?? '', contractType: row?.contractType ?? 'FIXED', supervisionFee: (row?.supervisionFee ?? 0) as number | null, supervisionRate: String(row?.supervisionRate ?? 0), vatEnabled: row?.vatEnabled ?? false }, async (v) => {
    const values = { ...v, ...(v.contractType === 'FIXED' ? { supervisionRate: 0 } : { supervisionFee: 0 }) };
    await (row ? api.put(`/projects/${row.id}`, { ...values, version: row.version }) : api.post('/projects', values)); onDone();
  });
  return (
    <RecordDialog title={row ? t.editTitle.projects : t.addNew.projects} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.name} autoFocus />
      <ComboField {...f.field('clientId')} label={t.fields.clientId} options={options} />
      <TextField {...f.field('location')} label={t.fields.location} optional />
      <ChoiceField {...f.field('contractType')} label={t.fields.contractType} options={CONTRACT_TYPES.map((value) => ({ value, label: t.contractTypes[value] }))} />
      {f.values.contractType === 'FIXED'
        ? <MoneyField {...f.field('supervisionFee')} label={t.fields.supervisionFee} hint={t.projects.feeNote} />
        : <TextField {...f.field('supervisionRate')} type="number" inputMode="decimal" min={0} max={100} dir="ltr" label={t.fields.supervisionRate} hint={t.projects.rateNote} />}
      <SwitchField {...f.field('vatEnabled')} label={t.fields.vatEnabled} />
      {f.fields.vatEnabled && <p className="field-error">{t.fieldErrors[f.fields.vatEnabled]}</p>}
    </RecordDialog>
  );
}
