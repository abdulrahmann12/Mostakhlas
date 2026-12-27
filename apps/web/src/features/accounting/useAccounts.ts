import type { LedgerAccount } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';

export const useAccounts = () => useQuery({ queryKey: ['accounting', 'accounts'], queryFn: () => api.get<LedgerAccount[]>('/accounting/accounts') });
