import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected view error occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[UI ErrorBoundary]', { error, componentStack: info?.componentStack });
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="card bg-base-100 border border-error/30 shadow-sm max-w-lg mx-auto my-8">
          <div className="card-body gap-3">
            <div className="flex items-center gap-2 text-error font-semibold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{this.props.title || 'Something went wrong in this section'}</span>
            </div>
            <p className="text-sm text-base-content/70">{this.state.errorMessage}</p>
            <div className="card-actions justify-end">
              <button type="button" className="btn btn-sm btn-primary gap-1.5" onClick={this.handleReset}>
                <RotateCcw className="w-4 h-4" />
                Retry
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
