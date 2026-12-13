import * as XLSX from 'xlsx';
import type {
  ColumnType,
  ExtractedSheetData,
  ParsedSheet,
  ParsedWorkbook,
  SheetRecord,
} from '../types';
import { isCellEmpty, parseNumericValue } from './diffEngine';

const PREFERRED_KEY_NAMES = [
  '品名',
  '物料名称',
  '商品名称',
  '药品名称',
  '名称',
  '项目名称',
  '编码',
  '物料编码',
  'sku',
  'id',
  'name',
  'item',
];

const PREFERRED_VALUE_NAMES = [
  '单价',
  '价格',
  '零售价',
  '销售价',
  '进价',
  '金额',
  'price',
  'unit price',
  'cost',
  'amount',
];

function isPureNumberString(val: unknown): boolean {
  if (typeof val === 'number') return true;
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return /^[+-]?(\d[\d,]*(\.\d+)?|\.\d+)$/.test(trimmed);
}

/**
 * Scans the first `maxScanRows` rows and returns the 1-indexed row number
 * of the first row that looks like a header row (>= 2 non-empty cells,
 * predominantly non-numeric text labels), skipping single-cell title banners.
 */
export function detectHeaderRow(rows: unknown[][], maxScanRows: number = 15): number {
  const limit = Math.min(rows.length, maxScanRows);
  let fallbackMultiCellRow: number | null = null;

  for (let i = 0; i < limit; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const nonEmptyCells = row
      .map((cell) => (isCellEmpty(cell) ? '' : String(cell).trim()))
      .filter((text) => text.length > 0);

    if (nonEmptyCells.length < 2) {
      continue;
    }

    if (fallbackMultiCellRow === null) {
      fallbackMultiCellRow = i + 1;
    }

    const nonNumericCount = nonEmptyCells.filter((text) => !isPureNumberString(text)).length;
    const uniqueCount = new Set(nonEmptyCells).size;

    // A header row should mostly consist of non-numeric labels and have >= 2 unique labels
    if (nonNumericCount / nonEmptyCells.length >= 0.5 && uniqueCount >= 2) {
      return i + 1;
    }
  }

  return fallbackMultiCellRow ?? 1;
}

export function parseWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
): ParsedWorkbook {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheets: Record<string, ParsedSheet> = {};

  for (const name of workbook.SheetNames) {
    const ws = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
    });
    sheets[name] = {
      name,
      rows,
      autoHeaderRow: detectHeaderRow(rows),
    };
  }

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    sheets,
  };
}

export function extractSheetData(
  rows: unknown[][],
  headerRow1Indexed: number,
): ExtractedSheetData {
  if (rows.length === 0) {
    return { headers: [], records: [] };
  }

  const clampedHeaderRow = Math.max(1, Math.min(headerRow1Indexed, rows.length));
  const headerIdx = clampedHeaderRow - 1;
  const rawHeaderRow = Array.isArray(rows[headerIdx]) ? rows[headerIdx] : [];

  const columnMap: Array<{ colIndex: number; name: string }> = [];
  const seenNames = new Map<string, number>();

  for (let colIdx = 0; colIdx < rawHeaderRow.length; colIdx++) {
    const raw = rawHeaderRow[colIdx];
    const trimmed = isCellEmpty(raw) ? '' : String(raw).trim();
    if (!trimmed) continue;

    const count = (seenNames.get(trimmed) ?? 0) + 1;
    seenNames.set(trimmed, count);
    const uniqueName = count === 1 ? trimmed : `${trimmed} (${count})`;
    columnMap.push({ colIndex: colIdx, name: uniqueName });
  }

  const headers = columnMap.map((c) => c.name);
  const records: SheetRecord[] = [];

  for (let rowIdx = headerIdx + 1; rowIdx < rows.length; rowIdx++) {
    const row = rows[rowIdx];
    if (!Array.isArray(row)) continue;

    const data: Record<string, unknown> = {};
    let hasAnyValue = false;

    for (const { colIndex, name } of columnMap) {
      const val = colIndex < row.length ? row[colIndex] : '';
      data[name] = val;
      if (!isCellEmpty(val)) {
        hasAnyValue = true;
      }
    }

    if (hasAnyValue) {
      records.push({ rowNumber: rowIdx + 1, data });
    }
  }

  return { headers, records };
}

export function detectColumnType(
  recordsA: SheetRecord[],
  colA: string,
  recordsB: SheetRecord[],
  colB: string,
): ColumnType {
  let nonEmptyCount = 0;
  let numericCount = 0;
  const maxSamplesPerSide = 200;

  const sampleColumn = (records: SheetRecord[], col: string) => {
    if (!col) return;
    let sampled = 0;
    for (const rec of records) {
      const val = rec.data[col];
      if (isCellEmpty(val)) continue;
      nonEmptyCount++;
      if (parseNumericValue(val) !== null) {
        numericCount++;
      }
      sampled++;
      if (sampled >= maxSamplesPerSide) break;
    }
  };

  sampleColumn(recordsA, colA);
  sampleColumn(recordsB, colB);

  if (nonEmptyCount === 0) return 'text';
  return numericCount / nonEmptyCount >= 0.8 ? 'numeric' : 'text';
}

export function guessDefaultKeyColumn(
  headersA: string[],
  headersB: string[],
): { keyA: string; keyB: string } {
  const setB = new Set(headersB);
  const shared = headersA.filter((h) => setB.has(h));

  // 1. Shared header matching preferred key names
  for (const preferred of PREFERRED_KEY_NAMES) {
    const match = shared.find((h) => h.toLowerCase() === preferred.toLowerCase());
    if (match) return { keyA: match, keyB: match };
  }

  // 2. First shared header
  if (shared.length > 0) {
    return { keyA: shared[0], keyB: shared[0] };
  }

  // 3. Independent preferred match on each side
  const findPreferred = (headers: string[]) => {
    for (const preferred of PREFERRED_KEY_NAMES) {
      const match = headers.find((h) => h.toLowerCase() === preferred.toLowerCase());
      if (match) return match;
    }
    return headers[0] ?? '';
  };

  return {
    keyA: findPreferred(headersA),
    keyB: findPreferred(headersB),
  };
}

export function guessDefaultValueColumn(
  headersA: string[],
  headersB: string[],
  keyA: string,
  keyB: string,
): { colA: string; colB: string } | null {
  const availA = headersA.filter((h) => h !== keyA);
  const availB = headersB.filter((h) => h !== keyB);
  if (availA.length === 0 || availB.length === 0) return null;

  const setB = new Set(availB);
  const shared = availA.filter((h) => setB.has(h));

  for (const preferred of PREFERRED_VALUE_NAMES) {
    const match = shared.find((h) => h.toLowerCase() === preferred.toLowerCase());
    if (match) return { colA: match, colB: match };
  }

  if (shared.length > 0) {
    return { colA: shared[0], colB: shared[0] };
  }

  const findPreferred = (headers: string[]) => {
    for (const preferred of PREFERRED_VALUE_NAMES) {
      const match = headers.find((h) => h.toLowerCase() === preferred.toLowerCase());
      if (match) return match;
    }
    return headers[0] ?? '';
  };

  return {
    colA: findPreferred(availA),
    colB: findPreferred(availB),
  };
}
