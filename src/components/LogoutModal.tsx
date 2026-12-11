import React, { useState } from 'react';
import { Loader2, LogOut, ShieldAlert, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

export const LogoutModal: React.FC = () => {
  const { logoutModalOpen, closeLogoutModal, logoutCurrentSession, logoutAllSessions } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [busyMode, setBusyMode] = useState<'current' | 'all' | null>(null);

  if (!logoutModalOpen) return null;

  const handleLogoutCurrent = async () => {
    setBusyMode('current');
    await logoutCurrentSession();
    setBusyMode(null);
    navigate('/', { replace: true });
  };

  const handleLogoutAll = async () => {
    setBusyMode('all');
    await logoutAllSessions();
    setBusyMode(null);
    navigate('/', { replace: true });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-logout-title"
    >
      <div className="w-full max-w-md rounded-2xl bb-surface-card p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="bb-logout-title" className="text-lg font-bold text-[var(--bb-text-primary)]">
              {t.logoutModal.title}
            </h2>
            <p className="text-sm text-[var(--bb-text-secondary)] leading-relaxed">
              {t.logoutModal.description}
            </p>
          </div>
          <button
            type="button"
            onClick={closeLogoutModal}
            disabled={busyMode !== null}
            aria-label={t.logoutModal.cancelButton}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)] hover:text-[var(--bb-text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={handleLogoutCurrent}
            className="w-full p-4 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-start transition flex items-start gap-3 disabled:opacity-60"
          >
            {busyMode === 'current' ? (
              <Loader2 className="w-5 h-5 mt-0.5 animate-spin text-[#3B82F6] shrink-0" />
            ) : (
              <LogOut className="w-5 h-5 mt-0.5 text-[#3B82F6] shrink-0" />
            )}
            <div>
              <div className="text-sm font-semibold text-[var(--bb-text-primary)]">
                {t.logoutModal.currentDeviceButton}
              </div>
              <div className="text-xs text-[var(--bb-text-secondary)] mt-0.5">
                {t.logoutModal.currentDeviceDesc}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busyMode !== null}
            onClick={handleLogoutAll}
            className="w-full p-4 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-start transition flex items-start gap-3 disabled:opacity-60"
          >
            {busyMode === 'all' ? (
              <Loader2 className="w-5 h-5 mt-0.5 animate-spin text-red-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 mt-0.5 text-red-400 shrink-0" />
            )}
            <div>
              <div className="text-sm font-semibold text-red-300">
                {t.logoutModal.allDevicesButton}
              </div>
              <div className="text-xs text-red-300/80 mt-0.5">
                {t.logoutModal.allDevicesDesc}
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          disabled={busyMode !== null}
          onClick={closeLogoutModal}
          className="w-full h-11 rounded-xl bb-silver-hairline text-sm font-medium text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)] transition"
        >
          {t.logoutModal.cancelButton}
        </button>
      </div>
    </div>
  );
};
