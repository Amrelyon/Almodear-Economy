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
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#1E1E1E] text-black dark:text-white p-6">
          <div className="max-w-md w-full border border-[#C6A75E]/40 bg-[#FAF6EC] dark:bg-[#27241D] rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold">Something interrupted Almodear</h2>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-sm font-medium hover:bg-[#876828] transition-colors whitespace-nowrap"
            >
              Recover View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
