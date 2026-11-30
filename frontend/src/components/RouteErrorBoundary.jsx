import { Component, Suspense, lazy } from 'react';
import { useLocation } from 'react-router-dom';
// Loaded on demand so the error screen (and its full layout) never joins the
// initial bundle on a healthy visit.
const ErrorPage = lazy(() => import('../pages/ErrorPage'));

class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Route rendering failed:', error, info);
  }

  componentDidUpdate(previousProps) {
    if (this.state.error && previousProps.locationKey !== this.props.locationKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const isChunkError = /ChunkLoadError|Loading chunk|dynamically imported module|module script|Importing a module script/i.test(`${this.state.error.name} ${this.state.error.message}`);
    const kind = !navigator.onLine ? 'offline' : isChunkError ? 'chunk' : 'application';
    // Reload also replaces React.lazy's cached rejection and stale deployment chunks.
    return (
      <Suspense fallback={<div role="status" className="grid min-h-screen place-items-center bg-white text-sm text-dark-600">Memuat halaman...</div>}>
        <ErrorPage kind={kind} onRetry={() => window.location.reload()} />
      </Suspense>
    );
  }
}

export default function RouteErrorBoundary({ children }) {
  const { pathname, search } = useLocation();
  return <ErrorBoundary locationKey={`${pathname}${search}`}>{children}</ErrorBoundary>;
}
