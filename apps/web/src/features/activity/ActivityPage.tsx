import type { AuditEntry, Page } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { Empty, LoadError, Skeleton } from '../../shared/ui/feedback.tsx';
import { PageHead, Pager, SearchBox, useListState } from '../../shared/ui/page.tsx';
import { ActivityList } from './ActivityList.tsx';

const PAGE_SIZE = 25;

export function ActivityPage() {
  const { t } = useI18n(), list = useListState(), path = '/activity' + queryString({ q: list.q, page: list.page, pageSize: PAGE_SIZE });
  const { data, error, refetch } = useQuery({ queryKey: ['activity', path], queryFn: () => api.get<Page<AuditEntry>>(path), placeholderData: keepPreviousData });
  return (
    <>
      <PageHead title={t.modules.audit} about={t.about.audit} />
      <section className="card">
        <div className="toolbar"><SearchBox list={list} placeholder={t.activity.search} /></div>
        {error && !data ? <LoadError error={error} retry={() => void refetch()} /> : !data ? <Skeleton /> : data.items.length ? <><ActivityList items={data.items} /><Pager list={list} total={data.total} pageSize={PAGE_SIZE} /></> : <Empty text={list.q ? t.common.noMatches : t.home.nothing} />}
      </section>
    </>
  );
}
