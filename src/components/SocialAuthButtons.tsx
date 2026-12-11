import React from 'react';
import { Loader2 } from 'lucide-react';
import type { SocialProviderId } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

interface SocialAuthButtonsProps {
  busy: boolean;
  activeProvider: SocialProviderId | null;
  onSelect: (provider: SocialProviderId) => void;
}

export const SocialAuthButtons: React.FC<SocialAuthButtonsProps> = ({
  busy,
  activeProvider,
  onSelect,
}) => {
  const { t } = useI18n();

  const providers: Array<{
    id: SocialProviderId;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'google',
      label: t.auth.continueGoogle,
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.5 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.2 7.24 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.5 0 9.01 0 11.68s.37 4.18 1.03 5.5l4-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.8 1.03 6.18l4 3.14c.98-2.94 3.73-4.57 6.97-4.57Z"
          />
        </svg>
      ),
    },
    {
      id: 'facebook',
      label: t.auth.continueFacebook,
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <path
            fill="#1877F2"
            d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z"
          />
        </svg>
      ),
    },
    {
      id: 'github',
      label: t.auth.continueGitHub,
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 fill-slate-900 dark:fill-slate-100" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z"
          />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {providers.map((p) => {
        const isCurrent = busy && activeProvider === p.id;
        return (
          <button
            key={p.id}
            type="button"
            disabled={busy}
            onClick={() => onSelect(p.id)}
            className="w-full h-12 px-4 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:bg-[var(--bb-silver-highlight)] hover:border-[var(--bb-border-strong)] text-sm font-semibold text-[var(--bb-text-primary)] flex items-center justify-center gap-3 transition disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {isCurrent ? <Loader2 className="w-5 h-5 animate-spin text-[#3B82F6]" /> : p.icon}
            <span>{isCurrent ? t.auth.signingInWith : p.label}</span>
          </button>
        );
      })}
    </div>
  );
};
