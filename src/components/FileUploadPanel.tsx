import { FileSpreadsheet, RotateCcw, Upload, X } from 'lucide-react';
import { type ChangeEvent, type DragEvent, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import type { ParsedWorkbook } from '../types';

interface FileUploadCardProps {
  side: 'A' | 'B';
  title: string;
  subtitle: string;
  accentClass: string;
  workbook: ParsedWorkbook | null;
  selectedSheet: string;
  headerRow: number;
  autoHeaderRow: number;
  headers: string[];
  recordCount: number;
  error: string | null;
  onFileSelect: (file: File) => void;
  onClear: () => void;
  onSheetChange: (sheetName: string) => void;
  onHeaderRowChange: (row: number) => void;
}

export function FileUploadCard({
  side,
  title,
  subtitle,
  accentClass,
  workbook,
  selectedSheet,
  headerRow,
  autoHeaderRow,
  headers,
  recordCount,
  error,
  onFileSelect,
  onClear,
  onSheetChange,
  onHeaderRowChange,
}: FileUploadCardProps) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelect(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelect(file);
    }
  };

  const maxRows = workbook && selectedSheet ? workbook.sheets[selectedSheet]?.rows.length ?? 1 : 1;

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold ${accentClass}`}
          >
            {side}
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
        {workbook && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            title={t.removeFileTitle}
          >
            <X className="h-3.5 w-3.5" />
            {t.clear}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".xls,.xlsx"
        onChange={handleInputChange}
        className="hidden"
        data-testid={`file-input-${side}`}
      />

      {!workbook ? (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex flex-1 flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition cursor-pointer ${
            dragging
              ? 'border-indigo-500 bg-indigo-50/70'
              : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
          }`}
        >
          <Upload className="mb-2.5 h-7 w-7 text-slate-400" />
          <p className="text-sm font-medium text-slate-700">
            {t.dropPromptPrefix}{' '}
            <span className="text-indigo-600 underline">{t.dropPromptBrowse}</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">{t.supportedFormats}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="truncate text-sm font-medium text-slate-800" title={workbook.fileName}>
                {workbook.fileName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="shrink-0 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              {t.replace}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor={`sheet-select-${side}`}
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                {t.sheetLabel}
              </label>
              <select
                id={`sheet-select-${side}`}
                value={selectedSheet}
                onChange={(e) => onSheetChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                {workbook.sheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor={`header-row-${side}`}
                  className="text-xs font-medium text-slate-600"
                >
                  {t.headerRowLabel}
                </label>
                {headerRow !== autoHeaderRow && (
                  <button
                    type="button"
                    onClick={() => onHeaderRowChange(autoHeaderRow)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    title={t.resetAutoTitle(autoHeaderRow)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t.autoShort(autoHeaderRow)}
                  </button>
                )}
              </div>
              <input
                id={`header-row-${side}`}
                type="number"
                min={1}
                max={Math.max(1, maxRows)}
                value={headerRow}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val) && val >= 1) {
                    onHeaderRowChange(val);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">
                {t.detectedColumns(headers.length)}
              </span>
              <span className="text-slate-500">
                {headerRow === autoHeaderRow
                  ? t.autoRowLabel(headerRow)
                  : t.manualRowLabel(headerRow)}{' '}
                · <strong className="font-semibold text-slate-700">{recordCount}</strong>{' '}
                {t.rowsLabel}
              </span>
            </div>
            {headers.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {headers.map((col) => (
                  <span
                    key={col}
                    className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700"
                  >
                    {col}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs italic text-amber-600">{t.noHeadersFound(headerRow)}</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
