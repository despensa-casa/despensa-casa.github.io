// Guarda el código de la app y las fotos de Open Food Facts que ya se han visto, nunca respuestas de Google. Se abre con lo guardado; una versión nueva se descarga entera mientras tanto.
// VERSION sale del contenido de FILES. Al cambiar un archivo, «npm run version» la renueva: sin eso el cambio no llega a nadie.
const VERSION = 'e91f8c877a623d7a', CACHE = `almacen-web-${VERSION}`, PHOTOS = 'fotos-off', MOST = 600, READER = 'lector-tesseract-7.0.0';
const FILES = ['./', 'app.css', 'manifest.webmanifest', 'privacidad.html', 'assets/baloo2.woff2', 'assets/icon-192.png', 'assets/icon-512.png', 'src/almacen.js', 'src/api.js', 'src/app.js', 'src/catalogo.js', 'src/compras.js', 'src/config.js', 'src/copia.js', 'src/datos.js', 'src/envases.js', 'src/errores.js', 'src/familias.js', 'src/google.js', 'src/hoja.js', 'src/hojas.js', 'src/iconos.js', 'src/inventario.js', 'src/lectores.js', 'src/nutricion.js', 'src/openfood.js', 'src/registros.js', 'src/reservas.js', 'src/sesion.js', 'src/tema.js', 'src/tabla.js', 'src/util.js', 'src/vistas.js', 'vendor/zxing-0.21.3.min.js'];
const at = f => new URL(f, self.registration.scope).href, KNOWN = new Set(FILES.map(at));
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(almacen-web-|lector-)/.test(k) && k !== CACHE && k !== READER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method === 'GET' && KNOWN.has(url)) e.respondWith(caches.open(CACHE).then(c => c.match(url)).then(r => r || fetch(e.request)));
  /* el lector de tablas pesa 5 MB: solo se guarda en quien lo usa */
  else if (e.request.method === 'GET' && url.startsWith(at('vendor/tesseract-'))) e.respondWith(caches.open(READER).then(async c => { const kept = await c.match(url); if (kept) return kept; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(url, r.clone())); return r; }));
  else if (e.request.method === 'GET' && url.startsWith('https://images.openfoodfacts.org/')) e.respondWith(photo(e, url));
});
/* con CORS, para que cada foto ocupe lo que pesa; si no puede ser, se enseña sin guardarla */
async function photo(e, url) {
  const c = await caches.open(PHOTOS), kept = await c.match(url); if (kept) return kept;
  let r; try { r = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch { return fetch(e.request); }
  if (r.ok) { const copy = r.clone(); e.waitUntil(c.put(url, copy).then(() => c.keys()).then(ks => Promise.all(ks.slice(0, Math.max(0, ks.length - MOST)).map(k => c.delete(k)))).catch(() => {})); }
  return r;
}
