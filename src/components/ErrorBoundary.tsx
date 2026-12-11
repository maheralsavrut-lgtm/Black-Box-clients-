import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050814] text-[#f1f5f9] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-700/40 bg-[#0a1020] p-8 text-center space-y-4">
            <h1 className="text-xl font-bold">BLACK BOX Accounts</h1>
            <p className="text-sm text-slate-400">
              An unexpected interface error occurred. Return to sign in to reload your session.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="inline-flex items-center justify-center px-5 h-11 rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] text-white text-sm font-semibold transition"
            >
              Return to Sign In
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
