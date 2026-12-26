import type { Session } from '@mostakhlas/shared';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { SESSION_KEY, useSession } from '../../shared/session.tsx';

/** Switches at once, then remembers the choice on the person's account. */
export function useChangeLocale() {
  const { locale, setLocale } = useI18n(), { session } = useSession(), client = useQueryClient();
  return () => {
    const next = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    if (session && !session.user.mustChangePassword) void api.put<Session>('/auth/me', { name: session.user.name, locale: next }).then((s) => client.setQueryData(SESSION_KEY, s)).catch(() => {});
  };
}
