import { useEffect } from 'react';
import { ReactLenis, useLenis } from 'lenis/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setScrollEngine } from '../utils/scrollEngine';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

function ScrollEngineBridge() {
  const lenis = useLenis();
  useEffect(() => {
    setScrollEngine(lenis);
    return () => setScrollEngine(null);
  }, [lenis]);
  return null;
}

export default function SmoothScroll() {
  useLenis(() => ScrollTrigger.update());

  return (
    <ReactLenis
      root
      options={{
        autoRaf: true,
        lerp: 0.1,
        smoothWheel: true,
        syncTouch: false,
        anchors: true,
        stopInertiaOnNavigate: true,
        respectReducedMotion: true,
      }}
    >
      <ScrollEngineBridge />
    </ReactLenis>
  );
}