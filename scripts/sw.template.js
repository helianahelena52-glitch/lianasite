/* Service worker do Vade Mecum Vivo (gerado por scripts/build-sw.ts). */
const VERSION = '__VERSION__';
const SHELL = __SHELL__;
const SHELL_CACHE = 'vmv-shell-' + VERSION;
// Texto das leis: sobrevive às atualizações do site (é renovado em segundo plano quando há rede).
const DATA_CACHE = 'vmv-data';
const FONT_CACHE = 'vmv-fonts';
// Páginas visitadas (ex.: a página de cada lei aberta).
const PAGE_CACHE = 'vmv-pages';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (c) => {
      // Em lotes, para não estourar conexões; um arquivo que falhe não impede a instalação.
      for (let i = 0; i < SHELL.length; i += 20) await Promise.all(SHELL.slice(i, i + 20).map((u) => c.add(u).catch(() => undefined)));
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vmv-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const fromCache = (req, opts) => caches.match(req, opts);

async function networkFirst(req, cacheName, opts) {
  try {
    const res = await fetch(req);
    if (res.ok && cacheName) (await caches.open(cacheName)).put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await fromCache(req, opts);
    if (hit) return hit;
    throw e;
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  // Também procura nos outros caches (ex.: catálogo e jurisprudência vêm no app shell).
  const hit = (await cache.match(req)) || (await caches.match(req));
  const net = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => undefined);
  return hit || (await net) || new Response('Sem conexão.', { status: 503, statusText: 'offline' });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fontes do Google.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(req, FONT_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Páginas: rede primeiro (conteúdo atualizado); sem rede, a cópia guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      networkFirst(new Request(url.pathname, { credentials: 'same-origin' }), PAGE_CACHE, { ignoreSearch: true }).catch(async () =>
        (await fromCache(url.pathname.endsWith('/') ? url.pathname : url.pathname + '/', { ignoreSearch: true })) ||
        (await fromCache('/', { ignoreSearch: true })) ||
        new Response('<h1>Sem conexão</h1>', { headers: { 'content-type': 'text/html; charset=utf-8' } })),
    );
    return;
  }
  // Navegação interna do Next (payload RSC "index.txt?_rsc=…").
  if (url.searchParams.has('_rsc') || url.pathname.endsWith('.txt')) {
    event.respondWith(networkFirst(new Request(url.pathname), PAGE_CACHE, { ignoreSearch: true }));
    return;
  }
  // JS/CSS com hash no nome: imutáveis.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      fromCache(req)
        .then((hit) => hit || fromCache(decodeURI(url.pathname)) || fromCache(encodeURI(decodeURI(url.pathname)).replace(/\[/g, '%5B').replace(/\]/g, '%5D')))
        .then((hit) => hit || fetch(req).then(async (res) => {
          if (res.ok) (await caches.open(SHELL_CACHE)).put(req, res.clone());
          return res;
        })),
    );
    return;
  }
  // Texto das leis, sumários, busca e estudo.
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(staleWhileRevalidate(req, DATA_CACHE));
    return;
  }
  event.respondWith(fromCache(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
