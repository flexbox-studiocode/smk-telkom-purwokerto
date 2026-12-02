import ribbon from '../assets/landing/ribbon-divider.png';

// Static decorative ribbon only. Animated marquees use the shared WaveMarquee.
const RibbonDivider = ({ className = '' }) => (
  <div data-ribbon-accent aria-hidden="true" className={`pointer-events-none py-6 sm:py-10 ${className}`}>
    {/* Phones: a floor height crops the ribbon's centre instead of shrinking the motif to ~10px specks. */}
    <div className="relative aspect-[1847/146] min-h-[clamp(2.75rem,13vw,3.5rem)] w-full overflow-hidden">
      <img src={ribbon} alt="" className="absolute inset-0 h-full w-full select-none object-cover" />
    </div>
  </div>
);

export default RibbonDivider;
