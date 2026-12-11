import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { OfficialBlackBoxLogo } from './BrandMark';
import { LanguageSelector } from './LanguageSelector';
import { AccountsDynamicIcon } from './ProductIcon';

export const Header: React.FC = () => {
  const { user, openLogoutModal } = useAuth();
  const { t, theme, toggleTheme } = useI18n();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) =>
    path === '/'
      ? location.pathname === '/'
      : location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--bb-border-subtle)] bg-[var(--bb-bg-surface)]/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6 min-w-0">
          <Link
            to={user ? '/dashboard' : '/'}
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
          >
            <OfficialBlackBoxLogo className="h-9 w-auto" alt={t.brand.logoAlt} />
            <span className="hidden sm:inline-block font-display text-sm font-bold tracking-tight text-[var(--bb-text-primary)]">
              {t.brand.productName}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    isActive('/dashboard')
                      ? 'bg-[var(--bb-silver-highlight)] text-[var(--bb-text-primary)]'
                      : 'text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]'
                  }`}
                >
                  {t.nav.dashboard}
                </Link>
                <Link
                  to="/settings/profile"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    isActive('/settings')
                      ? 'bg-[var(--bb-silver-highlight)] text-[var(--bb-text-primary)]'
                      : 'text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]'
                  }`}
                >
                  {t.nav.settings}
                </Link>
              </>
            ) : (
              <Link
                to="/"
                className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                  isActive('/')
                    ? 'bg-[var(--bb-silver-highlight)] text-[var(--bb-text-primary)]'
                    : 'text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]'
                }`}
              >
                {t.nav.signIn}
              </Link>
            )}

            <Link
              to="/support"
              className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                isActive('/support')
                  ? 'bg-[var(--bb-silver-highlight)] text-[var(--bb-text-primary)]'
                  : 'text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]'
              }`}
            >
              {t.nav.support}
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
            title={theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:border-[var(--bb-border-strong)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <LanguageSelector />

          {user ? (
            <>
              <Link
                to="/dashboard"
                title={user.displayName}
                className="inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <AccountsDynamicIcon
                  avatarUrl={user.avatarUrl}
                  alt={user.displayName}
                  className="w-10 h-10"
                />
              </Link>
              <button
                type="button"
                onClick={openLogoutModal}
                aria-label={t.nav.signOut}
                title={t.nav.signOut}
                className="hidden md:inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-xs font-semibold text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:border-[var(--bb-border-strong)] transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.nav.signOut}</span>
              </button>
            </>
          ) : (
            location.pathname !== '/' && (
              <Link
                to="/"
                className="hidden md:inline-flex items-center h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-semibold transition"
              >
                {t.nav.signIn}
              </Link>
            )
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.menu}
            className="md:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-[var(--bb-text-primary)]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[var(--bb-border-subtle)] bg-[var(--bb-bg-surface)] px-4 py-3 space-y-1">
          {user ? (
            <>
              <Link
                to="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-medium text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]"
              >
                {t.nav.dashboard}
              </Link>
              <Link
                to="/settings/profile"
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-medium text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]"
              >
                {t.nav.settings}
              </Link>
            </>
          ) : (
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-medium text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]"
            >
              {t.nav.signIn}
            </Link>
          )}
          <Link
            to="/support"
            onClick={() => setMobileOpen(false)}
            className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-medium text-[var(--bb-text-primary)] hover:bg-[var(--bb-silver-highlight)]"
          >
            {t.nav.support}
          </Link>
          {user && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openLogoutModal();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2 text-sm font-semibold text-red-400 hover:bg-red-500/10"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.nav.signOut}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
