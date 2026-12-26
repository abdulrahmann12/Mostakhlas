import { useQueryClient } from '@tanstack/react-query';
import { useI18n } from './i18n/index.tsx';
import { useToast } from './ui/feedback.tsx';

/** After any change: load everything again and say that it worked. When the open record was deleted, only the next page loads. */
export function useSaved() {
  const client = useQueryClient(), toast = useToast(), { t } = useI18n();
  return (message: string = t.common.saved, { deleted = false } = {}) => { void client.invalidateQueries({ refetchType: deleted ? 'none' : 'active' }); toast(message); };
}
