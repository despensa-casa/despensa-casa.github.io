/* Lo que usan las pantallas para leer y cambiar datos. Dónde se guardan lo sabe almacen.js. */
import { COLS, PHOTO } from './registros.js';

let A = null, onWrite = () => { };
export const state = { problem: '' };
export const use = (almacen, wrote = onWrite) => { A = almacen; onWrite = wrote; };
export const current = () => A;
export const ready = () => Boolean(A?.readAt);
export const me = () => A?.user?.name || '';
const none = [];
export const get = (c, id) => A?.get(c, id);
export const all = c => A?.all(c) || none;
/* Se ve al momento. op: set, update, delete, merge (update que crea el documento si no existe) o add (suma unidades a un lote).
   Devuelve si quedó guardado en el móvil; de la hoja se encarga sesion.js. */
export function write(op, c, id, data) { const p = A.write(op, c, id, data); onWrite(p); return p; }
export const addPhoto = data => A.addPhoto(data);

/* ---------- fotos ---------- */
const OFF = /^https:\/\/images\.openfoodfacts\.org\/[\w./-]+$/, broken = new Set();
export const photoUrl = (p, big) => { const f = String(p?.photo || ''); if (f.startsWith('hoja:')) return A?.photos.get(f.slice(5)) || ''; return OFF.test(f) && !broken.has(f) ? big ? f.replace(/\.200\.jpg$/, '.400.jpg') : f : ''; };
/* una foto que no carga deja paso al dibujo del envase */
export const failed = src => { const f = src.replace(/\.400\.jpg$/, '.200.jpg'); if (!OFF.test(f) || broken.has(f)) return false; broken.add(f); return true; };
export const retryPhotos = () => { const n = broken.size; broken.clear(); return n > 0; };

/* ---------- copia de seguridad ---------- */
export function backup() {
  const data = Object.fromEntries(COLS.map(c => [c, Object.fromEntries(A.view[c])])), used = new Set(all('products').map(p => String(p.photo || '')));
  return { app: 'almacen-familiar', version: 2, date: new Date().toISOString(), data, photos: Object.fromEntries([...A.photos].filter(([id]) => used.has('hoja:' + id))) };
}
const ID = /^[\w\-.~:@+]{1,200}$/, isObj = o => o && typeof o === 'object' && !Array.isArray(o);
/* devuelve un texto con el problema, o "" si la copia se puede usar */
export function checkBackup(b) {
  if (!isObj(b) || b.app !== 'almacen-familiar' || !isObj(b.data)) return 'Este archivo no es una copia de la despensa.';
  if (b.version !== 2) return 'Esta copia es de otra versión de la app y no se puede restaurar aquí.';
  for (const c of COLS) {
    if (c === 'settings' && b.data[c] === undefined) continue; /* las copias anteriores no lo llevan */
    if (!isObj(b.data[c])) return 'La copia está incompleta: falta ' + c + '.';
    for (const [id, d] of Object.entries(b.data[c])) if (!ID.test(id) || !isObj(d)) return 'La copia está dañada en ' + c + '.';
  }
  for (const l of Object.values(b.data.lots)) if (!(l.units > 0) || !b.data.products[l.product]) return 'La copia tiene lotes que no se entienden.';
  if (b.photos !== undefined && (!isObj(b.photos) || !Object.entries(b.photos).every(([id, d]) => ID.test(id) && PHOTO.test(d)))) return 'La copia está dañada en las fotos.';
  return '';
}
/* deja los datos igual que la copia */
export function restore(b) {
  const now = backup().data, ref = {};
  for (const [id, d] of Object.entries(b.photos || {})) if (!A.photos.has(id)) ref['hoja:' + id] = addPhoto(d);
  for (const c of COLS.filter(c => b.data[c])) {
    for (const [id, d0] of Object.entries(b.data[c])) { const d = c === 'products' && ref[d0.photo] ? { ...d0, photo: ref[d0.photo] } : d0; if (JSON.stringify(now[c][id]) !== JSON.stringify(d)) A.write('set', c, id, d); }
    for (const id in now[c]) if (!(id in b.data[c])) A.write('delete', c, id);
  }
  onWrite();
}

/* ---------- empezar de cero ---------- */
/* productos: se borran con todo lo que habla de ellos. existencias: las fichas se quedan. Categorías, sitios, platos y comidas no se borran nunca */
const WIPE = { productos: ['shopping', 'lots', 'movements', 'purchases', 'products'], existencias: ['lots', 'movements'] };
/** Devuelve cómo volver atrás. */
export function wipe(mode) {
  const back = [], kill = (c, id) => { const d = A.get(c, id); back.push(() => A.write('set', c, id, d)); A.write('delete', c, id); };
  if (mode === 'productos') {
    for (const { id, ingredients } of all('dishes')) if (ingredients?.length) { back.push(() => A.write('update', 'dishes', id, { ingredients })); A.write('update', 'dishes', id, { ingredients: [] }); }
    for (const id of ['grupos', 'vistos']) if (A.get('settings', id)) kill('settings', id);
  }
  for (const c of WIPE[mode]) for (const id of [...A.view[c].keys()]) kill(c, id);
  onWrite();
  return () => { back.reverse().forEach(f => f()); onWrite(); };
}
