// Guarda solo el código de la app, nunca respuestas de Google. Se abre con lo guardado; una versión nueva se descarga entera mientras tanto.
// VERSION sale del contenido de FILES. Al cambiar un archivo, «npm run version» la renueva: sin eso el cambio no llega a nadie.
const VERSION = 'f611d52d59f2f946', CACHE = `almacen-web-${VERSION}`;
const FILES = ['./', 'app.css', 'manifest.webmanifest', 'privacidad.html', 'assets/baloo2.woff2', 'assets/icon-192.png', 'assets/icon-512.png', 'src/almacen.js', 'src/api.js', 'src/app.js', 'src/config.js', 'src/copia.js', 'src/errores.js', 'src/google.js', 'src/hoja.js', 'src/lectores.js', 'src/openfood.js', 'src/pruebas.js', 'src/registros.js', 'src/util.js', 'vendor/zxing-0.21.3.min.js'];
const at = f => new URL(f, self.registration.scope).href, KNOWN = new Set(FILES.map(at));
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('almacen-web-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method === 'GET' && KNOWN.has(url)) e.respondWith(caches.open(CACHE).then(c => c.match(url)).then(r => r || fetch(e.request)));
});
