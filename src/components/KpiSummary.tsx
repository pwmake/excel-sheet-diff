import { AlertTriangle } from 'lucide-react';
import { useI18n } from '../i18n';
import type { DiffSummary, DuplicateKeyInfo, FilterTab } from '../types';

interface KpiSummaryProps {
  summary: DiffSummary;
  duplicatesA: DuplicateKeyInfo[];
  duplicatesB: DuplicateKeyInfo[];
  activeTab: FilterTab;
  onSelectTab: (tab: FilterTab) => void;
}

export function KpiSummary({
  summary,
  duplicatesA,
  duplicatesB,
  activeTab,
  onSelectTab,
}: KpiSummaryProps) {
  const { t } = useI18n();

  const cards: Array<{
    testId: string;
    label: string;
    value: number;
    tab?: FilterTab;
    colorClass: string;
    ringClass: string;
  }> = [
    {
      testId: 'kpi-total-file-a',
      label: t.kpiTotalA,
      value: summary.totalA,
      tab: 'all_rows',
      colorClass: 'text-slate-900',
      ringClass: 'border-slate-200',
    },
    {
      testId: 'kpi-total-file-b',
      label: t.kpiTotalB,
      value: summary.totalB,
      tab: 'all_rows',
      colorClass: 'text-slate-900',
      ringClass: 'border-slate-200',
    },
    {
      testId: 'kpi-matched',
      label: t.kpiMatched,
      value: summary.matched,
      tab: 'all_rows',
      colorClass: 'text-emerald-700',
      ringClass: 'border-emerald-200 bg-emerald-50/40',
    },
    {
      testId: 'kpi-value-drifts',
      label: t.kpiDrifts,
      value: summary.drifts,
      tab: 'drift',
      colorClass: summary.drifts > 0 ? 'text-amber-700' : 'text-slate-600',
      ringClass: summary.drifts > 0 ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200',
    },
    {
      testId: 'kpi-only-in-file-a',
      label: t.kpiOnlyA,
      value: summary.onlyInA,
      tab: 'only_in_a',
      colorClass: summary.onlyInA > 0 ? 'text-rose-700' : 'text-slate-600',
      ringClass: summary.onlyInA > 0 ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200',
    },
    {
      testId: 'kpi-only-in-file-b',
      label: t.kpiOnlyB,
      value: summary.onlyInB,
      tab: 'only_in_b',
      colorClass: summary.onlyInB > 0 ? 'text-blue-700' : 'text-slate-600',
      ringClass: summary.onlyInB > 0 ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200',
    },
  ];

  const hasDuplicates = duplicatesA.length > 0 || duplicatesB.length > 0;

  return (
    <div className="space-y-4">
      {hasDuplicates && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1.5">
              <p className="font-semibold">{t.duplicateWarningTitle}</p>
              {duplicatesA.length > 0 && (
                <p className="text-xs leading-relaxed text-amber-800">
                  <strong>{t.duplicateFileLabel('A', duplicatesA.length)}</strong>{' '}
                  {duplicatesA
                    .map(
                      (d) =>
                        `${d.key} (×${d.count}, ${t.duplicateRowsLabel(d.rows.join(', '))})`,
                    )
                    .join(' · ')}
                </p>
              )}
              {duplicatesB.length > 0 && (
                <p className="text-xs leading-relaxed text-amber-800">
                  <strong>{t.duplicateFileLabel('B', duplicatesB.length)}</strong>{' '}
                  {duplicatesB
                    .map(
                      (d) =>
                        `${d.key} (×${d.count}, ${t.duplicateRowsLabel(d.rows.join(', '))})`,
                    )
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card) => {
          const isSelected = card.tab && card.tab === activeTab && card.tab !== 'all_rows';
          return (
            <button
              key={card.testId}
              type="button"
              onClick={() => card.tab && onSelectTab(card.tab)}
              className={`rounded-xl border bg-white p-4 text-left shadow-xs transition hover:shadow-sm cursor-pointer ${
                card.ringClass
              } ${isSelected ? 'ring-2 ring-indigo-500 ring-offset-1' : ''}`}
            >
              <div className="text-xs font-medium text-slate-500">{card.label}</div>
              <div
                className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${card.colorClass}`}
                data-testid={card.testId}
              >
                {card.value.toLocaleString()}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
