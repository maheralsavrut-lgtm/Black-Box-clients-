import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { AccountsIdentityMark } from '../components/BrandMark';

export const NotFoundPage: React.FC<{ isProfileNotFound?: boolean }> = ({
  isProfileNotFound = false,
}) => {
  const { t, dir } = useI18n();
  const ArrowIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const title = isProfileNotFound ? t.publicProfile.notFoundTitle : t.errors.notFoundTitle;
  const description = isProfileNotFound
    ? t.publicProfile.notFoundDescription
    : t.errors.notFoundDescription;

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md rounded-2xl bb-surface-card p-7 sm:p-8 text-center space-y-5 shadow-2xl">
        <div className="flex justify-center">
          <AccountsIdentityMark className="w-12 h-12" />
        </div>

        <div className="font-mono-tabular text-xs font-bold tracking-widest uppercase text-[#3B82F6]" dir="ltr">
          404
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold bb-metallic-text">{title}</h1>
          <p className="text-sm text-[var(--bb-text-secondary)] leading-relaxed">{description}</p>
        </div>

        <Link
          to="/"
          className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
        >
          <ArrowIcon className="w-4 h-4" />
          <span>{t.publicProfile.returnHome}</span>
        </Link>
      </div>
    </div>
  );
};
