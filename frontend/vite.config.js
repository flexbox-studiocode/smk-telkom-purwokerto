import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { stelaDevPlugin } from './vite-plugin-stela.js'

export default defineConfig({
  plugins: [react(), tailwindcss(), stelaDevPlugin()],
  // Paket berat ini hanya di-import oleh chunk halaman admin yang di-lazy-load.
  // Tanpa pre-bundling eksplisit, Vite baru menemukannya saat halaman admin
  // dibuka, lalu menjalankan ulang optimizeDeps dan URL lama mengembalikan 504
  // "Outdated Optimize Dep". Chunk halaman admin gagal di-import, sehingga
  // keluar layar "Halaman Gagal Dimuat". Masukkan ke daftar awal supaya
  // dioptimasi sekali di awal sesi dev dan hash-nya stabil.
  optimizeDeps: {
    include: [
      '@tiptap/react',
      '@tiptap/starter-kit',
      '@tiptap/extension-text-align',
      '@tiptap/extension-table',
      'react-image-crop',
      'html-to-image',
      // RichContent/richText dipakai SEMUA halaman konten admin (berita,
      // pengumuman, prestasi, bkk, kalender, hall of fame, project showcase,
      // pustaka & audit WordPress). Kalau paket ini tidak di-prebundle, Vite
      // menemukannya saat halaman admin pertama dibuka, menjalankan ulang
      // optimizeDeps, dan chunk halaman yang sedang dimuat kena 504.
      'sanitize-html',
    ],
  },
  build: {
    manifest: true,
    // Keep bitmap assets cacheable instead of embedding them in the initial JavaScript.
    assetsInlineLimit: (file) => /\.(woff2|webp|avif|png|jpe?g)$/.test(file) ? false : undefined,
    rollupOptions: {
      output: {
        // Hex hashes keep "<name>-<8 hex>.<ext>" distinguishable from unhashed public/ files,
        // which the host's .htaccess (docs-cpanel/frontend.htaccess) relies on to apply
        // immutable caching by filename. Checked by scripts/uji-cache.mjs.
        hashCharacters: 'hex',
        // Only the always-needed framework is pinned; pinning animation libraries
        // caused Rolldown to merge shared runtime code into those chunks, which
        // pulled them into the initial bundle. Let lazy routes own them instead.
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id.replace(/\\/g, '/'))) return 'react-vendor';
        },
      },
    },
  },
})
