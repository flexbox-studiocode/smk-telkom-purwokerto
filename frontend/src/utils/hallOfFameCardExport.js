import { toPng } from 'html-to-image';
import { base64ToBytes, buildJpegPdf } from './pdfCards';

const CARD_WIDTH = 720;
const CARD_HEIGHT = 900;

const FONT_WEIGHTS = [400, 500, 600, 700, 800];
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function waitForImage(image) {
  if (!image.currentSrc && !image.src) return;
  if (image.complete) {
    if (image.naturalWidth === 0) throw new Error('Ada gambar kartu yang tidak dapat dimuat.');
    try { await image.decode?.(); } catch { /* decode opsional; gambar sudah selesai dimuat. */ }
    return;
  }
  await new Promise((resolve, reject) => {
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', () => reject(new Error('Ada gambar kartu yang tidak dapat dimuat.')), { once: true });
  });
  try { await image.decode?.(); } catch { /* Browser lama tidak selalu mendukung decode. */ }
}

async function loadFonts() {
  if (!document.fonts?.load) return;
  await Promise.all(FONT_WEIGHTS.map((weight) => document.fonts.load(`${weight} 16px Poppins`).catch(() => [])));
  await document.fonts.ready;
}

// Canvas tidak dapat membaca gambar cross-origin tanpa header CORS. Cek sebelum
// export supaya admin menerima pesan jelas, bukan PNG kosong/korup.
async function assertCanvasReadable(image) {
  const src = image.currentSrc || image.src;
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;
  const imageUrl = new URL(src, window.location.href);
  if (imageUrl.origin === window.location.origin) return;
  const probe = new Image();
  probe.crossOrigin = 'anonymous';
  probe.src = src;
  try {
    await waitForImage(probe);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    canvas.getContext('2d').drawImage(probe, 0, 0, 1, 1);
    canvas.toDataURL('image/png');
  } catch {
    throw new Error('Gambar dari server lain tidak mengizinkan export kartu (CORS). Gunakan gambar yang diunggah ke website sekolah lalu coba lagi.');
  }
}

export async function waitForHallOfFameCard(card) {
  if (!card) throw new Error('Kartu profil belum siap untuk diexport.');
  await loadFonts();
  const images = [...card.querySelectorAll('img')];
  await Promise.all(images.map(waitForImage));
  await Promise.all(images.map(assertCanvasReadable));
  await nextFrame();
}

export async function hallOfFameCardPng(card) {
  await waitForHallOfFameCard(card);
  return toPng(card, {
    cacheBust: true,
    pixelRatio: 3,
    backgroundColor: '#ffffff',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  });
}

export function downloadDataUrl(dataUrl, filename) {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}


function pngToJpegBytes(pngDataUrl, width, height) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      resolve(base64ToBytes(canvas.toDataURL('image/jpeg', 0.96)));
    };
    image.onerror = () => reject(new Error('Kartu gagal diubah menjadi PDF.'));
    image.src = pngDataUrl;
  });
}

export async function hallOfFameCardPdf(card) {
  const pngUrl = await hallOfFameCardPng(card);
  const jpegBytes = await pngToJpegBytes(pngUrl, CARD_WIDTH * 3, CARD_HEIGHT * 3);
  return buildJpegPdf(jpegBytes, CARD_WIDTH * 3, CARD_HEIGHT * 3);
}

export function downloadBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Gambar kartu gagal dibaca.'));
    reader.readAsDataURL(blob);
  });
}

// Menunggu satu gambar kloning benar-benar siap dilukis (selesai dimuat + sudah
// ter-decode). Gagal muat tidak melempar: ContentImage sudah menyediakan
// placeholder, sedangkan print harus tetap berjalan.
async function ensureImageReady(image) {
  if (!image.complete) {
    await new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }
  if (image.naturalWidth === 0) return false;
  try { await image.decode?.(); } catch { /* decode opsional; gambar sudah dimuat. */ }
  return true;
}

// Print melukis DOM (bukan canvas seperti PNG/PDF), jadi setiap <img> hasil
// kloning memicu pemuatan ulang. Gambar same-origin diubah menjadi data URL
// agar dialog cetak tidak pernah membekukan layout saat gambar masih kosong;
// gambar lintas origin tanpa CORS cukup menunggu selesai dimuat.
async function prepareImagesForPrint(root) {
  const images = [...root.querySelectorAll('img')];
  await Promise.all(images.map(async (image) => {
    const src = image.currentSrc || image.src;
    if (src && !src.startsWith('data:') && !src.startsWith('blob:')) {
      try {
        const url = new URL(src, window.location.href);
        if (url.origin === window.location.origin) {
          const response = await fetch(url.href, { credentials: 'omit' });
          if (response.ok) image.src = await blobToDataUrl(await response.blob());
        }
      } catch { /* Fallback: pakai src asli, lalu tunggu decode di bawah. */ }
    }
    await ensureImageReady(image);
  }));
}

export async function printHallOfFameCard(card) {
  await waitForHallOfFameCard(card);
  const root = document.createElement('div');
  root.id = 'hall-of-fame-print-root';
  root.appendChild(card.cloneNode(true));
  document.body.appendChild(root);
  const cleanup = () => root.remove();
  window.addEventListener('afterprint', cleanup, { once: true });
  // Browser tertentu tidak memicu afterprint saat dialog dibatalkan.
  window.setTimeout(cleanup, 120000);
  // Kloning menghasilkan elemen <img> baru; tunggu semuanya dimuat dan
  // ter-decode sebelum membuka dialog, supaya foto & logo tidak kosong di
  // Print Preview. Tidak memakai setTimeout tetap: kita menunggu event gambar.
  await prepareImagesForPrint(root);
  await loadFonts();
  await nextFrame();
  await nextFrame();
  window.print();
}
