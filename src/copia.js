/* Copia de los datos en este móvil, para abrir al instante y sin conexión. Nunca guarda el permiso de Google.
   Cada cambio por enviar es un registro suelto: si la app está abierta dos veces, ninguna borra lo de la otra. */
const NAME = 'despensa', DATA = 'copia', QUEUE = 'cola';
const done = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ko(r.error ?? new Error('Copia ocupada')); });
const open = () => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => { r.result.createObjectStore(DATA); r.result.createObjectStore(QUEUE, { keyPath: 'id' }); }; return done(r); };
let last = Promise.resolve();
const use = fn => last = last.catch(() => {}).then(async () => { const db = await open(); try { return await fn(db); } finally { db.close(); } });
const change = (store, fn) => use(db => new Promise((ok, ko) => { const t = db.transaction(store, 'readwrite'); t.oncomplete = () => ok(true); t.onabort = t.onerror = () => ko(t.error); fn(t.objectStore(store)); })).catch(() => false);
/* sin clonar de más: «sent» solo vale mientras la app está abierta */
export const disk = {
  base: b => change(DATA, s => s.put(b, 'base')), photos: p => change(DATA, s => s.put(p, 'fotos')),
  push: items => change(QUEUE, s => items.forEach(({ sent, ...x }) => s.put(x))), drop: ids => change(QUEUE, s => ids.forEach(id => s.delete(id)))
};
/** Lo guardado, o null. */
export const readCopy = () => Promise.race([use(async db => { const t = db.transaction([DATA, QUEUE]), [base, photos, queue] = await Promise.all([done(t.objectStore(DATA).get('base')), done(t.objectStore(DATA).get('fotos')), done(t.objectStore(QUEUE).getAll())]); return base ? { base, photos, queue } : null; }).catch(() => null), new Promise(ok => setTimeout(ok, 4000, null))]);
export const eraseCopy = async () => { await change(DATA, s => s.clear()); await change(QUEUE, s => s.clear()); };
/* la copia de la prueba pequeña ya no sirve */
export const forgetTrial = () => { try { indexedDB.deleteDatabase('almacen-web'); localStorage.removeItem('almacen-web.hoja'); localStorage.removeItem('almacen-web.pruebas'); } catch { /* da igual */ } };
