import type { Locale } from '@mostakhlas/shared';
import { type ReactNode, createContext, use, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { type Dictionary, ar } from './ar.ts';
import { en } from './en.ts';

interface I18n {
  t: Dictionary;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** The name in the reader's language, or the other one when it is missing. */
  pick: (arabic: string, english: string | null) => string;
  date: (iso: string) => string;
  dateTime: (iso: string) => string;
  /** Piasters as pounds: 1,234.5 */
  money: (piasters: number) => string;
}
const Context = createContext<I18n | null>(null);
const KEY = 'locale';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setState] = useState<Locale>(() => (localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'));
  const setLocale = useCallback((next: Locale) => { localStorage.setItem(KEY, next); setState(next); }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);
  const value = useMemo<I18n>(() => {
    const tag = locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
    const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
    const day = new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }), time = new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeStyle: 'short' });
    return {
      locale, setLocale, t: locale === 'ar' ? ar : en,
      pick: (arabic, english) => (locale === 'en' && english ? english : arabic),
      date: (iso) => day.format(new Date(iso)), dateTime: (iso) => time.format(new Date(iso)), money: (piasters) => number.format(piasters / 100),
    };
  }, [locale, setLocale]);
  return <Context value={value}>{children}</Context>;
}
export function useI18n(): I18n {
  const value = use(Context);
  if (!value) throw new Error('I18nProvider is missing');
  return value;
}
