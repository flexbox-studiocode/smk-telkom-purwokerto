import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Link, useNavigate } from 'react-router-dom';
import './StelaAISection.css';

// The artwork is a single raster, so its "Ask NEXA" button is baked into the image. The link below is an
// invisible overlay on that button (percent of the image: left, top, width, height) so only the CTA navigates.
// Mobile (<768px) and desktop use different artwork, hence two boxes per language.
const CTA_BOX = {
  id: { mobile: [6.15, 88.8, 87.7, 8.07], desktop: [5.46, 71.3, 26.55, 11.7] },
  en: { mobile: [7.71, 87.24, 84.57, 7.81], desktop: [5.46, 71.3, 26.55, 11.7] },
};
// The arrow inside each button, with white margin on its right for the touch nudge.
const ARROW_BOX = {
  id: { mobile: [79.69, 90.63, 8.4, 4.3], desktop: [27.99, 73.76, 3.27, 6.9] },
  en: { mobile: [71.19, 88.93, 8.69, 4.36], desktop: [22.65, 73.48, 3.27, 7.04] },
};
const boxVars = ([left, top, width, height], key) => ({ [`--${key}l`]: `${left}%`, [`--${key}t`]: `${top}%`, [`--${key}w`]: `${width}%`, [`--${key}h`]: `${height}%` });
// CSS background size/position that makes an element covering `box` show exactly that part of the artwork.
const crop = ([left, top, width, height]) => [`${10000 / width}% ${10000 / height}%`, `${left / (100 - width) * 100}% ${top / (100 - height) * 100}%`];
const pressVars = (locale) => Object.fromEntries([['mobile', 'm'], ['desktop', 'd']].flatMap(([device, key]) => {
  const [left, top, width, height] = CTA_BOX[locale][device];
  const arrow = ARROW_BOX[locale][device];
  const [size, pos] = crop(CTA_BOX[locale][device]);
  const [asize, apos] = crop(arrow);
  return Object.entries({ size, pos, asize, apos, al: `${(arrow[0] - left) / width * 100}%`, at: `${(arrow[1] - top) / height * 100}%`, aw: `${arrow[2] / width * 100}%`, ah: `${arrow[3] / height * 100}%` })
    .map(([name, value]) => [`--${key}-${name}`, value]);
}));
const DESKTOP_RING = { id: ['#ca0b19', '#b9040f', '#960309'], en: ['#d10714', '#c5020b', '#a30309'] };
// Long enough to see a quick tap press in before the route changes.
const TAP_NAVIGATE_DELAY = 160;

// Shared by the public page layout and the announcements help card.
const StelaAISection = ({ variant = 'default', className, containerClassName }) => {
  const { language } = useLanguage();
  const locale = language === 'en' ? 'en' : 'id';
  const english = locale === 'en';
  const asset = `/assets/branding/nexa-${locale}`;
  const navigate = useNavigate();
  const artwork = useRef(null);
  const timer = useRef(null);
  const [touchArt, setTouchArt] = useState(null);
  // 'hold' while a finger rests on the button, 'tap' once it was activated.
  const [pressed, setPressed] = useState(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const [ringFrom, ringMid, ringTo] = DESKTOP_RING[locale];

  const prepareTouch = (event) => {
    const source = event.pointerType === 'mouse' ? null : artwork.current?.currentSrc;
    setTouchArt(source || null);
    if (source) setPressed('hold');
  };
  // A scroll that starts on the button cancels the pointer; lifting the finger fires leave.
  const release = () => setPressed(null);
  const pressThenNavigate = (event) => {
    if (!touchArt || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    event.preventDefault();
    setPressed('tap');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setPressed(null); navigate('/nexa'); }, TAP_NAVIGATE_DELAY);
  };
  const sizes = variant === 'prestasi'
    ? '(min-width: 1844px) 1683px, (min-width: 1024px) 91.27vw, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)'
    : '(min-width: 1280px) 1216px, (min-width: 1024px) calc(100vw - 64px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)';

  return (
    <section id="nexa" aria-label={english ? 'Ask NEXA' : 'Tanya NEXA'} className={className ?? 'bg-white py-6 lg:py-8'}>
      <div className={containerClassName ?? (variant === 'prestasi' ? 'mx-auto w-[calc(100%-2rem)] max-w-[1683px] sm:w-[calc(100%-3rem)] lg:w-[91.27%]' : 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8')}>
        <div className="relative rounded-3xl">
          <picture>
            <source media="(max-width: 767px)" srcSet={`${asset}-mobile-480.webp 480w, ${asset}-mobile-768.webp 768w, ${asset}-mobile-1024.webp 1024w`} sizes="(min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)" width="1024" height="1536" />
            <img ref={artwork} src={`${asset}-desktop-1540.webp`} srcSet={`${asset}-desktop-960.webp 960w, ${asset}-desktop-1540.webp 1540w, ${asset}-desktop-2172.webp 2172w`} sizes={sizes} width="2172" height="724" alt={english ? 'Ask NEXA anything. Get answers about study programs, facilities, achievements, and admissions at SMK Telkom Purwokerto.' : 'Tanyakan apa saja ke NEXA. Tanya seputar jurusan, fasilitas, prestasi, dan pendaftaran SMK Telkom Purwokerto.'} loading="lazy" decoding="async" className="block h-auto w-full" />
          </picture>
          <Link
            to="/nexa"
            aria-label={english ? 'Ask NEXA Now' : 'Tanya NEXA Sekarang'}
            onPointerDown={prepareTouch}
            onPointerCancel={release}
            onPointerLeave={release}
            onClick={pressThenNavigate}
            data-touch={touchArt ? '' : undefined}
            data-pressed={pressed ?? undefined}
            style={{ ...boxVars(CTA_BOX[locale].mobile, 'm'), ...boxVars(CTA_BOX[locale].desktop, 'd') }}
            className="nexa-cta absolute left-[var(--ml)] top-[var(--mt)] h-[var(--mh)] w-[var(--mw)] rounded-[1.25rem] transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:left-[var(--dl)] md:top-[var(--dt)] md:h-[var(--dh)] md:w-[var(--dw)]"
          >
            {touchArt && (
              <span aria-hidden="true" className="nexa-cta-press" style={{ ...pressVars(locale), '--art': `url("${touchArt}")`, '--d-from': ringFrom, '--d-mid': ringMid, '--d-to': ringTo }}>
                <span className="nexa-cta-face"><span className="nexa-cta-arrow" /></span>
              </span>
            )}
          </Link>
        </div>
        <div className="sr-only">
          <h2>{english ? 'Ask NEXA anything' : 'Tanyakan apa saja ke NEXA'}</h2>
          <p>{english ? 'I enjoy coding and building apps. Which program should I choose?' : 'Aku suka coding dan membuat aplikasi. Jurusan apa yang cocok?'}</p>
          <p>{english ? 'Try Software Engineering (RPL). You will learn programming, web development, and app development.' : 'Coba Rekayasa Perangkat Lunak (RPL). Kamu akan belajar pemrograman, pengembangan web, dan aplikasi.'}</p>
        </div>
      </div>
    </section>
  );
};

export default StelaAISection;
