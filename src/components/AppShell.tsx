import React from 'react';
import { Header } from './Header';
import { Footer } from './Footer';
import { LogoutModal } from './LogoutModal';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bb-bg-canvas)] text-[var(--bb-text-primary)]">
      <Header />
      <main className="flex-1 flex flex-col bb-ambient-grid">{children}</main>
      <Footer />
      <LogoutModal />
    </div>
  );
};
