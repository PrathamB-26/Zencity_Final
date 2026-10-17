import React from 'react';

/**
 * Enterprise React Error Boundary
 * Catches unhandled JavaScript rendering errors within child component trees,
 * prevents blank-white-screen crashes, and displays an accessible recovery interface.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, retryCount: 0 };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ZenCity Application Crash caught by ErrorBoundary:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState((prev) => ({ hasError: false, error: null, retryCount: prev.retryCount + 1 }));
  };

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="min-h-[400px] flex items-center justify-center p-6 bg-page"
        >
          <div className="max-w-md w-full bg-panel border border-line rounded-panel p-8 text-center">
            <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-warn-soft text-warn-ink flex items-center justify-center border border-warn-line">
              <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            <h2 className="font-display text-xl font-bold text-ink tracking-tight">
              Something went wrong
            </h2>
            <p className="text-xs text-muted mt-2 leading-relaxed">
              An unexpected error occurred while rendering this civic component. Your submitted data and municipal records remain completely safe.
            </p>

            {this.state.error && (
              <div className="mt-4 p-2.5 bg-sunken border border-line rounded-control text-[11px] text-ink-soft font-mono text-left overflow-x-auto max-h-24">
                {this.state.error.toString()}
              </div>
            )}

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="w-full sm:w-auto px-4 py-2 bg-warn-soft border border-warn-line
                  hover:bg-warn-soft/80 text-warn-ink rounded-control text-xs font-semibold transition"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:w-auto px-4 py-2 bg-brand hover:bg-brand-strong text-white rounded-control text-xs font-semibold transition"
              >
                Reload Component
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="w-full sm:w-auto px-4 py-2 bg-panel border border-line-strong hover:bg-sunken text-ink-soft rounded-control text-xs font-semibold transition"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
