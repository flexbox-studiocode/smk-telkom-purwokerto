import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { getHallOfFame } from '../../services/hallOfFameService';
import HallOfFameCard from './HallOfFameCard';
import { getHallOfFamePerPage, getVisibleHallOfFame } from './hallOfFameCarousel';
import PrestasiHallDecoration from '../prestasi/PrestasiHallDecoration';
import star from '../../assets/prestasi-remake/AntDesignStarFilled.svg';
import previousIcon from '../../assets/prestasi-remake/Group65.svg';

const HallOfFameSection = () => {
  const { t } = useLanguage();
  const [items, setItems] = useState([]);
  const [slide, setSlide] = useState(0);
  const [perPage, setPerPage] = useState(() => (typeof window === 'undefined' ? 3 : getHallOfFamePerPage(window.innerWidth)));
  const [container, setContainer] = useState(null);

  useEffect(() => {
    let active = true;
    getHallOfFame({ limit: 50 }).then(({ data }) => {
      if (active) setItems(data);
    }).catch(() => {
      if (active) setItems([]);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const tablet = window.matchMedia('(min-width: 640px)');
    const update = () => setPerPage(getHallOfFamePerPage(window.innerWidth));
    update();
    desktop.addEventListener('change', update);
    tablet.addEventListener('change', update);
    return () => { desktop.removeEventListener('change', update); tablet.removeEventListener('change', update); };
  }, []);

  // Satu slide = maksimal `perPage` kartu (desktop 3, tablet 2, mobile 1).
  const { slideCount, currentSlide, shown } = getVisibleHallOfFame(items, perPage, slide);
  const canMove = slideCount > 1;
  const move = (step) => {
    if (!canMove) return;
    setSlide((current) => Math.min(Math.max(Math.min(current, slideCount - 1) + step, 0), slideCount - 1));
  };

  // Navigasi sentuh (swipe kiri/kanan) memakai mekanisme slide yang sama.
  useEffect(() => {
    if (!container) return undefined;
    let startX = null;
    const onTouchStart = (event) => { startX = event.touches[0]?.clientX ?? null; };
    const onTouchEnd = (event) => {
      if (startX === null) return;
      const delta = (event.changedTouches[0]?.clientX ?? startX) - startX;
      startX = null;
      if (Math.abs(delta) < 40) return;
      move(delta < 0 ? 1 : -1);
    };
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchend', onTouchEnd);
    };
  });

  return (
    <section id="hall-of-fame" aria-labelledby="hall-of-fame-title" className="relative isolate overflow-hidden bg-[#cd091d] py-6 font-[family-name:var(--font-poppins)] [container-type:inline-size] lg:pb-[1.6811cqw] lg:pt-[1.3015cqw]">
      <PrestasiHallDecoration />
      <h2 id="hall-of-fame-title" className="relative flex items-center justify-center gap-2 text-2xl font-extrabold leading-tight text-white lg:gap-[0.4338cqw] lg:text-[2.603cqw]">
        <span aria-hidden="true" className="relative block size-6 lg:size-[2.17cqw]"><img src={star} alt="" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-12 scale-[0.6] lg:scale-[calc(100cqw/1844px)]" /></span>
        {t('Hall of Fame')}
        <span aria-hidden="true" className="relative block size-6 lg:size-[2.17cqw]"><img src={star} alt="" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 scale-[0.6] lg:scale-[calc(100cqw/1844px)]" /></span>
      </h2>
      {items.length ? (
        <div className="relative mx-auto mt-6 w-[92%] max-w-[1512px] lg:mt-[1.3557cqw] lg:w-[82%]">
          <div id="hall-of-fame-cards" ref={setContainer} role="group" aria-roledescription={t('Karusel')} aria-label={t('Hall of Fame')} tabIndex={canMove ? 0 : undefined} onKeyDown={(event) => {
            if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1);
          }} className="mx-auto flex w-[75%] items-stretch justify-center gap-5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-[80%] lg:w-full lg:gap-[3.1453cqw]">
            {shown.map((person) => <HallOfFameCard key={person.id} person={person} variant="public" origin="/" />)}
          </div>
          {canMove && [-1, 1].map((step) => <button key={step} type="button" onClick={() => move(step)} disabled={!canMove || (step < 0 ? currentSlide === 0 : currentSlide >= slideCount - 1)} aria-controls="hall-of-fame-cards" aria-label={t(step < 0 ? 'Alumni sebelumnya' : 'Alumni berikutnya')} className={`absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-default disabled:opacity-60 lg:size-[3.9046cqw] ${step < 0 ? 'left-0 lg:-left-[0.1627cqw]' : 'right-0 lg:-right-[0.1627cqw]'}`}><span className={`relative block size-full ${step > 0 ? 'rotate-180' : ''}`}><img src={previousIcon} alt="" aria-hidden="true" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 scale-[0.55] lg:scale-[calc(100cqw/1844px)]" /></span></button>)}
          <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{`${currentSlide + 1}/${slideCount}: ${shown.map((person) => person.nama).join(', ')}`}</p>
        </div>
      ) : <p className="relative py-8 text-center text-sm text-white">{t('Profil alumni belum tersedia.')}</p>}
    </section>
  );
};

export default HallOfFameSection;