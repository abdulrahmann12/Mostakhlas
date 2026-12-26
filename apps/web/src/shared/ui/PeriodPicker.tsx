import { START_DATE } from '@mostakhlas/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/index.tsx';
import { isoDate } from '../text.ts';
import type { ListState } from './page.tsx';

type Preset = 'all' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'thisYear';
function range(preset: Preset): { from: string; to: string } {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), q = m - (m % 3);
  const span = (a: Date, b: Date) => ({ from: isoDate(a), to: isoDate(b) });
  switch (preset) {
    case 'all': return { from: '', to: '' };
    case 'thisMonth': return span(new Date(y, m, 1), new Date(y, m + 1, 0));
    case 'lastMonth': return span(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'thisQuarter': return span(new Date(y, q, 1), new Date(y, q + 3, 0));
    case 'thisYear': return span(new Date(y, 0, 1), new Date(y, 11, 31));
  }
}
const PRESETS: Preset[] = ['all', 'thisMonth', 'lastMonth', 'thisQuarter', 'thisYear'];

/** Keeps "from" and "to" in the page address. */
export function PeriodPicker({ list }: { list: ListState }) {
  const { t } = useI18n(), from = list.get('from'), to = list.get('to');
  const preset = PRESETS.find((p) => { const r = range(p); return r.from === from && r.to === to; }), [custom, setCustom] = useState(!preset);
  const show = custom || !preset;
  return (
    <>
      <select aria-label={t.period.label} value={show ? 'custom' : preset} onChange={(e) => { const next = e.target.value as Preset | 'custom'; setCustom(next === 'custom'); if (next !== 'custom') list.set(range(next)); }}>
        {PRESETS.map((p) => <option key={p} value={p}>{t.period[p]}</option>)}<option value="custom">{t.period.custom}</option>
      </select>
      {show && <><input type="date" aria-label={t.period.from} min={START_DATE} max={to || undefined} value={from} onChange={(e) => list.set({ from: e.target.value })} /><input type="date" aria-label={t.period.to} min={from || START_DATE} value={to} onChange={(e) => list.set({ to: e.target.value })} /></>}
    </>
  );
}
