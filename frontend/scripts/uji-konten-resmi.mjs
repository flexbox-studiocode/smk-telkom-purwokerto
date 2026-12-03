import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ appType: 'custom', logLevel: 'silent', server: { middlewareMode: true } });
try {
  const { hallOfFame, kisahAlumni } = await server.ssrLoadModule('/src/data/dummyData.js');
  const { default: EvidenceSection } = await server.ssrLoadModule('/src/components/prestasi/PrestasiPerjalananSection.jsx');
  const { MemoryRouter } = await import('react-router-dom');
  const baseCard = { jenisProfil: 'alumni', fotoUrl: hallOfFame.items[0].image, programKeahlian: 'RPL', tahunLulus: 2020, jabatanSekarang: 'Engineer', namaInstansi: 'PT Telkom' };
  for (const length of [0, 1, 3, 4, 6]) {
    const items = Array.from({ length }, (_, i) => ({ ...baseCard, id: `p${i}`, slug: `peserta-${i}`, nama: `Peserta ${i}` }));
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(EvidenceSection, { initialItems: items })));
    assert.equal((html.match(/href="\/hall-of-fame\//g) ?? []).length, Math.min(3, length), 'Jumlah kartu tidak boleh terduplikasi atau crash pada data kosong.');
    if (length) assert.ok(html.includes('href="/hall-of-fame/peserta-0"'), 'Setiap profil menautkan ke halaman detail berdasarkan slug.');
  }
  const { default: AlumniSection } = await server.ssrLoadModule('/src/components/bkk/BkkAlumniSection.jsx');
  const alumni = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(AlumniSection)));
  assert.ok(alumni.includes(kisahAlumni.title));
  assert.ok(!alumni.includes('<blockquote'), 'Parafrasa tidak boleh ditampilkan sebagai kutipan langsung.');
  for (const item of kisahAlumni.items) {
    assert.equal(new URL(item.sourceUrl).hostname, 'smktelkom-pwt.sch.id', 'Profil harus menyertakan sumber resmi sekolah.');
    assert.ok(/^https:\/\/smktelkom-pwt\.sch\.id\//.test(item.image) || /^\/src\/assets\/alumni\//.test(item.image), 'Foto harus berasal dari profil resmi sekolah.');
    assert.ok(item.summary?.trim(), 'Ringkasan alumni tidak boleh kosong.');
    assert.ok(alumni.includes(item.image), 'Foto profil harus tampil pada kartu alumni.');
  }
  assert.ok(alumni.includes('Lihat Semua Panduan'), 'Tombol panduan harus memiliki teks yang terlihat.');
  const { default: PanduanPage } = await server.ssrLoadModule('/src/pages/PanduanPage.jsx');
  const panduan = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(PanduanPage)));
  assert.ok((panduan.match(/<a\b[^>]*>.*?<\/a>/gs) ?? []).some(link => link.includes('href="/bkk"') && link.includes('Kembali ke BKK')), 'Daftar panduan harus memiliki tombol kembali ke BKK.');
  console.log('Bukti prestasi aman pada 0/1/3/4/6 item; tautan sumber dan ringkasan alumni terpasang.');
} finally {
  await server.close();
}
