import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { downloadCsv, generateDiffCsv } from '../lib/csvExport';
import { formatNumericValue, formatSignedDiff } from '../lib/diffEngine';
import type {
  CellComparison,
  DiffCategory,
  DiffResult,
  FilterTab,
  ValueColumnMapping,
} from '../types';

interface ResultsTableProps {
  result: DiffResult;
  mappings: ValueColumnMapping[];
  keyColA: string;
  keyColB: string;
  activeTab: FilterTab;
  onTabChange: (tab: FilterTab) => void;
}

function renderValueCell(
  val: CellComparison,
  side: 'A' | 'B',
  category: DiffCategory,
  emptyLabel: string,
) {
  const isMissingRow =
    (side === 'A' && category === 'only_in_b') ||
    (side === 'B' && category === 'only_in_a');

  if (isMissingRow) {
    return <span className="text-slate-300">—</span>;
  }

  const raw = side === 'A' ? val.rawA : val.rawB;
  const num = side === 'A' ? val.numA : val.numB;

  if (raw === null) {
    return <span className="italic text-rose-500">{emptyLabel}</span>;
  }

  if (val.type === 'numeric' && num !== null) {
    return <span className="tabular-nums">{formatNumericValue(num)}</span>;
  }

  return <span>{raw}</span>;
}

export function ResultsTable({
  result,
  mappings,
  keyColA,
  keyColB,
  activeTab,
  onTabChange,
}: ResultsTableProps) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');

  const categoryBadge: Record<DiffCategory, { label: string; className: string }> = {
    drift: {
      label: t.statusDrift,
      className: 'border-amber-300 bg-amber-100 text-amber-800',
    },
    only_in_a: {
      label: t.statusOnlyA,
      className: 'border-rose-200 bg-rose-100 text-rose-800',
    },
    only_in_b: {
      label: t.statusOnlyB,
      className: 'border-blue-200 bg-blue-100 text-blue-800',
    },
    matched: {
      label: t.statusMatched,
      className: 'border-emerald-200 bg-emerald-100 text-emerald-800',
    },
  };

  const activeMappings = useMemo(
    () => mappings.filter((m) => m.colA && m.colB),
    [mappings],
  );

  const totalDiffs = result.summary.drifts + result.summary.onlyInA + result.summary.onlyInB;

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all_diffs', label: t.tabAllDiffs, count: totalDiffs },
    { id: 'drift', label: t.tabDrifts, count: result.summary.drifts },
    { id: 'only_in_a', label: t.tabOnlyA, count: result.summary.onlyInA },
    { id: 'only_in_b', label: t.tabOnlyB, count: result.summary.onlyInB },
    { id: 'all_rows', label: t.tabAllRows, count: result.rows.length },
  ];

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return result.rows.filter((row) => {
      if (activeTab === 'all_diffs' && row.category === 'matched') return false;
      if (activeTab === 'drift' && row.category !== 'drift') return false;
      if (activeTab === 'only_in_a' && row.category !== 'only_in_a') return false;
      if (activeTab === 'only_in_b' && row.category !== 'only_in_b') return false;
      if (q && !row.key.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [result.rows, activeTab, searchQuery]);

  const handleExportCsv = () => {
    const csv = generateDiffCsv(filteredRows, activeMappings, keyColA, keyColB);
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadCsv(csv, `excel-diff-${activeTab}-${dateStr}.csv`);
  };

  const keyHeaderLabel = keyColA === keyColB ? keyColA : `${keyColA} ↔ ${keyColB}`;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                    active ? 'bg-indigo-500 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder(keyColA)}
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {t.exportCsv(filteredRows.length)}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="max-h-[600px] overflow-auto">
        {filteredRows.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            {searchQuery.trim()
              ? t.noSearchMatches(searchQuery.trim())
              : activeTab === 'all_diffs'
                ? t.noDifferencesFound
                : t.noRowsInCategory}
          </div>
        ) : (
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 shadow-[inset_0_-1px_0_#e2e8f0]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">{t.tableStatus}</th>
                <th className="whitespace-nowrap px-4 py-3">{keyHeaderLabel}</th>
                {activeMappings.map((m) => {
                  const label = m.colA === m.colB ? m.colA : `${m.colA} ↔ ${m.colB}`;
                  return (
                    <FragmentHeaders
                      key={m.id}
                      label={label}
                      isNumeric={m.type === 'numeric'}
                      diffHeader={t.tableDiffHeader}
                    />
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const badge = categoryBadge[row.category];
                const rowTint =
                  row.category === 'drift'
                    ? 'bg-amber-50/35 hover:bg-amber-50/70'
                    : row.category === 'only_in_a'
                      ? 'bg-rose-50/30 hover:bg-rose-50/60'
                      : row.category === 'only_in_b'
                        ? 'bg-blue-50/30 hover:bg-blue-50/60'
                        : 'hover:bg-slate-50';

                return (
                  <tr key={row.key} className={`transition-colors ${rowTint}`}>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-900">
                      {row.key}
                    </td>
                    {row.values.map((val) => {
                      const diffHighlight = val.isDifferent ? 'bg-amber-100/70 font-medium' : '';
                      return (
                        <FragmentCells
                          key={val.mappingId}
                          val={val}
                          category={row.category}
                          diffHighlight={diffHighlight}
                          emptyLabel={t.emptyValue}
                          diffBadge={t.diffBadge}
                        />
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function FragmentHeaders({
  label,
  isNumeric,
  diffHeader,
}: {
  label: string;
  isNumeric: boolean;
  diffHeader: string;
}) {
  return (
    <>
      <th className="whitespace-nowrap border-l border-slate-200 px-4 py-3 text-right">
        {label} (A)
      </th>
      <th className="whitespace-nowrap px-4 py-3 text-right">{label} (B)</th>
      {isNumeric && <th className="whitespace-nowrap px-4 py-3 text-right">{diffHeader}</th>}
    </>
  );
}

function FragmentCells({
  val,
  category,
  diffHighlight,
  emptyLabel,
  diffBadge,
}: {
  val: CellComparison;
  category: DiffCategory;
  diffHighlight: string;
  emptyLabel: string;
  diffBadge: string;
}) {
  const align = val.type === 'numeric' ? 'text-right' : 'text-left';

  let diffDisplay: React.ReactNode = <span className="text-slate-300">—</span>;
  if (val.type === 'numeric') {
    if (val.diff !== null) {
      const color =
        val.diff > 0
          ? 'text-emerald-700 font-semibold'
          : val.diff < 0
            ? 'text-rose-700 font-semibold'
            : 'text-slate-400';
      diffDisplay = <span className={`tabular-nums ${color}`}>{formatSignedDiff(val.diff)}</span>;
    } else if (val.isDifferent) {
      diffDisplay = (
        <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-xs font-semibold text-amber-900">
          {diffBadge}
        </span>
      );
    }
  }

  return (
    <>
      <td
        className={`whitespace-nowrap border-l border-slate-100 px-4 py-2.5 text-slate-700 ${align} ${diffHighlight}`}
      >
        {renderValueCell(val, 'A', category, emptyLabel)}
      </td>
      <td className={`whitespace-nowrap px-4 py-2.5 text-slate-700 ${align} ${diffHighlight}`}>
        {renderValueCell(val, 'B', category, emptyLabel)}
      </td>
      {val.type === 'numeric' && (
        <td className={`whitespace-nowrap px-4 py-2.5 text-right ${diffHighlight}`}>
          {diffDisplay}
        </td>
      )}
    </>
  );
}
