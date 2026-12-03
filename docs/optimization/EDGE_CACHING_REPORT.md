# Frontend Edge Caching & Cache Invalidation — Laporan (2026-12-02)

## 1. Infrastruktur aktual (hasil probe, bukan asumsi)

| Komponen | Temuan |
|---|---|
| Frontend `smktelkom-pwt.sch.id` | Cloudflare (`server: cloudflare`, `cf-cache-status`) → LiteSpeed/cPanel (`x-turbo-charged-by: LiteSpeed`), docroot statis hasil `vite build` + prerender |
| API `api-mainweb.smktelkom-pwt.sch.id` | Cloudflare → Express. Semua `/api/*`: `private, no-store, max-age=0`, ETag dimatikan, `cf-cache-status: DYNAMIC` |
| Upload konten | `/uploads/content-images/<uuid>.<ext>` (nama unik), `max-age=7d` |
| Service Worker | Tidak ada |
| `.htaccess` live | Tidak ada di repo; deploy (`deploy-remote.sh`, `sync-deploy-latest.sh`) memakai `rsync --exclude='.htaccess'` |
| Vercel (`frontend/vercel.json`) | Hanya lingkungan preview, bukan produksi |

Header live sebelum perubahan:

| URL | Cache-Control | CF |
|---|---|---|
| `/`, `/berita`, `app.html` | `public, max-age=0, must-revalidate` (+ `Last-Modified`, 304 berfungsi) | DYNAMIC |
| `/assets/react-vendor-Ch3CkNGy.js` (ber-hash) | `public, max-age=31536000, immutable` | HIT |
| `/assets/branding/nexa-mark.png` (tanpa hash) | `public, max-age=31536000, immutable` | HIT |
| `/favicon.svg`, `/icons.svg` (tanpa hash) | `public, max-age=31536000, immutable` | HIT/BYPASS |
| `/og-school.jpg` (dibuat ulang tiap build, nama tetap) | `public, max-age=31536000, immutable` | HIT |
| `/assets/nexttel/game/bg-lab-pplg.webp` (tanpa hash) | `public, max-age=31536000, immutable` | BYPASS |
| `/videos/profil-sekolah-720p.mp4` | tidak ada dari origin (CF memberi `max-age=14400`) | REVALIDATED |
| `/assets/<tidak-ada>.js` | 404, `private, no-store` | BYPASS |

## 2. Root cause

1. **File tanpa hash diberi `immutable` 1 tahun.** Aturan `.htaccess` yang terdokumentasi
   (guide §7.8) dan `vercel.json` mencocokkan *semua* `js|css|svg|png|webp|…` tanpa membedakan
   file hasil build ber-hash dan file `public/`. Akibatnya perubahan `favicon.svg`,
   `/assets/branding/*` (banner/ikon NEXA), `/assets/nexttel/*` (aset game), `og-school.jpg`
   tidak sampai ke browser maupun edge Cloudflare sampai 1 tahun, kecuali di-purge manual.
2. **Nama file saja tidak cukup untuk membedakan hash base64.** Hash Vite default
   (`[A-Za-z0-9_-]{8}`) bisa mengandung `-`, sehingga 9 file `public/assets/nexttel/game/*`
   (`bg-lab-pplg.webp`, `card-shadow-2.svg`, `stage-building.png`, …) terlihat seperti file ber-hash.
3. **Stale chunk setelah deploy hanya menampilkan layar error.** Tab yang terbuka sebelum deploy
   mereferensikan chunk lama yang dihapus `rsync --delete`; navigasi ke route lazy → 404 →
   layar "Halaman Gagal Dimuat" dan pengguna harus menekan muat ulang sendiri.

Yang sudah benar dan dipertahankan: aset ber-hash immutable + HIT di edge, HTML revalidasi,
API `private, no-store` (tidak ada data pribadi di shared cache), 404 aset tidak di-cache.

## 3. Kebijakan cache (sesudah)

