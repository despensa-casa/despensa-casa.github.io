/* Estado de la app: lo leído de la hoja más lo que aún está por enviar.
   Cada cambio se ve al momento, se guarda en el móvil y sale hacia la hoja en cuanto hay sesión y conexión. */
import { COLS, apply, blank, fromRow, newId, split, toRow } from './registros.js';
const SEEN = 5000, BATCH = 400, WEIGHT = 1.5e6;
const nowhere = { base: async () => true, push: async () => true, drop: async () => true, photos: async () => true };

export class Almacen {
  constructor({ hoja, user, disk = nowhere, onChange = () => {}, now = () => new Date() }) {
    Object.assign(this, { hoja, user, disk, onChange, now, base: blank(), view: blank(), row: 1, lastId: 'id', seen: new Set(), readAt: 0, damaged: 0, queue: new Map(), photos: new Map(), photoRows: 0, cache: {}, syncing: null, unsure: true });
  }
  /* ---------- copia del móvil ---------- */
  snapshot() { return { shape: 2, sheet: this.hoja.id, user: this.user, base: this.base, row: this.row, lastId: this.lastId, seen: [...this.seen].slice(-SEEN), readAt: this.readAt, damaged: this.damaged }; }
  restore({ base, queue = [], photos }) {
    Object.assign(this, { base: base.base, row: base.row, lastId: base.lastId, seen: new Set(base.seen), readAt: base.readAt, damaged: base.damaged });
    if (photos) { this.photos = new Map(photos.list); this.photoRows = photos.count; }
    for (const x of queue) if (!this.seen.has(x.id)) { this.queue.set(x.id, x); if (x.photo) this.photos.set(x.id, x.photo); }
    this.rebuild(); return this;
  }
  rebuild() { this.view = Object.fromEntries(COLS.map(c => [c, new Map(this.base[c])])); for (const x of this.queue.values()) if (x.c) apply(this.view, { ...x, id: x.doc }); this.cache = {}; }

  /* ---------- lectura ---------- */
  get(c, id) { return this.view[c].get(id); }
  all(c) { return this.cache[c] ||= [...this.view[c]].map(([id, d]) => ({ ...d, id, name: String(d.name ?? '') })); }
  get pending() { return [...this.queue.values()].filter(x => !x.sent).length; }

  /* ---------- cambios ---------- */
  label(c, id, d) { const l = d?.l || d || {}, i = c === 'movements' && Object.values(d?.items || {})[0]; return String((i || l).name || this.get('products', (i || l).product || this.get(c, id)?.product)?.name || this.get(c, id)?.name || '').slice(0, 200); }
  write(op, c, doc, data) {
    /* lo mismo que se leerá de la hoja, y sin compartir nada con la pantalla */
    const d = op === 'delete' ? undefined : JSON.parse(JSON.stringify(data));
    const at = this.now().toISOString(), items = split(op, d).map(([op, d]) => ({ id: newId(), at, c, op, doc, d, label: this.label(c, doc, d) }));
    for (const x of items) { this.queue.set(x.id, x); apply(this.view, { ...x, id: doc }); }
    delete this.cache[c]; this.onChange(c); return this.disk.push(items);
  }
  /** Devuelve la referencia que se guarda en el producto. */
  addPhoto(data) { const x = { id: newId(), at: this.now().toISOString(), photo: data }; this.queue.set(x.id, x); this.photos.set(x.id, data); this.disk.push([x]); return 'hoja:' + x.id; }

  /* ---------- hoja ---------- */
  /** Envía lo pendiente y lee lo nuevo. Los cambios que lleguen mientras tanto salen en la vuelta siguiente. */
  sync() {
    return this.syncing ??= (async () => {
      /* tras un envío dudoso, primero se mira qué llegó */
      if (this.unsure && this.queue.size) await this.tail();
      for (let batch; (batch = this.next()).length;) {
        this.unsure = true;
        await this.hoja.append({ Cambios: batch.filter(x => x.c).map(x => toRow(x, this.user.email)), Fotos: batch.filter(x => x.photo).map(x => ({ id: x.id, datos: x.photo, cuando: x.at, quien: this.user.email })) });
        batch.forEach(x => { x.sent = true; }); this.unsure = false; this.unlisted = true; this.onChange();
      }
      await this.tail(); await this.fetchPhotos(); this.unsure = false;
    })().finally(() => { this.syncing = null; this.onChange(); });
  }
  next() { const out = []; let w = 0; for (const x of this.queue.values()) if (!x.sent) { w += (x.photo || JSON.stringify(x.d ?? '')).length; if (out.length && (out.length >= BATCH || w > WEIGHT)) break; out.push(x); } return out; }
  async tail() {
    let R = await this.hoja.changes(this.row);
    /* si alguien ha ordenado o borrado filas a mano, se lee todo otra vez */
    if (String(R[0]?.id ?? '') !== this.lastId) { Object.assign(this, { base: blank(), row: 1, lastId: 'id', seen: new Set(), damaged: 0 }); R = await this.hoja.changes(1); }
    let foreign = this.row === 1; const own = [];
    for (const r of R.slice(1)) {
      this.row++; this.lastId = String(r.id);
      if (!r.id && !r.datos) continue;
      const x = fromRow(r); if (!x) { this.damaged++; foreign = true; continue; }
      if (!this.seen.has(x.id)) { this.seen.add(x.id); apply(this.base, { ...x, id: x.doc }); }
      if (this.queue.delete(x.id)) own.push(x.id); else foreign = true;
    }
    if (this.seen.size > SEEN * 2) this.seen = new Set([...this.seen].slice(-SEEN));
    this.readAt = this.now().getTime();
    if (foreign) { this.rebuild(); }
    this.onChange(); await this.disk.base(this.snapshot()); if (own.length) await this.disk.drop(own);
  }
  async fetchPhotos() {
    const sent = [...this.queue.values()].filter(x => x.photo && x.sent).map(x => x.id);
    const lack = () => this.all('products').some(p => String(p.photo).startsWith('hoja:') && !this.photos.has(p.photo.slice(5)));
    for (const from of [this.photoRows, 0]) if (lack()) { const f = await this.hoja.photos(from); f.list.forEach(([id, d]) => this.photos.set(id, d)); this.photoRows = f.count; }
    if (sent.length || this.photos.size !== this.kept) { this.kept = this.photos.size; await this.disk.photos({ list: [...this.photos], count: this.photoRows }); sent.forEach(id => this.queue.delete(id)); await this.disk.drop(sent); }
  }
}
