import { createElement as h } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { PassThrough } from 'node:stream';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';
import sharp from 'sharp';
import { parse } from 'parse5';

// Explicit test-only build: no live database, no invented records, never deploy this output.
const offline = process.argv.includes('--offline');
if (offline && (process.env.CI !== 'true' || process.env.VERCEL)) throw new Error('SEO: --offline is restricted to non-Vercel CI tests.');
// Prerender mode:
//   strict     (default) - abort the build if public data cannot be fetched. Use for local/VPS builds
//                          where the backend is guaranteed reachable, so broken feeds never ship.
//   resilient  - if the public data source is unreachable at build time, still emit a working SPA:
//                          static routes prerender without dynamic detail entries and are marked noindex,
//                          while the browser fetches live content at runtime. Use for Vercel builds where
//                          the separately deployed backend may not be reachable from the build sandbox.
// Never invents records: an unreachable source yields empty lists, not fake content.
const prerenderMode = (process.env.PRERENDER_MODE || 'strict').trim().toLowerCase();
const resilient = prerenderMode === 'resilient';
if (!['strict', 'resilient'].includes(prerenderMode)) throw new Error(`SEO: unknown PRERENDER_MODE "${prerenderMode}" (expected strict|resilient).`);
const root = process.cwd();
const dist = path.join(root, 'dist');
const server = await createServer({ appType: 'custom', logLevel: 'error', server: { middlewareMode: true } });
const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = html => {
  let text = html;
  let previous;
  do {
    previous = text;
    text = text.replace(/<br\s*\/?\s*>/gi, ' ').replace(/<[^>]*>/g, '');
  } while (text !== previous);
  return text.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
};
try {
  const { default: App } = await server.ssrLoadModule('/src/App.jsx');
  const { default: LanguageProvider } = await server.ssrLoadModule('/src/context/LanguageProvider.jsx');
  const { PAGE_META, SITE_URL, OG_IMAGE, pageMetadata, detailDescription, articleMetadata } = await server.ssrLoadModule('/src/utils/seo.js');
  const data = await server.ssrLoadModule('/src/data/dummyData.js');
  const { profilGuruDetail } = await server.ssrLoadModule('/src/data/profilGuruData.js');
  const { default: DetailLayout } = await server.ssrLoadModule('/src/components/DetailLayout.jsx');
  const publicContent = {};
  let degraded = false;
  const { toBeritaItem, toPengumumanItem, toPrestasiItem, toBkkItem } = await server.ssrLoadModule('/src/utils/publicContent.js');
  for (const [type, service, method, map] of [
    ['berita', 'beritaService', 'getPublishedBerita', toBeritaItem],
    ['pengumuman', 'pengumumanService', 'getPublishedPengumuman', toPengumumanItem],
    ['prestasi', 'prestasiService', 'getPrestasi', toPrestasiItem],
    ['bkk', 'bkkService', 'getActiveBkk', toBkkItem],
  ]) {
    if (offline) {
      publicContent[type] = [];
      continue;
    }
    const module = await server.ssrLoadModule(`/src/services/${service}.js`);
    // Only existing public read APIs participate; a failed fetch must never publish dummy records.
    try { publicContent[type] = (await module[method]()).map(map); }
    catch (cause) {
      if (!resilient) throw new Error(`SEO: cannot prerender published ${type}; aborting instead of deploying loading-only pages. Retry when the public data source is available.`, { cause });
      // Resilient Vercel build: keep the SPA functional with an empty list (browser fetches at runtime).
      console.warn(`SEO: [resilient] public ${type} unavailable at build time (${cause?.message || cause}); prerendering empty feed, routes marked noindex.`);
      publicContent[type] = [];
      degraded = true;
    }
  }
  // Hall of Fame detail pages are slug-based and share the public read service
  // used by the home carousel and the /prestasi section.
  publicContent['hall-of-fame'] = [];
  if (!offline) {
    const { getHallOfFame } = await server.ssrLoadModule('/src/services/hallOfFameService.js');
    try { publicContent['hall-of-fame'] = (await getHallOfFame({ limit: 100 })).data; }
    catch (cause) {
      if (!resilient) throw new Error('SEO: cannot prerender published hall-of-fame; aborting instead of deploying loading-only pages.', { cause });
      console.warn(`SEO: [resilient] public hall-of-fame unavailable at build time (${cause?.message || cause}); prerendering empty feed.`);
      degraded = true;
    }
  }
  let spmbData = { items: [], stats: null }, events = [];
  if (!offline) {
    const { getSpmbInformation, getSpmbStatistics } = await server.ssrLoadModule('/src/services/spmbInformationService.js');
    const { getEvents } = await server.ssrLoadModule('/src/services/eventService.js');
    try {
      const [items, stats, rows] = await Promise.all([getSpmbInformation(true), getSpmbStatistics(), getEvents(true)]);
      spmbData = { items, stats };
      events = rows;
    } catch (cause) {
      if (!resilient) throw cause;
      console.warn(`SEO: [resilient] SPMB/events unavailable at build time (${cause?.message || cause}); prerendering empty feeds, routes marked noindex.`);
      degraded = true;
    }
  }
  const pages = {};
  for (const name of ['Landing', 'Berita', 'Pengumuman', 'Prestasi', 'Bkk', 'Spmb', 'Kalender']) pages[name] = (await server.ssrLoadModule(`/src/pages/${name}Page.jsx`)).default;
  const { default: HallOfFameDetailPage } = await server.ssrLoadModule('/src/pages/HallOfFameDetailPage.jsx');
  const { default: KoleksiPage } = await server.ssrLoadModule('/src/pages/KoleksiPage.jsx');
  const collections = {
    '/pengumuman/populer': 'pengumuman-populer',
    '/pengumuman/semua': 'pengumuman-semua',
    '/pengumuman/timeline': 'pengumuman-timeline',
    '/pengumuman/informasi-penting': 'pengumuman-informasi-penting',
    '/berita/trending': 'berita-trending',
    '/berita/agenda': 'berita-agenda',
    '/prestasi/galeri': 'prestasi-galeri',
  };
  const detailContent = {};
  for (const [type, name] of [['berita', 'Berita'], ['pengumuman', 'Pengumuman'], ['prestasi', 'Prestasi']]) detailContent[type] = (await server.ssrLoadModule(`/src/components/${type}/${name}DetailKonten.jsx`)).default;
  const manifest = JSON.parse(await readFile(path.join(dist, '.vite/manifest.json'), 'utf8'));
  const template = (await readFile(path.join(dist, 'index.html'), 'utf8'))
    .replace(/\s*<meta (?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g, '')
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
    .replace(/\s*<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/\s*<link rel="stylesheet" data-seo-style[^>]*>/g, '')
    .replace(/<div id="root">[\s\S]*<\/div>/, '<div id="root"></div>')
    .replace(/\s*<title>[\s\S]*?<\/title>/, '');
  const render = pathname => new Promise((resolve, reject) => {
    let html = '';
    const output = new PassThrough();
    output.on('data', chunk => { html += chunk; });
    output.on('end', () => resolve(html));
    output.on('error', reject);
    let content = h(App);
    if (pathname === '/') content = h(pages.Landing, { initialPrestasi: publicContent.prestasi });
    if (pathname === '/bkk') content = h(pages.Bkk, { initialItems: publicContent.bkk });
    if (pathname === '/spmb') content = h(pages.Spmb, { initialData: spmbData });
    if (pathname === '/kalender') content = h(pages.Kalender, { initialItems: events });
    for (const [type, name] of [['berita', 'Berita'], ['pengumuman', 'Pengumuman'], ['prestasi', 'Prestasi']]) {
      if (pathname === `/${type}`) content = h(pages[name], { initialItems: publicContent[type] });
      const item = publicContent[type]?.find(entry => pathname === `/${type}/${entry.slug}`);
      if (item) content = h(DetailLayout, { item, backTo: `/${type}`, backLabel: name }, h(detailContent[type], { item, relatedItems: publicContent[type].filter(entry => entry.slug !== item.slug).slice(0, 3) }));
    }
    if (collections[pathname]) content = h(KoleksiPage, { jenis: collections[pathname], initialItems: publicContent[pathname.split('/')[1]] });
    const hallItem = publicContent['hall-of-fame']?.find(entry => pathname === `/hall-of-fame/${entry.slug}`);
    if (hallItem) content = h(HallOfFameDetailPage, { initialPerson: hallItem });
    const stream = renderToPipeableStream(h(MemoryRouter, { initialEntries: [pathname] }, h(LanguageProvider, null, content)), {
      onAllReady() { stream.pipe(output); }, onError: reject,
    });
  });
  // /jurusan/project/:slug is CMS-backed (ProjectDetailPage); prerendering dummy slugs only emits identical loading shells.
  const staticDetails = [
    ['/jurusan', data.jurusanDetail], ['/profil-sekolah/guru', profilGuruDetail],
    ['/galeri', data.galeriDetail], ['/berita/agenda', data.agendaDetail],
    ['/bkk/panduan', data.panduanDetail], ['/bkk/pkl', data.pklDetailLengkap],
    ['/bkk/roadmap', data.roadmapDetail],
  ];
  const routes = [...new Set([
    ...Object.keys(PAGE_META).filter(route => !['/login', '/dashboard'].includes(route)),
    ...staticDetails.flatMap(([base, entries]) => entries.map(item => `${base}/${item.slug}`)),
    ...Object.entries(publicContent).filter(([type]) => type !== 'bkk').flatMap(([type, entries]) => entries.map(item => `/${type}/${item.slug}`)),
  ])];
  const school = { description: PAGE_META['/'][1], address: data.footerData.kontak.address, telephone: data.footerData.kontak.phone, email: data.footerData.kontak.email, sameAs: data.footerData.socials.map(item => item.href) };
  const stylesFor = route => {
    const css = new Set();
    const seen = new Set();
    const collect = key => {
      if (seen.has(key)) return;
      seen.add(key);
      const entry = manifest[key];
      entry?.css?.forEach(file => css.add(file));
      entry?.imports?.forEach(collect);
    };
    collect('index.html');
    // Hero/carousel CSS is emitted into a shared lazy chunk, not index.html.
    // Include the same existing styles before JS; never expose inactive slides unstyled.
    Object.keys(manifest).filter(key => key.startsWith('_RibbonDivider-') || key.startsWith('_PageHeroCarousel-')).forEach(collect);
    if (route === '/') {
      collect('src/pages/LandingPage.jsx');
      collect('src/components/FacilitiesSection.jsx');
    }
    if (route === '/fasilitas') collect('src/pages/FasilitasPage.jsx');
    if (/^\/jurusan\/[^/]+$/.test(route)) collect('src/pages/JurusanDetailPage.jsx');
    if (route === '/kalender') collect('src/pages/KalenderPage.jsx');
    if (route === '/spmb') collect('src/pages/SpmbPage.jsx');
    if (/^\/hall-of-fame\/[^/]+$/.test(route)) collect('src/pages/HallOfFameDetailPage.jsx');
    return [...css].filter(file => !template.includes(`href="/${file}"`)).map(file => `<link rel="stylesheet" data-seo-style href="/${file}" />`).join('');
  };
  const breadcrumbsFrom = (html, route) => {
    const trails = [];
    const visit = node => {
      const attrs = Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]));
      if (node.tagName === 'nav' && ['Jejak navigasi', 'Breadcrumb'].includes(attrs['aria-label'])) trails.push(node);
      else (node.childNodes || []).forEach(visit);
    };
    visit(parse(html));
    const trail = trails[0];
    if (!trail) return undefined; // Do not invent a trail where the UI has none.
    const items = [];
    const label = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(label).join('');
    const links = node => {
      const attrs = Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]));
      if (node.tagName === 'a' && attrs.href) items.push({ name: label(node).trim(), path: attrs.href });
      if (attrs['aria-current'] === 'page') items.push({ name: label(node).trim(), path: route });
      (node.childNodes || []).forEach(links);
    };
    links(trail);
    return items.length >= 2 ? items : undefined;
  };
  const head = (metadata, image = OG_IMAGE) => `<title>${escape(metadata.title)}</title>
    <meta name="description" content="${escape(metadata.description)}" />
    <meta name="robots" content="${metadata.indexable && !offline ? 'index, follow' : 'noindex, follow'}" />
    ${metadata.indexable ? `<link rel="canonical" href="${metadata.url}" />` : ''}
    <meta property="og:title" content="${escape(metadata.title)}" />
    <meta property="og:description" content="${escape(metadata.description)}" />
    <meta property="og:type" content="${metadata.ogType}" />
    <meta property="og:url" content="${metadata.url}" />
    <meta property="og:image" content="${escape(image)}" />
    <meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escape(metadata.title)}" />
    <meta name="twitter:description" content="${escape(metadata.description)}" />
    <meta name="twitter:image" content="${escape(image)}" />
    <script type="application/ld+json" data-school-schema>${JSON.stringify(metadata.jsonLd).replace(/</g, '\\u003c')}</script>`;
  for (const route of routes) {
    if (route.includes('..') || route.includes('\\') || new URL(route, SITE_URL).pathname !== route) throw new Error(`Invalid public route: ${route}`);
    let html = await render(route);
    if ((html.match(/<h1\b/g) || []).length !== 1) throw new Error(`${route}: expected exactly one H1`);
    if (html.includes('id="error-title"')) throw new Error(`${route}: rendered an error page`);
    const title = PAGE_META[route]?.[0] || `${plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1])} | SMK Telkom Purwokerto`;
    const description = PAGE_META[route]?.[1] || detailDescription({ title: plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1]), lead: plain(html.match(/<h1\b[\s\S]*?<\/h1>[\s\S]*?<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1] || '') });
    const breadcrumbs = breadcrumbsFrom(html, route);
    const article = publicContent.berita?.find(item => route === `/berita/${item.slug}`);
    const hallProfile = publicContent['hall-of-fame']?.find(item => route === `/hall-of-fame/${item.slug}`);
    // When the resilient build could not reach the public data source, dynamic-content routes contain
    // loading placeholders at build time. Mark them noindex so search engines never index loading shells;
    // the SPA fetches live content at runtime. Static routes keep their normal indexability.
    const dynamicRoute = route === '/' || ['/berita', '/pengumuman', '/prestasi', '/bkk', '/spmb', '/kalender'].some(base => route === base || route.startsWith(`${base}/`));
    const indexable = !(degraded && dynamicRoute);
    const metadata = pageMetadata({ pathname: route, title, description, school, breadcrumbs, article: article ? articleMetadata(article) : undefined, indexable });
    const profileImage = hallProfile?.fotoUrl && /^https?:\/\//.test(hallProfile.fotoUrl) ? hallProfile.fotoUrl : OG_IMAGE;
    // SSR uses source asset URLs; map them to the exact files emitted by the client build.
    html = html.replace(/\/src\/assets\/[^"'\s<>)]+/g, url => {
      const asset = manifest[url.slice(1).split('?')[0]];
      if (!asset) throw new Error(`Missing production asset: ${url}`);
      return `/${asset.file}`;
    });
    // React 19 emits an image preload for every SSR <img>. On home this made
    // logos and below-fold artwork compete with hero LCP. Retain only images
    // explicitly marked high priority; all other images keep normal lazy loading.
    html = html.replace(/<link rel="preload" as="image"[^>]*\/>/g, link => (
      /fetchPriority="high"/i.test(link) ? link : ''
    ));
    const directory = route === '/' ? dist : path.join(dist, route.slice(1));
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'index.html'), template.replace('</head>', `${head(metadata, profileImage)}${stylesFor(route)}</head>`).replace('<div id="root"></div>', `<div id="root">${html}</div>`));
  }
  // Unknown URLs and account screens start non-indexable; validated public detail data updates metadata in the browser.
  await writeFile(path.join(dist, 'app.html'), template.replace('</head>', `${head(pageMetadata({ pathname: '/', title: 'SMK Telkom Purwokerto', description: 'Website SMK Telkom Purwokerto.', indexable: false }))}</head>`));
  await sharp(path.join(root, 'src/assets/tentang/profil-hero.jpg')).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 88 }).toFile(path.join(dist, 'og-school.jpg'));
  await writeFile(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map(route => `<url><loc>${SITE_URL}${route}</loc></url>`).join('')}</urlset>\n`);
  await writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  await writeFile(path.join(dist, 'seo-routes.json'), JSON.stringify(routes));
  if (offline) {
    await writeFile(path.join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    await writeFile(path.join(dist, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
    console.warn('SEO: OFFLINE CI TEST OUTPUT ONLY. Public feeds are empty. Do not deploy dist.');
  }
  console.log(`SEO: prerendered ${routes.length} public routes (mode=${prerenderMode}${degraded ? ', degraded: dynamic routes noindex' : ''}), generated sitemap, robots and school OG image.`);
} finally {
  await server.close();
}