| Resource | Cache-Control | Alasan |
|---|---|---|
| HTML (`index.html`, `<route>/index.html`, `app.html`) | `public, max-age=0, must-revalidate` | Deploy baru langsung terlihat; 304 murah via `Last-Modified` |
| JS/CSS/font/gambar build `/assets/<nama>-<8 hex>.<ext>` | `public, max-age=31536000, immutable` | URL berubah bila isi berubah |
| File `public/` tanpa hash (favicon, icons, branding, nexttel, video, og image, robots, sitemap) | `public, max-age=3600, stale-while-revalidate=86400` | Bisa berubah tanpa ganti URL: segar 1 jam, lalu revalidasi 304 |
| Aset build yang hilang | 404 asli, `no-store` (tidak di-rewrite ke `app.html`) | Chunk lama gagal bersih → auto-reload |
| Public API (berita, pengumuman, prestasi, kalender, SPMB, settings) | `private, no-store` (backend, tidak diubah) | Aktualitas dari dashboard admin langsung |
| API privat (admin, auth, NEXA, PPDB/SPMB form) | `private, no-store` (backend, tidak diubah) | Tidak pernah masuk shared cache |
| Upload konten (API host) | `max-age=7d` (backend, tidak diubah) | Nama UUID = berversi |

Bahasa ID/EN dipilih di klien (`sessionStorage`), URL dan HTML sama untuk kedua bahasa, dan data API
tidak di-cache, jadi tidak ada cache key yang bisa menukar konten ID/EN.

## 4. Perubahan

| File | Perubahan |
|---|---|
| `frontend/vite.config.js` | `hashCharacters: 'hex'`: nama build `<nama>-<8 hex>.<ext>` tidak bisa tertukar dengan file `public/` |
| `docs-cpanel/frontend.htaccess` (baru) | `.htaccess` kanonik: SPA fallback, `^assets/` → 404 asli, tiga blok `FilesMatch` (unhashed 1 jam, hashed immutable, HTML revalidate) |
| `docs-cpanel/CPANEL_DEPLOYMENT_GUIDE.md` §7.8 | Snippet lama (penyebab bug) diganti rujukan ke file kanonik + tabel kebijakan |
| `frontend/vercel.json` | `immutable` hanya `/assets/:file` (satu segmen); aturan gambar global dihapus (default Vercel = revalidate) |
| `frontend/src/utils/staleChunkReload.js` (baru) | Deteksi error chunk + reload otomatis maksimal 1× per 5 menit per tab (penjaga di `sessionStorage`) |
| `frontend/src/main.jsx` | Listener `vite:preloadError` → reload sekali |
| `frontend/src/components/RouteErrorBoundary.jsx` | Error chunk → reload sekali; bila sudah dicoba, tampil layar retry (tanpa loop) |
| `frontend/scripts/uji-cache.mjs` (baru), `package.json` (`cache:uji`), `.github/workflows/frontend-ci.yml` | Uji regresi: setiap file `dist/assets` immutable, tidak ada file `public/` yang immutable, aturan Vercel, logika reload |

## 5. Pengukuran

Alat: Playwright 1.65 + Chromium 156 (CDP), 3 route (`/`, `/berita`, `/fasilitas`), profil desktop
1366×800 dan Pixel 7 + throttling ~1,6 Mbps/150 ms. Cold = konteks baru (cache kosong), warm =
kunjungan ulang di konteks yang sama. Nilai = median.

### 5a. Produksi live (sebelum), n=9 per profil

| Metrik | Desktop | Mobile lambat |
|---|---|---|
| TTFB cold / warm | 602 / 140 ms | 532 / 147 ms |
| LCP cold / warm | 3032 / 2104 ms | 7328 / 2112 ms |
| Load cold / warm | 4202 / 669 ms | 18817 / 710 ms |
| Transfer cold / warm | 3364 / 26 KB | 3473 / 26 KB |
| Edge HIT ratio (aset statis yang bisa di-cache) | 100% (646 HIT, 0 MISS) | 100% (609 HIT, 0 MISS) |

