import React, { useEffect, useState } from 'react';
import { Header } from './Header';
import { Footer } from './Footer';
import { LogoutModal } from './LogoutModal';
import { ErrorPage } from '../pages/ErrorPage';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [connectionRestored, setConnectionRestored] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      setConnectionRestored(false);
    };

    const handleOnline = () => {
      setConnectionRestored(true);
      setIsOffline(false);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bb-bg-canvas)] text-[var(--bb-text-primary)]">
      <Header />
      <main className="flex-1 flex flex-col bb-ambient-grid">
        {isOffline ? (
          <ErrorPage
            statusCode="offline"
            connectionRestored={connectionRestored}
            onRetry={() => {
              if (navigator.onLine) {
                setIsOffline(false);
              } else {
                window.location.reload();
              }
            }}
          />
        ) : (
          children
        )}
      </main>
      <Footer />
      <LogoutModal />
    </div>
  );
};
