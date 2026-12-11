import React from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="flex-1 flex items-center justify-center py-24">
        <Loader2 className="w-7 h-7 animate-spin text-[#3B82F6]" />
      </div>
    );
  }

  if (user) {
    const fromState = (location.state as { from?: string } | null)?.from;
    const target = fromState && fromState !== '/' ? fromState : '/dashboard';
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="flex-1 flex items-center justify-center py-24">
        <Loader2 className="w-7 h-7 animate-spin text-[#3B82F6]" />
      </div>
    );
  }

  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/" replace state={{ from }} />;
  }

  return <>{children}</>;
};
