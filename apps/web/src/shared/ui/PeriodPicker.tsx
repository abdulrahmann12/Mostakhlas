import { START_DATE } from '@mostakhlas/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/index.tsx';
import { isoDate } from '../text.ts';
import type { ListState } from './page.tsx';

type Preset = 'all' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'lastQuarter' | 'thisYear' | 'lastYear';
export function range(preset: Preset): { from: string; to: string } {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), q = m - (m % 3);
  const span = (a: Date, b: Date) => ({ from: isoDate(a), to: isoDate(b) });
  switch (preset) {
    case 'all': return { from: '', to: '' };
    case 'thisMonth': return span(new Date(y, m, 1), new Date(y, m + 1, 0));
    case 'lastMonth': return span(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'thisQuarter': return span(new Date(y, q, 1), new Date(y, q + 3, 0));
    case 'lastQuarter': return span(new Date(y, q - 3, 1), new Date(y, q, 0));
    case 'thisYear': return span(new Date(y, 0, 1), new Date(y, 11, 31));
    case 'lastYear': return span(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
  }
}
const PRESETS: Preset[] = ['all', 'thisMonth', 'lastMonth', 'thisQuarter', 'lastQuarter', 'thisYear', 'lastYear'], ENDS: Preset[] = ['all', 'lastMonth', 'lastQuarter', 'lastYear'];

/** Keeps "from" and "to" in the page address. "asOf" asks for one day only: the end of the period. */
export function PeriodPicker({ list, asOf = false }: { list: ListState; asOf?: boolean }) {
  const { t } = useI18n(), from = asOf ? '' : list.get('from'), to = list.get('to'), presets = asOf ? ENDS : PRESETS, names = asOf ? t.report.positions : t.period;
  const spanOf = (p: Preset) => ({ ...range(p), ...(asOf && { from: '' }) }) , [chosen, setChosen] = useState<Preset | null>(null);
  // Two choices can be the same days (the end of last month and of last year), so the one that was picked is tried first.
  const preset = [...(chosen ? [chosen] : []), ...presets].find((p) => { const r = spanOf(p); return r.from === from && r.to === to; }), [custom, setCustom] = useState(!preset);
  const show = custom || !preset;
  return (
    <>
      <select aria-label={t.period.label} value={show ? 'custom' : preset} onChange={(e) => { const next = e.target.value as Preset | 'custom'; setCustom(next === 'custom'); if (next !== 'custom') { setChosen(next); list.set(spanOf(next)); } }}>
        {presets.map((p) => <option key={p} value={p}>{names[p]}</option>)}<option value="custom">{names.custom}</option>
      </select>
      {show && <>{!asOf && <input type="date" aria-label={t.period.from} min={START_DATE} max={to || undefined} value={from} onChange={(e) => list.set({ from: e.target.value })} />}<input type="date" aria-label={t.period.to} min={from || START_DATE} value={to} onChange={(e) => list.set({ to: e.target.value })} /></>}
    </>
  );
}
