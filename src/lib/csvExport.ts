import type { DiffCategory, DiffRow, ValueColumnMapping } from '../types';
import { formatNumericValue, formatSignedDiff } from './diffEngine';

export const UTF8_BOM = '\uFEFF';

const CATEGORY_LABELS: Record<DiffCategory, string> = {
  drift: 'Drift',
  only_in_a: 'Only in File A',
  only_in_b: 'Only in File B',
  matched: 'Matched',
};

export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function generateDiffCsv(
  rows: DiffRow[],
  mappings: ValueColumnMapping[],
  keyColA: string,
  keyColB: string,
): string {
  const keyHeader = keyColA === keyColB ? keyColA : `${keyColA} / ${keyColB}`;
  const headers: string[] = ['Status', keyHeader];

  for (const m of mappings) {
    const label = m.colA === m.colB ? m.colA : `${m.colA} / ${m.colB}`;
    headers.push(`${label} (File A)`);
    headers.push(`${label} (File B)`);
    if (m.type === 'numeric') {
      headers.push(`${label} (Diff B - A)`);
    }
  }

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const row of rows) {
    const cells: string[] = [CATEGORY_LABELS[row.category], row.key];

    for (const val of row.values) {
      if (val.type === 'numeric') {
        const displayA =
          val.numA !== null ? formatNumericValue(val.numA) : (val.rawA ?? '');
        const displayB =
          val.numB !== null ? formatNumericValue(val.numB) : (val.rawB ?? '');
        const displayDiff = val.diff !== null ? formatSignedDiff(val.diff) : '';
        cells.push(displayA, displayB, displayDiff);
      } else {
        cells.push(val.rawA ?? '', val.rawB ?? '');
      }
    }

    lines.push(cells.map(escapeCsvCell).join(','));
  }

  return UTF8_BOM + lines.join('\r\n');
}

export function downloadCsv(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
