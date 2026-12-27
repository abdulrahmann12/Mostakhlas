import type { Cell, ReportResult, ResultColumn } from '@mostakhlas/shared';
// The build without a worker: the page does not allow scripts from anywhere but the site itself.
import writeExcel, { type CellObject, type Row } from 'write-excel-file/universal-single-thread';
import type { ReportText } from './useReportText.ts';

interface Sheet { title: string; facts: string[]; notes: string[]; result: ReportResult; across: string | null; grouped: boolean; none: string; words: ReportText; rtl: boolean; total: string; fileName: string }
const MONEY = '#,##0.00;[Red]-#,##0.00', HEAD = { fontWeight: 'bold', backgroundColor: '#e7f1f1', bottomBorderStyle: 'thin', wrap: true } as const;

/** Money, percentages and dates stay real numbers and dates, so they can be added and sorted in Excel. */
export async function excelFile({ title, facts, notes, result: { columns, rows, totals }, across, grouped, none, words, rtl, total }: Sheet): Promise<Blob> {
  const number = (c: ResultColumn) => c.kind === 'money' || c.kind === 'percent';
  const value = (c: ResultColumn, v: Cell): CellObject | null => {
    if (v === null) return grouped && !number(c) ? { value: none, type: String } : null;
    if (c.kind === 'money') return { value: (v as number) / 100, type: Number, format: MONEY };
    if (c.kind === 'percent') return { value: (v as number) / 100, type: Number, format: '0.00%' };
    if (c.kind === 'date') return { value: new Date(`${v}T00:00:00Z`), type: Date, format: 'yyyy-mm-dd' };
    return { value: words.text(c.field, v), type: String };
  };
  const headings = columns.map((c) => words.heading(c, across)), first = columns.findIndex((c) => !number(c));
  const above: Row[] = [[{ value: title, type: String, fontWeight: 'bold', fontSize: 15 }], ...[...facts, ...notes].map((line): Row => [{ value: line, type: String, textColor: '#5b646b' }]), []];
  const bold = (cell: CellObject | null) => cell && { ...cell, fontWeight: 'bold' as const, topBorderStyle: 'thin' as const };
  const data: Row[] = [...above, headings.map((h, i) => ({ value: h, type: String, ...HEAD, align: number(columns[i]!) ? ('right' as const) : undefined })), ...rows.map((row) => columns.map((c, i) => value(c, row.cells[i]!))),
    ...(totals ? [columns.map((c, i) => bold(i === first ? { value: total, type: String } : value(c, totals[i]!)))] : [])];
  const widths = columns.map((c, i) => ({ width: Math.min(45, Math.max(number(c) ? 15 : 12, headings[i]!.length + 3, ...rows.slice(0, 200).map((row) => { const v = row.cells[i]!; return v === null || number(c) ? 0 : words.text(c.field, v).length + 2; }))) }));
  return writeExcel(data, { sheet: 'Report', rightToLeft: rtl, columns: widths, stickyRowsCount: above.length + 1, orientation: 'landscape' }).toBlob();
}
export async function downloadExcel(sheet: Sheet): Promise<void> {
  const url = URL.createObjectURL(await excelFile(sheet)), link = document.createElement('a');
  link.href = url; link.download = `${sheet.fileName.replace(/[\\/:*?"<>|]/g, ' ')}.xlsx`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
