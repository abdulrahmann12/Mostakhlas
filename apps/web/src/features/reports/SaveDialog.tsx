import { type ReportDefinition, type SavedReportDetail, type ShareRole, savedReportSchema } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { TextField } from '../../shared/ui/fields.tsx';
import { useForm } from '../../shared/useForm.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';

/** Saves the report as it is on the screen, and chooses which roles see it. */
export function SaveDialog({ definition, saved, name, onDone, onClose }: { definition: ReportDefinition; /** Set when changing a saved report. */ saved: SavedReportDetail | null; name: string; onDone: (id: number) => void; onClose: () => void }) {
  const { t, pick } = useI18n(), r = t.report, roles = useQuery({ queryKey: ['reports', 'roles'], queryFn: () => api.get<ShareRole[]>('/reports/roles') }).data ?? [];
  const f = useForm(savedReportSchema, { name: saved?.name ?? name, note: saved?.note ?? '', roleIds: saved?.roleIds ?? [], definition }, async (v) => { onDone((await (saved ? api.put<{ id: number }>(`/reports/saved/${saved.id}`, { ...v, version: saved.version }) : api.post<{ id: number }>('/reports/saved', v))).id); });
  const { roleIds } = f.values;
  return (
    <RecordDialog title={saved ? r.editTitle : r.saveTitle} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.name} autoFocus />
      <TextField {...f.field('note')} label={t.fields.note} optional />
      <fieldset className="field"><legend>{r.share} <small>({t.common.optional})</small></legend>
        <div className="checks">{roles.map((role) => {
          const able = role.datasets.includes(definition.dataset), chosen = roleIds.includes(role.id);
          return <label key={role.id}><input type="checkbox" checked={chosen} disabled={!able && !chosen} onChange={(e) => f.set('roleIds', e.target.checked ? [...roleIds, role.id] : roleIds.filter((id) => id !== role.id))} /><span>{pick(role.nameAr, role.nameEn)}{!able && <small> · {r.cannotOpen}</small>}</span></label>;
        })}</div>
        <p className="hint">{r.shareNote}</p>
      </fieldset>
    </RecordDialog>
  );
}
