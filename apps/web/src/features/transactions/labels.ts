import type { Transaction } from '@mostakhlas/shared';
import { useI18n } from '../../shared/i18n/index.tsx';

/** How a transaction is named and described everywhere. */
export function useTransactionText() {
  const { t, pick } = useI18n();
  return {
    title: (x: Transaction) => x.description || (x.categoryName && pick(x.categoryName, x.categoryNameEn)) || t.types[x.type],
    detail: (x: Transaction) => [x.description || x.categoryName ? t.types[x.type] : null, x.projectName, x.workItemName && pick(x.workItemName, x.workItemNameEn), x.partyName].filter(Boolean).join(' · '),
  };
}
