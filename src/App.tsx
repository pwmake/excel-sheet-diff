import { useEffect, useMemo, useState } from 'react';
import { ColumnMapper } from './components/ColumnMapper';
import { FileUploadCard } from './components/FileUploadPanel';
import { Header } from './components/Header';
import { KpiSummary } from './components/KpiSummary';
import { ResultsTable } from './components/ResultsTable';
import { useI18n } from './i18n';
import { compareSheets } from './lib/diffEngine';
import {
  detectColumnType,
  extractSheetData,
  guessDefaultKeyColumn,
  guessDefaultValueColumn,
  parseWorkbookBuffer,
} from './lib/excelParser';
import type { FilterTab, ParsedWorkbook, ValueColumnMapping } from './types';

interface FileState {
  workbook: ParsedWorkbook | null;
  selectedSheet: string;
  headerRow: number;
  error: string | null;
}

const INITIAL_FILE_STATE: FileState = {
  workbook: null,
  selectedSheet: '',
  headerRow: 1,
  error: null,
};

let mappingCounter = 1;
function nextMappingId(): string {
  return `map_${mappingCounter++}`;
}

export default function App() {
  const { t } = useI18n();
  const [fileA, setFileA] = useState<FileState>(INITIAL_FILE_STATE);
  const [fileB, setFileB] = useState<FileState>(INITIAL_FILE_STATE);

  const [keyColA, setKeyColA] = useState('');
  const [keyColB, setKeyColB] = useState('');
  const [valueMappings, setValueMappings] = useState<ValueColumnMapping[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>('all_diffs');

  const handleFileUpload = async (side: 'A' | 'B', file: File) => {
    const setter = side === 'A' ? setFileA : setFileB;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = parseWorkbookBuffer(buffer, file.name);
      if (workbook.sheetNames.length === 0) {
        setter({
          ...INITIAL_FILE_STATE,
          error: t.emptyWorkbookError,
        });
        return;
      }
      const firstSheet = workbook.sheetNames[0];
      const autoRow = workbook.sheets[firstSheet]?.autoHeaderRow ?? 1;
      setter({
        workbook,
        selectedSheet: firstSheet,
        headerRow: autoRow,
        error: null,
      });
    } catch (err) {
      setter({
        ...INITIAL_FILE_STATE,
        error:
          err instanceof Error
            ? `${t.parseErrorPrefix}: ${err.message}`
            : t.parseErrorPrefix,
      });
    }
  };

  const handleSheetChange = (side: 'A' | 'B', sheetName: string) => {
    const setter = side === 'A' ? setFileA : setFileB;
    setter((prev) => {
      if (!prev.workbook) return prev;
      const autoRow = prev.workbook.sheets[sheetName]?.autoHeaderRow ?? 1;
      return {
        ...prev,
        selectedSheet: sheetName,
        headerRow: autoRow,
      };
    });
  };

  const handleHeaderRowChange = (side: 'A' | 'B', row: number) => {
    const setter = side === 'A' ? setFileA : setFileB;
    setter((prev) => ({ ...prev, headerRow: row }));
  };

  const extractedA = useMemo(() => {
    if (!fileA.workbook || !fileA.selectedSheet) return { headers: [], records: [] };
    const sheet = fileA.workbook.sheets[fileA.selectedSheet];
    if (!sheet) return { headers: [], records: [] };
    return extractSheetData(sheet.rows, fileA.headerRow);
  }, [fileA.workbook, fileA.selectedSheet, fileA.headerRow]);

  const extractedB = useMemo(() => {
    if (!fileB.workbook || !fileB.selectedSheet) return { headers: [], records: [] };
    const sheet = fileB.workbook.sheets[fileB.selectedSheet];
    if (!sheet) return { headers: [], records: [] };
    return extractSheetData(sheet.rows, fileB.headerRow);
  }, [fileB.workbook, fileB.selectedSheet, fileB.headerRow]);

  // Auto-preselect key and value columns whenever headers change
  useEffect(() => {
    const { headers: headersA, records: recordsA } = extractedA;
    const { headers: headersB, records: recordsB } = extractedB;

    if (headersA.length === 0 || headersB.length === 0) {
      setKeyColA('');
      setKeyColB('');
      setValueMappings([]);
      return;
    }

    const guessedKey = guessDefaultKeyColumn(headersA, headersB);
    const nextKeyA = headersA.includes(keyColA) ? keyColA : guessedKey.keyA;
    const nextKeyB = headersB.includes(keyColB) ? keyColB : guessedKey.keyB;
    setKeyColA(nextKeyA);
    setKeyColB(nextKeyB);

    setValueMappings((prev) => {
      // Preserve valid existing mappings
      const validExisting = prev.filter(
        (m) => headersA.includes(m.colA) && headersB.includes(m.colB),
      );
      if (validExisting.length > 0) return validExisting;

      const guessedVal = guessDefaultValueColumn(headersA, headersB, nextKeyA, nextKeyB);
      if (!guessedVal) return [];

      const detectedType = detectColumnType(
        recordsA,
        guessedVal.colA,
        recordsB,
        guessedVal.colB,
      );
      return [
        {
          id: nextMappingId(),
          colA: guessedVal.colA,
          colB: guessedVal.colB,
          type: detectedType,
        },
      ];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extractedA.headers.join('\0'), extractedB.headers.join('\0')]);

  const handleUpdateMapping = (
    id: string,
    patch: Partial<Omit<ValueColumnMapping, 'id'>>,
  ) => {
    setValueMappings((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, ...patch };
        // Auto-detect numeric vs text when column selection changes (unless user explicitly toggled type)
        if ((patch.colA !== undefined || patch.colB !== undefined) && patch.type === undefined) {
          if (updated.colA && updated.colB) {
            updated.type = detectColumnType(
              extractedA.records,
              updated.colA,
              extractedB.records,
              updated.colB,
            );
          }
        }
        return updated;
      }),
    );
  };

  const handleAddMapping = () => {
    const usedA = new Set([keyColA, ...valueMappings.map((m) => m.colA)]);
    const usedB = new Set([keyColB, ...valueMappings.map((m) => m.colB)]);

    const nextA = extractedA.headers.find((h) => !usedA.has(h)) ?? extractedA.headers[0] ?? '';
    const nextB =
      (nextA && extractedB.headers.includes(nextA) ? nextA : null) ??
      extractedB.headers.find((h) => !usedB.has(h)) ??
      extractedB.headers[0] ??
      '';

    const type = detectColumnType(extractedA.records, nextA, extractedB.records, nextB);
    setValueMappings((prev) => [...prev, { id: nextMappingId(), colA: nextA, colB: nextB, type }]);
  };

  const handleRemoveMapping = (id: string) => {
    setValueMappings((prev) => (prev.length <= 1 ? prev : prev.filter((m) => m.id !== id)));
  };

  const bothReady =
    extractedA.headers.length > 0 &&
    extractedB.headers.length > 0 &&
    Boolean(keyColA) &&
    Boolean(keyColB) &&
    valueMappings.some((m) => m.colA && m.colB);

  const diffResult = useMemo(() => {
    if (!bothReady) return null;
    return compareSheets({
      recordsA: extractedA.records,
      recordsB: extractedB.records,
      keyColA,
      keyColB,
      valueMappings,
    });
  }, [bothReady, extractedA.records, extractedB.records, keyColA, keyColB, valueMappings]);

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Header />

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* File Upload Side-by-Side */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <FileUploadCard
            side="A"
            title={t.fileATitle}
            subtitle={t.fileASubtitle}
            accentClass="bg-indigo-100 text-indigo-700"
            workbook={fileA.workbook}
            selectedSheet={fileA.selectedSheet}
            headerRow={fileA.headerRow}
            autoHeaderRow={
              fileA.workbook?.sheets[fileA.selectedSheet]?.autoHeaderRow ?? 1
            }
            headers={extractedA.headers}
            recordCount={extractedA.records.length}
            error={fileA.error}
            onFileSelect={(file) => handleFileUpload('A', file)}
            onClear={() => setFileA(INITIAL_FILE_STATE)}
            onSheetChange={(name) => handleSheetChange('A', name)}
            onHeaderRowChange={(row) => handleHeaderRowChange('A', row)}
          />

          <FileUploadCard
            side="B"
            title={t.fileBTitle}
            subtitle={t.fileBSubtitle}
            accentClass="bg-emerald-100 text-emerald-700"
            workbook={fileB.workbook}
            selectedSheet={fileB.selectedSheet}
            headerRow={fileB.headerRow}
            autoHeaderRow={
              fileB.workbook?.sheets[fileB.selectedSheet]?.autoHeaderRow ?? 1
            }
            headers={extractedB.headers}
            recordCount={extractedB.records.length}
            error={fileB.error}
            onFileSelect={(file) => handleFileUpload('B', file)}
            onClear={() => setFileB(INITIAL_FILE_STATE)}
            onSheetChange={(name) => handleSheetChange('B', name)}
            onHeaderRowChange={(row) => handleHeaderRowChange('B', row)}
          />
        </div>

        {/* Column Mapper */}
        {extractedA.headers.length > 0 && extractedB.headers.length > 0 && (
          <ColumnMapper
            headersA={extractedA.headers}
            headersB={extractedB.headers}
            keyColA={keyColA}
            keyColB={keyColB}
            valueMappings={valueMappings}
            onKeyColAChange={setKeyColA}
            onKeyColBChange={setKeyColB}
            onUpdateMapping={handleUpdateMapping}
            onAddMapping={handleAddMapping}
            onRemoveMapping={handleRemoveMapping}
          />
        )}

        {/* KPI Summary & Results Table */}
        {diffResult && (
          <div className="space-y-5">
            <KpiSummary
              summary={diffResult.summary}
              duplicatesA={diffResult.duplicatesA}
              duplicatesB={diffResult.duplicatesB}
              activeTab={activeTab}
              onSelectTab={setActiveTab}
            />
            <ResultsTable
              result={diffResult}
              mappings={valueMappings}
              keyColA={keyColA}
              keyColB={keyColB}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          </div>
        )}
      </main>
    </div>
  );
}
