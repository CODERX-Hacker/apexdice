import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred in the arena.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Arena ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B1715] text-[#F1ECE1] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-[#132421] border border-rose-500/40 p-6 space-y-4">
            <h1 className="font-display text-xl font-bold text-rose-300">
              Arena Connection Interrupted
            </h1>
            <p className="text-sm text-[#C9D3CE] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#14110B] font-bold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
