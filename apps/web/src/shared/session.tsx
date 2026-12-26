import type { Permission, Session } from '@mostakhlas/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, createContext, use, useCallback, useEffect, useMemo } from 'react';
import { ApiError, api } from './api.ts';
import { useI18n } from './i18n/index.tsx';

interface SessionContext { session: Session | null; setSession: (session: Session | null) => void; signOut: () => Promise<void>; can: (permission: Permission) => boolean }
const Context = createContext<SessionContext | null>(null);
export const SESSION_KEY = ['session'];

const load = () => api.get<Session>('/auth/me').catch((error: unknown) => {
  if (error instanceof ApiError && error.code === 'unauthenticated') return null;
  throw error;
});

export function SessionProvider({ children, loading, failed }: { children: ReactNode; loading: ReactNode; failed: (error: unknown, retry: () => void) => ReactNode }) {
  const client = useQueryClient(), { setLocale } = useI18n();
  const { data: session, error, refetch } = useQuery({ queryKey: SESSION_KEY, queryFn: load, staleTime: 60_000 });
  const preferred = session?.user.locale;
  useEffect(() => { if (preferred) setLocale(preferred); }, [preferred, setLocale]);
  const setSession = useCallback((next: Session | null) => {
    // Nothing one person loaded may stay on screen for the next one.
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== SESSION_KEY[0] });
    client.setQueryData(SESSION_KEY, next);
  }, [client]);
  const value = useMemo<SessionContext>(() => ({
    session: session ?? null, setSession,
    signOut: async () => { await api.post('/auth/logout'); setSession(null); },
    can: (permission) => session?.permissions.includes(permission) ?? false,
  }), [session, setSession]);
  if (session === undefined) return error ? failed(error, () => void refetch()) : loading;
  return <Context value={value}>{children}</Context>;
}
export function useSession(): SessionContext {
  const value = use(Context);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}
/** For pages behind sign in, where there is always a session. */
export function useSignedIn(): Session {
  const { session } = useSession();
  if (!session) throw new Error('Not signed in');
  return session;
}
