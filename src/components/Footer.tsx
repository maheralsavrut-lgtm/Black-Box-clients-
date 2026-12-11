import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';
import { OfficialBlackBoxLogo } from './BrandMark';

export const Footer: React.FC = () => {
  const { t } = useI18n();

  return (
    <footer className="border-t border-[var(--bb-border-subtle)] bg-[var(--bb-bg-surface)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <OfficialBlackBoxLogo className="h-8 w-auto" alt={t.brand.logoAlt} />
              <span className="font-display text-sm font-bold text-[var(--bb-text-primary)]">
                {t.brand.productName}
              </span>
            </div>
            <p className="text-xs text-[var(--bb-text-secondary)]">{t.footer.builtBy}</p>
            <p className="text-xs text-[var(--bb-text-muted)]">{t.footer.poweredBy}</p>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--bb-text-primary)]">
              {t.footer.legalStatusTitle}
            </div>
            <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
              {t.footer.legalStatusBody}
            </p>
            <p className="text-xs text-[var(--bb-text-secondary)]">
              {t.footer.contactLabel}:{' '}
              <a
                href="mailto:support@bbtech.cloud"
                className="text-[#3B82F6] hover:underline font-mono-tabular"
              >
                support@bbtech.cloud
              </a>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col md:items-end gap-2 text-xs">
            <Link to="/privacy-policy" className="text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] transition">
              {t.nav.privacy}
            </Link>
            <Link to="/terms-of-use" className="text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] transition">
              {t.nav.terms}
            </Link>
            <Link to="/support" className="text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] transition">
              {t.nav.support}
            </Link>
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--bb-border-subtle)] text-xs text-[var(--bb-text-muted)] flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>{t.footer.copyright}</span>
          <span className="font-mono-tabular">accounts.bbtech.cloud</span>
        </div>
      </div>
    </footer>
  );
};
