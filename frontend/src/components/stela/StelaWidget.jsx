import { useLanguage } from '../../context/LanguageContext';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
// Satu karakter, tiga varian: logo asli (tombol), ajakan (pengingat), ramah (header chat).
const maskot = '/assets/branding/nexa-mark.png';
const ikonPengingat = '/assets/branding/nexa-popup.webp';
const ikonHeader = '/assets/branding/nexa-chat.webp';

const StelaChat = lazy(() => import('./StelaChat'));

// Gelembung chat yang mengambang di seluruh halaman publik. Sengaja tidak
// dipasang di /stela karena di sana chat-nya sudah jadi isi halaman.
const REMINDER_DISMISSED_KEY = 'stela-reminder-dismissed-at';
const REMINDER_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const REMINDER_SEEN_KEY = 'stela-reminder-seen';
const REMINDER_DELAY_MS = 1500;
const REMINDER_VISIBLE_MS = 10000;

// Pengingat tampil sekali per sesi tab; widget dipasang ulang tiap pindah halaman.
const sudahDilihat = () => {
  try { return window.sessionStorage.getItem(REMINDER_SEEN_KEY) === '1'; } catch { return false; }
};
const tandaiDilihat = () => {
  try { window.sessionStorage.setItem(REMINDER_SEEN_KEY, '1'); } catch { /* no-op */ }
};

