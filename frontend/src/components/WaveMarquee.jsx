import { useId, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { useLanguage } from '../context/LanguageContext';
import { loopDistance, wavePath } from '../utils/waveMarquee';
import ribbon from '../assets/landing/wave-ribbon.svg';
import tourRibbonBack from '../assets/fasilitas/campus/tour-ribbon-back.svg';
import rocket from '../assets/landing/wave-rocket.svg';
import award from '../assets/landing/wave-award.svg';
import bulb from '../assets/landing/wave-bulb.svg';
import './HomeMotion.css';

const items = [
  { label: 'NEXT GENERATION', icon: rocket, width: 46.9967, height: 46.9931 },
  { label: 'GLOBAL TECHNOPRENEUR', icon: award, width: 54.5356, height: 57.4592 },
  { label: 'AKREDITASI A', icon: bulb, width: 64.0013, height: 65.5526 },
];
const copies = [0, 1, 2, 3, 4, 5];
const mobileQuery = '(width < 40rem)';
const mobileCurve = 'C 140 70 250 54 400 39';
const mobileBand = `M 0 31 ${mobileCurve} v 32 C 250 86 140 102 0 63 Z`;
const mobilePath = `M -800 -191.857 L 0 31 ${mobileCurve} L 1400 -61`;

function WaveTrack({ pathId, center, baseline, gap, iconScale = 1, labels }) {
  return (
    <>
      <defs>
        <path id={pathId} d={center} transform={`translate(0 ${baseline})`} />
        <path data-wave-center d={center} />
      </defs>
      <g opacity="0">{labels.map(label => <text key={label} data-wave-measure>{label}</text>)}</g>
      {copies.map(copy => (
        <g key={copy}>
          <text><textPath data-wave-text href={`#${pathId}`}>
            {labels.map((label, index) => <tspan key={label} dx={index ? gap : 0}>{label}</tspan>)}
          </textPath></text>
          {items.map(item => {
            const width = item.width * iconScale;
            const height = item.height * iconScale;
            return <g key={item.label} data-wave-icon><image href={item.icon} x={-width / 2} y={-height / 2} width={width} height={height} /></g>;
          })}
        </g>
      ))}
    </>
  );
}

export default function WaveMarquee() {
  const { t, language } = useLanguage();
  const ref = useRef(null);
  const pathId = `wave-${useId().replace(/:/g, '')}`;
  const labels = items.map(item => t(item.label));

  useLayoutEffect(() => {
    const root = ref.current;
    const media = gsap.matchMedia();
    let disposed = false;
    let refit = () => {};
    // fonts.ready can resolve before the 800 weight is requested, so measure only after it is loaded.
    const canvasStyle = getComputedStyle(root.querySelector('svg'));
    Promise.all([document.fonts.load(`${canvasStyle.fontWeight} ${canvasStyle.fontSize} ${canvasStyle.fontFamily}`), document.fonts.ready]).then(() => {
      if (disposed) return;
      const setup = () => media.add({ mobile: mobileQuery, motion: '(prefers-reduced-motion: no-preference)', reduced: '(prefers-reduced-motion: reduce)' }, ({ conditions }) => {
        const canvas = root.querySelector(conditions.mobile ? '.home-wave-canvas--mobile' : '.home-wave-canvas--desktop');
        const gap = conditions.mobile ? 46 : 140;
        const speed = conditions.mobile ? 38 : 85;
        const path = canvas.querySelector('[data-wave-center]');
        const length = path.getTotalLength();
        const widths = [...canvas.querySelectorAll('[data-wave-measure]')].map(node => node.getComputedTextLength());
        const starts = widths.map((_, index) => widths.slice(0, index).reduce((sum, width) => sum + width + gap, 0));
        const period = widths.reduce((sum, width) => sum + width + gap, 0);
        const texts = [...canvas.querySelectorAll('[data-wave-text]')];
        const icons = [...canvas.querySelectorAll('[data-wave-icon]')];
        // Cache geometry once; each frame only writes SVG offsets and transforms.
        const samples = Array.from({ length: Math.ceil(length) + 1 }, (_, index) => path.getPointAtLength(index));
        const phase = { distance: 0 };
        const paint = () => {
          const shift = loopDistance(phase.distance, period);
          texts.forEach((node, copy) => node.setAttribute('startOffset', copy * period - shift));
          icons.forEach((node, index) => {
            const item = index % items.length;
            const distance = Math.floor(index / items.length) * period + starts[item] + widths[item] + gap / 2 - shift;
            const position = Math.max(0, Math.min(samples.length - 2, distance));
            const sample = Math.floor(position);
            const point = samples[sample];
            const next = samples[sample + 1];
            const fraction = position - sample;
            const x = point.x + (next.x - point.x) * fraction;
            const y = point.y + (next.y - point.y) * fraction;
            const angle = Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI;
            node.setAttribute('transform', `translate(${x} ${y}) rotate(${angle})`);
          });
        };
        paint();
        root.dataset.ready = 'true';
        if (!conditions.motion) return;
        const tween = gsap.to(phase, { distance: period, duration: period / speed, repeat: -1, ease: 'none', onUpdate: paint });
        root.dataset.loopDuration = String(period / speed);
        let visible = false;
        const sync = () => tween.paused(!visible || document.hidden);
        const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
        observer.observe(root);
        document.addEventListener('visibilitychange', sync);
        sync();
        return () => {
          observer.disconnect();
          document.removeEventListener('visibilitychange', sync);
          delete root.dataset.loopDuration;
        };
      });
      setup();
      // A late font swap changes glyph widths, so measure again whenever fonts finish loading.
      refit = () => { media.revert(); setup(); };
      document.fonts.addEventListener('loadingdone', refit);
    });
    return () => { disposed = true; document.fonts.removeEventListener('loadingdone', refit); media.revert(); };
  }, [language]);

  return (
    <div ref={ref} data-hero-marquee data-wave-marquee className="home-wave relative w-full overflow-hidden bg-white">
      <ul className="sr-only">{labels.map(label => <li key={label}>{label}</li>)}</ul>
      <svg className="home-wave-canvas home-wave-canvas--desktop" viewBox="0 2354.127 1847 340" aria-hidden="true">
        <image href={tourRibbonBack} transform="matrix(.9998604 .01671177 -.02235702 .99975008 -71.72852 2387.76172)" width="1940.51" height="201.035" />
        <g transform="matrix(.99868232 .05131896 -.05924154 .99824375 -66.72852 2354.36523) translate(0 -20)">
          <image href={ribbon} x="0" y="20" width="1937.06" height="201.07" />
          <WaveTrack pathId={pathId} center={wavePath()} baseline={17} gap={140} labels={labels} />
        </g>
      </svg>
      <svg className="home-wave-canvas home-wave-canvas--mobile" viewBox="0 5 400 76" aria-hidden="true">
        <path d={mobileBand} transform="translate(0 -10)" fill="#B40014" />
        <path d={mobileBand} transform="translate(0 -16)" fill="#CD0B20" />
        <WaveTrack pathId={`${pathId}-mobile`} center={mobilePath} baseline={6} gap={46} iconScale={0.35} labels={labels} />
      </svg>
    </div>
  );
}
