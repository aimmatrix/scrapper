"use client";

import React from "react";

type Props = {
  children: React.ReactNode;
  onReset?: () => void;
  fallbackTitle?: string;
};

type State = {
  hasError: boolean;
  error: Error | null;
};

/**
 * ErrorBoundary — catches render errors in children and displays a friendly
 * recovery card with a Reset button.
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-md border border-neutral-200 bg-white px-4 py-5 text-sm shadow-sm">
          <h3 className="font-medium text-neutral-900">
            {this.props.fallbackTitle ?? "Something went wrong on this row"}
          </h3>
          {this.state.error?.message && (
            <p className="mt-1 text-neutral-600">{this.state.error.message}</p>
          )}
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-3 inline-flex items-center rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 active:bg-neutral-100"
          >
            Reset
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
