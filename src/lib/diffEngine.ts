import type {
  CellComparison,
  DiffCategory,
  DiffResult,
  DiffRow,
  DuplicateKeyInfo,
  SheetRecord,
  ValueColumnMapping,
} from '../types';

export const EPSILON = 1e-6;

export function isCellEmpty(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number' && Number.isNaN(val)) return true;
  if (typeof val === 'string' && val.trim() === '') return true;
  return false;
}

export function normalizeCellString(val: unknown): string | null {
  if (isCellEmpty(val)) return null;
  return String(val).trim();
}

export function parseNumericValue(val: unknown): number | null {
  if (isCellEmpty(val)) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/,/g, '');
    if (cleaned === '') return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function formatNumericValue(num: number): string {
  if (Object.is(num, -0) || Math.abs(num) <= EPSILON) return '0';
  return String(Number(num.toFixed(6)));
}

export function formatSignedDiff(diff: number): string {
  if (Math.abs(diff) <= EPSILON) return '0';
  const formatted = formatNumericValue(diff);
  return diff > 0 ? `+${formatted}` : formatted;
}

interface IndexedSheet {
  byKey: Map<string, SheetRecord>;
  duplicates: DuplicateKeyInfo[];
}

function indexRecordsByKey(records: SheetRecord[], keyCol: string): IndexedSheet {
  const byKey = new Map<string, SheetRecord>();
  const occurrences = new Map<string, number[]>();

  for (const record of records) {
    const key = normalizeCellString(record.data[keyCol]);
    if (key === null) continue;

    const existingRows = occurrences.get(key);
    if (existingRows) {
      existingRows.push(record.rowNumber);
    } else {
      occurrences.set(key, [record.rowNumber]);
      byKey.set(key, record);
    }
  }

  const duplicates: DuplicateKeyInfo[] = [];
  for (const [key, rows] of occurrences.entries()) {
    if (rows.length > 1) {
      duplicates.push({ key, count: rows.length, rows });
    }
  }

  return { byKey, duplicates };
}

function getMappingLabel(mapping: ValueColumnMapping): string {
  if (mapping.colA === mapping.colB) return mapping.colA;
  return `${mapping.colA} ↔ ${mapping.colB}`;
}

function compareCellPair(
  mapping: ValueColumnMapping,
  valA: unknown,
  valB: unknown,
  inBoth: boolean,
): CellComparison {
  const label = getMappingLabel(mapping);
  const rawA = normalizeCellString(valA);
  const rawB = normalizeCellString(valB);

  if (mapping.type === 'numeric') {
    const numA = parseNumericValue(valA);
    const numB = parseNumericValue(valB);

    let diff: number | null = null;
    let isDifferent = false;

    if (inBoth) {
      if (rawA === null && rawB === null) {
        isDifferent = false;
      } else if (numA !== null && numB !== null) {
        const delta = numB - numA;
        if (Math.abs(delta) <= EPSILON) {
          diff = 0;
          isDifferent = false;
        } else {
          diff = delta;
          isDifferent = true;
        }
      } else if (numA === null && numB === null && rawA !== null && rawB !== null) {
        // Both are non-numeric strings in a numeric column
        isDifferent = rawA !== rawB;
      } else {
        // One side has a value and the other is blank or non-numeric
        isDifferent = true;
      }
    }

    return {
      mappingId: mapping.id,
      label,
      type: 'numeric',
      rawA,
      rawB,
      numA,
      numB,
      diff,
      isDifferent,
    };
  }

  // Text comparison
  const isDifferent = inBoth ? (rawA ?? '') !== (rawB ?? '') : false;
  return {
    mappingId: mapping.id,
    label,
    type: 'text',
    rawA,
    rawB,
    numA: null,
    numB: null,
    diff: null,
    isDifferent,
  };
}

export interface CompareSheetsInput {
  recordsA: SheetRecord[];
  recordsB: SheetRecord[];
  keyColA: string;
  keyColB: string;
  valueMappings: ValueColumnMapping[];
}

export function compareSheets(input: CompareSheetsInput): DiffResult {
  const { recordsA, recordsB, keyColA, keyColB, valueMappings } = input;
  const activeMappings = valueMappings.filter((m) => m.colA && m.colB);

  const indexA = indexRecordsByKey(recordsA, keyColA);
  const indexB = indexRecordsByKey(recordsB, keyColB);

  const allKeys: string[] = [];
  const seenKeys = new Set<string>();

  for (const key of indexA.byKey.keys()) {
    allKeys.push(key);
    seenKeys.add(key);
  }
  for (const key of indexB.byKey.keys()) {
    if (!seenKeys.has(key)) {
      allKeys.push(key);
      seenKeys.add(key);
    }
  }

  const rows: DiffRow[] = [];
  let matched = 0;
  let drifts = 0;
  let onlyInA = 0;
  let onlyInB = 0;

  for (const key of allKeys) {
    const recA = indexA.byKey.get(key) ?? null;
    const recB = indexB.byKey.get(key) ?? null;
    const inBoth = recA !== null && recB !== null;

    const values = activeMappings.map((mapping) =>
      compareCellPair(
        mapping,
        recA ? recA.data[mapping.colA] : null,
        recB ? recB.data[mapping.colB] : null,
        inBoth,
      ),
    );

    let category: DiffCategory;
    if (recA && !recB) {
      category = 'only_in_a';
      onlyInA++;
    } else if (!recA && recB) {
      category = 'only_in_b';
      onlyInB++;
    } else if (values.some((v) => v.isDifferent)) {
      category = 'drift';
      drifts++;
    } else {
      category = 'matched';
      matched++;
    }

    rows.push({
      key,
      category,
      rowA: recA?.rowNumber ?? null,
      rowB: recB?.rowNumber ?? null,
      values,
    });
  }

  return {
    rows,
    summary: {
      totalA: indexA.byKey.size,
      totalB: indexB.byKey.size,
      matched,
      drifts,
      onlyInA,
      onlyInB,
    },
    duplicatesA: indexA.duplicates,
    duplicatesB: indexB.duplicates,
  };
}
