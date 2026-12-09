import { lazy } from 'react';
import { isChunkLoadError } from './staleChunkReload';

// Gangguan jaringan sesaat (Wi-Fi putus sebentar, dev server re-optimize,
// deploy baru) boleh dicoba ulang sekali. Kegagalan yang tetap (modul memang
// tidak ada) langsung dilempar supaya error boundary bisa menampilkan layar
// Muat Ulang, bukan retry tanpa batas.
const RETRY_DELAY_MS = 400;

const isTransientImportError = (error) => {
  const message = `${error?.name} ${error?.message}`;
  return isChunkLoadError(error) || /Failed to fetch|NetworkError|ERR_NETWORK|504|Outdated Optimize Dep/i.test(message);
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function lazyWithRetry(factory, { retries = 1 } = {}) {
  return lazy(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await factory();
      } catch (error) {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (attempt >= retries || offline || !isTransientImportError(error)) throw error;
        await wait(RETRY_DELAY_MS);
      }
    }
  });
}

// Pengelompokan aman untuk layar error. Detail teknis hanya untuk console/dev,
// bukan untuk pengguna publik.
export const classifyRouteError = (error) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  if (isChunkLoadError(error)) return 'chunk';
  return 'application';
};
