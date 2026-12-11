import type { LocaleMeta, SupportedLocale, TranslationDictionary } from './types';
import { arEG } from './locales/ar-EG';
import { enUS } from './locales/en-US';
import { frFR } from './locales/fr-FR';
import { itIT } from './locales/it-IT';
import { ruRU } from './locales/ru-RU';
import { zhCN } from './locales/zh-CN';
import { deDE } from './locales/de-DE';

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { code: 'ar-EG', label: 'Arabic (Egypt)', nativeLabel: 'العربية (مصر)', dir: 'rtl' },
  { code: 'en-US', label: 'English (US)', nativeLabel: 'English (US)', dir: 'ltr' },
  { code: 'fr-FR', label: 'French', nativeLabel: 'Français', dir: 'ltr' },
  { code: 'it-IT', label: 'Italian', nativeLabel: 'Italiano', dir: 'ltr' },
  { code: 'ru-RU', label: 'Russian', nativeLabel: 'Русский', dir: 'ltr' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '简体中文', dir: 'ltr' },
  { code: 'de-DE', label: 'German', nativeLabel: 'Deutsch', dir: 'ltr' },
];

export const LOCALE_MAP: Record<SupportedLocale, TranslationDictionary> = {
  'ar-EG': arEG,
  'en-US': enUS,
  'fr-FR': frFR,
  'it-IT': itIT,
  'ru-RU': ruRU,
  'zh-CN': zhCN,
  'de-DE': deDE,
};

export const DEFAULT_LOCALE: SupportedLocale = 'en-US';

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && value in LOCALE_MAP;
}

export function getLocaleMeta(locale: SupportedLocale): LocaleMeta {
  return SUPPORTED_LOCALES.find((l) => l.code === locale) || SUPPORTED_LOCALES[1];
}

export function detectBrowserLocale(): SupportedLocale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
  const candidates = [navigator.language, ...(navigator.languages || [])].filter(Boolean);
  for (const raw of candidates) {
    const lower = raw.toLowerCase();
    if (lower.startsWith('ar')) return 'ar-EG';
    if (lower.startsWith('fr')) return 'fr-FR';
    if (lower.startsWith('it')) return 'it-IT';
    if (lower.startsWith('ru')) return 'ru-RU';
    if (lower.startsWith('zh')) return 'zh-CN';
    if (lower.startsWith('de')) return 'de-DE';
    if (lower.startsWith('en')) return 'en-US';
  }
  return DEFAULT_LOCALE;
}
