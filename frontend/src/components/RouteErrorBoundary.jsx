import { Component, Suspense, lazy } from 'react';
import { useLocation } from 'react-router-dom';
import { isChunkLoadError, isReloadPending, reloadOnceForStaleChunk } from '../utils/staleChunkReload';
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
    // A stale chunk from a previous deploy recovers with one automatic reload.
    if (isChunkLoadError(error) && reloadOnceForStaleChunk()) this.setState({ reloading: true });
  }

  componentDidUpdate(previousProps) {
    if (this.state.error && previousProps.locationKey !== this.props.locationKey) {
      this.setState({ error: null, reloading: false });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const loading = <div role="status" className="grid min-h-screen place-items-center bg-white text-sm text-dark-600">Memuat halaman...</div>;
    if (this.state.reloading || isReloadPending()) return loading;
    const kind = !navigator.onLine ? 'offline' : isChunkLoadError(this.state.error) ? 'chunk' : 'application';
    // Reload also replaces React.lazy's cached rejection and stale deployment chunks.
    return (
      <Suspense fallback={loading}>
        <ErrorPage kind={kind} onRetry={() => window.location.reload()} />
      </Suspense>
    );
  }
}

export default function RouteErrorBoundary({ children }) {
  const { pathname, search } = useLocation();
  return <ErrorBoundary locationKey={`${pathname}${search}`}>{children}</ErrorBoundary>;
}
