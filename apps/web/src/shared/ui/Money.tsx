import { useI18n } from '../i18n/index.tsx';

export function Money({ value, signed }: { value: number; /** Show + for money in. */ signed?: boolean }) {
  const { money } = useI18n();
  return <span className={value < 0 ? 'money negative' : 'money'} dir="ltr">{signed && value > 0 ? '+' : ''}{money(value)}</span>;
}
