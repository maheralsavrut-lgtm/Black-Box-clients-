import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, MonitorSmartphone, Settings2, Shield, User } from 'lucide-react';
import { useI18n } from '../context/I18nContext';

export const SettingsLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useI18n();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = [
    {
      to: '/settings/profile',
      label: t.settings.tabs.profile,
      icon: User,
      match: ['/settings/profile', '/settings/username'],
    },
    {
      to: '/settings/security',
      label: t.settings.tabs.security,
      icon: Shield,
      match: ['/settings/security'],
    },
    {
      to: '/settings/sessions',
      label: t.settings.tabs.sessions,
      icon: MonitorSmartphone,
      match: ['/settings/sessions'],
    },
    {
      to: '/settings/preferences',
      label: t.settings.tabs.preferences,
      icon: Settings2,
      match: ['/settings/preferences'],
    },
  ];

  const activeTab =
    navItems.find((item) => item.match.some((p) => location.pathname.startsWith(p))) || navItems[0];

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold bb-metallic-text">
          {t.settings.pageTitle}
        </h1>
        <p className="text-sm text-[var(--bb-text-secondary)]">{t.settings.pageSubtitle}</p>
      </div>

      <div className="md:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen((prev) => !prev)}
          aria-expanded={drawerOpen}
          aria-controls="mobile-settings-sidebar"
          className="w-full min-h-[44px] px-4 rounded-xl bb-surface-card flex items-center justify-between text-sm font-semibold text-[var(--bb-text-primary)]"
        >
          <span className="flex items-center gap-2.5">
            <activeTab.icon className="w-4 h-4 text-[#3B82F6]" />
            <span>{activeTab.label}</span>
          </span>
          <ChevronDown className={`w-4 h-4 transition ${drawerOpen ? 'rotate-180' : ''}`} />
        </button>

        {drawerOpen && (
          <nav
            id="mobile-settings-sidebar"
            className="mt-2 rounded-xl bb-surface-card p-2 space-y-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isCurrent = item.match.some((p) => location.pathname.startsWith(p));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={`min-h-[44px] px-3 rounded-lg flex items-center gap-2.5 text-sm font-medium transition ${
                    isCurrent
                      ? 'bg-[#2563EB]/15 text-[#3B82F6]'
                      : 'text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)] hover:text-[var(--bb-text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      <div className="flex flex-col md:flex-row items-start gap-6 lg:gap-8">
        <aside className="hidden md:block md:w-64 shrink-0 sticky top-24">
          <nav className="rounded-2xl bb-surface-card p-2 space-y-1" aria-label="Settings Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isCurrent = item.match.some((p) => location.pathname.startsWith(p));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition ${
                    isCurrent
                      ? 'bg-[#2563EB]/15 text-[#3B82F6] border border-[#2563EB]/25'
                      : 'text-[var(--bb-text-secondary)] hover:bg-[var(--bb-silver-highlight)] hover:text-[var(--bb-text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="flex-1 min-w-0 w-full space-y-6">{children}</div>
      </div>
    </div>
  );
};
