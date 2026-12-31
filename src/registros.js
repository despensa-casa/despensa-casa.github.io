/* Modelo de la hoja. Solo se añaden filas, nunca se cambian ni se borran:
   - un producto corregido es otra fila con el mismo id y la versión siguiente;
   - las existencias son la suma de los movimientos, así dos personas a la vez no se pisan;
   - una fila repetida (mismo id y versión) cuenta una sola vez, así reenviar un guardado dudoso no duplica nada. */
export const TABLES = {
  Productos: ['id', 'version', 'borrado', 'nombre', 'marca', 'contenido', 'codigos', 'foto', 'cuando', 'quien'],
  Movimientos: ['id', 'producto', 'unidades', 'cuando', 'quien'],
  Fotos: ['id', 'datos', 'cuando', 'quien'],
  Config: ['clave', 'valor']
};
export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 20);

/** Filas de la hoja, con su cabecera, a objetos. Las filas estropeadas a mano se saltan y se cuentan. */
export function decode(table, [header = [], ...body]) {
  const missing = TABLES[table].filter(c => !header.includes(c)), rows = []; let damaged = 0;
  if (missing.length) throw new Error(`A la pestaña ${table} le faltan columnas: ${missing.join(', ')}.`);
  for (const cells of body) {
    if (!cells.some(c => c !== '')) continue;
    const r = Object.fromEntries(header.map((k, i) => [k, cells[i] ?? '']).filter(([k]) => TABLES[table].includes(k)));
    const good = table === 'Config' ? r.clave : r.id && (table !== 'Productos' || (Number.isInteger(r.version) && r.nombre !== '')) && (table !== 'Movimientos' || Number.isFinite(r.unidades)) && (table !== 'Fotos' || /^data:image\/(webp|jpeg|png);base64,[\w+/=]+$/.test(r.datos));
    if (good) rows.push(r); else damaged++;
  }
  return { rows, damaged };
}
/** Productos vigentes con sus existencias. */
export function view({ Productos = [], Movimientos = [] }) {
  const now = new Map(), stock = new Map(), seen = new Set();
  for (const p of Productos) { const old = now.get(p.id); if (!old || p.version > old.version || (p.version === old.version && String(p.cuando) > String(old.cuando))) now.set(p.id, p); }
  for (const m of Movimientos) if (!seen.has(m.id)) { seen.add(m.id); stock.set(m.producto, (stock.get(m.producto) || 0) + m.unidades); }
  return [...now.values()].filter(p => p.borrado !== true).map(p => ({ ...p, nombre: String(p.nombre), codigos: String(p.codigos).split(/[\s,]+/).filter(Boolean), stock: Math.max(0, stock.get(p.id) || 0) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
}