Setiap aset yang diminta di kedua kunjungan dilayani dari cache browser; sisa request warm adalah
gambar `data:` inline, API `no-store`, HTML (revalidasi) dan skrip Cloudflare.

### 5b. Perbandingan kebijakan lama vs baru (kondisi sama)

Build yang sama, server lokal yang meniru aturan `.htaccess` lama vs `docs-cpanel/frontend.htaccess`
(backend tidak dijalankan pada kedua sisi).

n=6 per profil per kebijakan.

| Metrik (median) | Lama desktop | Baru desktop | Lama mobile lambat | Baru mobile lambat |
|---|---|---|---|---|
| TTFB cold / warm | 5 / 4 ms | 4 / 4 ms | 5 / 4 ms | 4 / 4 ms |
| LCP cold / warm | 1060 / 324 ms | 1328 / 364 ms | 5464 / 624 ms | 5472 / 872 ms |
| Load cold / warm | 377 / 367 ms | 398 / 321 ms | 23018 / 596 ms | 23223 / 717 ms |
| Transfer cold / warm | 4347 / 0 KB | 4347 / 1 KB | 4438 / 0 KB | 4438 / 0 KB |
| Request warm dari cache browser | 64% | 64% | 64% | 64% |

Dalam jendela 1 jam kedua kebijakan identik dalam transfer dan rasio cache. Selisih LCP berada
dalam variasi antar-run (LCP desktop baru per run: 1508, 1336, 296, 1308, 1328, 400 ms; LCP
dipengaruhi animasi hero), bukan efek kebijakan. Setelah 1 jam, kebijakan baru menambah satu
revalidasi 304 (tanpa body) per file `public/` yang dipakai halaman; ini harga yang disengaja
agar perubahan file tersebut sampai ke pengunjung.

### 5c. Ringkasan sebelum/sesudah

"Sesudah" di produksi belum bisa diukur karena `.htaccess` baru dan build ini belum dideploy
(butuh otorisasi, lihat §7).

| Metrik | Sebelum (live, desktop / mobile lambat) | Sesudah (produksi) | Improvement |
|---|---|---|---|
| TTFB (HTML, cold) | 602 / 532 ms | Not Measured | Tidak diharapkan berubah (HTML tetap revalidate, `DYNAMIC`) |
| LCP (cold) | 3032 / 7328 ms | Not Measured | Tidak diharapkan berubah; §5b tidak menunjukkan selisih di luar noise |
| Transfer size (cold / warm) | 3364 / 26 KB · 3473 / 26 KB | Not Measured | Sama dalam 1 jam (§5b); +304 kecil untuk file tanpa hash setelah 1 jam |
| Cache hit ratio (edge, aset statis) | 100% | Not Measured | Sudah maksimal untuk aset ber-hash |
| Repeat visit load | 669 / 710 ms | Not Measured | Sama dalam 1 jam (§5b) |
| Pemulihan stale chunk setelah deploy | Layar error, butuh klik manual | 1 reload otomatis (terukur lokal) | Pengguna tidak perlu refresh manual |
| Perubahan file `public/` sampai ke pengunjung | Hingga 1 tahun (atau purge manual) | ≤ 1 jam (+ revalidasi latar ≤ 1 hari) | Kebenaran cache |

Kesimpulan jujur: caching aset ber-hash di produksi sudah efisien sebelum pekerjaan ini. Masalah
yang nyata adalah **kebenaran** (file tanpa hash terkunci 1 tahun, stale chunk tanpa pemulihan),
bukan kecepatan. Perubahan ini memperbaiki kebenaran tanpa menurunkan kecepatan yang terukur.

## 6. Pengujian

