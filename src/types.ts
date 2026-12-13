export type ColumnType = 'numeric' | 'text';

export interface ParsedSheet {
  name: string;
  rows: unknown[][];
  autoHeaderRow: number; // 1-indexed
}

export interface ParsedWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<string, ParsedSheet>;
}

export interface SheetRecord {
  rowNumber: number; // 1-indexed row number in the original sheet
  data: Record<string, unknown>;
}

export interface ExtractedSheetData {
  headers: string[];
  records: SheetRecord[];
}

export interface ValueColumnMapping {
  id: string;
  colA: string;
  colB: string;
  type: ColumnType;
}

export type DiffCategory = 'drift' | 'only_in_a' | 'only_in_b' | 'matched';

export type FilterTab = 'all_diffs' | 'drift' | 'only_in_a' | 'only_in_b' | 'all_rows';

export interface CellComparison {
  mappingId: string;
  label: string;
  type: ColumnType;
  rawA: string | null;
  rawB: string | null;
  numA: number | null;
  numB: number | null;
  diff: number | null; // numB - numA when both are finite numbers
  isDifferent: boolean;
}

export interface DiffRow {
  key: string;
  category: DiffCategory;
  rowA: number | null;
  rowB: number | null;
  values: CellComparison[];
}

export interface DuplicateKeyInfo {
  key: string;
  count: number;
  rows: number[];
}

export interface DiffSummary {
  totalA: number;
  totalB: number;
  matched: number;
  drifts: number;
  onlyInA: number;
  onlyInB: number;
}

export interface DiffResult {
  rows: DiffRow[];
  summary: DiffSummary;
  duplicatesA: DuplicateKeyInfo[];
  duplicatesB: DuplicateKeyInfo[];
}
