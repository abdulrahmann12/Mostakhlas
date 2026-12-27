import type { FieldError, PeriodPreset, ReportDefinition } from '@mostakhlas/shared';
import { useI18n } from '../../shared/i18n/index.tsx';
import { today } from '../../shared/text.ts';
import type { ReportText } from './useReportText.ts';

/** "Last month" stays last month: a saved report moves with the calendar. */
export function ReportPeriod({ def, set, words, error }: { def: ReportDefinition; set: (def: ReportDefinition) => void; words: ReportText; error?: FieldError }) {
  const { t } = useI18n(), { period } = def, change = (more: Partial<typeof period>) => set({ ...def, period: { ...period, ...more } });
  const choose = (preset: PeriodPreset) => change(preset === 'custom' ? { preset, from: words.asOf ? null : `${today().slice(0, 7)}-01`, to: today() } : { preset, from: null, to: null });
  const day = (key: 'from' | 'to', label: string) => <input type="date" aria-label={label} aria-invalid={!!error} value={period[key] ?? ''} onChange={(e) => change({ [key]: e.target.value || null })} />;
  return (
    <>
      <select aria-label={t.period.label} value={period.preset} onChange={(e) => choose(e.target.value as PeriodPreset)}>{words.presets.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
      {period.preset === 'custom' && <>{!words.asOf && day('from', t.period.from)}{day('to', words.asOf ? t.report.onDate : t.period.to)}</>}
      {error && <p className="field-error" role="alert">{t.fieldErrors[error]}</p>}
    </>
  );
}
