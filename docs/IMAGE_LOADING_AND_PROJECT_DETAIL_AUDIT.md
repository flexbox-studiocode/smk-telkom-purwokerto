# Image Loading and Project Detail Audit

## Scope

Hall of Fame and Student Project Showcase image upload, preview, persistence, delivery, and admin detail view.

## Root causes found

- Stored media URLs could use loopback origins, breaking production clients.
- Static media route used default cross-origin policy, blocking images when frontend and API use different origins.
- Admin previews used raw image elements without shared loading/error state.
- New object URLs needed lifecycle cleanup; existing server URLs must never be revoked.
- Project gallery preview treated existing URLs and local files inconsistently.
- Project admin lacked read-only detail view.

## Fixes

- `backend/src/utils/storage.js` prioritizes `MEDIA_BASE_URL`, `PUBLIC_STORAGE_URL`, and `PUBLIC_URL`; request origin is accepted only through allowlist validation. Production rejects loopback.
- `/uploads/content-images` uses configured upload root, denies dotfiles, disables directory index/redirect, and sends `Cross-Origin-Resource-Policy: cross-origin`.
- `ContentImage` now supports load/error callbacks. Hall of Fame and project admin previews use it.
- Local preview object URLs are revoked on replacement/unmount. Existing server URLs remain unchanged.
- Edit forms preserve old image URLs until replacement upload succeeds. Explicit clear sends null. Canceling a new file restores old preview.
- Project Showcase has `Eye` action and responsive read-only `ProjectDetailModal` with metadata, members, thumbnail, main image, description, gallery, and safe external links.
- `backend/scripts/audit-media-urls.mjs` audits legacy URLs. Default mode is dry-run; `--apply` only rewrites loopback origin using configured public base. It never deletes files.

## Deployment requirements

Set a public backend media base in production:

- `MEDIA_BASE_URL=https://api.example.com`
- persistent `UPLOAD_ROOT`
- frontend `VITE_API_BASE_URL` must not use localhost/127.0.0.1
- configure `MEDIA_ALLOWED_HOSTS` when request-origin fallback is needed

Run audit before migration:

```bash
npm run media:audit
npm run media:audit -- --check-files
npm run media:audit -- --apply
```

Review dry-run output first. Missing files require re-upload; script never removes data.

## Verification

- `prisma validate`: pass
- media URL tests: 3 pass
- Hall of Fame/Project Showcase integration tests: 14 pass
- frontend ESLint targeted files: pass
- frontend `npm run build:ci`: pass

No DB schema or migration changes made.
