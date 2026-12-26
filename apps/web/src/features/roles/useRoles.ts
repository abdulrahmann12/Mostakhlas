import type { Role } from '@mostakhlas/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api.ts';
import { useSignedIn } from '../../shared/session.tsx';

export const useRoles = () => useQuery({ queryKey: ['roles'], queryFn: () => api.get<Role[]>('/roles') });
/** The server has the same rule: nobody changes a role that has more access than they do. */
export function useCanChange(): (role: Role) => boolean {
  const { permissions } = useSignedIn();
  return (role) => !role.isAdmin && role.permissions.every((p) => permissions.includes(p));
}
