import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  MonitorSmartphone,
  Settings2,
  Shield,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { AccountsDynamicIcon } from '../components/ProductIcon';

export const DashboardPage: React.FC = () => {
  const { user, session, fetchSessions } = useAuth();
  const { t, locale, dir } = useI18n();
  const [lastSignInIso, setLastSignInIso] = useState<string | null>(session?.createdAt || null);

  useEffect(() => {
    if (session?.createdAt) {
      setLastSignInIso(session.createdAt);
      return;
    }
    let active = true;
    fetchSessions()
      .then((list) => {
        if (!active || !list.length) return;
        const current = list.find((s) => s.isCurrent) || list[0];
        if (current?.createdAt) setLastSignInIso(current.createdAt);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchSessions, session?.createdAt]);

  const formattedLastSignIn = useMemo(() => {
    const raw = lastSignInIso || session?.createdAt || user?.updatedAt;
    if (!raw) return '—';
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(raw));
    } catch {
      return raw;
    }
  }, [lastSignInIso, locale, session?.createdAt, user?.updatedAt]);

  if (!user) return null;

  const Chevron = dir === 'rtl' ? ChevronLeft : ChevronRight;

  const controlCards = [
    {
      to: '/settings/profile',
      icon: User,
      title: t.dashboard.profileCardTitle,
      desc: t.dashboard.profileCardDesc,
    },
    {
      to: '/settings/security',
      icon: Shield,
      title: t.dashboard.securityCardTitle,
      desc: t.dashboard.securityCardDesc,
    },
    {
      to: '/settings/sessions',
      icon: MonitorSmartphone,
      title: t.dashboard.sessionsCardTitle,
      desc: t.dashboard.sessionsCardDesc,
    },
    {
      to: '/settings/preferences',
      icon: Settings2,
      title: t.dashboard.preferencesCardTitle,
      desc: t.dashboard.preferencesCardDesc,
    },
  ];

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <AccountsDynamicIcon
            avatarUrl={user.avatarUrl}
            alt={user.displayName}
            className="w-14 h-14 shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold bb-metallic-text truncate">
              {t.dashboard.welcomeTitle.replace('{name}', user.displayName)}
            </h1>
            <p className="text-sm text-[var(--bb-text-secondary)] mt-1">
              {t.dashboard.welcomeSubtitle}
            </p>
          </div>
        </div>

        <Link
          to={`/${encodeURIComponent(user.username)}`}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bb-silver-hairline bg-[var(--bb-bg-surface)] hover:border-[var(--bb-border-strong)] text-xs font-semibold text-[var(--bb-text-primary)] shrink-0 transition"
        >
          <span className="font-mono-tabular" dir="ltr">
            @{user.username}
          </span>
          <span className="text-[var(--bb-text-muted)]">·</span>
          <span>{t.dashboard.viewPublicProfile}</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[#3B82F6]" />
        </Link>
      </section>

      <section className="rounded-2xl bb-surface-card p-6 space-y-4">
        <h2 className="text-base sm:text-lg font-semibold text-[var(--bb-text-primary)]">
          {t.dashboard.overviewTitle}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1.5">
            <div className="text-xs text-[var(--bb-text-secondary)]">
              {t.dashboard.accountStatusLabel}
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{t.dashboard.accountStatusActive}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1.5">
            <div className="text-xs text-[var(--bb-text-secondary)]">
              {t.dashboard.verificationLabel}
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-500">
              <ShieldCheck className="w-4 h-4" />
              <span>{t.dashboard.verificationVerified}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bb-bg-elevated)] bb-silver-hairline space-y-1.5">
            <div className="text-xs text-[var(--bb-text-secondary)]">
              {t.dashboard.lastSignInLabel}
            </div>
            <div className="text-sm font-mono-tabular font-medium text-[var(--bb-text-primary)]" dir="ltr">
              {formattedLastSignIn}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base sm:text-lg font-semibold text-[var(--bb-text-primary)]">
          {t.dashboard.controlCenterTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {controlCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.to}
                to={card.to}
                className="group rounded-2xl bb-surface-card p-5 hover:border-[var(--bb-border-strong)] transition flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/25 flex items-center justify-center text-[#3B82F6] shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[var(--bb-text-primary)] group-hover:text-[#3B82F6] transition">
                      {card.title}
                    </h3>
                    <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </div>
                <Chevron className="w-4 h-4 text-[var(--bb-text-muted)] group-hover:text-[var(--bb-text-primary)] shrink-0 mt-1 transition" />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl bb-surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <HelpCircle className="w-5 h-5 text-[#3B82F6] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--bb-text-primary)]">
              {t.dashboard.helpTitle}
            </h2>
            <p className="text-xs text-[var(--bb-text-secondary)] mt-0.5">
              {t.dashboard.helpDesc}
            </p>
          </div>
        </div>
        <Link
          to="/support"
          className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-semibold shrink-0 transition"
        >
          {t.dashboard.openHelpCenter}
        </Link>
      </section>
    </div>
  );
};