| Uji | Hasil |
|---|---|
| `npm run lint`, `npm run typecheck` | Lulus |
| `CI=true npm run build:ci` | Lulus (101 route diprerender) |
| Langkah CI: `richtext:uji`, `berita:uji`, `seo:uji --offline`, `uji-kredensial --build`, `security:uji`, `performa:uji`, `uji-bundle`, `ppdb:uji`, `uji-spmb`, `cache:uji` | Semua lulus |
| `bahasa:uji`, `animasi:uji` | Gagal, **juga gagal di commit dasar tanpa perubahan ini** (teks footer `Staff & Admin Access`; `getScrollEngine is not defined`); tidak terkait cache |
| Header per jenis resource (server tiruan `.htaccess` baru) | Sesuai tabel §3; 9 file NextTel yang dulu immutable kini 1 jam |
| Stale chunk 1× (tab lama, deploy baru), desktop | Lama: layar "Halaman Gagal Dimuat", 0 reload. Baru: tepat 1 reload otomatis, `/berita` tampil |
| Stale chunk permanen (deploy rusak), mobile | Baru: tepat 1 reload, lalu layar retry; tidak ada loop |
| Stale chunk saat ada formulir belum tersimpan (`beforeunload`) dan pengguna memilih tetap | Tidak ada reload; setelah 10 detik tampil layar retry "Halaman Gagal Dimuat" (bukan loading tanpa akhir) |
| HTML berubah setelah deploy | Navigasi biasa berikutnya menerima HTML baru (200), tanpa hard refresh |
| ID/EN, desktop & mobile | Pergantian bahasa + navigasi antarroute benar; 0 page error; 0 aset statis gagal |
| Data pribadi di shared cache | API live semua `private, no-store`; HTML tidak berisi data pengguna |

## 7. Tindakan manual (butuh otorisasi; tidak dilakukan)

1. **Pasang `.htaccess` baru di docroot produksi** (`/home/smktelkom/public_html/flexbox/.htaccess`):
   ganti blok cache `<IfModule mod_headers.c>` lama dengan tiga blok dari
   `docs-cpanel/frontend.htaccess`, dan tambahkan `RewriteRule ^assets/ - [L]` bila belum ada.
   Lakukan **bersamaan** dengan deploy build hex-hash ini (sebelum build ini, file ber-hash base64
   tidak cocok dengan pola hex dan hanya akan mendapat 1 jam).
2. **Targeted purge Cloudflare satu kali** (Purge by URL) untuk file tanpa hash yang saat ini
   tersimpan dengan `immutable` 1 tahun: `/favicon.svg`, `/icons.svg`, `/og-school.jpg`,
   `/assets/branding/*`, `/assets/nexttel/*`. Browser pengunjung yang sudah menyimpannya tetap
   memakai salinan lama sampai kedaluwarsa; ini tidak bisa di-purge dari server.
3. Verifikasi setelah deploy: `curl -sI https://smktelkom-pwt.sch.id/favicon.svg` →
   `max-age=3600`; `curl -sI https://smktelkom-pwt.sch.id/assets/<file-hex>.js` → `immutable`.

## 8. Risiko tersisa

- Deploy pertama dengan hash hex mengganti semua URL aset: satu kali cache miss penuh untuk
  pengunjung lama dan edge.
- Bila LiteSpeed di server ternyata menolak `.htaccess` baru, perilaku tetap seperti sekarang;
  cek header setelah dipasang (§7.3).
- HTML tidak di-cache di edge (`DYNAMIC`) dan respons HTML membawa cookie `server_session_*` dari
  host. Jangan aktifkan "Cache Everything" Cloudflare untuk HTML tanpa menangani cookie ini dan
  purge per deploy.
- Public API (berita, kalender, dsb.) `no-store`: selalu aktual, tetapi tidak ada cache edge.
  Bila beban API perlu diturunkan, opsi backend: `public, max-age=0, s-maxage=60,
  stale-while-revalidate=300` khusus endpoint publik tanpa cookie/Authorization (perlu
  koordinasi backend; tidak diubah di sini).
- Halaman prerender berisi snapshot konten saat build; data terbaru diambil klien setelah JS
  berjalan. Konten baru belum punya HTML prerender sampai build berikutnya (dampak SEO, bukan cache).
- `/videos/*.mp4` belum pernah mendapat header dari origin (pola lama tidak mencakup `mp4`);
  kebijakan baru memberi 1 jam.
