// After a deploy, an already-open tab still points at the previous build's hashed chunks,
// which the new deploy removed. One reload fetches the current HTML (served with
// must-revalidate) and therefore the current chunks.
const KEY = 'stale-chunk-reload-at';
// ponytail: at most one automatic reload per window per tab; a failure that survives the
// reload is a broken deploy or network, so the caller shows the retry screen instead of looping.
const WINDOW_MS = 5 * 60 * 1000;

// While a reload is underway, error boundaries show a loading state rather than an error screen.
// It expires because the reload may never happen: forms with unsaved data (PPDB, admin settings)
// ask via beforeunload, and the user may choose to stay; they then get the retry screen.
export const RELOAD_PENDING_MS = 10 * 1000;
let pendingAt = -Infinity;
export const isReloadPending = (now = Date.now()) => now - pendingAt < RELOAD_PENDING_MS;

export const isChunkLoadError = (error) =>
  /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|module script|Importing a module script|Unable to preload CSS/i.test(`${error?.name} ${error?.message}`);

// Returns true when a reload was started.
export function reloadOnceForStaleChunk({ storage = globalThis.sessionStorage, location = globalThis.location, now = Date.now(), online = globalThis.navigator?.onLine !== false } = {}) {
  if (!online) return false;
  try {
    const last = Number(storage.getItem(KEY)) || 0;
    if (now - last < WINDOW_MS) return false;
    storage.setItem(KEY, String(now));
  } catch {
    return false; // No storage means no loop guard: never auto-reload.
  }
  pendingAt = now;
  location.reload();
  return true;
}
