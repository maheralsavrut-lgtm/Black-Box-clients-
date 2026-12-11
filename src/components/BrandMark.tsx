import React, { useId } from 'react';

export const OfficialBlackBoxLogo: React.FC<{
  className?: string;
  alt?: string;
}> = ({ className = 'h-12 w-auto', alt = 'BLACK BOX Technology' }) => {
  const gradId = useId();
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`} role="img" aria-label={alt}>
      <svg viewBox="0 0 64 64" className="h-full w-auto shrink-0" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${gradId}-bg`} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#141821" />
            <stop offset="100%" stopColor="#06070A" />
          </linearGradient>
          <linearGradient id={`${gradId}-silver`} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="50%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
          <linearGradient id={`${gradId}-blue`} x1="18" y1="18" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="14"
          fill={`url(#${gradId}-bg)`}
          stroke={`url(#${gradId}-silver)`}
          strokeWidth="1.6"
          strokeOpacity="0.45"
        />
        <path
          d="M32 14L48 23.2V40.8L32 50L16 40.8V23.2L32 14Z"
          stroke={`url(#${gradId}-silver)`}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M32 22L41 27.2V36.8L32 42L23 36.8V27.2L32 22Z"
          fill={`url(#${gradId}-blue)`}
          fillOpacity="0.28"
          stroke={`url(#${gradId}-blue)`}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M32 14V22M48 23.2L41 27.2M16 23.2L23 27.2M32 50V42" stroke={`url(#${gradId}-silver)`} strokeWidth="1.5" strokeOpacity="0.65" />
      </svg>
    </span>
  );
};

export const AccountsIdentityMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${gradId}-silver`} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={`${gradId}-blue`} x1="12" y1="10" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path
        d="M20 4L34 9.5V19.5C34 28.2 28 34.4 20 37C12 34.4 6 28.2 6 19.5V9.5L20 4Z"
        fill="#0A1020"
        stroke={`url(#${gradId}-silver)`}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20 10L29 13.6V19.8C29 25.4 25.1 29.6 20 31.5C14.9 29.6 11 25.4 11 19.8V13.6L20 10Z"
        fill={`url(#${gradId}-blue)`}
        fillOpacity="0.25"
        stroke={`url(#${gradId}-blue)`}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="18.2" r="2.8" fill="#F1F5F9" />
      <path d="M15 26.2C16.2 23.9 17.9 22.8 20 22.8C22.1 22.8 23.8 23.9 25 26.2" stroke="#F1F5F9" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
};
