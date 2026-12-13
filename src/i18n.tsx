import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

export type Locale = 'en' | 'zh';

const STORAGE_KEY = 'excel-sheet-diff-locale';

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore storage access errors
  }
  const navLang = (navigator.language || '').toLowerCase();
  return navLang.startsWith('zh') ? 'zh' : 'en';
}

export const translations = {
  en: {
    appTitle: 'Excel Sheet Diff',
    appSubtitle: 'Compare attributes across Excel sheets',
    clientSideBadge: '100% Client-Side',
    logout: 'Logout',
    signingOut: 'Signing out...',

    fileATitle: 'File A (Baseline)',
    fileASubtitle: 'Reference price sheet or original workbook',
    fileBTitle: 'File B (Target)',
    fileBSubtitle: 'Updated price sheet or comparison workbook',
    clear: 'Clear',
    removeFileTitle: 'Remove file',
    replace: 'Replace',
    dropPromptPrefix: 'Drop Excel file here or',
    dropPromptBrowse: 'browse',
    supportedFormats: 'Supports .xls and .xlsx',
    sheetLabel: 'Sheet',
    headerRowLabel: 'Header Row',
    autoShort: (row: number) => `Auto (${row})`,
    resetAutoTitle: (row: number) => `Reset to auto-detected Row ${row}`,
    detectedColumns: (count: number) => `Detected Columns (${count})`,
    autoRowLabel: (row: number) => `Auto Row ${row}`,
    manualRowLabel: (row: number) => `Manual Row ${row}`,
    rowsLabel: 'rows',
    noHeadersFound: (row: number) =>
      `No column headers found on Row ${row}. Try adjusting the header row number.`,
    emptyWorkbookError: 'The uploaded workbook contains no sheets.',
    parseErrorPrefix: 'Failed to parse Excel file',

    columnMappingTitle: 'Column Mapping',
    columnMappingSubtitle:
      'Choose the matching key column and one or more value columns to compare.',
    keyColumnHeading: 'Key Column (Exact Match)',
    keyTrimNote: 'Leading/trailing whitespace trimmed',
    fileAKey: 'File A Key',
    fileBKey: 'File B Key',
    selectColumnPlaceholder: '-- Select column --',
    valueColumnsHeading: (count: number) => `Value Columns to Compare (${count})`,
    addComparisonColumn: 'Add comparison column',
    fileAColPlaceholder: '-- File A column --',
    fileBColPlaceholder: '-- File B column --',
    numeric: 'Numeric',
    text: 'Text',
    cannotRemoveLastCol: 'At least one comparison column is required',
    removeComparisonCol: 'Remove comparison column',

    duplicateWarningTitle:
      'Duplicate key values detected (first occurrence used for comparison)',
    duplicateFileLabel: (side: 'A' | 'B', count: number) => `File ${side} (${count}):`,
    duplicateRowsLabel: (rows: string) => `rows ${rows}`,

    kpiTotalA: 'Total File A',
    kpiTotalB: 'Total File B',
    kpiMatched: 'Matched',
    kpiDrifts: 'Value Drifts',
    kpiOnlyA: 'Only in File A',
    kpiOnlyB: 'Only in File B',

    tabAllDiffs: 'All Differences',
    tabDrifts: 'Drifts',
    tabOnlyA: 'Only in File A',
    tabOnlyB: 'Only in File B',
    tabAllRows: 'All Rows',

    statusDrift: 'Drift',
    statusOnlyA: 'Only in A',
    statusOnlyB: 'Only in B',
    statusMatched: 'Matched',
    emptyValue: '— (empty)',
    diffBadge: 'Drift',

    searchPlaceholder: (keyName: string) => `Search by ${keyName || 'key'}...`,
    exportCsv: (count: number) => `Export CSV (${count})`,
    tableStatus: 'Status',
    tableDiffHeader: 'Diff (B - A)',
    noSearchMatches: (q: string) => `No rows match "${q}".`,
    noDifferencesFound: 'No differences found — both sheets match completely!',
    noRowsInCategory: 'No rows in this category.',
  },
  zh: {
    appTitle: 'Excel 表格比对',
    appSubtitle: '对比两个 Excel 表格中的商品价格与属性差异',
    clientSideBadge: '100% 本地解析',
    logout: '退出登录',
    signingOut: '正在退出...',

    fileATitle: '文件 A（基准表）',
    fileASubtitle: '作为比对基准的原始价格表或工作簿',
    fileBTitle: '文件 B（目标表）',
    fileBSubtitle: '待核对的新价格表或目标工作簿',
    clear: '清除',
    removeFileTitle: '移除文件',
    replace: '更换文件',
    dropPromptPrefix: '拖拽 Excel 文件到此处，或',
    dropPromptBrowse: '点击选择',
    supportedFormats: '支持 .xls 和 .xlsx 格式',
    sheetLabel: '工作表',
    headerRowLabel: '表头行号',
    autoShort: (row: number) => `自动 (${row})`,
    resetAutoTitle: (row: number) => `恢复自动识别的第 ${row} 行`,
    detectedColumns: (count: number) => `已识别列 (${count})`,
    autoRowLabel: (row: number) => `自动第 ${row} 行`,
    manualRowLabel: (row: number) => `手动第 ${row} 行`,
    rowsLabel: '行数据',
    noHeadersFound: (row: number) => `第 ${row} 行未识别到有效表头，请尝试调整表头行号。`,
    emptyWorkbookError: '上传的工作簿中没有包含任何工作表。',
    parseErrorPrefix: '解析 Excel 文件失败',

    columnMappingTitle: '列映射配置',
    columnMappingSubtitle: '分别选择用于精确匹配的主键列，以及一个或多个需要比对的数值/文本列。',
    keyColumnHeading: '主键列（精确匹配）',
    keyTrimNote: '自动去除首尾空格',
    fileAKey: '文件 A 主键列',
    fileBKey: '文件 B 主键列',
    selectColumnPlaceholder: '-- 请选择列 --',
    valueColumnsHeading: (count: number) => `比对列 (${count})`,
    addComparisonColumn: '添加比对列',
    fileAColPlaceholder: '-- 文件 A 列 --',
    fileBColPlaceholder: '-- 文件 B 列 --',
    numeric: '数值',
    text: '文本',
    cannotRemoveLastCol: '至少需要保留一个比对列',
    removeComparisonCol: '移除此比对列',

    duplicateWarningTitle: '检测到重复主键（比对时默认采用首次出现的记录）',
    duplicateFileLabel: (side: 'A' | 'B', count: number) => `文件 ${side} (${count} 项):`,
    duplicateRowsLabel: (rows: string) => `第 ${rows} 行`,

    kpiTotalA: '文件 A 总项数',
    kpiTotalB: '文件 B 总项数',
    kpiMatched: '完全一致',
    kpiDrifts: '数值/属性差异',
    kpiOnlyA: '仅文件 A 存在',
    kpiOnlyB: '仅文件 B 存在',

    tabAllDiffs: '全部差异',
    tabDrifts: '内容差异',
    tabOnlyA: '仅文件 A',
    tabOnlyB: '仅文件 B',
    tabAllRows: '全部记录',

    statusDrift: '差异',
    statusOnlyA: '仅 A 有',
    statusOnlyB: '仅 B 有',
    statusMatched: '一致',
    emptyValue: '—（空）',
    diffBadge: '差异',

    searchPlaceholder: (keyName: string) => `按 ${keyName || '主键'} 搜索...`,
    exportCsv: (count: number) => `导出 CSV (${count})`,
    tableStatus: '状态',
    tableDiffHeader: '差值 (B - A)',
    noSearchMatches: (q: string) => `未找到包含「${q}」的记录。`,
    noDifferencesFound: '未发现任何差异 — 两份表格完全一致！',
    noRowsInCategory: '当前分类下暂无数据。',
  },
} as const;

export type Messages = (typeof translations)[Locale];

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Messages;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    document.title = translations[locale].appTitle;
  }, [locale]);

  return (
    <I18nContext.Provider value={{ locale, setLocale, t: translations[locale] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return ctx;
}