const StelaWidget = () => {
  const { t } = useLanguage();
  const [terbuka, setTerbuka] = useState(false);
  const [pernahDibuka, setPernahDibuka] = useState(false);
  const [reminderVisible, setReminderVisible] = useState(false);
  const triggerRef = useRef(null);
  const rootRef = useRef(null);
  const reminderRef = useRef(null);
  const [scrolling, setScrolling] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname === '/stela' || pathname === '/nexa' || sudahDilihat()) return undefined;
    let dismissedAt = 0;
    try {
      dismissedAt = Number.parseInt(window.localStorage.getItem(REMINDER_DISMISSED_KEY) || '0', 10) || 0;
    } catch {
      // Continue without persistence when storage is unavailable.
    }
    if (Date.now() - dismissedAt < REMINDER_COOLDOWN_MS) return undefined;

    let timer;
    // Ditahan selama sedang disorot atau difokus, supaya tidak hilang saat akan diklik.
    const sembunyikan = () => {
      if (reminderRef.current?.matches(':hover, :focus-within')) timer = window.setTimeout(sembunyikan, REMINDER_VISIBLE_MS);
      else setReminderVisible(false);
    };
    timer = window.setTimeout(() => {
      const typing = document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
      if (sudahDilihat() || typing || document.visibilityState !== 'visible') return;
      tandaiDilihat();
      setReminderVisible(true);
      timer = window.setTimeout(sembunyikan, REMINDER_VISIBLE_MS);
    }, REMINDER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  // On phones the 56px bubble sits over reading text, so it steps aside while the page scrolls.
  useEffect(() => {
    let timer;
    const onScroll = () => {
      if (rootRef.current?.contains(document.activeElement)) return;
      setScrolling(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScrolling(false), 600);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (pathname !== '/ekstrakurikuler') return undefined;
    const filters = document.getElementById('ekstrakurikuler-filters');
    if (!filters) return undefined;
    const observer = new IntersectionObserver(([entry]) => setFilterVisible(entry.isIntersecting));
    observer.observe(filters);
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    const footerBar = document.querySelector('.footer-bottom-bar');
    if (!footerBar || !rootRef.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting));
    observer.observe(footerBar);
    return () => observer.disconnect();
  }, [pathname]);

  if (pathname === '/stela' || pathname === '/nexa') return null;

  const bukaPengingat = () => {
    tandaiDilihat();
    setReminderVisible(false);
    setPernahDibuka(true);
    setTerbuka(true);
  };

  const tutupPengingat = (event) => {
    try { window.localStorage.setItem(REMINDER_DISMISSED_KEY, String(Date.now())); } catch { /* no-op */ }
    setReminderVisible(false);
    // Hanya pengguna keyboard yang dikembalikan ke tombol chat; fokus setelah ketukan akan menahan tombol saat halaman digulir.
    if (event.detail === 0) triggerRef.current?.focus();
  };

  return (
    <div ref={rootRef} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !terbuka) return;
      event.preventDefault();
      setTerbuka(false);
      triggerRef.current?.focus();
    }} className={`fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 transition-[transform,opacity] duration-200 motion-reduce:transition-none sm:bottom-6 sm:right-6 ${reminderVisible && !terbuka ? 'max-sm:flex-row max-sm:items-center' : ''} ${scrolling && !terbuka ? 'max-sm:pointer-events-none max-sm:translate-y-6 max-sm:opacity-0' : ''} ${pathname === '/ekstrakurikuler' && filterVisible && !terbuka ? 'max-sm:invisible max-sm:pointer-events-none' : ''}`}>
      {reminderVisible && !terbuka && (
        <aside ref={reminderRef} aria-label={t('Pengingat NEXA')} className={`motion-nexa-popup relative w-[min(18rem,calc(100vw-5.75rem))] sm:w-[min(18rem,calc(100vw-2rem))] motion-reduce:animate-none ${footerVisible ? 'max-sm:hidden' : ''}`}>
          <button type="button" onClick={bukaPengingat} className="flex w-full items-center gap-3 rounded-2xl border border-dark-200 bg-white py-2.5 pl-3 pr-10 text-left shadow-card transition-colors hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
            <img src={ikonPengingat} alt="" aria-hidden="true" width="188" height="192" className="h-10 w-10 shrink-0 sm:h-12 sm:w-12 object-contain" />
            <span className="min-w-0">
              <span className="block font-heading text-[13px] font-bold leading-snug text-dark-900">{t('Ada yang ingin kamu tanyakan?')}</span>
              <span className="mt-1 block text-xs leading-snug text-dark-600">{t('NEXA siap membantu!')}</span>
            </span>
          </button>
          <button type="button" onClick={tutupPengingat} aria-label={t('Tutup pengingat NEXA')} className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full text-dark-500 transition-colors hover:bg-dark-100 hover:text-dark-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X className="h-4 w-4" aria-hidden="true" /></button>
        </aside>
      )}

      {pernahDibuka && (
        <div id="stela-widget-panel" role="region" aria-labelledby="stela-widget-title" className={`${terbuka ? 'motion-chat-enter flex' : 'hidden'} max-h-[calc(100dvh-9.5rem)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl shadow-card sm:max-h-[calc(100dvh-10.5rem)] lg:max-h-[calc(100dvh-12rem)]`}>
          <div className="flex shrink-0 items-center gap-2.5 bg-primary px-4 py-1.5">
            {/* Asetnya sudah berlatar merah; bayangan putih tipis memisahkannya dari header tanpa latar tambahan. */}
            <img src={ikonHeader} alt="" aria-hidden="true" width="192" height="192" className="h-10 w-10 shrink-0 object-contain [filter:drop-shadow(0_0_1px_rgb(255_255_255/0.9))]" />
            <span id="stela-widget-title" className="min-w-0 flex-1 font-heading text-sm font-bold text-white">NEXA AI</span>
            {/* mousedown tidak memindahkan fokus: blur kolom formulir memunculkan pesan galat, panel memanjang ke atas,
                dan tombol ini bergeser sebelum klik selesai sehingga ketukan pertama gagal menutup. */}
            <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setTerbuka(false); triggerRef.current?.focus(); }} aria-label={t('Tutup obrolan NEXA')} className="rounded-full p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <Suspense fallback={<div role="status" className="flex h-96 items-center justify-center bg-white text-xs text-dark-600">{t("Memuat obrolan...")}</div>}>
            <StelaChat focusInput={terbuka} className="min-h-0 h-96 max-h-[calc(100dvh-12.75rem)] rounded-none border-0 sm:max-h-[calc(100dvh-13.75rem)] lg:max-h-[calc(100dvh-15.25rem)]" kelasPraChat="min-h-0 max-h-[calc(100dvh-12.75rem)] rounded-none border-0 sm:max-h-[calc(100dvh-13.75rem)] lg:max-h-[calc(100dvh-15.25rem)]" />
          </Suspense>
        </div>
      )}

      <button
        type="button"
        ref={triggerRef}
        onClick={() => {
          tandaiDilihat();
          setReminderVisible(false);
          setPernahDibuka(true);
          setTerbuka((open) => !open);
        }}
        aria-expanded={terbuka}
        aria-controls="stela-widget-panel"
        aria-label={t(terbuka ? 'Tutup obrolan NEXA' : 'Buka obrolan dengan NEXA')}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-card transition-transform sm:h-14 sm:w-14 duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:scale-100"
      >
        {terbuka ? <X aria-hidden="true" className="h-6 w-6" /> : <img src={maskot} alt="" aria-hidden="true" width="40" height="40" className="h-9 w-9 object-contain sm:h-10 sm:w-10" />}
      </button>
    </div>
  );
};

export default StelaWidget;
