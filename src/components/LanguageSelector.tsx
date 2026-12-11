import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { SUPPORTED_LOCALES } from '../i18n';
import { useI18n } from '../context/I18nContext';
import { useAuth } from '../context/AuthContext';
import { FlagIcon } from './FlagIcon';

export const LanguageSelector: React.FC = () => {
  const { locale, t, dir } = useI18n();
  const { syncLanguagePreference } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.nav.language}
        className="h-10 px-2.5 inline-flex items-center gap-1.5 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:border-[var(--bb-border-strong)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <FlagIcon locale={locale} className="w-5 h-5" />
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.nav.language}
          className={`absolute top-12 ${
            dir === 'rtl' ? 'left-0' : 'right-0'
          } z-50 w-56 rounded-2xl bb-surface-card shadow-2xl p-1.5 backdrop-blur-xl`}
        >
          {SUPPORTED_LOCALES.map((item) => {
            const active = item.code === locale;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setOpen(false);
                  void syncLanguagePreference(item.code);
                }}
                className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-between text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--bb-silver-highlight)] text-[var(--bb-text-primary)]'
                    : 'text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)] hover:text-[var(--bb-text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FlagIcon locale={item.code} className="w-4 h-4" />
                  <span>{item.nativeLabel}</span>
                </span>
                {active && <Check className="w-4 h-4 text-[#3B82F6]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
