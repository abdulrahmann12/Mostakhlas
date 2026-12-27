import { LEDGER_TYPES, type LedgerAccount, type LedgerType, accountSchema } from '@mostakhlas/shared';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api.ts';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { ConfirmDialog } from '../../shared/ui/Dialog.tsx';
import { SelectField, TextField } from '../../shared/ui/fields.tsx';
import { Loaded } from '../../shared/ui/Loaded.tsx';
import { DataTable, PageHead } from '../../shared/ui/page.tsx';
import { useForm } from '../../shared/useForm.ts';
import { useSaved } from '../../shared/useSaved.ts';
import { RecordDialog } from '../records/RecordDialog.tsx';
import { useAccounts } from './useAccounts.ts';
import './accounting.css';

export function AccountsPage() {
  const { t, pick } = useI18n(), a = t.accounting, { can } = useSession(), saved = useSaved(), query = useAccounts(), [editing, setEditing] = useState<LedgerAccount | 'new' | null>(null), [removing, setRemoving] = useState<LedgerAccount | null>(null);
  return (
    <>
      <PageHead title={a.accounts} about={a.accountsNote} back={{ to: '/journal', label: t.modules.journal }}>{can('journal.create') && <button className="primary" onClick={() => setEditing('new')}><Plus />{a.addAccount}</button>}</PageHead>
      <Loaded query={query}>{(all) => <div className="stack accounts">{LEDGER_TYPES.map((type) => { const rows = all.filter((x) => x.type === type); return rows.length > 0 && (
        <section key={type} className="card"><div className="bar"><h2>{a.types[type]}</h2></div>
          <DataTable rows={rows} columns={[{ key: 'name', label: a.account, cell: (x) => <Link className="link" to={`/journal?account=${x.id}`}>{pick(x.name, x.nameEn)}</Link> }, { key: 'code', label: t.fields.code, cell: (x) => <bdi>{x.code}</bdi> }]}
            actions={can('journal.create') ? (x) => x.own && <div className="icons"><button className="icon" aria-label={`${t.common.edit}: ${x.name}`} title={t.common.edit} onClick={() => setEditing(x)}><Pencil /></button><button className="icon" aria-label={`${t.common.delete}: ${x.name}`} title={t.common.delete} onClick={() => setRemoving(x)}><Trash2 /></button></div> : undefined} />
        </section>); })}</div>}</Loaded>
      {editing && <AccountForm account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); saved(); }} />}
      {removing && <ConfirmDialog danger title={t.common.deleteTitle(removing.name)} note={a.removeNote} action={t.common.delete} onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete('/accounting/accounts/' + removing.id); setRemoving(null); saved(t.common.deleted); }} />}
    </>
  );
}
function AccountForm({ account, onDone, onClose }: { account: LedgerAccount | null; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n(), a = t.accounting;
  const f = useForm(accountSchema, { name: account?.name ?? '', nameEn: account?.nameEn ?? '', type: (account?.type ?? null) as LedgerType | null }, async (v) => { await (account ? api.put('/accounting/accounts/' + account.id, { ...v, version: account.version }) : api.post('/accounting/accounts', v)); onDone(); });
  return (
    <RecordDialog title={account ? a.editAccount : a.addAccount} state={f} onClose={onClose}>
      <TextField {...f.field('name')} label={t.fields.nameAr} autoFocus /><TextField {...f.field('nameEn')} label={t.fields.nameEn} optional dir="ltr" />
      {!account && <SelectField {...f.field('type')} label={t.fields.type} options={LEDGER_TYPES.map((value) => ({ value, label: a.types[value] }))} />}
    </RecordDialog>
  );
}
