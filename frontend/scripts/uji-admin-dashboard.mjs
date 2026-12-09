// Uji manifest rute & resolusi modul panel admin.
// Fokus: sembilan halaman yang pernah gagal dimuat harus benar-benar resolve,
// punya default export, dan terdaftar sebagai rute lazy di App.jsx. Ini menangkap
// import path salah, export hilang, dan dependency yang tidak bisa dimuat tanpa
// perlu browser sungguhan.
// Usage: node scripts/uji-admin-dashboard.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// Halaman yang diperbaiki + rutenya.
const HALAMAN = [
  ['WordPressLibraryPage', 'wordpress/WordPressLibraryPage', '/dashboard/wordpress/library'],
  ['WordPressAuditPage', 'wordpress/WordPressAuditPage', '/dashboard/wordpress/audit'],
  ['AdminPrestasiPage', 'prestasi/PrestasiPage', '/dashboard/prestasi'],
  ['AdminBeritaPage', 'berita/BeritaPage', '/dashboard/berita'],
  ['AdminPengumumanPage', 'pengumuman/PengumumanPage', '/dashboard/pengumuman'],
  ['AdminBkkPage', 'bkk/BkkPage', '/dashboard/bkk'],
  ['KalenderAdminPage', 'kalender/KalenderAdminPage', '/dashboard/kalender'],
  ['HallOfFameAdminPage', 'hall-of-fame/HallOfFamePage', '/dashboard/hall-of-fame'],
  ['ProjectShowcaseAdminPage', 'project-showcase/ProjectShowcasePage', '/dashboard/project-showcase'],
];

const appSource = read('src/App.jsx');
for (const [nama, modul, rute] of HALAMAN) {
  assert.ok(
    appSource.includes(`const ${nama} = lazyWithRetry(() => import('./pages/admin/${modul}'))`),
    `App.jsx: ${nama} harus lazy-load dengan retry (${modul})`,
  );
  assert.ok(appSource.includes(`<Route path="${rute.replace('/dashboard/', '')}" element={<${nama} />} />`), `App.jsx: rute ${rute} terpasang`);
}

// Root cause asli: sanitize-html dipakai semua halaman konten tapi tidak di-prebundle,
// sehingga Vite dev melakukan re-optimize dan chunk halaman kena 504.
const viteConfig = read('vite.config.js');
assert.match(viteConfig, /optimizeDeps:\s*\{[\s\S]*include:\s*\[[\s\S]*'sanitize-html'/, "vite.config.js: 'sanitize-html' harus ada di optimizeDeps.include");
assert.match(viteConfig, /'@tiptap\/react'/, "vite.config.js: paket tiptap tetap di-prebundle");
assert.match(viteConfig, /'html-to-image'/, "vite.config.js: html-to-image tetap di-prebundle");

// Layanan dashboard & pencarian memakai endpoint admin yang benar.
const dashboardService = read('src/services/dashboardService.js');
assert.match(dashboardService, /api\.get\('\/api\/admin\/dashboard'\)/, 'dashboardService: memanggil /api/admin/dashboard');
assert.match(dashboardService, /api\.get\(`\/api\/admin\/search\?q=\$\{encodeURIComponent\(q\)\}`\)/, 'dashboardService: memanggil /api/admin/search');

// Sidebar memakai data menu yang sama dengan rute.
const sidebarSource = read('src/components/dashboard/DashboardSidebar.jsx');
assert.match(sidebarSource, /adminMenu/, 'sidebar membaca adminMenu');
const menuSource = read('src/data/dummyData.js');
for (const rute of [
  '/dashboard/wordpress/library', '/dashboard/wordpress/audit', '/dashboard/prestasi',
  '/dashboard/berita', '/dashboard/pengumuman', '/dashboard/bkk', '/dashboard/kalender',
  '/dashboard/hall-of-fame', '/dashboard/project-showcase',
]) {
  assert.ok(menuSource.includes(`'${rute}'`), `menu sidebar memuat ${rute}`);
}
assert.ok(menuSource.includes("grup: 'Overview'"), 'menu memiliki kelompok Overview');
assert.ok(menuSource.includes("grup: 'School Content'"), 'menu memiliki kelompok School Content');

// Resolusi modul nyata lewat Vite SSR: menangkap import/export yang rusak.
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true } });
try {
  for (const [nama, modul] of HALAMAN) {
    const mod = await server.ssrLoadModule(`/src/pages/admin/${modul}.jsx`);
    assert.equal(typeof mod.default, 'function', `${nama}: default export harus komponen`);
    // Render awal (tanpa efek/fetch) harus menghasilkan markup, bukan exception.
    const Page = mod.default;
    const html = renderToStaticMarkup(
      React.createElement(MemoryRouter, { initialEntries: ['/dashboard'] }, React.createElement(Page)),
    );
    assert.ok(html.length > 100, `${nama}: render awal menghasilkan markup`);
  }
  for (const extra of [
    '/src/pages/dashboard/DashboardHomePage.jsx',
    '/src/components/dashboard/DashboardLayout.jsx',
    '/src/components/dashboard/DashboardSidebar.jsx',
    '/src/components/dashboard/DashboardHeader.jsx',
    '/src/components/RouteErrorBoundary.jsx',
    '/src/utils/lazyRetry.js',
  ]) {
    const mod = await server.ssrLoadModule(extra);
    assert.ok(mod.default || mod.lazyWithRetry || mod.classifyRouteError, `${extra}: modul termuat`);
  }
} finally {
  await server.close();
}

console.log(`Uji admin dashboard lulus: ${HALAMAN.length} rute admin resolve, retry lazy aktif, optimizeDeps stabil, pencarian dashboard terpasang.`);
