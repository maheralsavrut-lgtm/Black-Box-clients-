import React from 'react';
import { HelpCircle, KeyRound, Layers, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useI18n } from '../context/I18nContext';

export const SupportPage: React.FC = () => {
  const { t } = useI18n();

  const topics = [
    {
      icon: KeyRound,
      title: t.support.topic1Title,
      desc: t.support.topic1Desc,
    },
    {
      icon: Layers,
      title: t.support.topic2Title,
      desc: t.support.topic2Desc,
    },
    {
      icon: ShieldCheck,
      title: t.support.topic3Title,
      desc: t.support.topic3Desc,
    },
    {
      icon: Lock,
      title: t.support.topic4Title,
      desc: t.support.topic4Desc,
    },
  ];

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/25 text-xs font-semibold text-[#3B82F6]">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>{t.brand.productName}</span>
        </div>
        <h1 className="text-3xl font-bold bb-metallic-text">{t.support.title}</h1>
        <p className="text-sm sm:text-base text-[var(--bb-text-secondary)] leading-relaxed">
          {t.support.subtitle}
        </p>
      </div>

      <section className="rounded-2xl bb-surface-card p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-base sm:text-lg font-bold text-[var(--bb-text-primary)]">
            {t.support.directContactTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bb-text-secondary)] leading-relaxed">
            {t.support.directContactBody}
          </p>
        </div>

        <a
          href="mailto:support@bbtech.cloud"
          className="h-11 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition"
        >
          <Mail className="w-4 h-4" />
          <span dir="ltr">support@bbtech.cloud</span>
        </a>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {topics.map((topic, index) => {
          const Icon = topic.icon;
          return (
            <article
              key={index}
              className="rounded-2xl bb-surface-card p-6 space-y-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/25 flex items-center justify-center text-[#3B82F6]">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[var(--bb-text-primary)]">
                {topic.title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--bb-text-secondary)] leading-relaxed">
                {topic.desc}
              </p>
            </article>
          );
        })}
      </section>
    </div>
  );
};
