import type { ContractPage } from '@mostakhlas/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileSignature, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api, queryString } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Empty } from '../../shared/ui/feedback.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { PageHead, Pager, SearchBox, useListState } from '../../shared/ui/page.tsx';
import { useSaved } from '../../shared/useSaved.ts';
import { ContractForm } from './ContractForm.tsx';
import { ContractTable } from './ContractTable.tsx';

const PAGE_SIZE = 25;

export function ContractsPage() {
  const { t } = useI18n(), { can } = useSession(), list = useListState(), saved = useSaved(), navigate = useNavigate(), [adding, setAdding] = useState(false);
  const path = '/contracts' + queryString({ q: list.q, page: list.page, pageSize: PAGE_SIZE }), query = useQuery({ queryKey: ['/contracts', path], queryFn: () => api.get<ContractPage>(path), placeholderData: keepPreviousData });
  const add = can('contracts.create') && <button className="primary" onClick={() => setAdding(true)}><Plus />{t.addNew.contracts}</button>;
  return (
    <>
      <PageHead title={t.modules.contracts} about={t.about.contracts}>{add}</PageHead>
      <Loaded query={query}>{(data) => (
        <section className="card">
          <div className="toolbar"><SearchBox list={list} /></div>
          {data.items.length ? <><ContractTable rows={data.items} by="both" dim={query.isPlaceholderData} total={data.total <= PAGE_SIZE} /><Pager list={list} total={data.total} pageSize={PAGE_SIZE} /></> : list.q ? <Empty text={t.common.noMatches} /> : <Empty icon={FileSignature} text={t.empty.contracts}>{add}</Empty>}
        </section>
      )}</Loaded>
      {adding && <ContractForm contract={null} onClose={() => setAdding(false)} onDone={(id) => { saved(); void navigate(`/contracts/${id}`); }} />}
    </>
  );
}
