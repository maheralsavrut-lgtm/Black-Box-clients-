import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { isValidDisplayName } from '../services/validation';
import { formatAppErrorMessage } from '../services/errorFormat';

export const ProfileSettingsPage: React.FC = () => {
  const { user, updateProfile } = useAuth();
  const { t, locale } = useI18n();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.displayName) setDisplayName(user.displayName);
  }, [user?.displayName]);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(false);
    setError(null);
    if (!isValidDisplayName(displayName)) {
      setError(t.errors.invalidDisplayName);
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        preferredLanguage: user.preferredLanguage,
      });
      setSuccess(true);
    } catch (err: unknown) {
      setError(formatAppErrorMessage(err, t, locale));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-2xl bb-surface-card p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[var(--bb-text-primary)]">
            {t.settings.profile.title}
          </h2>
          <p className="text-xs text-[var(--bb-text-secondary)]">
            {t.settings.profile.subtitle}
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="bb-display-name"
            className="block text-sm font-medium text-[var(--bb-text-primary)]"
          >
            {t.settings.profile.displayNameLabel}
          </label>
          <input
            id="bb-display-name"
            type="text"
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t.settings.profile.displayNamePlaceholder}
            className="w-full h-11 px-3.5 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-sm text-[var(--bb-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="bb-primary-email"
            className="block text-sm font-medium text-[var(--bb-text-primary)]"
          >
            {t.settings.profile.emailLabel}
          </label>
          <input
            id="bb-primary-email"
            type="email"
            readOnly
            dir="ltr"
            value={user.primaryEmail}
            className="w-full h-11 px-3.5 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)]/60 text-sm font-mono-tabular text-[var(--bb-text-secondary)] cursor-not-allowed"
          />
          <p className="text-xs text-[var(--bb-text-muted)]">{t.settings.profile.emailHelp}</p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.settings.profile.saveSuccess}</span>
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold transition disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? t.settings.profile.saving : t.settings.profile.saveButton}</span>
          </button>
        </div>
      </form>

      <div className="rounded-2xl bb-surface-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[var(--bb-text-primary)]">
            {t.settings.profile.usernameShortcutTitle}
          </h3>
          <p className="text-xs text-[var(--bb-text-secondary)]">
            {t.settings.profile.usernameShortcutDesc}
          </p>
          <div className="pt-1 font-mono-tabular text-sm text-[#3B82F6]" dir="ltr">
            @{user.username}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/settings/username"
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-semibold transition"
          >
            {t.settings.profile.manageUsername}
          </Link>
          <Link
            to={`/${encodeURIComponent(user.username)}`}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-xs font-semibold text-[var(--bb-text-primary)] transition"
          >
            <span>{t.settings.profile.viewPublicProfile}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
};
