import { ArrowLeftRight, Hash, Plus, Trash2, Type } from 'lucide-react';
import { useI18n } from '../i18n';
import type { ColumnType, ValueColumnMapping } from '../types';

interface ColumnMapperProps {
  headersA: string[];
  headersB: string[];
  keyColA: string;
  keyColB: string;
  valueMappings: ValueColumnMapping[];
  onKeyColAChange: (col: string) => void;
  onKeyColBChange: (col: string) => void;
  onUpdateMapping: (id: string, patch: Partial<Omit<ValueColumnMapping, 'id'>>) => void;
  onAddMapping: () => void;
  onRemoveMapping: (id: string) => void;
}

export function ColumnMapper({
  headersA,
  headersB,
  keyColA,
  keyColB,
  valueMappings,
  onKeyColAChange,
  onKeyColBChange,
  onUpdateMapping,
  onAddMapping,
  onRemoveMapping,
}: ColumnMapperProps) {
  const { t } = useI18n();

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-slate-900">{t.columnMappingTitle}</h2>
        <p className="text-xs text-slate-500">{t.columnMappingSubtitle}</p>
      </div>

      {/* Key Column */}
      <div className="mb-5 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            {t.keyColumnHeading}
          </span>
          <span className="text-xs text-indigo-600/80">{t.keyTrimNote}</span>
        </div>
        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <div>
            <label htmlFor="key-col-a" className="mb-1 block text-xs font-medium text-slate-600">
              {t.fileAKey}
            </label>
            <select
              id="key-col-a"
              value={keyColA}
              onChange={(e) => onKeyColAChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            >
              <option value="">{t.selectColumnPlaceholder}</option>
              {headersA.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden justify-center pt-5 text-indigo-400 sm:flex">
            <ArrowLeftRight className="h-4 w-4" />
          </div>

          <div>
            <label htmlFor="key-col-b" className="mb-1 block text-xs font-medium text-slate-600">
              {t.fileBKey}
            </label>
            <select
              id="key-col-b"
              value={keyColB}
              onChange={(e) => onKeyColBChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            >
              <option value="">{t.selectColumnPlaceholder}</option>
              {headersB.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Value Columns */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            {t.valueColumnsHeading(valueMappings.length)}
          </span>
          <button
            type="button"
            onClick={onAddMapping}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.addComparisonColumn}
          </button>
        </div>

        <div className="space-y-2.5">
          {valueMappings.map((mapping, idx) => (
            <div
              key={mapping.id}
              className="grid grid-cols-1 items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-[1fr_auto_1fr_auto_auto]"
            >
              <select
                aria-label={`File A value column ${idx + 1}`}
                value={mapping.colA}
                onChange={(e) => onUpdateMapping(mapping.id, { colA: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="">{t.fileAColPlaceholder}</option>
                {headersA.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>

              <div className="hidden justify-center text-slate-400 md:flex">
                <ArrowLeftRight className="h-4 w-4" />
              </div>

              <select
                aria-label={`File B value column ${idx + 1}`}
                value={mapping.colB}
                onChange={(e) => onUpdateMapping(mapping.id, { colB: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="">{t.fileBColPlaceholder}</option>
                {headersB.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>

              {/* Numeric / Text toggle */}
              <div
                className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
                role="group"
                aria-label="Comparison type"
              >
                {(['numeric', 'text'] as ColumnType[]).map((type) => {
                  const active = mapping.type === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onUpdateMapping(mapping.id, { type })}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {type === 'numeric' ? (
                        <Hash className="h-3 w-3" />
                      ) : (
                        <Type className="h-3 w-3" />
                      )}
                      {type === 'numeric' ? t.numeric : t.text}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onRemoveMapping(mapping.id)}
                disabled={valueMappings.length <= 1}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                title={
                  valueMappings.length <= 1 ? t.cannotRemoveLastCol : t.removeComparisonCol
                }
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
