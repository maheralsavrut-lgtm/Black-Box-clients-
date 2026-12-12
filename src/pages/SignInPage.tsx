import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { AccountsIdentityMark, OfficialBlackBoxLogo } from '../components/BrandMark';
import { SocialAuthButtons } from '../components/SocialAuthButtons';
import { HumanCaptchaGate } from '../components/HumanCaptchaGate';

export const SignInPage: React.FC = () => {
  const {
    signInWithProvider,
    oauthBusy,
    activeProvider,
    authError,
    clearAuthError,
    captchaPass,
    setCaptchaPass,
    clearCaptchaPass,
  } = useAuth();
  const { t } = useI18n();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!captchaPass) return undefined;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= captchaPass.expiresAt) {
        clearCaptchaPass();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [captchaPass, clearCaptchaPass]);

  const hasValidPass = Boolean(captchaPass && captchaPass.expiresAt > nowMs);

  return (
    <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12 sm:py-16">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center gap-3">
            <OfficialBlackBoxLogo className="h-16 sm:h-20 w-auto" alt={t.brand.logoAlt} />
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-[var(--bb-text-muted)]">
                {t.brand.parentName}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <AccountsIdentityMark className="w-5 h-5" />
                <span className="font-display text-base font-bold text-[var(--bb-text-primary)]">
                  {t.brand.productName}
                </span>
              </div>
            </div>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight bb-metallic-text leading-tight">
            {t.auth.heroTitle}
          </h1>

          <p className="text-base text-[var(--bb-text-secondary)] leading-relaxed max-w-xl">
            {t.auth.heroSubtitle}
          </p>

          <p className="hidden lg:block text-xs text-[var(--bb-text-muted)] leading-relaxed max-w-lg border-s-2 border-[#2563EB]/50 ps-3">
            {t.brand.tagline}
          </p>
        </div>

        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <div className="w-full max-w-lg rounded-2xl bb-surface-card p-5 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/25 text-xs font-semibold text-[#3B82F6]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{t.auth.unifiedBadge}</span>
              </div>
              {hasValidPass && (
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    clearCaptchaPass();
                  }}
                  className="text-[11px] font-medium text-[var(--bb-text-muted)] hover:text-[var(--bb-text-primary)] inline-flex items-center gap-1 transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t.captcha.refreshChallenge}</span>
                </button>
              )}
            </div>

            {!hasValidPass ? (
              <HumanCaptchaGate
                initialError={authError}
                onVerified={(pass) => {
                  clearAuthError();
                  setNowMs(Date.now());
                  setCaptchaPass(pass);
                }}
              />
            ) : (
              <>
                <div className="rounded-xl border border-blue-500/35 bg-blue-950/20 p-3.5 flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#3B82F6]" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[var(--bb-text-primary)]">
                      {t.captcha.verifiedTitle}
                    </div>
                    <p className="text-[var(--bb-text-secondary)] leading-relaxed">
                      {t.captcha.verifiedSubtitle}
                    </p>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 flex items-start gap-2.5 text-xs text-red-400"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{authError}</span>
                  </div>
                )}

                <SocialAuthButtons
                  busy={oauthBusy}
                  activeProvider={activeProvider}
                  onSelect={(provider) => void signInWithProvider(provider)}
                />

                <div className="space-y-2.5 pt-2 border-t border-[var(--bb-border-subtle)] text-xs text-[var(--bb-text-secondary)] leading-relaxed">
                  <p>{t.auth.verifiedEmailRule}</p>
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-amber-300/90">
                    {t.auth.facebookEmailWarning}
                  </div>
                </div>
              </>
            )}

            <p className="text-[11px] text-center text-[var(--bb-text-muted)] leading-relaxed">
              {t.auth.agreePrefix}{' '}
              <Link to="/terms-of-use" className="text-[#3B82F6] hover:underline">
                {t.nav.terms}
              </Link>{' '}
              {t.auth.and}{' '}
              <Link to="/privacy-policy" className="text-[#3B82F6] hover:underline">
                {t.nav.privacy}
              </Link>
              {t.auth.agreeSuffix}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
