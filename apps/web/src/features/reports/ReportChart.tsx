import type { ReportResult } from '@mostakhlas/shared';
import { useI18n } from '../../shared/i18n/index.tsx';
import type { ReportText } from './useReportText.ts';

const MOST_BARS = 12, MOST_PANELS = 3;

/** One bar per row, and one panel per number, all on the same scale. The table below holds the same numbers, so this is a picture only. */
export function ReportChart({ result: { columns, rows }, across, words }: { result: ReportResult; across: string | null; words: ReportText }) {
  const { t, money } = useI18n(), sums = columns.flatMap((c, i) => (c.kind === 'money' && c.field !== 'balance' ? [{ c, i }] : []));
  // Many spread columns, such as months, would be too many panels: their total is shown.
  const panels = sums.length > MOST_PANELS && sums.at(-1)?.c.spread ? sums.slice(-1) : sums.slice(0, MOST_PANELS);
  if (!panels.length) return null;
  const names = columns.flatMap((c, i) => (c.kind !== 'money' && c.kind !== 'percent' ? [i] : [])).slice(0, 2);
  const bars = rows.slice(0, rows.length > MOST_BARS ? MOST_BARS - 1 : MOST_BARS).map((row) => ({ name: names.map((i) => (row.cells[i] === null ? t.report.none : words.text(columns[i]!.field, row.cells[i]!))).join(' · '), values: panels.map((p) => row.cells[p.i] as number | null) }));
  const rest = rows.slice(bars.length);
  if (rest.length) bars.push({ name: t.report.others(rest.length), values: panels.map((p) => rest.reduce((sum, row) => sum + ((row.cells[p.i] as number | null) ?? 0), 0)) });
  const every = bars.flatMap((b) => b.values).filter((v) => v !== null), low = Math.min(0, ...every), span = Math.max(0, ...every) - low || 1, at = (v: number) => ((v - low) / span) * 100;
  return (
    <div className="chart" aria-hidden="true" style={{ gridTemplateColumns: `minmax(90px, max-content) repeat(${panels.length}, minmax(0, 1fr))` }}>
      <span />{panels.map((p) => <strong key={p.i}>{words.heading(p.c, across)}</strong>)}
      {bars.map((b, n) => [<span className="name" key={n}>{b.name}</span>, ...b.values.map((v, k) => (
        <span className="track" key={`${n}:${k}`} title={v === null ? undefined : `${b.name}: ${money(v)}`}>
          <em>{panels.length > 1 && words.heading(panels[k]!.c, across)}</em><i><b className={v !== null && v < 0 ? 'below' : undefined} style={v === null ? { width: 0 } : { insetInlineStart: `${at(Math.min(0, v))}%`, width: `${(Math.abs(v) / span) * 100}%` }} /></i><bdi>{v === null ? '–' : money(v)}</bdi>
        </span>))])}
    </div>
  );
}
