import type { TransactionDetail } from '@mostakhlas/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { api, errorCode } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog, Dialog } from '../../shared/ui/Dialog.tsx';
import { LoadError, Skeleton, useToast } from '../../shared/ui/feedback.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { ActivityList } from '../activity/ActivityList.tsx';
import { PhotoAdd } from './PhotoPicker.tsx';
import { useTransactionDialogs } from './TransactionDialogs.tsx';
import { photoUrl, upload } from './photos.ts';

export function TransactionDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useI18n(), { data, error, refetch } = useQuery({ queryKey: ['transactions', id], queryFn: () => api.get<TransactionDetail>(`/transactions/${id}`), staleTime: 0 });
  if (data) return <Details x={data} onClose={onClose} />;
  return <Dialog title={`#${id}`} onClose={onClose}>{error ? <LoadError error={error} retry={() => void refetch()} /> : <Skeleton rows={5} />}<span className="hidden">{t.common.loading}</span></Dialog>;
}

function Details({ x, onClose }: { x: TransactionDetail; onClose: () => void }) {
  const { t, pick, date } = useI18n(), { can } = useSession(), { create } = useTransactionDialogs(), client = useQueryClient(), toast = useToast(), [asking, setAsking] = useState<'cancel' | 'withdraw' | null>(null);
  const act = async (path: string, message: string, body = {}) => { await api.post(path, body); void client.invalidateQueries(); toast(message); onClose(); };
  const now = (run: Promise<void>) => run.catch((e) => toast(t.errors[errorCode(e)]));
  if (asking) return <ConfirmDialog danger title={t.tx[`${asking}Title`]} note={t.tx[`${asking}Note`]} action={t.tx[asking]} onClose={() => setAsking(null)} onConfirm={() => act(`/transactions/${x.id}/${asking}`, asking === 'cancel' ? t.tx.cancelled : t.tx.withdrawn)} />;
  const facts: [string, string | null][] = [
    [t.fields.date, date(x.date)], [t.fields.projectId, x.projectName], [t.fields.workItemId, x.workItemName && pick(x.workItemName, x.workItemNameEn)], [t.fields.costType, x.costType && t.costTypes[x.costType]],
    [t.fields.categoryId, x.categoryName && pick(x.categoryName, x.categoryNameEn)], [t.fields.partyId, x.partyName], [t.tx.from, x.fromName], [t.tx.to, x.toName], [t.fields.documentNo, x.documentNo],
    [t.tx.by, x.createdByName], [t.tx.approvedBy, x.approvedByName], [t.tx.cancelledOn, x.cancelledOn && date(x.cancelledOn)],
  ];
  return (
    <Dialog title={`${t.types[x.type]} #${x.id}`} onClose={onClose}>
      <div><span className={'badge ' + x.status}>{t.statuses[x.status]}</span><p className="big"><Money value={x.amount} /> <small>{t.tx.currency}</small></p>{x.description && <p>{x.description}</p>}</div>
      <div className="row">
        {x.can.approve && <><button className="primary" onClick={() => now(act('/transactions/approve', t.tx.approved, { items: [{ id: x.id, version: x.version }] }))}><Check />{t.tx.approve}</button><button onClick={() => now(act(`/transactions/${x.id}/reject`, t.tx.rejected))}><X />{t.tx.reject}</button></>}
        {x.can.edit && <button onClick={() => create({ edit: x })}><Pencil />{t.common.edit}</button>}
        {(can('transactions.create') || (can('ownCustody.create') && x.fromId !== null)) && !x.projectClosed && <button onClick={() => create({ copy: x })}><Copy />{t.tx.duplicate}</button>}
        {x.can.cancel && <button className="danger-text" onClick={() => setAsking('cancel')}><Trash2 />{t.tx.cancel}</button>}
        {x.can.withdraw && <button className="danger-text" onClick={() => setAsking('withdraw')}><Trash2 />{t.tx.withdraw}</button>}
      </div>
      <dl className="facts">{facts.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
      {x.photoIds.length > 0 && <div className="photos">{x.photoIds.map((p, i) => <a key={p} href={photoUrl(x.id, p)} target="_blank" rel="noreferrer"><img src={photoUrl(x.id, p)} alt={t.tx.photoN(i + 1)} /></a>)}</div>}
      {x.can.edit && x.photoIds.length < 6 && <PhotoAdd onAdd={async (photos) => { try { for (const p of photos) await upload(x.id, p); } catch (e) { toast(t.errors[errorCode(e)]); } void client.invalidateQueries({ queryKey: ['transactions', x.id] }); }} />}
      <details><summary className="link">{t.tx.history}</summary><ActivityList items={x.history} /></details>
    </Dialog>
  );
}
