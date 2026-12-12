import React, { useState } from 'react';
import { CheckCircle2, Loader2, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { SUPPORTED_LOCALES } from '../i18n';
import type { SupportedLocale } from '../i18n/types';
import { formatAppErrorMessage } from '../services/errorFormat';

export const PreferencesSettingsPage: React.FC = () => {
  const { user, updateProfile } = useAuth();
  const { locale, setLocale, theme, setTheme, t } = useI18n();
  const [selectedLocale, setSelectedLocale] = useState<SupportedLocale>(locale);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError(null);
    try {
      setLocale(selectedLocale);
      await updateProfile({
        displayName: user.displayName,
        preferredLanguage: selectedLocale,
      });
      setSuccess(true);
    } catch (err: unknown) {
      setError(formatAppErrorMessage(err, t, locale));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="rounded-2xl bb-surface-card p-6 space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-[var(--bb-text-primary)]">
          {t.settings.preferences.title}
        </h2>
        <p className="text-xs text-[var(--bb-text-secondary)]">
          {t.settings.preferences.subtitle}
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="bb-preferred-language"
          className="block text-sm font-medium text-[var(--bb-text-primary)]"
        >
          {t.settings.preferences.languageLabel}
        </label>
        <select
          id="bb-preferred-language"
          value={selectedLocale}
          onChange={(e) => {
            const next = e.target.value as SupportedLocale;
            setSelectedLocale(next);
            setLocale(next);
          }}
          className="w-full max-w-sm h-11 px-3.5 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-sm text-[var(--bb-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
        >
          {SUPPORTED_LOCALES.map((loc) => (
            <option key={loc.code} value={loc.code}>
              {loc.nativeLabel} ({loc.code})
            </option>
          ))}
        </select>
        <p className="text-xs text-[var(--bb-text-muted)]">
          {t.settings.preferences.languageHelp}
        </p>
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-medium text-[var(--bb-text-primary)]">
          {t.settings.preferences.themeLabel}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`h-12 px-4 rounded-xl flex items-center justify-center gap-2.5 text-sm font-semibold transition ${
              theme === 'dark'
                ? 'bg-[#2563EB]/15 border border-[#2563EB] text-[#3B82F6]'
                : 'bb-silver-hairline bg-[var(--bb-bg-elevated)] text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)]'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>{t.settings.preferences.darkOption}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`h-12 px-4 rounded-xl flex items-center justify-center gap-2.5 text-sm font-semibold transition ${
              theme === 'light'
                ? 'bg-[#2563EB]/15 border border-[#2563EB] text-[#3B82F6]'
                : 'bb-silver-hairline bg-[var(--bb-bg-elevated)] text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)]'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>{t.settings.preferences.lightOption}</span>
          </button>
        </div>
        <p className="text-xs text-[var(--bb-text-muted)]">
          {t.settings.preferences.themeHelp}
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center gap-2 text-xs text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.settings.preferences.saveSuccess}</span>
        </div>
      )}

      <div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold transition disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{saving ? t.settings.preferences.saving : t.settings.preferences.saveButton}</span>
        </button>
      </div>
    </form>
  );
};
