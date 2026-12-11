import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LOCALE,
  LOCALE_MAP,
  detectBrowserLocale,
  getLocaleMeta,
  isSupportedLocale,
} from '../i18n';
import type { SupportedLocale, TextDirection, TranslationDictionary } from '../i18n/types';

export type ThemeMode = 'dark' | 'light';

const LOCALE_STORAGE_KEY = 'bb_accounts_locale';
const THEME_STORAGE_KEY = 'bb_accounts_theme';

interface I18nContextValue {
  locale: SupportedLocale;
  dir: TextDirection;
  t: TranslationDictionary;
  theme: ThemeMode;
  setLocale: (next: SupportedLocale) => void;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

function getInitialLocale(): SupportedLocale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved && isSupportedLocale(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return detectBrowserLocale() || DEFAULT_LOCALE;
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<SupportedLocale>(getInitialLocale);
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);

  const meta = useMemo(() => getLocaleMeta(locale), [locale]);
  const t = useMemo(() => LOCALE_MAP[locale] || LOCALE_MAP[DEFAULT_LOCALE], [locale]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = meta.dir;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore storage errors
    }
  }, [locale, meta.dir]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setLocale = (next: SupportedLocale) => {
    if (isSupportedLocale(next)) {
      setLocaleState(next);
    }
  };

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <I18nContext.Provider
      value={{
        locale,
        dir: meta.dir,
        t,
        theme,
        setLocale,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
