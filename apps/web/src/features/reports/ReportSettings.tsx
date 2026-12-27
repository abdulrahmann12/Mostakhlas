import { type FieldError, type ReportDefinition, type ReportField, type ReportFilter, type ReportOptions, canGroup, canSpread, fieldsOf, isNumber } from '@mostakhlas/shared';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/index.tsx';
import { ComboField } from '../../shared/ui/ComboField.tsx';
import { SwitchField, TextField } from '../../shared/ui/fields.tsx';
import { MoneyField, NumberField } from '../../shared/ui/MoneyField.tsx';
import { type ReportText, isActive } from './useReportText.ts';

interface Props { def: ReportDefinition; set: (def: ReportDefinition) => void; options: ReportOptions | undefined; words: ReportText; wrong: Record<string, FieldError>; onClose: () => void }

/** Everything that can be changed in a report. The table beside it follows at once. */
export function ReportSettings({ def, set, options, words, wrong, onClose }: Props) {
  const { t } = useI18n(), r = t.report, fields = fieldsOf(def.dataset), keys = Object.keys(fields), grouped = def.group.length > 0;
  const change = (more: Partial<ReportDefinition>) => set({ ...def, ...more });
  // In a grouped report the groups are the first columns, so only the numbers are left to choose.
  const listed = def.columns.filter((c) => !grouped || isNumber(fields[c])), free = keys.filter((k) => !def.columns.includes(k) && (!grouped || isNumber(fields[k])));
  const move = (key: string, by: -1 | 1) => { const next = [...def.columns], other = listed[listed.indexOf(key) + by]!, a = next.indexOf(key), b = next.indexOf(other); [next[a], next[b]] = [next[b]!, next[a]!]; change({ columns: next }); };
  const regroup = (group: string[]) => {
    // Grouping by the spread field, or not at all, leaves nothing to spread.
    const across = group.length && !group.includes(def.across ?? '') ? def.across : null, first = keys.find((k) => isNumber(fields[k]))!;
    change({ group, across, sort: null, columns: group.length && !def.columns.some((c) => isNumber(fields[c])) ? [...def.columns, first] : def.columns });
  };
  const pick = (label: string, list: string[], onPick: (key: string) => void) => list.length > 0 && <select aria-label={label} value="" onChange={(e) => onPick(e.target.value)}><option value="" disabled>+ {label}</option>{list.map((k) => <option key={k} value={k}>{words.label(k)}</option>)}</select>;
  const sortable = grouped ? [...def.group, ...(def.across ? listed.slice(0, 1) : listed)] : def.columns, filterable = keys.filter((k) => !['date', 'month'].includes(fields[k]!.kind) && !def.filters.some((f) => f.field === k));
  return (
    <aside className="card settings" aria-label={r.settings}>
      <div className="bar"><h2>{r.settings}</h2><button className="icon" aria-label={r.hide} onClick={onClose}><X /></button></div>
      <Part title={r.group} error={wrong.group}>
        {[...def.group, ''].slice(0, 3).map((g, i) => {
          const list = keys.filter((k) => canGroup(fields[k]) && (k === g || !def.group.includes(k)));
          return <select key={i} aria-label={i ? r.thenBy : r.group} value={g} onChange={(e) => regroup([...def.group.slice(0, i), e.target.value, ...def.group.slice(i + 1)].filter(Boolean))}><option value="">{i ? `${r.thenBy}…` : r.noGroup}</option>{list.map((k) => <option key={k} value={k}>{words.label(k)}</option>)}</select>;
        })}
        {grouped && <label>{r.across}<select value={def.across ?? ''} onChange={(e) => change({ across: e.target.value || null })}><option value="">{r.noAcross}</option>{keys.filter((k) => canSpread(fields[k]) && !def.group.includes(k)).map((k) => <option key={k} value={k}>{words.label(k)}</option>)}</select></label>}
      </Part>
      {def.across ? <Part title={r.number} error={wrong.columns}><select aria-label={r.number} value={listed[0]} onChange={(e) => change({ columns: [e.target.value, ...def.columns.filter((c) => c !== e.target.value)], sort: null })}>{keys.filter((k) => isNumber(fields[k])).map((k) => <option key={k} value={k}>{words.label(k)}</option>)}</select></Part> : <Part title={grouped ? r.numbers : r.columns} error={wrong.columns}>
        <ul className="picked">{listed.map((k, i) => (
          <li key={k}><span>{words.label(k)}</span>
            <button className="icon" aria-label={`${r.up}: ${words.label(k)}`} disabled={i === 0} onClick={() => move(k, -1)}><ArrowUp /></button><button className="icon" aria-label={`${r.down}: ${words.label(k)}`} disabled={i === listed.length - 1} onClick={() => move(k, 1)}><ArrowDown /></button>
            <button className="icon" aria-label={`${r.remove}: ${words.label(k)}`} disabled={listed.length === 1} onClick={() => change({ columns: def.columns.filter((c) => c !== k), sort: def.sort?.field === k ? null : def.sort })}><X /></button></li>))}</ul>
        {pick(grouped ? r.addNumber : r.addColumn, free, (k) => change({ columns: [...def.columns, k] }))}
      </Part>}
      <Part title={r.filters} error={wrong.filters}>
        {def.filters.map((f) => <Filter key={f.field} filter={f} field={fields[f.field]!} options={options} words={words} onChange={(next) => change({ filters: def.filters.map((x) => (x.field === f.field ? next : x)) })} onRemove={() => change({ filters: def.filters.filter((x) => x.field !== f.field) })} />)}
        {pick(r.addFilter, filterable, (k) => change({ filters: [...def.filters.filter(isActive), { field: k }] }))}
      </Part>
      <Part title={r.sort} error={wrong.sort}>
        <select aria-label={r.sort} value={def.sort?.field ?? ''} onChange={(e) => change({ sort: e.target.value ? { field: e.target.value, desc: isNumber(fields[e.target.value]) } : null })}><option value="">{r.noSort}</option>{sortable.map((k) => <option key={k} value={k}>{words.label(k)}</option>)}</select>
        {def.sort && <select aria-label={`${r.sort}: ${words.label(def.sort.field)}`} value={def.sort.desc ? 'desc' : 'asc'} onChange={(e) => change({ sort: { field: def.sort!.field, desc: e.target.value === 'desc' } })}><option value="asc">{r.ascending}</option><option value="desc">{r.descending}</option></select>}
      </Part>
      <div className="part"><SwitchField name="chart" label={r.chart} value={def.chart} onChange={(chart) => change({ chart })} onBlur={() => {}} /></div>
    </aside>
  );
}
function Part({ title, error, children }: { title: string; error?: FieldError; children: ReactNode }) {
  const { t } = useI18n();
  return <section className="part"><h3>{title}</h3>{children}{error && <p className="field-error" role="alert">{t.fieldErrors[error]}</p>}</section>;
}
function Filter({ filter, field, options, words, onChange, onRemove }: { filter: ReportFilter; field: ReportField; options: ReportOptions | undefined; words: ReportText; onChange: (filter: ReportFilter) => void; onRemove: () => void }) {
  const { t, pick } = useI18n(), r = t.report, name = words.label(filter.field), values = filter.values ?? [], bound = { onBlur: () => {} };
  const choose = (v: string | number) => onChange({ ...filter, values: [...values, v] }), drop = (v: string | number) => onChange({ ...filter, values: values.filter((x) => x !== v) });
  const chips = values.length > 0 && <div className="row">{values.map((v) => { const label = words.filter({ field: filter.field, values: [v] }, options); return <span className="chip" key={v}><span>{label}</span><button aria-label={`${r.remove}: ${label}`} onClick={() => drop(v)}><X /></button></span>; })}</div>;
  const range = (key: 'min' | 'max', label: string) => { const props = { ...bound, name: `${filter.field}.${key}`, label, value: filter[key] ?? null, onChange: (v: number | null) => onChange({ ...filter, [key]: v }) }; return field.kind === 'money' ? <MoneyField {...props} signed /> : <NumberField {...props} />; };
  return (
    <div className="filter">
      <div className="filter-name"><strong>{name}</strong><button className="icon" aria-label={`${r.remove}: ${name}`} onClick={onRemove}><X /></button></div>
      {chips}
      {field.kind === 'entity' && <ComboField {...bound} key={values.length} name={`filter-${filter.field}`} label={r.addValue} value={null} onChange={(v) => { if (v) choose(v); }} options={(options?.[field.source!] ?? []).filter((o) => !values.includes(o.id)).map((o) => ({ value: o.id, label: pick(o.name, o.nameEn ?? null) }))} />}
      {field.kind === 'choice' && <select aria-label={`${r.addValue}: ${name}`} value="" onChange={(e) => choose(e.target.value)}><option value="" disabled>{r.addValue}</option>{field.options!.filter((o) => !values.includes(o)).map((o) => <option key={o} value={o}>{words.text(filter.field, o)}</option>)}</select>}
      {isNumber(field) && <div className="between">{range('min', r.from)}{range('max', r.to)}</div>}
      {field.kind === 'text' && <TextField {...bound} name={`filter-${filter.field}`} label={r.contains} value={filter.text} onChange={(text) => onChange({ ...filter, text: text ?? '' })} />}
    </div>
  );
}
