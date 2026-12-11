import React, { useId } from 'react';
import type { SupportedLocale } from '../i18n/types';

export const FlagIcon: React.FC<{ locale: SupportedLocale; className?: string }> = ({
  locale,
  className = 'w-5 h-5',
}) => {
  const clipId = useId();

  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0 rounded-full`} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="12" cy="12" r="11" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {locale === 'ar-EG' && (
          <>
            <rect width="24" height="8" y="0" fill="#CE1126" />
            <rect width="24" height="8" y="8" fill="#FFFFFF" />
            <rect width="24" height="8" y="16" fill="#000000" />
            <circle cx="12" cy="12" r="1.8" fill="#C09300" />
          </>
        )}
        {locale === 'en-US' && (
          <>
            <rect width="24" height="24" fill="#B22234" />
            <rect width="24" height="2.4" y="2.4" fill="#FFFFFF" />
            <rect width="24" height="2.4" y="7.2" fill="#FFFFFF" />
            <rect width="24" height="2.4" y="12" fill="#FFFFFF" />
            <rect width="24" height="2.4" y="16.8" fill="#FFFFFF" />
            <rect width="24" height="2.4" y="21.6" fill="#FFFFFF" />
            <rect width="12" height="12" fill="#3C3B6E" />
          </>
        )}
        {locale === 'fr-FR' && (
          <>
            <rect width="8" height="24" x="0" fill="#002395" />
            <rect width="8" height="24" x="8" fill="#FFFFFF" />
            <rect width="8" height="24" x="16" fill="#ED2939" />
          </>
        )}
        {locale === 'it-IT' && (
          <>
            <rect width="8" height="24" x="0" fill="#009246" />
            <rect width="8" height="24" x="8" fill="#FFFFFF" />
            <rect width="8" height="24" x="16" fill="#CE2B37" />
          </>
        )}
        {locale === 'ru-RU' && (
          <>
            <rect width="24" height="8" y="0" fill="#FFFFFF" />
            <rect width="24" height="8" y="8" fill="#0039A6" />
            <rect width="24" height="8" y="16" fill="#D52B1E" />
          </>
        )}
        {locale === 'zh-CN' && (
          <>
            <rect width="24" height="24" fill="#DE2910" />
            <circle cx="6.8" cy="7.2" r="2.6" fill="#FFDE00" />
            <circle cx="11.5" cy="5" r="0.9" fill="#FFDE00" />
            <circle cx="13" cy="7.5" r="0.9" fill="#FFDE00" />
            <circle cx="12.5" cy="10.2" r="0.9" fill="#FFDE00" />
          </>
        )}
        {locale === 'de-DE' && (
          <>
            <rect width="24" height="8" y="0" fill="#000000" />
            <rect width="24" height="8" y="8" fill="#DD0000" />
            <rect width="24" height="8" y="16" fill="#FFCE00" />
          </>
        )}
      </g>
      <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" />
    </svg>
  );
};
