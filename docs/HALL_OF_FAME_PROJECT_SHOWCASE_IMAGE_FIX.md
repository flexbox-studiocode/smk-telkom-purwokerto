# Audit Image Fix — Hall of Fame & Project Showcase

Tanggal: 2026-12-02  
Branch: `main`

## Kondisi awal

- Working tree bersih; `main` sama dengan `origin/main` setelah `git fetch origin`.
- Upload konten memakai `POST /api/uploads/content`, menyimpan berkas pada bucket lokal `content-images`, lalu mengembalikan URL dari `storage.put()`.
- Data Hall of Fame menyimpan `fotoUrl` dan `logoInstansiUrl`; data Project Showcase menyimpan `thumbnailUrl`, `gambarUtamaUrl`, dan relasi galeri.
- API publik sudah membatasi data ke status `published`; Hall of Fame diurutkan `urutan ASC`.

## Akar masalah ditemukan

1. **Karusel Hall of Fame memakai indeks kartu, bukan indeks slide.** Navigasi bergeser satu kartu dan membungkus dengan modulo. Saat data lebih dari kapasitas viewport, satu tampilan dapat berisi gabungan kartu dari akhir dan awal daftar. Ini bukan slide berisi maksimal empat kartu.
2. **Logo Hall of Fame memakai `<img>` tanpa `onError`.** URL gagal menghasilkan broken-image icon. Foto memakai `ContentImage`, tetapi logo tidak memakai fallback setara.
3. **Kontrak upload Hall of Fame bergantung pada nama field internal.** `withUploadedImages()` menerima pasangan `foto_url`/`logo_instansi_url`; perbaikan menegaskan pemisahan file dari payload URL dan mempertahankan URL lama saat input file kosong.
4. **URL media lokal dibentuk dari base URL backend.** Jika deployment tidak mengatur `MEDIA_BASE_URL` ke origin publik, URL bisa menjadi `localhost`. Konfigurasi deployment wajib memakai URL publik. Kode storage tidak boleh mengganti URL hasil upload menjadi URL object sementara.
5. **Project Showcase mengirim seluruh array galeri bahkan ketika tidak ada perubahan dan mengganti relasi server.** URL yang kosong/preview sementara dapat menghapus galeri pada PATCH. Thumbnail memakai `SimpleImageField`, sehingga tidak memiliki crop atau pilihan rasio.
6. **Pilihan program masih menggunakan `TKJ` dan anggota memakai input teks bebas.** Nilai lama perlu kompatibel, tetapi input baru harus menggunakan `TKJT` dan dropdown yang sama.

## Batas perubahan

- Tidak ada storage baru, reset DB, atau penghapusan migration lama.
- Tidak mengubah desain besar. Perbaikan fokus alur URL gambar, fallback, pagination karusel, pilihan program, crop thumbnail, dan preservasi gambar pada edit.

## Perbaikan diterapkan

1. **Hall of Fame — foto & logo.** `hallOfFameService.parse()` sekarang benar-benar
   meneruskan slot berkas `foto_url`/`logo_instansi_url` ke `withUploadedImages()`.
   Sebelumnya payload dibangun ulang tanpa kolom berkas sehingga file dibuang dan
   `fotoUrl`/`logoInstansiUrl` tersimpan null. URL lama dipertahankan bila berkas
   tidak diganti; hanya penghapusan eksplisit yang mengosongkan URL.
2. **URL storage.** `storage.put()` menerima `baseUrl` opsional. Route unggahan
   memakai `MEDIA_BASE_URL`/`PUBLIC_STORAGE_URL` bila ada, atau origin request,
   sehingga `localhost` tidak pernah tersimpan permanen di produksi.
3. **Fallback gambar.** Logo instansi kini memakai `ContentImage` (placeholder +
   `onError`), bukan `<img>` tanpa fallback.
4. **Karusel.** Navigasi memakai indeks slide dengan `perPage` 4 (desktop), 2
   (tablet), 1 (mobile). Tombol dijepit di ujung, index slide di-clamp, dan tidak
   ada duplikasi modulo. Keyboard + swipe tetap bekerja.
5. **Program keahlian.** Opsi menjadi `RPL`, `PG`, `TKJT`, `TJAT`. Nilai lama `TKJ`
   dinormalkan ke `TKJT` (validator + service + migration). Program anggota memakai
   dropdown.
6. **Crop thumbnail.** `ThumbnailCropField` + `ImageCropEditor` menyediakan rasio
   16:9, 4:3, 1:1, dan Original. Hasil crop menjadi berkas baru yang diunggah lewat
   endpoint existing. Thumbnail dan gambar utama terpisah.
7. **Preservasi gambar saat edit.** Payload update parsial digabung dengan data
   tersimpan di server; `images`/`members` hanya dikirim bila berubah sehingga
   gambar existing tidak terhapus.

## Migration

`20261202050000_normalize_program_keahlian_tkjt` — UPDATE terkontrol
`student_projects.program_keahlian` dan `student_project_members.program_keahlian`
dari `TKJ` menjadi `TKJT`. Tidak menghapus data dan tidak menyentuh nilai lain.

## Pengujian

- `prisma validate`, `prisma generate`: sukses.
- `tests/hall-of-fame-project-showcase.test.js`: 13 lolos (termasuk unggah gambar,
  publish, edit parsial, normalisasi program, dan preservasi galeri).
- `frontend` lint, typecheck, `uji-image-crop`, dan `build:ci`: sukses.

## Push

- `a0af9806` fix(hall-of-fame): preserve images and paginate showcase cards
- `f2877ec2` fix(project-showcase): preserve images during edit and update
- `73991c1e` fix(hall-of-fame): normalize legacy program labels
