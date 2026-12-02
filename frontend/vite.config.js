import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { stelaDevPlugin } from './vite-plugin-stela.js'

export default defineConfig({
  plugins: [react(), tailwindcss(), stelaDevPlugin()],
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
