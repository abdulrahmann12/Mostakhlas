import { Languages } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { Brand } from '../../app/Layout.tsx';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useChangeLocale } from './useChangeLocale.ts';

/** The frame around pages shown before the system opens. */
export function Gate({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  const { t } = useI18n(), changeLocale = useChangeLocale();
  useEffect(() => { document.title = `${title} · ${t.brand}`; }, [title, t]);
  return (
    <div className="gate">
      <Brand />
      <div className="card"><div><h1>{title}</h1><p className="muted">{intro}</p></div>{children}</div>
      <button type="button" onClick={changeLocale}><Languages />{t.language}</button>
    </div>
  );
}
