import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Home, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { ERROR_CATALOG_META, type ErrorPageCode } from './errorCatalog';
import { BlackBoxErrorScene } from '../components/three/BlackBoxErrorScene';
import { AccountsIdentityMark } from '../components/BrandMark';

interface ErrorPageProps {
  statusCode: ErrorPageCode;
  customTitle?: string;
  customDescription?: string;
  onRetry?: () => void;
  connectionRestored?: boolean;
}

export const ErrorPage: React.FC<ErrorPageProps> = ({
  statusCode,
  customTitle,
  customDescription,
  onRetry,
  connectionRestored = false,
}) => {
  const { t, dir } = useI18n();
  const navigate = useNavigate();
  const meta = ERROR_CATALOG_META[statusCode];
  const localized = t.errorPages.codes[statusCode];
  const title = customTitle || localized.title;
  const description = customDescription || localized.description;
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    } else {
      window.location.reload();
    }
  };

  return (
    <section className="flex-1 bg-[#0A0B0E] text-[#F8FAFC] flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
      <div className="w-full max-w-4xl rounded-3xl border border-slate-800/90 bg-[#111318] p-6 sm:p-10 shadow-2xl grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6">
          <BlackBoxErrorScene
            statusCode={statusCode}
            hintLabel={t.errorPages.dragHint}
            fallbackLabel={t.errorPages.staticFallbackBadge}
          />
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div className="flex items-center gap-3">
              <AccountsIdentityMark className="w-8 h-8" />
              <span className="text-xs font-semibold tracking-wider uppercase text-slate-400">
                BLACK BOX Accounts
              </span>
            </div>
            <span
              className="font-mono-tabular text-sm font-bold tracking-widest text-[#3B82F6]"
              dir="ltr"
            >
              {meta.displayCode}
            </span>
          </div>

          {statusCode === 'offline' && (
            <div
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs border ${
                connectionRestored
                  ? 'border-blue-500/40 bg-blue-950/30 text-blue-200'
                  : 'border-slate-700/80 bg-[#0A0B0E] text-slate-300'
              }`}
            >
              {connectionRestored ? (
                <Wifi className="w-4 h-4 text-[#3B82F6] shrink-0" />
              ) : (
                <WifiOff className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span>
                {connectionRestored ? t.errorPages.connectionRestored : t.errorPages.offlineBadge}
              </span>
            </div>
          )}

          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {meta.isRetryable && (
              <button
                type="button"
                onClick={handleRetry}
                className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{t.errorPages.retryButton}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleBack}
              className="h-11 px-4 rounded-xl border border-slate-700/80 bg-[#0A0B0E] hover:border-slate-500 text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition"
            >
              <BackIcon className="w-4 h-4" />
              <span>{t.errorPages.backButton}</span>
            </button>

            <Link
              to="/"
              className="h-11 px-4 rounded-xl border border-slate-700/80 bg-[#0A0B0E] hover:border-slate-500 text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition"
            >
              <Home className="w-4 h-4" />
              <span>{t.errorPages.homeButton}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
