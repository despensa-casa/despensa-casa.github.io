// Copia de los datos en este móvil, para abrir al instante y sin conexión. Nunca guarda el permiso de Google.
const NAME = 'almacen-web', STORE = 'copia', KEY = 'actual';
const done = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ko(r.error ?? new Error('Copia ocupada')); });
const open = () => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); return done(r); };
let last = Promise.resolve();
const use = (mode, fn) => last = last.catch(() => {}).then(async () => { const db = await open(); try { return await done(fn(db.transaction(STORE, mode).objectStore(STORE))); } finally { db.close(); } });
export const readCopy = () => Promise.race([use('readonly', s => s.get(KEY)).then(x => x ?? null, () => null), new Promise(ok => setTimeout(ok, 2000, null))]);
/** Devuelve si se pudo guardar: los cambios pendientes dependen de ello. */
export const writeCopy = c => use('readwrite', s => s.put(c, KEY)).then(() => true, () => false);
export const eraseCopy = () => use('readwrite', s => s.clear()).catch(() => {});
