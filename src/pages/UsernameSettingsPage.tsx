import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Info, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { UsernamePicker } from '../components/UsernamePicker';
import { buildPublicProfileUrl, generateUsernameSuggestions, normalizeUsername } from '../services/validation';
import { formatAppErrorMessage } from '../services/errorFormat';

export const UsernameSettingsPage: React.FC = () => {
  const { user, changeUsername } = useAuth();
  const { t, locale } = useI18n();
  const [candidate, setCandidate] = useState('');
  const [isCandidateValid, setIsCandidateValid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const suggestions = useMemo(
    () => generateUsernameSuggestions(user?.displayName, user?.primaryEmail),
    [user?.displayName, user?.primaryEmail]
  );

  if (!user) return null;

  const publicUrl = buildPublicProfileUrl(user.username);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmUpdate = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await changeUsername(normalizeUsername(candidate));
      setCandidate('');
      setIsCandidateValid(false);
      setConfirmOpen(false);
      setSuccess(true);
    } catch (err: unknown) {
      setConfirmOpen(false);
      setError(formatAppErrorMessage(err, t, locale));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bb-surface-card p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[var(--bb-text-primary)]">{t.username.title}</h2>
          <p className="text-xs text-[var(--bb-text-secondary)]">{t.username.subtitle}</p>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs text-[var(--bb-text-secondary)]">{t.username.activeLabel}</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--bb-text-primary)]" dir="ltr">
              @{user.username}
            </div>
            <div className="font-mono-tabular text-xs text-[var(--bb-text-muted)] truncate" dir="ltr">
              {publicUrl}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bb-silver-hairline bg-[var(--bb-bg-surface)] hover:border-[var(--bb-border-strong)] text-xs font-semibold text-[var(--bb-text-primary)] shrink-0 transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? t.username.copied : t.username.copyPublicUrl}</span>
          </button>
        </div>

        <UsernamePicker
          value={candidate}
          onChange={setCandidate}
          currentUid={user.id}
          currentUsername={user.username}
          suggestions={suggestions}
          label={t.username.inputLabel}
          placeholder={t.username.inputPlaceholder}
          disabled={saving}
          onValidityChange={setIsCandidateValid}
        />

        <div className="rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/10 p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-[var(--bb-text-primary)]">
              {t.username.reservationPolicyTitle}
            </div>
            <p className="text-[var(--bb-text-secondary)] leading-relaxed">
              {t.username.reservationPolicyBody}
            </p>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.username.updateSuccess}</span>
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={!isCandidateValid || saving}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center justify-center h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t.username.updateButton}
          </button>
        </div>
      </div>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bb-username-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bb-surface-card p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <h3 id="bb-username-modal-title" className="text-lg font-bold text-[var(--bb-text-primary)]">
                {t.username.confirmModalTitle}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOpen(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[var(--bb-text-secondary)] leading-relaxed">
              {t.username.confirmModalBody.replace('{username}', normalizeUsername(candidate))}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOpen(false)}
                className="h-10 px-4 rounded-xl bb-silver-hairline text-xs font-semibold text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)]"
              >
                {t.username.cancelButton}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmUpdate}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-semibold disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t.username.confirmButton}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
