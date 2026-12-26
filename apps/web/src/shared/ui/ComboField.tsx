import { ChevronDown } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.tsx';
import { plainText } from '../text.ts';
import { type Bound, type Common, Field, describe, useFieldId } from './fields.tsx';

export interface ComboOption { value: number; label: string; detail?: string }

/** A choice from a long list, found by typing part of the name. */
export function ComboField({ value, error, onChange, name, label, hint, optional, options }: Bound<number | null | undefined> & Common & { options: ComboOption[] }) {
  const { t } = useI18n(), id = useFieldId(), selected = options.find((o) => o.value === value), list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState<string | null>(null), [active, setActive] = useState(0); // text is null while the list is closed
  const words = plainText(text ?? '').split(' ').filter(Boolean);
  const found = options.filter((o) => { const all = plainText(`${o.label} ${o.detail ?? ''}`); return words.every((w) => all.includes(w)); }).slice(0, 60);
  const open = text !== null;
  useEffect(() => { list.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active, open]);

  const choose = (o: ComboOption | undefined) => { if (o) onChange(o.value); setText(null); };
  const leave = () => { if (text !== null && text.trim() && found.length === 1) choose(found[0]); else setText(null); };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) { setText(''); setActive(0); } else setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(1, found.length)); }
    if (e.key === 'Enter' && open) { e.preventDefault(); choose(found[active]); }
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setText(null); }
  };
  return (
    <Field {...{ id, label, hint, optional, error }}>
      <div className="combo">
        <input {...describe(id, error, hint)} name={name} role="combobox" aria-expanded={open} aria-controls={id + '-list'} aria-activedescendant={open && found[active] ? `${id}-${found[active].value}` : undefined} autoComplete="off" placeholder={selected?.label ?? t.common.choose}
          value={text ?? selected?.label ?? ''} onClick={() => { if (!open) { setText(''); setActive(0); } }} onChange={(e) => { setText(e.target.value); setActive(0); if (!e.target.value) onChange(null); }} onBlur={leave} onKeyDown={onKeyDown} />
        <ChevronDown />
        {open && (
          <ul id={id + '-list'} role="listbox" ref={list} onMouseDown={(e) => e.preventDefault()}>
            {found.map((o, i) => <li key={o.value} id={`${id}-${o.value}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>{o.label}{o.detail && <small>{o.detail}</small>}</li>)}
            {!found.length && <li className="muted">{t.common.noMatches}</li>}
          </ul>
        )}
      </div>
    </Field>
  );
}
