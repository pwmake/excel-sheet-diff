import { FileSpreadsheet, Languages, LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { type Locale, useI18n } from '../i18n';

export function Header() {
  const { locale, setLocale, t } = useI18n();
  const [loggingOut, setLoggingOut] = useState(false);
  const [authEnabled, setAuthEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authEnabled?: boolean } | null) => {
        if (active && data && typeof data.authEnabled === 'boolean') {
          setAuthEnabled(data.authEnabled);
        }
      })
      .catch(() => {
        // Running without auth backend (e.g. `vite dev`)
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/logout', { method: 'POST' });
    } finally {
      window.location.href = '/';
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
              {t.appTitle}
            </h1>
            <p className="text-xs text-slate-500">{t.appSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t.clientSideBadge}
          </span>

          {/* Language Switcher */}
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
            role="group"
            aria-label="Language"
          >
            <Languages className="mx-1.5 hidden h-3.5 w-3.5 text-slate-400 sm:block" />
            {(
              [
                { code: 'en', label: 'EN' },
                { code: 'zh', label: '中文' },
              ] as Array<{ code: Locale; label: string }>
            ).map((opt) => {
              const active = locale === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLocale(opt.code)}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {authEnabled && (
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>{loggingOut ? t.signingOut : t.logout}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
