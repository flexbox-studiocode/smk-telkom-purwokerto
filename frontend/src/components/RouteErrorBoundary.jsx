import { Component, Suspense, lazy } from 'react';
import { useLocation } from 'react-router-dom';
import { RELOAD_PENDING_MS, isChunkLoadError, isReloadPending, reloadOnceForStaleChunk } from '../utils/staleChunkReload';
import { classifyRouteError } from '../utils/lazyRetry';
// Loaded on demand so the error screen (and its full layout) never joins the
// initial bundle on a healthy visit.
const ErrorPage = lazy(() => import('../pages/ErrorPage'));

class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Diagnostik teknis hanya ke console: pengguna melihat layar sederhana,
    // pengembang bisa membedakan chunk hilang, jaringan, dan exception runtime.
    const kind = classifyRouteError(error);
    console.error(`[RouteError:${kind}] halaman gagal dirender`, {
      kind,
      message: error?.message,
      name: error?.name,
      online: typeof navigator === 'undefined' ? null : navigator.onLine,
      location: typeof window === 'undefined' ? null : `${window.location.pathname}${window.location.search}`,
      componentStack: info?.componentStack?.split('\n').slice(0, 8).join('\n'),
    });
    // A stale chunk from a previous deploy recovers with one automatic reload.
    if (isChunkLoadError(error)) reloadOnceForStaleChunk();
    if (!isReloadPending()) return;
    // Show the loading state now; if the page is still here once the reload window
    // passes (the user stayed on a beforeunload prompt), render the retry screen.
    this.forceUpdate();
    clearTimeout(this.recheck);
    this.recheck = setTimeout(() => this.forceUpdate(), RELOAD_PENDING_MS);
  }

  componentDidUpdate(previousProps) {
    if (this.state.error && previousProps.locationKey !== this.props.locationKey) {
      this.setState({ error: null });
    }
  }

  componentWillUnmount() {
    clearTimeout(this.recheck);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const loading = <div role="status" className="grid min-h-screen place-items-center bg-white text-sm text-dark-600">Memuat halaman...</div>;
    if (isReloadPending()) return loading;
    const kind = classifyRouteError(this.state.error);
    // Reload also replaces React.lazy's cached rejection and stale deployment chunks.
    return (
      <Suspense fallback={loading}>
        <ErrorPage
          kind={kind}
          detail={import.meta.env.DEV ? `${this.state.error?.name || 'Error'}: ${this.state.error?.message || 'tanpa pesan'}` : undefined}
          onRetry={() => window.location.reload()}
        />
      </Suspense>
    );
  }
}

export default function RouteErrorBoundary({ children }) {
  const { pathname, search } = useLocation();
  return <ErrorBoundary locationKey={`${pathname}${search}`}>{children}</ErrorBoundary>;
}
