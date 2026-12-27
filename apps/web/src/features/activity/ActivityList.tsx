import type { AuditEntry, Permission } from '@mostakhlas/shared';
import type { Dictionary } from '../../shared/i18n/ar.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import './activity.css';

export function ActivityList({ items }: { items: AuditEntry[] }) {
  const { t, dateTime } = useI18n();
  return (
    <ul className="activity">
      {items.map((e) => (
        <li key={e.id}>
          <div>
            <p><strong>{e.userName ?? t.activity.system}</strong> {t.activity.verbs[e.action]}{e.label && <> {t.activity.entities[e.entity as keyof Dictionary['activity']['entities']]} <strong><bdi>{e.label}</bdi></strong></>}</p>
            <time dateTime={e.at}>{dateTime(e.at)}</time>
          </div>
          {e.changes && <Changes changes={e.changes} />}
        </li>
      ))}
    </ul>
  );
}
function Changes({ changes }: { changes: NonNullable<AuditEntry['changes']> }) {
  const { t, money, date } = useI18n();
  const text = (field: string, value: unknown): string => {
    if (value === null || value === '') return t.activity.empty;
    if (typeof value === 'boolean') return value ? t.activity.yes : t.activity.no;
    if (field === 'type') return t.partyTypes[value as keyof Dictionary['partyTypes']] ?? t.types[value as keyof Dictionary['types']] ?? String(value);
    if (field === 'kind') return t.boqKinds[value as keyof Dictionary['boqKinds']] ?? String(value);
    if (['amount', 'supervisionFee', 'materials', 'labour', 'revenue', 'yearProfit'].includes(field)) return money(value as number);
    if (field === 'date') return date(String(value));
    if (field === 'costType') return t.costTypes[value as keyof Dictionary['costTypes']];
    if (field === 'contractType') return t.contractTypes[value as keyof Dictionary['contractTypes']];
    if (field === 'locale') return t.locales[value as keyof Dictionary['locales']] ?? String(value);
    return String(value);
  };
  const permission = (p: Permission) => { const [module, action] = p.split('.') as [keyof Dictionary['modules'], keyof Dictionary['roles']['actions']]; return `${t.modules[module]}: ${t.roles.actions[action]}`; };
  return (
    <details>
      <summary>{t.activity.details}</summary>
      <dl>{Object.entries(changes).map(([field, [before, after]]) => {
        const label = t.fields[field as keyof Dictionary['fields']] ?? field;
        if (field === 'permissions') {
          const a = before as Permission[], b = after as Permission[], added = b.filter((p) => !a.includes(p)), removed = a.filter((p) => !b.includes(p));
          return <div key={field}><dt>{label}</dt><dd>{added.length > 0 && <p>{t.activity.added}: {added.map(permission).join(' · ')}</p>}{removed.length > 0 && <p>{t.activity.removed}: {removed.map(permission).join(' · ')}</p>}</dd></div>;
        }
        return <div key={field}><dt>{label}</dt><dd>{t.activity.from} <bdi>{text(field, before)}</bdi> {t.activity.to} <bdi>{text(field, after)}</bdi></dd></div>;
      })}</dl>
    </details>
  );
}
