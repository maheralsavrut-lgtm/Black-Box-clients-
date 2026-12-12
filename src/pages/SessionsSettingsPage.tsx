import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Eye,
  Laptop,
  Loader2,
  LogOut,
  Monitor,
  ShieldAlert,
  Smartphone,
  Tablet,
  Unlock,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  useAuth,
  type AccountSessionRecord,
  type AuditLogRecord,
  type SecurityRestrictionRecord,
} from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { formatAppErrorMessage } from '../services/errorFormat';

const DeviceIcon: React.FC<{ deviceType?: string; className?: string }> = ({
  deviceType,
  className = 'w-5 h-5',
}) => {
  const normalized = String(deviceType || '').toLowerCase();
  if (normalized === 'mobile') return <Smartphone className={className} />;
  if (normalized === 'tablet') return <Tablet className={className} />;
  if (normalized === 'desktop') return <Laptop className={className} />;
  return <Monitor className={className} />;
};

export const SessionsSettingsPage: React.FC = () => {
  const {
    fetchSessions,
    fetchRestrictions,
    fetchAuditLogs,
    fetchSessionDetails,
    logoutSessionById,
    revokeSessionById,
    blockSessionBrowser,
    blockSessionDevice,
    liftRestriction,
    logoutAllSessions,
  } = useAuth();
  const { t, locale } = useI18n();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<AccountSessionRecord[]>([]);
  const [restrictions, setRestrictions] = useState<SecurityRestrictionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'closed'>('all');
  const [selectedSession, setSelectedSession] = useState<AccountSessionRecord | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [sessList, rstList, logList] = await Promise.all([
        fetchSessions(),
        fetchRestrictions(),
        fetchAuditLogs(),
      ]);
      setSessions(sessList);
      setRestrictions(rstList);
      setAuditLogs(logList);
    } catch (err: unknown) {
      setError(formatAppErrorMessage(err, t, locale));
    } finally {
      setLoading(false);
    }
  }, [fetchAuditLogs, fetchRestrictions, fetchSessions, locale, t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const statusLabel = (status: AccountSessionRecord['status']) => {
    if (status === 'Active') return t.sessions.statusActive;
    if (status === 'Expired') return t.sessions.statusExpired;
    if (status === 'Revoked') return t.sessions.statusRevoked;
    return t.sessions.statusLoggedOut;
  };

  const statusBadgeClass = (status: AccountSessionRecord['status']) => {
    if (status === 'Active') return 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
    if (status === 'Expired') return 'bg-amber-500/15 text-amber-400 border border-amber-500/30';
    return 'bg-red-500/15 text-red-400 border border-red-500/30';
  };

  const activeCount = useMemo(() => sessions.filter((s) => s.status === 'Active').length, [sessions]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (statusFilter === 'active' && s.status !== 'Active') return false;
      if (statusFilter === 'expired' && s.status !== 'Expired') return false;
      if (statusFilter === 'closed' && s.status !== 'Revoked' && s.status !== 'Logged Out') return false;
      return true;
    });
  }, [sessions, statusFilter]);

  const runAction = async (key: string, fn: () => Promise<boolean | void>) => {
    setBusyKey(key);
    setError(null);
    try {
      const signedOutSelf = await fn();
      if (signedOutSelf) {
        navigate('/', { replace: true });
        return;
      }
      await loadAll();
    } catch (err: unknown) {
      setError(formatAppErrorMessage(err, t, locale));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bb-surface-card p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-[var(--bb-text-primary)]">{t.sessions.title}</h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#2563EB]/15 border border-[#2563EB]/30 text-xs font-semibold text-[#3B82F6]">
                {t.sessions.activeCountPill.replace('{count}', String(activeCount))}
              </span>
            </div>
            <p className="text-xs text-[var(--bb-text-secondary)]">{t.sessions.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('all-sess', async () => {
                  await logoutAllSessions();
                  return true;
                })
              }
              className="h-9 px-3 rounded-xl border border-red-500/35 bg-red-500/10 hover:bg-red-500/15 text-xs font-semibold text-red-400"
            >
              {t.sessions.logoutEverywhere}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--bb-border-subtle)]">
          {(['all', 'active', 'expired', 'closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`h-9 px-3 rounded-lg text-xs font-semibold transition ${
                statusFilter === tab
                  ? 'bg-[#2563EB] text-white'
                  : 'bb-silver-hairline bg-[var(--bb-bg-elevated)] text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)]'
              }`}
            >
              {tab === 'all' && t.sessions.filterAll}
              {tab === 'active' && t.sessions.filterActive}
              {tab === 'expired' && t.sessions.filterExpired}
              {tab === 'closed' && t.sessions.filterClosed}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
            {error}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-[#3B82F6]" />
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h3 className="text-base font-bold text-[var(--bb-text-primary)]">
              {t.sessions.accountSessionsTitle}
            </h3>

            {filteredSessions.length === 0 ? (
              <div className="rounded-2xl bb-surface-card p-6 text-xs text-[var(--bb-text-secondary)]">
                {t.sessions.noSessions}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((sess) => (
                  <div key={sess.sessionId} className="rounded-2xl bb-surface-card p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline flex items-center justify-center text-[#3B82F6] shrink-0">
                          <DeviceIcon deviceType={sess.deviceType} />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--bb-text-primary)]">
                              {sess.deviceName || sess.deviceType}
                            </span>
                            {sess.isCurrent && (
                              <span className="px-2 py-0.5 rounded-md bg-[#2563EB]/15 border border-[#2563EB]/30 text-[10px] font-semibold text-[#3B82F6]">
                                {t.sessions.currentBadge}
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${statusBadgeClass(sess.status)}`}>
                              {statusLabel(sess.status)}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--bb-text-secondary)] font-mono-tabular" dir="ltr">
                            {sess.osName} {sess.osVersion} · {sess.browserName} {sess.browserVersion} · {sess.provider} · {sess.ipAddress}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const full = await fetchSessionDetails(sess.sessionId);
                              setSelectedSession(full);
                            } catch {
                              setSelectedSession(sess);
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-xs text-[var(--bb-text-primary)] inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t.sessions.inspectDetails}</span>
                        </button>

                        {sess.status === 'Active' && (
                          <>
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() =>
                                runAction(`lo-${sess.sessionId}`, async () => {
                                  const res = await logoutSessionById(sess.sessionId);
                                  return res.loggedOutCurrent;
                                })
                              }
                              className="h-8 px-2.5 rounded-lg bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-xs text-[var(--bb-text-primary)] inline-flex items-center gap-1"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>{t.sessions.logOutSession}</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() =>
                                runAction(`rv-${sess.sessionId}`, async () => {
                                  const res = await revokeSessionById(sess.sessionId);
                                  return res.revokedCurrent;
                                })
                              }
                              className="h-8 px-2.5 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-xs text-red-400"
                            >
                              {t.sessions.revokeSession}
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            runAction(`bb-${sess.sessionId}`, async () => {
                              const res = await blockSessionBrowser(sess.sessionId);
                              return res.currentSessionRevoked;
                            })
                          }
                          className="h-8 px-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 text-xs text-amber-300 inline-flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{t.sessions.blockBrowser}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            runAction(`bd-${sess.sessionId}`, async () => {
                              const res = await blockSessionDevice(sess.sessionId);
                              return res.currentSessionRevoked;
                            })
                          }
                          className="h-8 px-2.5 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-xs text-red-300 inline-flex items-center gap-1"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>{t.sessions.blockDevice}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[var(--bb-text-secondary)]">
                      <div>
                        <span className="text-[var(--bb-text-muted)]">{t.sessions.createdAt}: </span>
                        <span className="font-mono-tabular" dir="ltr">{formatDate(sess.createdAt)}</span>
                      </div>
                      <div>
                        <span className="text-[var(--bb-text-muted)]">{t.sessions.lastActiveAt}: </span>
                        <span className="font-mono-tabular" dir="ltr">{formatDate(sess.lastActiveAt)}</span>
                      </div>
                      <div>
                        <span className="text-[var(--bb-text-muted)]">{t.sessions.expiresAt}: </span>
                        <span className="font-mono-tabular" dir="ltr">{formatDate(sess.expiresAt)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-base font-bold text-[var(--bb-text-primary)]">
              {t.sessions.restrictionsTitle}
            </h3>
            {restrictions.filter((r) => r.active).length === 0 ? (
              <div className="rounded-2xl bb-surface-card p-6 text-xs text-[var(--bb-text-secondary)]">
                {t.sessions.noRestrictions}
              </div>
            ) : (
              <div className="space-y-2.5">
                {restrictions
                  .filter((r) => r.active)
                  .map((rst) => (
                    <div
                      key={rst.id}
                      className="rounded-2xl bb-surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/30 text-[10px] font-semibold text-red-400">
                            {rst.type === 'browser'
                              ? t.sessions.browserBlockType
                              : t.sessions.deviceBlockType}
                          </span>
                          <span className="text-sm font-semibold text-[var(--bb-text-primary)]">
                            {rst.label}
                          </span>
                        </div>
                        <div className="text-xs font-mono-tabular text-[var(--bb-text-muted)]" dir="ltr">
                          {formatDate(rst.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => runAction(`unblock-${rst.id}`, () => liftRestriction(rst.id))}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-xs font-semibold text-[var(--bb-text-primary)] shrink-0"
                      >
                        <Unlock className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t.sessions.unblock}</span>
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-base font-bold text-[var(--bb-text-primary)]">
              {t.sessions.auditTitle}
            </h3>
            {auditLogs.length === 0 ? (
              <div className="rounded-2xl bb-surface-card p-6 text-xs text-[var(--bb-text-secondary)]">
                {t.sessions.noAuditLogs}
              </div>
            ) : (
              <div className="rounded-2xl bb-surface-card divide-y divide-[var(--bb-border-subtle)]">
                {auditLogs.slice(0, 15).map((log) => (
                  <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-mono-tabular font-semibold text-[var(--bb-text-primary)]" dir="ltr">
                        {log.eventType}
                      </div>
                      <div className="text-[var(--bb-text-secondary)] font-mono-tabular" dir="ltr">
                        {[log.provider, log.ipAddress, log.deviceSummary].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                    <div className="font-mono-tabular text-[var(--bb-text-muted)] shrink-0" dir="ltr">
                      {formatDate(log.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {selectedSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bb-session-details-title"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bb-surface-card p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="bb-session-details-title" className="text-lg font-bold text-[var(--bb-text-primary)]">
                  {t.sessions.detailsModalTitle}
                </h3>
                <div className="text-xs font-mono-tabular text-[var(--bb-text-muted)] mt-0.5" dir="ltr">
                  {selectedSession.sessionId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                aria-label={t.sessions.closeModal}
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.sessionIdLabel}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)] break-all" dir="ltr">{selectedSession.sessionId}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.dashboard.accountStatusLabel}</dt>
                <dd className="font-semibold text-[var(--bb-text-primary)]">{statusLabel(selectedSession.status)}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.providerLabel}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{selectedSession.provider}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">Provider Identity</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)] break-all" dir="ltr">{selectedSession.providerIdentity}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.ipAddressLabel}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{selectedSession.ipAddress}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.deviceLabel}</dt>
                <dd className="text-[var(--bb-text-primary)]">{selectedSession.deviceName} ({selectedSession.deviceType})</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.osLabel}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{selectedSession.osName} {selectedSession.osVersion}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.browserLabel}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{selectedSession.browserName} {selectedSession.browserVersion}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.createdAt}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{formatDate(selectedSession.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.lastActiveAt}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{formatDate(selectedSession.lastActiveAt)}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.expiresAt}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{formatDate(selectedSession.expiresAt)}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.endedAt}</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{formatDate(selectedSession.endedAt)}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.endReasonLabel}</dt>
                <dd className="text-[var(--bb-text-primary)]">{selectedSession.endReason || '—'}</dd>
              </div>
              <div>
                <dt className="text-[var(--bb-text-muted)]">Reauthenticated At</dt>
                <dd className="font-mono-tabular text-[var(--bb-text-primary)]" dir="ltr">{formatDate(selectedSession.reauthenticatedAt)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--bb-text-muted)]">{t.sessions.userAgentLabel}</dt>
                <dd className="mt-1 p-2.5 rounded-lg bg-[var(--bb-bg-elevated)] bb-silver-hairline font-mono-tabular text-[11px] text-[var(--bb-text-secondary)] break-all" dir="ltr">
                  {selectedSession.userAgent || '—'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--bb-border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  const sid = selectedSession.sessionId;
                  setSelectedSession(null);
                  void runAction(`mbb-${sid}`, async () => (await blockSessionBrowser(sid)).currentSessionRevoked);
                }}
                className="h-9 px-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-semibold text-amber-300"
              >
                {t.sessions.blockBrowser}
              </button>
              <button
                type="button"
                onClick={() => {
                  const sid = selectedSession.sessionId;
                  setSelectedSession(null);
                  void runAction(`mbd-${sid}`, async () => (await blockSessionDevice(sid)).currentSessionRevoked);
                }}
                className="h-9 px-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-red-300"
              >
                {t.sessions.blockDevice}
              </button>
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                className="h-9 px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
              >
                {t.sessions.closeModal}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
