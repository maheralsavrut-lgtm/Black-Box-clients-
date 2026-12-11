import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Loader2, Share2, ShieldCheck } from 'lucide-react';
import { fetchPublicProfile, type PublicProfileData } from '../services/usernameService';
import { buildPublicProfileUrl, validateUsername } from '../services/validation';
import { useI18n } from '../context/I18nContext';
import { AccountsIdentityMark, OfficialBlackBoxLogo } from '../components/BrandMark';
import { NotFoundPage } from './NotFoundPage';

export const PublicProfilePage: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<PublicProfileData | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const check = validateUsername(username || '');
    if (!check.valid) {
      setProfile(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    fetchPublicProfile(check.normalized)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-24">
        <Loader2 className="w-7 h-7 animate-spin text-[#3B82F6]" />
      </div>
    );
  }

  if (!profile) {
    return <NotFoundPage isProfileNotFound />;
  }

  const profileUrl = buildPublicProfileUrl(profile.username);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bb-surface-card p-6 sm:p-8 shadow-2xl text-center space-y-5">
        <div className="flex items-center justify-center gap-3">
          <OfficialBlackBoxLogo className="h-10 w-auto" alt={t.brand.logoAlt} />
          <AccountsIdentityMark className="w-8 h-8" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/25 text-xs font-semibold text-[#3B82F6]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{t.publicProfile.badge}</span>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-bold bb-metallic-text">{profile.displayName}</h1>
          <div className="font-mono-tabular text-sm text-[#3B82F6]" dir="ltr">
            @{profile.username}
          </div>
        </div>

        <p className="text-xs text-[var(--bb-text-secondary)] leading-relaxed">
          {t.publicProfile.ecosystemNote}
        </p>

        <button
          type="button"
          onClick={handleShare}
          className="w-full h-11 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:border-[var(--bb-border-strong)] text-xs font-semibold text-[var(--bb-text-primary)] inline-flex items-center justify-center gap-2 transition"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
          <span>{copied ? t.publicProfile.copied : t.publicProfile.shareProfile}</span>
        </button>
      </div>
    </div>
  );
};
