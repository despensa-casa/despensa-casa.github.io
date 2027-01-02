/* Modelo de la hoja. La pestaña Cambios es un diario: solo se añaden filas y todos las aplican en el mismo orden,
   el de la hoja, así que todos los móviles llegan al mismo resultado.
   - Una fila repetida (mismo id) cuenta una vez: reenviar un guardado dudoso no duplica nada.
   - Las unidades de un lote se guardan como sumas y restas, no como total: dos personas a la vez no se pisan.

   settings/reserva  umbrales y prioridades de avisos      settings/grupos  mínimo y objetivo de cada grupo: {clave: {min, target}}      settings/vistos  avisos pospuestos: {until, ids}
   products/{id}   name, tipo (nombre común para ver juntas varias marcas de lo mismo), brand, category, place, min, target, pack, codes[], notes, photo (hoja:<id> o dirección de Open Food Facts), off (código del que salió la foto),
                   content, measure, envase (cómo se dibuja; vacío = automático), expKind (pref|cad), keep, openDays, prep, prepMin, water (ml), nut{kcal,fat,carb,prot} por 100 g o ml
   lots/{id}       product, place, units, exp, added, kind (pref|cad), batch, opened (fecha en que se abrió), reserved (apartado). Al agotarse desaparece
   movements/{mes_equipo_n}  month, items{ id: {at, by, type, product, name, units, from, to, lots, undone} }
   purchases/{id}  date, store, total, items{ id: {product, name, units, price} }
   places/{id}     name, icon, parent, kind, keep, capacity, capUnit (ud|kg|l), allowed[categorías], state, notes
   categories/{id} name, icon, parent, expKind, keep     lo que un producto no indica lo toma de aquí
   shopping/{id}   product|null, name, units, cart, any (vale cualquier marca del grupo)
   dishes/{id}     name, category, notes, ingredients[{product, units}]
   meals/{id}      date, slot, dish, cooked */
import { AppError } from './errores.js';

export const COLS = ['products', 'lots', 'categories', 'places', 'shopping', 'dishes', 'meals', 'purchases', 'movements', 'settings'];
const NAMES = { products: 'Producto', lots: 'Lote', categories: 'Categoría', places: 'Sitio', shopping: 'Lista de la compra', dishes: 'Plato', meals: 'Comida', purchases: 'Compra', movements: 'Historial', settings: 'Ajustes' };
const OPS = { set: 'guardar', update: 'cambiar', merge: 'completar', delete: 'borrar', add: 'sumar' };
const back = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])), COL = back(NAMES), OP = back(OPS);
export const TABLES = {
  Existencias: ['Producto', 'Marca', 'Categoría', 'Unidades', 'Mínimo', 'Próxima fecha', 'Sitio', ''],
  Cambios: ['id', 'cuando', 'quien', 'que', 'accion', 'clave', 'nombre', 'unidades', 'datos'],
  Fotos: ['id', 'datos', 'cuando', 'quien'],
  Config: ['clave', 'valor']
};
/** Google no admite más de 50.000 caracteres por celda. */
export const CELL = 45000;
export const PHOTO = /^data:image\/(webp|jpeg|png);base64,[\w+/=]+$/;
let tick = 0;
/** Ordenados por el momento en que se crean. */
export const newId = () => Date.now().toString(36).padStart(9, '0') + (tick = (tick + 1) % 46656).toString(36).padStart(3, '0') + crypto.randomUUID().replaceAll('-', '').slice(0, 10);

const obj = x => x && typeof x === 'object' && !Array.isArray(x);
/* sin copiar claves que cambien el prototipo: los datos vienen de una hoja que se puede tocar a mano */
export const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = obj(b[k]) ? merge(obj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
const EMPTY = .005, round = n => Math.round(n * 1e4) / 1e4;
/** Aplica un cambio sobre los datos. Nunca deja unidades negativas. */
export function apply(S, { c, op, id, d }) {
  const M = S[c], old = M.get(id);
  if (op === 'set') M.set(id, d);
  else if (op === 'delete') M.delete(id);
  else if (op === 'merge') M.set(id, merge(old || {}, d));
  else if (op === 'update') { if (old) M.set(id, merge(old, d)); }
  else if (op === 'add') {
    /* si dos personas deshacen lo mismo, solo cuenta la primera */
    if (d.undo) { const [doc, item] = d.undo; if (S.movements.get(doc)?.items?.[item]?.undone) return; }
    const units = round((old?.units || 0) + d.d);
    units > EMPTY ? M.set(id, { ...(old && !d.all ? old : d.l), units }) : M.delete(id);
  }
}
export const blank = () => Object.fromEntries(COLS.map(c => [c, new Map()]));
export const toRow = (x, who) => ({ id: x.id, cuando: x.at, quien: who, que: NAMES[x.c], accion: OPS[x.op], clave: x.doc, nombre: x.label, unidades: x.op === 'add' ? x.d.d : '', datos: x.op === 'delete' ? '' : JSON.stringify(x.d) });
/** Fila de Cambios a cambio, o null si no se entiende. */
export function fromRow(r) {
  const c = COL[r.que], op = OP[r.accion], doc = String(r.clave); if (!r.id || !c || !op || !doc) return null;
  if (op === 'delete') return { id: String(r.id), c, op, doc };
  let d; try { d = JSON.parse(r.datos); } catch { return null; }
  if (!obj(d) || (op === 'add' && (c !== 'lots' || !Number.isFinite(d.d) || !obj(d.l))) || (c === 'lots' && op === 'set' && !(d.units > 0))) return null;
  return { id: String(r.id), c, op, doc, d };
}
/** Celdas a objetos, según la cabecera. */
export function table(name, header = [], body = []) {
  const missing = TABLES[name].filter(k => k && !header.includes(k));
  if (missing.length) throw new AppError(`A la pestaña ${name} le faltan columnas: ${missing.join(', ')}.`);
  return body.map(cells => Object.fromEntries(header.map((k, i) => [k, cells[i] ?? ''])));
}
/** Un documento que no cabe en una celda se reparte en varios cambios. */
export function split(op, d) {
  if (op === 'delete' || JSON.stringify(d).length < CELL) return [[op, d]];
  if (!obj(d.items)) throw new AppError('Ese texto es demasiado largo para la hoja.');
  const { items, ...rest } = d, out = [[op, { ...rest, items: {} }]]; let part = {}, size = 0;
  for (const [k, v] of Object.entries(items)) { const n = JSON.stringify(v).length + k.length + 8; if (size + n > CELL - 200) { out.push(['merge', { items: part }]); part = {}; size = 0; } part[k] = v; size += n; }
  out.push(['merge', { items: part }]); return out;
}
