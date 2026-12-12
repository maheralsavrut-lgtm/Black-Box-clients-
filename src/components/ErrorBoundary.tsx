import React from 'react';
import { ErrorPage } from '../pages/ErrorPage';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; useFullErrorPage?: boolean },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; useFullErrorPage?: boolean }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      if (this.props.useFullErrorPage) {
        return (
          <ErrorPage
            statusCode="unexpected"
            onRetry={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
          />
        );
      }

      return (
        <div className="min-h-screen bg-[#0A0B0E] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#111318] p-8 text-center space-y-5 shadow-2xl">
            <div className="font-mono-tabular text-xs font-bold tracking-widest uppercase text-[#3B82F6]">
              ERR_UNEXPECTED
            </div>
            <h1 className="text-xl font-bold text-white">BLACK BOX Accounts</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              An unexpected interface error occurred. Reload to restore your session safely.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center px-5 h-11 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold transition"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="inline-flex items-center justify-center px-5 h-11 rounded-xl border border-slate-700 bg-[#0A0B0E] text-slate-200 text-sm font-medium transition"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
