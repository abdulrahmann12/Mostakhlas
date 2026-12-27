import { PERMISSION_MODULES, type Permission, type PermissionModule, withView } from '@mostakhlas/shared';
import { useI18n } from '../../shared/i18n/index.tsx';
import './roles.css';

const ACTIONS = ['view', 'create', 'edit', 'delete', 'approve'] as const;
const MODULES = Object.keys(PERMISSION_MODULES) as PermissionModule[];
const of = (module: PermissionModule) => PERMISSION_MODULES[module].map((action: string) => `${module}.${action}` as Permission);

/** One row for each section, one column for each action. */
export function PermissionMatrix({ value, grantable, onChange }: { value: Permission[]; grantable: (permission: Permission) => boolean; onChange?: (value: Permission[]) => void }) {
  const { t } = useI18n();
  const toggle = (list: Permission[], on: boolean) => onChange?.(on ? withView([...value, ...list]) : value.filter((p) => !list.includes(p)));
  return (
    <div className="card matrix">
      <table>
        <thead><tr><th scope="col">{t.roles.module}</th>{ACTIONS.map((a) => <th key={a} scope="col">{t.roles.actions[a]}</th>)}</tr></thead>
        <tbody>{MODULES.map((module) => {
          const all = of(module), open = all.filter(grantable);
          return (
            <tr key={module}>
              <th scope="row"><label><input type="checkbox" aria-label={t.roles.allOf(t.modules[module])} disabled={!onChange || !open.length} checked={all.every((p) => value.includes(p))} onChange={(e) => toggle(e.target.checked ? open : all, e.target.checked)} /><span>{t.modules[module]}{t.roles.hints[module] && <span className="sub">{t.roles.hints[module]}</span>}</span></label></th>
              {ACTIONS.map((action) => {
                const permission = `${module}.${action}` as Permission;
                return <td key={action} data-label={t.roles.actions[action]} className={all.includes(permission) ? undefined : 'blank'}>{all.includes(permission) && <input type="checkbox" aria-label={`${t.modules[module]}: ${t.roles.actions[action]}`} disabled={!onChange || !grantable(permission)} checked={value.includes(permission)} onChange={(e) => toggle(!e.target.checked && action === 'view' ? all : [permission], e.target.checked)} />}</td>;
              })}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
