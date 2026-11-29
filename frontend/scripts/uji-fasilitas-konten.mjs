import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// Content integrity of the facilities data, School Tour modal and ID/EN dictionary (no browser needed).
const server = await createServer({ appType: 'custom', logLevel: 'silent', server: { middlewareMode: true } });
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
try {
  const { campusFacilities, campusHotspots, facilityText } = await server.ssrLoadModule('/src/data/campusData.js');
  const { fasilitasData } = await server.ssrLoadModule('/src/data/fasilitasData.js');
  const { fasilitasViews } = await server.ssrLoadModule('/src/data/fasilitasPageData.js');
  const { default: dictionary } = await server.ssrLoadModule('/src/data/translations.js');
  const { LanguageContext } = await server.ssrLoadModule('/src/context/LanguageContext.js');
  const { translate } = await server.ssrLoadModule('/src/utils/language.js');
  const { default: CampusPreview } = await server.ssrLoadModule('/src/components/fasilitas/CampusPreview.jsx');
  const { default: CampusPanorama } = await server.ssrLoadModule('/src/components/fasilitas/CampusPanorama.jsx');
  const { default: FacilitiesSection } = await server.ssrLoadModule('/src/components/FacilitiesSection.jsx');
  const render = (language, element) => renderToStaticMarkup(h(MemoryRouter, null, h(LanguageContext.Provider, { value: { language, t: (value, vars) => translate(value, language, vars) } }, element)));
  const cards = category => fasilitasViews[category].flatMap(group => group.items);
  const byName = (category, name) => cards(category).find(card => card.name === name);

  // Baris 10: Gedung D uses the canonical record like A-C instead of a nameless placeholder.
  for (const id of ['kelas-a', 'kelas-b', 'kelas-c', 'kelas-d', 'perpustakaan']) assert.equal(campusFacilities[id].content, fasilitasData.find(item => item.id === id), id);

  // Every School Tour place has its own 30-60 word description, never a placeholder or a copy of the name.
  const mapTexts = Object.entries(campusFacilities).map(([id, facility]) => [id, facilityText(facility.content)]);
  for (const [id, value] of mapTexts) {
    const words = value.split(/\s+/).filter(Boolean).length;
    assert.ok(words >= 30 && words <= 60, `${id}: ${words} kata di luar 30-60`);
    assert.doesNotMatch(value, /sedang disiapkan/i, `${id}: placeholder`);
    assert.ok(dictionary[value], `${id}: EN hilang`);
  }
  assert.equal(new Set(mapTexts.map(([, value]) => value)).size, mapTexts.length, 'Setiap fasilitas peta punya teks berbeda');
  for (const [id, name] of [['rps-utara', 'RPS. Utara'], ['rps-selatan', 'RPS. Selatan']]) {
    assert.equal(campusFacilities[id].content.preview, byName('Laboratorium', name).preview, 'Kartu dan peta memakai satu sumber teks');
    assert.notEqual(byName('Laboratorium', name).preview, 'Ruang Praktik Siswa');
    assert.doesNotMatch(byName('Laboratorium', name).preview, /laboratorium|komputer|robot|jaringan|perangkat|peralatan/i, 'Tidak menyebut perangkat/kegiatan yang belum dipastikan');
  }

  // Baris 44 and parking: no internal QA note and no verification caveat leaks to visitors.
  assert.ok(cards('Parkiran').every(card => card.photoNote === null));
  assert.doesNotMatch(campusFacilities.parkiran.content.preview, /timur|utara|selatan|barat|aman|luas|kapasitas|kendaraan.*(muat|tampung)/i, 'Parkiran peta tidak mengklaim arah, kapasitas, atau keamanan');

  // Baris 25: Perpustakaan and Digital Literacy Garden are no longer duplicates.
  const [room, garden] = fasilitasViews.Perpustakaan;
  assert.deepEqual(room.items.map(card => card.name), ['Rak Tas', 'Tempat Baca', 'Rak Buku']);
  assert.deepEqual(garden.items.map(card => card.name), ['DLG']);
  assert.equal(garden.title, 'Digital Literacy Garden');
  assert.equal(new Set(cards('Perpustakaan').map(card => card.name)).size, cards('Perpustakaan').length, 'Tidak ada kartu ganda');
  assert.ok(garden.items[0].photos[0].source.includes('/DLG/'), 'Foto DLG berasal dari folder DLG');
  assert.ok(room.items.every(card => card.photos[0].source.includes('/Perpustakaan/')), 'Foto perpustakaan berasal dari folder Perpustakaan');
  assert.equal(fasilitasViews.Semua.find(group => group.title === 'Perpustakaan').items.length, 4, 'Ringkasan Semua tetap 4 kartu');

  // Baris 6: the Other Facilities slide describes categories that exist, not a classroom.
  const categories = Object.keys(fasilitasViews);
  for (const category of ['Perpustakaan', 'Aula', 'GOR', 'Parkiran']) assert.ok(categories.includes(category));
  for (const language of ['id', 'en']) {
    const slides = render(language, h(FacilitiesSection));
    assert.ok(slides.includes(language === 'id' ? 'seperti perpustakaan, aula, GOR, dan area parkir.' : 'including the library, hall, sports hall, and parking areas.'), `slide Fasilitas Lainnya ${language}`);
  }
  assert.doesNotMatch(render('id', h(FacilitiesSection)).split('Fasilitas Lainnya')[1] ?? '', /pencahayaan alami/, 'Slide tidak memakai teks Kelas Gedung A');

  // Baris 34, 40, 43: render every School Tour modal in ID and EN.
  for (const language of ['id', 'en']) {
    for (const [id, facility] of Object.entries(campusFacilities)) {
      const html = render(language, h(CampusPreview, { facility, onClose() {}, onList() {} }));
      const eyebrow = text(html.match(/<p class="text-sm font-semibold text-primary">(.*?)<\/p>/s)[1]);
      const title = text(html.match(/<h3[^>]*>(.*?)<span class="sr-only">/s)[1]);
      const body = text(html.match(/<p class="mt-4 text-xs[^>]*>(.*?)<\/p>/s)[1]);
      assert.notEqual(eyebrow, title, `${id} ${language}: eyebrow mengulang judul`);
      assert.notEqual(body, title, `${id} ${language}: deskripsi mengulang judul`);
      assert.notEqual(body, eyebrow, `${id} ${language}: deskripsi mengulang eyebrow`);
      assert.doesNotMatch(html, /referensi peta|map reference|Photography of/, `${id} ${language}: teks internal`);
      assert.equal(body, translate(facilityText(facility.content), language), `${id} ${language}: modal 3D memakai teks pusat`);
    }
  }

  // The 360° view shows the same text as the 3D modal.
  for (const language of ['id', 'en']) for (const point of campusHotspots) {
    const html = render(language, h(CampusPanorama, { place: point.id, onPlace() {}, onMap() {} }));
    assert.ok(text(html).includes(translate(facilityText(campusFacilities[point.facilityId].content), language)), `${point.id} ${language}: 360° memakai teks pusat`);
  }

  // Baris 19-20 and 45: one English term per Indonesian key across every dictionary.
  assert.equal(translate('Ruang Praktik Siswa', 'en'), 'Student Practice Room');
  assert.equal(translate('RPS Utara', 'en'), translate('RPS. Utara', 'en'));
  assert.equal(translate('RPS Selatan', 'en'), translate('RPS. Selatan', 'en'));
  assert.equal(translate('Digital Literacy Garden', 'en'), 'Digital Literacy Garden');
  for (const key of ['Informasi fasilitas ini belum tersedia. Nama dan titik lokasi mengikuti referensi peta sekolah.', 'Dokumentasi area parkir sekolah; arah lokasi pada foto belum terverifikasi.', 'Digital Literasi Garden']) assert.equal(dictionary[key], undefined, `kunci usang ${key}`);

  // Phase 2: card and slide copy states function; unverified quality claims survive only on cards waiting for school confirmation.
  const waiting = card => ['Lab. RPL', 'Halaman Depan', 'Pintu Masuk'].includes(card.name) || card.name.startsWith('Parkiran ');
  const promoId = /\b(modern|nyaman|berkualitas|standar|optimal|ratusan|aman|interaktif|kondusif|terbaik|kolaborasi)\b/i;
  const promoEn = /\b(modern|comfortable|quality|standard|optimal|hundreds|secure|interactive|welcoming|best|collaboration)\b/i;
  for (const card of Object.values(fasilitasViews).flat().flatMap(group => group.items)) {
    if (waiting(card) || ['RPS. Utara', 'RPS. Selatan', 'DLG'].includes(card.name)) continue; // shared with the map: checked above
    assert.doesNotMatch(card.preview, promoId, `${card.name}: klaim kualitas tanpa bukti`);
    assert.doesNotMatch(translate(card.preview, 'en'), promoEn, `${card.name} (EN): klaim kualitas tanpa bukti`);
    const words = card.preview.split(/\s+/).length;
    assert.ok(words >= 7 && words <= 25, `${card.name}: ${words} kata di luar 7-25`);
  }
  for (const record of fasilitasData.filter(item => !item.id.startsWith('kelas-'))) assert.doesNotMatch(record.preview, promoId, `${record.id}: preview`);
  assert.equal(translate('Sarana Belajar', 'en'), 'Learning Facilities');
  for (const building of 'ABCD') assert.equal(translate(`Kelas Gedung ${building}`, 'en'), `Building ${building} Classrooms`);
  assert.equal(translate('Lihat daftar fasilitas', 'en'), 'View facility list');
  for (const key of ['Ruang kelas modern dengan pencahayaan baik dan perangkat belajar lengkap.', 'Ilustrasi kegiatan belajar', 'Fasilitas Kelas', 'Ruang kelas nyaman berbasis teknologi']) assert.equal(dictionary[key], undefined, `kunci usang ${key}`);

  // The four classroom buildings must read differently, not just reworded: room texts across buildings stay below 50% shared words.
  const words = text => new Set(text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(word => word.length > 3));
  const classrooms = cards('Kelas');
  for (let first = 0; first < classrooms.length; first++) for (let second = first + 1; second < classrooms.length; second++) {
    const one = words(classrooms[first].preview), two = words(classrooms[second].preview);
    const shared = [...one].filter(word => two.has(word)).length / new Set([...one, ...two]).size;
    if (classrooms[first].name[6] !== classrooms[second].name[6]) assert.ok(shared < 0.5, `${classrooms[first].name} dan ${classrooms[second].name} terlalu mirip (${shared.toFixed(2)})`);
  }

  // Beyond exact copies: no two facility cards may share half of their meaningful words (Indonesian or English), nor open with the same three words.
  const stop = new Set(['yang', 'untuk', 'dengan', 'dan', 'di', 'ini', 'atau', 'dari', 'pada', 'the', 'a', 'an', 'and', 'of', 'for', 'in', 'to', 'with', 'is', 'are']);
  const meaningful = text => new Set(text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(word => word.length > 2 && !stop.has(word)));
  const overlap = (one, two) => { const left = meaningful(one), right = meaningful(two); return [...left].filter(word => right.has(word)).length / new Set([...left, ...right]).size; };
  const pool = Object.entries(fasilitasViews).filter(([view]) => view !== 'Semua').flatMap(([, groups]) => groups.flatMap(group => group.items));
  const openings = new Map();
  for (let first = 0; first < pool.length; first++) {
    const opening = pool[first].preview.split(/\s+/).slice(0, 3).join(' ').toLowerCase();
    assert.ok(!openings.has(opening), `${pool[first].name} dan ${openings.get(opening)} dibuka dengan kata yang sama: ${opening}`);
    openings.set(opening, pool[first].name);
    for (let second = first + 1; second < pool.length; second++) {
      const id = overlap(pool[first].preview, pool[second].preview), en = overlap(translate(pool[first].preview, 'en'), translate(pool[second].preview, 'en'));
      assert.ok(Math.max(id, en) < 0.5, `${pool[first].name} dan ${pool[second].name} terlalu mirip (ID ${id.toFixed(2)}, EN ${en.toFixed(2)})`);
    }
  }

  // No two different facilities share a sentence; the map may reuse a card text only for the same facility (RPS, DLG).
  const everyCard = Object.entries(fasilitasViews).filter(([view]) => view !== 'Semua').flatMap(([, groups]) => groups.flatMap(group => group.items));
  const seen = new Map();
  for (const card of everyCard) { assert.ok(!seen.has(card.preview), `${card.name} dan ${seen.get(card.preview)} memakai teks yang sama`); seen.set(card.preview, card.name); assert.notEqual(translate(card.preview, 'en'), card.preview, `${card.name}: EN belum ada`); }
  const shared = new Set(['rps-utara', 'rps-selatan', 'dlg']);
  for (const [id, facility] of Object.entries(campusFacilities)) {
    const { preview } = facility.content;
    if (preview && seen.has(preview) && !shared.has(id)) assert.fail(`${id}: peta menyalin teks kartu ${seen.get(preview)}`);
  }
  for (const sentence of facilityText(campusFacilities.aula.content).split(/(?<=[.])\s+/)) assert.ok(!seen.has(sentence), 'Kalimat Aula di peta tidak boleh sama persis dengan kartu');

  // Every Indonesian description rendered on the page and the map has an English counterpart.
  const strings = new Set([...Object.values(fasilitasViews).flatMap(groups => groups.flatMap(group => group.items.map(card => card.preview))), ...mapTexts.map(([, value]) => value)]);
  for (const value of strings) assert.ok(dictionary[value], `EN hilang: ${value}`);
  console.log(`PASS konten fasilitas: ${strings.size} deskripsi ID/EN, ${Object.keys(campusFacilities).length} modal School Tour x2 bahasa, grup perpustakaan/DLG, tanpa teks internal.`);
} finally { await server.close(); }
