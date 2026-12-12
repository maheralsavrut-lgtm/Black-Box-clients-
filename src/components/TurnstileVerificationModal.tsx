import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SocialProviderId } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { loadTurnstileScript, mapLocaleToTurnstileLanguage } from '../services/turnstile';

interface TurnstileVerificationModalProps {
  provider: SocialProviderId | null;
  onClose: () => void;
  onVerifiedContinue: (provider: SocialProviderId, oauthAttemptToken: string) => void;
}

const PROVIDER_DISPLAY_NAME: Record<SocialProviderId, string> = {
  google: 'Google',
  facebook: 'Facebook',
  github: 'GitHub',
};

function ProviderGlyph({ provider }: { provider: SocialProviderId }) {
  if (provider === 'google') {
    return (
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
    );
  }
  if (provider === 'facebook') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path
          fill="#FFFFFF"
          d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 fill-current" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z"
      />
    </svg>
  );
}

export const TurnstileVerificationModal: React.FC<TurnstileVerificationModalProps> = ({
  provider,
  onClose,
  onVerifiedContinue,
}) => {
  const { locale, theme, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  const [widgetLoading, setWidgetLoading] = useState(true);
  const [verifyingServer, setVerifyingServer] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [verifiedToken, setVerifiedToken] = useState<{
    oauthAttemptToken: string;
    expiresAt: number;
  } | null>(null);

  const verifyWithServer = useCallback(
    async (selectedProvider: SocialProviderId, turnstileToken: string) => {
      setVerifyingServer(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/captcha/verify', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: selectedProvider,
            turnstileToken,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.verified || !data?.oauthAttemptToken) {
          if (res.status === 429) {
            setErrorMsg(t.captcha.rateLimitedError);
          } else if (data?.code === 'CAPTCHA_EXPIRED' || data?.code === 'CAPTCHA_TOKEN_REPLAYED') {
            setErrorMsg(t.captcha.widgetExpiredError);
          } else {
            setErrorMsg(t.captcha.verificationFailedError);
          }
          setVerifiedToken(null);
          if (widgetIdRef.current && window.turnstile) {
            try {
              window.turnstile.reset(widgetIdRef.current);
            } catch {
              // ignore widget reset issues
            }
          }
          return;
        }

        setVerifiedToken({
          oauthAttemptToken: String(data.oauthAttemptToken),
          expiresAt: Number(data.expiresAt || Date.now() + 180_000),
        });
      } catch {
        setErrorMsg(t.errors.networkError);
        setVerifiedToken(null);
      } finally {
        setVerifyingServer(false);
      }
    },
    [
      t.captcha.rateLimitedError,
      t.captcha.verificationFailedError,
      t.captcha.widgetExpiredError,
      t.errors.networkError,
    ]
  );

  useEffect(() => {
    if (!provider) return undefined;

    let cancelled = false;
    setWidgetLoading(true);
    setVerifyingServer(false);
    setErrorMsg(null);
    setVerifiedToken(null);

    const mountWidget = async () => {
      try {
        const configRes = await fetch('/api/captcha/config', {
          method: 'GET',
          credentials: 'include',
        });
        if (!configRes.ok) {
          throw new Error(configRes.status === 429 ? 'RATE_LIMITED' : 'CONFIG_FAILED');
        }
        const config = (await configRes.json()) as {
          siteKey?: string;
        };
        const siteKey = typeof config.siteKey === 'string' ? config.siteKey.trim() : '';
        if (!siteKey) {
          throw new Error('SITE_KEY_MISSING');
        }

        const turnstile = await loadTurnstileScript();
        if (cancelled || !containerRef.current) return;

        if (widgetIdRef.current) {
          try {
            turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
          widgetIdRef.current = null;
        }
        containerRef.current.innerHTML = '';

        const widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: theme === 'light' ? 'light' : 'dark',
          language: mapLocaleToTurnstileLanguage(locale),
          action: `oauth_${provider}`,
          callback: (token: string) => {
            if (!cancelled) {
              void verifyWithServer(provider, token);
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              setVerifiedToken(null);
              setErrorMsg(t.captcha.widgetExpiredError);
            }
          },
          'error-callback': () => {
            if (!cancelled) {
              setVerifiedToken(null);
              setErrorMsg(t.captcha.widgetLoadError);
            }
          },
        });

        widgetIdRef.current = widgetId;
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          setErrorMsg(msg === 'RATE_LIMITED' ? t.captcha.rateLimitedError : t.captcha.widgetLoadError);
        }
      } finally {
        if (!cancelled) {
          setWidgetLoading(false);
        }
      }
    };

    void mountWidget();

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup failures
        }
        widgetIdRef.current = null;
      }
    };
  }, [
    locale,
    provider,
    reloadNonce,
    t.captcha.rateLimitedError,
    t.captcha.widgetExpiredError,
    t.captcha.widgetLoadError,
    theme,
    verifyWithServer,
  ]);

  useEffect(() => {
    if (!provider) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, provider]);

  if (!provider) return null;

  const providerName = PROVIDER_DISPLAY_NAME[provider];
  const isVerified = Boolean(verifiedToken && verifiedToken.expiresAt > Date.now());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="turnstile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !verifyingServer) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl bb-surface-card border border-[var(--bb-border-strong)] p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#2563EB]/12 border border-[#2563EB]/30 text-[11px] font-semibold text-[#3B82F6]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.captcha.badge}</span>
            </div>
            <h2
              id="turnstile-modal-title"
              className="text-lg font-bold text-[var(--bb-text-primary)]"
            >
              {t.captcha.modalTitle}
            </h2>
            <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
              {t.captcha.providerPrompt.replace('{provider}', providerName)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.captcha.cancelButton}
            className="p-1.5 rounded-lg text-[var(--bb-text-muted)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-bg-elevated)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[11px] text-[var(--bb-text-muted)] leading-relaxed">
          {t.captcha.modalSubtitle}
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-400"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        <div className="rounded-xl border border-[var(--bb-border-subtle)] bg-[#0A0B0E]/80 dark:bg-[#0A0B0E] p-4 min-h-[94px] flex flex-col items-center justify-center gap-3">
          {widgetLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--bb-text-secondary)] py-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
              <span>{t.captcha.loadingWidget}</span>
            </div>
          )}

          <div
            ref={containerRef}
            className={widgetLoading ? 'hidden' : 'flex items-center justify-center min-h-[65px]'}
          />

          {verifyingServer && (
            <div className="flex items-center gap-2 text-xs text-[#3B82F6] font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t.captcha.verifying}</span>
            </div>
          )}
        </div>

        {isVerified && verifiedToken && (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex items-start gap-2.5 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <div className="space-y-0.5">
                <div className="font-semibold text-[var(--bb-text-primary)]">
                  {t.captcha.verifiedTitle}
                </div>
                <p className="text-[var(--bb-text-secondary)] leading-relaxed">
                  {t.captcha.verifiedSubtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              autoFocus
              onClick={() => onVerifiedContinue(provider, verifiedToken.oauthAttemptToken)}
              className="w-full h-12 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2.5 shadow-lg shadow-blue-950/30 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              <ProviderGlyph provider={provider} />
              <span>{t.captcha.continueWithProvider.replace('{provider}', providerName)}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--bb-border-subtle)]">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={widgetLoading || verifyingServer}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] disabled:opacity-50 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t.captcha.retryChallenge}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] hover:bg-[var(--bb-bg-elevated)] transition"
          >
            {t.captcha.cancelButton}
          </button>
        </div>
      </div>
    </div>
  );
};
