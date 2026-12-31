/* Estado de la app: lo leído de la hoja más lo que aún está por enviar.
   Cada cambio se ve al momento, se guarda en el móvil y sale hacia la hoja en cuanto hay sesión y conexión. */
import { newId, view } from './registros.js';
import { NetworkError, SessionError } from './errores.js';

export class Almacen {
  constructor({ hoja, user, keep = async () => true, onChange = () => {}, now = () => new Date() }) {
    Object.assign(this, { hoja, user, keep, onChange, now, rows: { Productos: [], Movimientos: [] }, pending: [], photos: new Map(), photoRows: 0, readAt: 0, damaged: 0, sending: null });
  }
  snapshot() { return { shape: 1, id: this.hoja.id, user: this.user, rows: this.rows, pending: this.pending, photos: [...this.photos], photoRows: this.photoRows, readAt: this.readAt }; }
  restore(c) { Object.assign(this, { rows: c.rows, pending: c.pending, photos: new Map(c.photos), photoRows: c.photoRows, readAt: c.readAt }); return this; }
  save() { return this.keep(this.snapshot()); }

  get products() { const more = t => this.pending.filter(x => x.table === t).map(x => x.row); return view({ Productos: [...this.rows.Productos, ...more('Productos')], Movimientos: [...this.rows.Movimientos, ...more('Movimientos')] }); }
  photo(p) { const f = String(p.foto || ''); return f.startsWith('hoja:') ? this.photos.get(f.slice(5)) || '' : /^https:\/\/images\.openfoodfacts\.org\/[\w./-]+$/.test(f) ? f : ''; }
  add(...items) {
    const stamp = { cuando: this.now().toISOString(), quien: this.user.email };
    for (const { table, row } of items) { this.pending.push({ table, row: { ...row, ...stamp } }); if (table === 'Fotos') this.photos.set(row.id, row.datos); }
    this.onChange(); return this.save();
  }
  create({ nombre, marca = '', contenido = '', codigo = '', foto = '', propia = '', unidades = 0 }) {
    const id = newId(), items = [];
    if (propia) { const f = newId(); items.push({ table: 'Fotos', row: { id: f, datos: propia } }); foto = 'hoja:' + f; }
    items.push({ table: 'Productos', row: { id, version: 1, borrado: false, nombre, marca, contenido, codigos: codigo, foto } });
    if (unidades) items.push({ table: 'Movimientos', row: { id: newId(), producto: id, unidades } });
    this.add(...items); return id;
  }
  /** Nunca deja existencias negativas. */
  move(producto, unidades) {
    const p = this.products.find(x => x.id === producto); if (!p || p.stock + unidades < 0) return false;
    this.add({ table: 'Movimientos', row: { id: newId(), producto, unidades } }); return true;
  }
  /** Envía lo pendiente. Los cambios que lleguen mientras tanto salen en la vuelta siguiente. */
  send() {
    return this.sending ??= (async () => {
      while (this.pending.length) {
        const batch = this.pending.slice(0, 50); await this.hoja.append(batch);
        for (const x of batch) if (x.table !== 'Fotos') this.rows[x.table].push(x.row);
        this.pending = this.pending.slice(batch.length); this.onChange(); await this.save();
      }
    })().finally(() => { this.sending = null; });
  }
  async refresh() {
    await this.send(); const got = await this.hoja.load();
    this.rows = { Productos: got.Productos, Movimientos: got.Movimientos }; this.damaged = got.damaged; this.readAt = this.now().getTime(); this.onChange();
    const lack = () => this.products.some(p => String(p.foto).startsWith('hoja:') && !this.photos.has(p.foto.slice(5)));
    for (const from of [this.photoRows, 0]) if (lack()) { const f = await this.hoja.photos(from); f.rows.forEach(r => this.photos.set(r.id, r.datos)); this.photoRows = f.count; }
    this.onChange(); await this.save();
  }
}
export const isWaiting = e => e instanceof NetworkError || e instanceof SessionError;
