import { Languages, LogOut, Menu, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useChangeLocale } from '../features/auth/useChangeLocale.ts';
import type { Dictionary } from '../shared/i18n/ar.ts';
import { useI18n } from '../shared/i18n/index.tsx';
import { useSession, useSignedIn } from '../shared/session.tsx';
import { useToast } from '../shared/ui/feedback.tsx';
import { MODULES } from './modules.ts';

export function Brand() {
  const { t } = useI18n();
  return <div className="brand"><img src="/icon.svg" alt="" />{t.brand}</div>;
}
export function Layout({ children }: { children: ReactNode }) {
  const { t, pick } = useI18n(), { can, signOut } = useSession(), { user, role, hasCustody } = useSignedIn(), changeLocale = useChangeLocale(), toast = useToast();
  const [open, setOpen] = useState(false), { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.body.style.overflow = 'hidden'; addEventListener('keydown', close);
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', close); };
  }, [open]);
  const visible = MODULES.filter((m) => (!m.permission || can(m.permission)) && (m.key !== 'ownCustody' || hasCustody) && (m.key !== 'ownProjects' || !can('projects.view')));
  const groups = (Object.keys(t.groups) as (keyof Dictionary['groups'])[]).map((key) => ({ key, items: visible.filter((m) => m.group === key) })).filter((g) => g.items.length);
  return (
    <div className="app">
      <div className="top"><button className="icon" aria-label={t.common.openMenu} aria-expanded={open} onClick={() => setOpen(true)}><Menu /></button><Brand /><span style={{ width: 42 }} /></div>
      <aside className={open ? 'side open' : 'side'}>
        <div className="row"><Brand /><button className="icon shut" aria-label={t.common.close} onClick={() => setOpen(false)}><X /></button></div>
        <nav>
          {groups.map((g) => (
            <div key={g.key}>
              {t.groups[g.key] && <h2>{t.groups[g.key]}</h2>}
              {g.items.map(({ key, path, icon: Icon }) => <NavLink key={key} to={path} end={path === '/'}><Icon />{t.modules[key]}</NavLink>)}
            </div>
          ))}
        </nav>
        <div className="me">
          <NavLink to="/account"><strong>{user.name}</strong><small>{pick(role.nameAr, role.nameEn)}</small></NavLink>
          <div className="row">
            <button onClick={changeLocale}><Languages />{t.language}</button>
            <button onClick={() => signOut().catch(() => toast(t.errors.network))}><LogOut />{t.auth.signOut}</button>
          </div>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
