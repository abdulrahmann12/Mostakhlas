import { type Cell, DATASETS, type DatasetKey, type OptionSource, PERIODS, type PeriodPreset, type ReportDefinition, type ReportFieldKey, type ReportFilter, type ReportOptions, type ReportResult, type ResultColumn, fieldsOf, isNumber } from '@mostakhlas/shared';
import { useMemo } from 'react';
import { useI18n } from '../../shared/i18n/index.tsx';

/** Every word and number of a report as a person reads it. The screen, the print page and Excel all use this. */
export function useReportText(dataset: DatasetKey) {
  const { t, pick, date, money, locale } = useI18n();
  return useMemo(() => {
    const r = t.report, fields = fieldsOf(dataset), asOf = DATASETS[dataset].time === 'asOf';
    const month = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const words = (key: string): Record<string, string> | undefined => ({ type: t.types, entry: r.entries, costType: t.costTypes, contractType: t.contractTypes, state: r.states, accountType: r.accounts, vatProject: r.yesNo } as Record<string, Record<string, string>>)[key];
    const label = (key: string) => r.special[dataset]?.[key as ReportFieldKey] ?? r.fields[key as ReportFieldKey];
    const percent = (v: number) => `${v.toLocaleString('en-US')}%`;
    /** Text of a value that is not empty. */
    const text = (key: string, value: Exclude<Cell, null>): string => {
      const { kind } = fields[key]!;
      if (typeof value === 'object') return pick(value.name, value.nameEn ?? null);
      if (kind === 'money') return money(value as number);
      if (kind === 'percent') return percent(value as number);
      if (kind === 'date') return date(String(value));
      if (kind === 'month') return month.format(new Date(`${value}-01T00:00:00Z`));
      return words(key)?.[String(value)] ?? String(value);
    };
    const heading = ({ field, spread }: ResultColumn, across: string | null) => (!spread ? label(field) : 'total' in spread ? r.total : spread.value === null ? r.none : text(across!, spread.value));
    const range = ({ from, to }: Pick<ReportResult, 'from' | 'to'>) => (from && to ? r.between(date(from), date(to)) : from ? r.since(date(from)) : to ? r.until(date(to)) : asOf ? r.now : t.period.all);
    const presets = (asOf ? (['all', 'lastMonth', 'lastQuarter', 'lastYear', 'custom'] as PeriodPreset[]) : [...PERIODS]).map((value) => ({ value, label: preset(value) }));
    function preset(p: PeriodPreset): string { return asOf ? r.positions[p] : p === 'lastQuarter' || p === 'lastYear' ? r.periods[p] : t.period[p]; }
    const filter = (f: ReportFilter, options: ReportOptions | undefined): string => {
      const field = fields[f.field]!, show = (n: number) => (field.kind === 'percent' ? percent(n) : money(n));
      const value = (v: string | number) => { const entity = field.source && options?.[field.source as OptionSource]?.find((o) => o.id === v); return entity ? pick(entity.name, entity.nameEn ?? null) : field.source ? '…' : text(f.field, v); };
      return [f.values?.map(value).join('، '), f.min != null && r.atLeast(show(f.min)), f.max != null && r.atMost(show(f.max)), f.text].filter(Boolean).join(' ');
    };
    return { asOf, label, text, heading, range, preset, presets, filter, words };
  }, [t, pick, date, money, locale, dataset]);
}
export type ReportText = ReturnType<typeof useReportText>;
/** A filter with nothing in it does nothing, so it is not shown or saved. */
export const isActive = (f: ReportFilter) => !!f.values?.length || f.min != null || f.max != null || !!f.text;
export const numbersOf = (def: ReportDefinition) => def.columns.filter((c) => isNumber(fieldsOf(def.dataset)[c]));
