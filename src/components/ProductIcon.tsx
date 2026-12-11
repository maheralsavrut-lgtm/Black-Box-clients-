import React, { useEffect, useState } from 'react';
import { AccountsIdentityMark } from './BrandMark';

export const IconImage: React.FC<{
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  fallbackNode?: React.ReactNode;
}> = ({ src, fallbackSrc, alt, className = 'w-10 h-10 object-cover rounded-lg', fallbackNode = null }) => {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setPrimaryFailed(false);
    setFallbackFailed(false);
  }, [src, fallbackSrc]);

  const activeSrc = !primaryFailed && src ? src : !fallbackFailed && fallbackSrc ? fallbackSrc : null;

  if (!activeSrc) {
    return <>{fallbackNode}</>;
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!primaryFailed && src) {
          setPrimaryFailed(true);
        } else {
          setFallbackFailed(true);
        }
      }}
    />
  );
};

export const AccountsDynamicIcon: React.FC<{
  avatarUrl?: string | null;
  alt?: string;
  className?: string;
}> = ({ avatarUrl, alt = 'BLACK BOX Accounts', className = 'w-9 h-9' }) => {
  return (
    <IconImage
      src={avatarUrl}
      alt={alt}
      className={`${className} rounded-full object-cover border border-[var(--bb-border-strong)]`}
      fallbackNode={<AccountsIdentityMark className={className} />}
    />
  );
};
