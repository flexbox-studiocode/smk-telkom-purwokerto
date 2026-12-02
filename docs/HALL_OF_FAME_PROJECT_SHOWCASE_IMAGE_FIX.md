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
