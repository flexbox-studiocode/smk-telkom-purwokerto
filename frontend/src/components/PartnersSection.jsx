import { useState } from 'react';
import bg from '../assets/responsive/partners-1847.webp';
import bg960 from '../assets/responsive/partners-960.webp';
import bg1440 from '../assets/responsive/partners-1440.webp';
import decoLeft from '../assets/landing/partners-deco-left.png';
import decoRight from '../assets/landing/partners-deco-right.png';
import { mitraIndustri } from '../data/dummyData';
import { useLanguage } from '../context/LanguageContext';

const accents = [
  { src: decoLeft, width: 1505, height: 251, edge: 'left-0', inset: 'max-sm:left-1' },
  { src: decoRight, width: 1480, height: 252, edge: 'right-0', inset: 'max-sm:right-1' },
];

const PartnersSection = ({ items = mitraIndustri, animated = true, variant = 'default' }) => {
  const home = variant === 'home';
  const marquee = animated;
  const { t, language } = useLanguage();
  const [paused, setPaused] = useState(false);

  return (
    <>
      <section id="mitra" aria-labelledby="mitra-title" data-paused={paused} className="relative w-full overflow-hidden">
        <h2 id="mitra-title" className="sr-only">{t('Mitra Industri')}</h2>
        <img
          src={bg}
          srcSet={`${bg960} 960w, ${bg1440} 1440w, ${bg} 1847w`}
          sizes="(min-width: 64rem) max(100vw, 57.9451rem), (min-width: 40rem) max(100vw, 50.702rem), max(100vw, 43.4588rem)"
          width={1847}
          height={255}
          loading="lazy"
          decoding="async"
          alt=""
          aria-hidden="true"
          className={`${marquee ? 'h-28' : 'h-36'} w-full object-cover ${home || !marquee ? 'sm:h-36' : 'sm:h-28'} lg:h-32`}
        />
        {accents.map(({ src, width, height, edge, inset }) => (
          <div key={src} aria-hidden="true" className={`pointer-events-none absolute inset-y-0 ${edge} ${inset} z-10 w-max select-none max-sm:inset-y-3 max-sm:w-9 max-sm:overflow-hidden`}>
            <img
              src={src}
              width={width}
              height={height}
              loading="lazy"
              decoding="async"
              alt=""
              className={`h-full w-auto max-w-none max-sm:absolute ${edge}`}
            />
          </div>
        ))}

        <div className={marquee ? 'absolute inset-y-0 inset-x-9 flex items-center overflow-hidden max-sm:[mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%_-_12px),transparent)] sm:inset-x-24 lg:inset-x-28' : 'absolute inset-y-0 inset-x-9 grid items-center sm:inset-x-12 lg:inset-x-24'}>
          <div id="mitra-logo-track" className={marquee ? 'partners-marquee flex w-max shrink-0' : `grid w-full grid-cols-3 items-center justify-items-center gap-3 py-4 sm:gap-4 sm:py-6 ${home ? 'sm:grid-cols-4 lg:grid-cols-7' : 'md:grid-cols-6'} md:gap-6`}>
            {(marquee ? [0, 1, 2, 3] : [0]).map((copyIndex) => (
              <div
                key={copyIndex}
                aria-hidden={copyIndex > 0 || undefined}
                className={marquee ? 'flex shrink-0 items-center gap-4 px-2 sm:gap-14 sm:px-7' : 'contents'}
              >
                {items.map((mitra) => (
                  <div key={mitra.name} className={`contents max-sm:grid max-sm:h-10 max-sm:place-items-center ${marquee ? 'max-sm:w-20' : 'max-sm:w-full max-sm:min-w-0'}`}>
                    <img
                      src={mitra.logo}
                      alt={copyIndex === 0 ? mitra.name : ''}
                      className={`${mitra.size} ${marquee ? '' : 'max-w-full'} w-auto shrink-0 object-contain max-sm:h-auto max-sm:max-h-8 max-sm:max-w-full`}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        {marquee && <button type="button" onClick={() => setPaused(value => !value)} aria-controls="mitra-logo-track" aria-pressed={paused} aria-label={language === 'en' ? 'Pause partner animation' : 'Jeda animasi mitra'} className="sr-only focus:not-sr-only focus:absolute focus:bottom-2 focus:right-2 focus:z-20 focus:rounded-full focus:bg-white focus:px-4 focus:py-3 focus:text-primary focus:outline-2 focus:outline-primary">
          {language === 'en' ? 'Pause partner animation' : 'Jeda animasi mitra'}
        </button>}
      </section>
    </>
  );
};

export default PartnersSection;
