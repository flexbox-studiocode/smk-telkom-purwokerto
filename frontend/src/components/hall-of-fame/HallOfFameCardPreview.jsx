import { useEffect, useRef, useState } from 'react';
import HallOfFameExportCard from './HallOfFameExportCard';

const CARD_WIDTH = 720;
const CARD_HEIGHT = 900;

// Menampilkan kartu 720Ã—960 pada lebar modal berapa pun dengan skala proporsional.
// Node sumber export tetap kartu berukuran penuh di tempat lain.
export default function HallOfFameCardPreview({ person }) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const update = () => setScale(Math.min(1, Math.max(0.3, element.clientWidth / CARD_WIDTH)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="w-full" style={{ height: CARD_HEIGHT * scale }}>
      <div style={{ width: CARD_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <HallOfFameExportCard person={person} />
      </div>
    </div>
  );
}