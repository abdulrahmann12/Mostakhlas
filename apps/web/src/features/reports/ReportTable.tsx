import type { Cell, ReportResult, ResultColumn, ResultRow } from '@mostakhlas/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useSession } from '../../shared/session.tsx';
import { Money } from '../../shared/ui/Money.tsx';
import { DataTable } from '../../shared/ui/page.tsx';
import { useTransactionDialogs } from '../transactions/TransactionDialogs.tsx';
import type { ReportText } from './useReportText.ts';

const FIRST = 200;
type Row = ResultRow & { id: number };

export function ReportTable({ result, across, words, grouped, all, onShowAll }: { /** An empty group is a group of its own: "none". */ grouped: boolean; result: ReportResult; across: string | null; words: ReportText; all: boolean; onShowAll: () => void }) {
  const { t } = useI18n(), { can } = useSession(), { open } = useTransactionDialogs(), { columns, totals } = result, rows: Row[] = result.rows.map((row, id) => ({ ...row, id }));
  const isNumber = (c: ResultColumn) => c.kind === 'money' || c.kind === 'percent';
  const number = (c: ResultColumn, value: number) => (c.kind === 'money' ? <Money value={value} /> : <bdi className={value < 0 ? 'negative' : undefined}>{words.text(c.field, value)}</bdi>);
  /** A name leads to its page, for people who may open it. */
  const page = (field: string, id: number) => (field === 'project' && can('projects.view') ? `/projects/${id}` : field === 'client' && can('projects.view') ? `/clients/${id}` : field === 'party' && can('parties.view') ? `/parties/${id}` : null);
  // A movement opens from its description, or from the first column when there is none.
  const opener = Math.max(0, columns.findIndex((c) => c.field === 'description'));
  const cell = (row: Row, i: number): ReactNode => {
    const c = columns[i]!, value: Cell = row.cells[i]!;
    if (isNumber(c)) return value === null ? '–' : number(c, value as number);
    const content = value === null ? (grouped ? <span className="muted">{t.report.none}</span> : '') : c.kind === 'text' && c.field !== 'description' ? <bdi>{String(value)}</bdi> : words.text(c.field, value);
    if (row.open && i === opener) return <button className="name-button" onClick={() => open(row.open!)}><span>{content || `#${row.open}`}</span></button>;
    const to = typeof value === 'object' && value && page(c.field, value.id);
    return to ? <Link className={i === 0 ? 'link' : 'number-link'} to={to}>{content}</Link> : content;
  };
  const shown = all ? rows : rows.slice(0, FIRST), first = columns.findIndex((c) => !isNumber(c));
  return (
    <>
      <div className={columns.length > 9 ? 'table-scroll many' : 'table-scroll'}>
        <DataTable<Row> rows={shown} over={(row) => !!row.over} columns={columns.map((c, i) => ({ key: String(i), label: words.heading(c, across), number: isNumber(c), cell: (row) => cell(row, i) }))}
          totals={totals ? Object.fromEntries(totals.map((v, i) => [String(i), i === first ? t.report.total : v === null ? null : number(columns[i]!, v)])) : undefined} />
      </div>
      <p className="note rows-count"><span>{t.report.rows(rows.length)}</span>{shown.length < rows.length && <button onClick={onShowAll}>{t.report.showAll(rows.length)}</button>}</p>
    </>
  );
}
