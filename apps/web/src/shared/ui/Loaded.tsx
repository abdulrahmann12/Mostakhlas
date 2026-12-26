import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { LoadError, Skeleton } from './feedback.tsx';

/** Shows a page once its data is here, or why it is not. */
export function Loaded<T>({ query: { data, error, refetch }, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (data !== undefined) return children(data);
  return <section className="card">{error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton />}</section>;
}
