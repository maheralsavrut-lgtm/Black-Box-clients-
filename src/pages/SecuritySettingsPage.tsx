import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2, LogOut, ShieldCheck, Trash2, X } from 'lucide-react';
import { ApiError, useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { formatAppErrorMessage } from '../services/errorFormat';

export const SecuritySettingsPage: React.FC = () => {
  const {
    user,
    identities,
    openLogoutModal,
    deleteAccount,
    reauthenticateForSensitiveAction,
  } = useAuth();
  const { t, locale } = useI18n();
  const navigate = useNavigate();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!user) return null;

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmWord.trim() !== 'DELETE') return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount('DELETE');
      setDeleteOpen(false);
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REAUTH_REQUIRED') {
        try {
          const ok = await reauthenticateForSensitiveAction();
          if (ok) {
            await deleteAccount('DELETE');
            setDeleteOpen(false);
            navigate('/', { replace: true });
            return;
          }
          setDeleteError(t.errors.reauthRequired);
        } catch (reErr: unknown) {
          setDeleteError(formatAppErrorMessage(reErr, t, locale));
        }
      } else {
        setDeleteError(formatAppErrorMessage(err, t, locale));
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bb-surface-card p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[var(--bb-text-primary)]">
            {t.settings.security.title}
          </h2>
          <p className="text-xs text-[var(--bb-text-secondary)]">
            {t.settings.security.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1">
            <div className="text-xs text-[var(--bb-text-secondary)]">
              {t.settings.security.originalProviderLabel}
            </div>
            <div className="text-sm font-mono-tabular font-semibold text-[var(--bb-text-primary)] capitalize" dir="ltr">
              {user.originalSignupProvider}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1">
            <div className="text-xs text-[var(--bb-text-secondary)]">
              {t.settings.security.connectedProvidersLabel}
            </div>
            <div className="text-sm font-mono-tabular font-semibold text-[var(--bb-text-primary)]">
              {identities.length}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1">
            <div className="text-xs text-[var(--bb-text-secondary)]">
              {t.settings.security.emailStatusLabel}
            </div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-500">
              <ShieldCheck className="w-4 h-4" />
              <span>{t.settings.security.emailVerifiedBadge}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-[var(--bb-border-subtle)]">
          <div>
            <h3 className="text-sm font-semibold text-[var(--bb-text-primary)]">
              {t.settings.security.identitiesTitle}
            </h3>
            <p className="text-xs text-[var(--bb-text-secondary)]">
              {t.settings.security.identitiesSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {identities.map((ident) => (
              <div
                key={ident.id}
                className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold capitalize text-[var(--bb-text-primary)]" dir="ltr">
                    {ident.provider}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-xs font-mono-tabular text-[var(--bb-text-secondary)] truncate" dir="ltr">
                  {ident.verifiedEmail}
                </div>
                <div className="text-[11px] text-[var(--bb-text-muted)]">
                  {t.settings.security.linkedOn}: <span dir="ltr">{formatDate(ident.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bb-surface-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[var(--bb-text-primary)]">
            {t.settings.security.sessionsShortcutTitle}
          </h3>
          <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
            {t.settings.security.sessionsShortcutDesc}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/settings/sessions"
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-xs font-semibold text-[var(--bb-text-primary)] transition"
          >
            {t.settings.security.manageSessions}
          </Link>
          <button
            type="button"
            onClick={openLogoutModal}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-red-500/35 bg-red-500/10 text-xs font-semibold text-red-400"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.settings.security.signOutAllTrigger}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-red-500/35 bg-red-500/5 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-red-400">{t.settings.security.dangerTitle}</h3>
            <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
              {t.settings.security.dangerSubtitle}
            </p>
          </div>
        </div>
        <div>
          <button
            type="button"
            onClick={() => {
              setConfirmWord('');
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.settings.security.deleteAccountButton}</span>
          </button>
        </div>
      </div>

      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bb-delete-account-title"
        >
          <form
            onSubmit={handleDelete}
            className="w-full max-w-md rounded-2xl bb-surface-card p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="bb-delete-account-title" className="text-lg font-bold text-red-400">
                {t.settings.security.deleteModalTitle}
              </h3>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
              {t.settings.security.deleteModalWarning}
            </p>

            <div className="space-y-2">
              <label
                htmlFor="bb-delete-confirm"
                className="block text-xs font-semibold text-[var(--bb-text-primary)]"
              >
                {t.settings.security.deleteModalInstruction}
              </label>
              <input
                id="bb-delete-confirm"
                type="text"
                dir="ltr"
                value={confirmWord}
                onChange={(e) => setConfirmWord(e.target.value)}
                placeholder={t.settings.security.deleteInputPlaceholder}
                className="w-full h-11 px-3.5 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] font-mono-tabular text-sm text-[var(--bb-text-primary)] focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {deleteError && (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
                className="h-10 px-4 rounded-xl bb-silver-hairline text-xs font-semibold text-[var(--bb-text-secondary)]"
              >
                {t.username.cancelButton}
              </button>
              <button
                type="submit"
                disabled={confirmWord.trim() !== 'DELETE' || deleting}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {deleting ? t.settings.security.deleting : t.settings.security.deleteConfirmButton}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
