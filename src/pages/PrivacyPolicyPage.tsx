import React from 'react';
import { Calendar, FileText } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { getPrivacyPolicy } from '../i18n/legal';
import type { LegalDocument } from '../i18n/types';

export const LegalDocumentView: React.FC<{ doc: LegalDocument }> = ({ doc }) => {
  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <header className="rounded-2xl bb-surface-card p-6 sm:p-8 space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/25 text-xs font-semibold text-[#3B82F6]">
          <FileText className="w-3.5 h-3.5" />
          <span>BLACK BOX Technology</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold bb-metallic-text">{doc.title}</h1>
        <p className="text-sm sm:text-base text-[var(--bb-text-secondary)] leading-relaxed">
          {doc.subtitle}
        </p>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--bb-border-subtle)] text-xs text-[var(--bb-text-muted)]">
          <div className="inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#3B82F6]" />
            <span>
              {doc.effectiveDateLabel}:{' '}
              <strong className="text-[var(--bb-text-primary)]">{doc.effectiveDate}</strong>
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#3B82F6]" />
            <span>
              {doc.lastUpdatedLabel}:{' '}
              <strong className="text-[var(--bb-text-primary)]">{doc.lastUpdated}</strong>
            </span>
          </div>
        </div>
      </header>

      <nav
        aria-label={doc.tocTitle}
        className="rounded-2xl bb-surface-card p-5 sm:p-6 space-y-3"
      >
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--bb-text-secondary)]">
          {doc.tocTitle}
        </h2>
        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
          {doc.sections.map((section, idx) => (
            <li key={section.id}>
              <a
                href={`#section-${idx + 1}`}
                className="flex items-start gap-2 p-2 rounded-lg text-[var(--bb-text-secondary)] hover:text-sky-500 dark:hover:text-sky-400 hover:bg-[var(--bb-silver-highlight)] transition"
              >
                <span className="font-mono-tabular text-[#3B82F6] shrink-0" dir="ltr">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{section.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-5">
        {doc.sections.map((section, idx) => (
          <article
            key={section.id}
            id={`section-${idx + 1}`}
            className="scroll-mt-24 rounded-2xl bb-surface-card p-6 sm:p-7 space-y-3"
          >
            <h2 className="text-base sm:text-lg font-bold text-[var(--bb-text-primary)] flex items-center gap-2.5">
              <span className="font-mono-tabular text-xs px-2 py-0.5 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/25 text-[#3B82F6]" dir="ltr">
                {idx + 1}
              </span>
              <span>{section.title}</span>
            </h2>

            {section.paragraphs.map((paragraph, pIdx) => (
              <p
                key={pIdx}
                className="text-sm text-[var(--bb-text-secondary)] leading-relaxed"
              >
                {paragraph}
              </p>
            ))}

            {section.bullets && section.bullets.length > 0 && (
              <ul className="list-disc ps-5 space-y-1.5 text-sm text-[var(--bb-text-secondary)] leading-relaxed">
                {section.bullets.map((bullet, bIdx) => (
                  <li key={bIdx}>{bullet}</li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};

export const PrivacyPolicyPage: React.FC = () => {
  const { locale } = useI18n();
  const doc = getPrivacyPolicy(locale);
  return <LegalDocumentView doc={doc} />;
};
