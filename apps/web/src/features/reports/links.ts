import { READY_REPORTS, type ReadyKey, type ReportDefinition, type ReportFilter } from '@mostakhlas/shared';

const encode = (def: ReportDefinition) => JSON.stringify(def);
/** The report is kept in the address, so Back returns to it as it was. */
export const DRAFT = 'report';
/** A ready-made report, already filtered: the button on a project page opens the report of that project. */
export function readyLink(key: ReadyKey, filters: ReportFilter[], period?: ReportDefinition['period']): string {
  const base: ReportDefinition = READY_REPORTS[key], others = base.filters.filter((f) => !filters.some((x) => x.field === f.field));
  return `/reports/ready/${key}?${new URLSearchParams({ [DRAFT]: encode({ ...base, filters: [...others, ...filters], ...(period && { period }) }) })}`;
}
