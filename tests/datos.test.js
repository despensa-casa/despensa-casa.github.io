import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { TABLES, decode, view } from '../src/registros.js';
import { Almacen } from '../src/almacen.js';
import { googleApi } from '../src/api.js';
import { NetworkError, SessionError, AccessError } from '../src/errores.js';
import { lookup } from '../src/openfood.js';
import { current, expected, files } from './version.js';

const user = { email: 'a@example.com', name: 'A' };
class FakeSheet { constructor() { this.id = 'x'; this.rows = { Productos: [], Movimientos: [], Fotos: [] }; this.fail = null; }
  async append(items) { if (this.fail === 'antes') { this.fail = null; throw new NetworkError('sin red'); } for (const x of items) this.rows[x.table].push(x.row); if (this.fail === 'despues') { this.fail = null; throw new NetworkError('respuesta perdida'); } }
  async load() { return structuredClone({ Productos: this.rows.Productos, Movimientos: this.rows.Movimientos, damaged: 0 }); }
  async photos(from) { this.asked = from; return { rows: this.rows.Fotos.slice(from), count: this.rows.Fotos.length }; } }

test('dos personas cambian a la vez y no se pierde nada', async () => {
  const hoja = new FakeSheet(), a = new Almacen({ hoja, user }), id = a.create({ nombre: 'Leche', codigo: '0123', unidades: 5 }); await a.send();
  const b = new Almacen({ hoja, user: { email: 'b@example.com' } }); await b.refresh();
  a.move(id, -1); b.move(id, 2); await Promise.all([a.refresh(), b.refresh()]); await a.refresh();
  assert.equal(a.products[0].stock, 6); assert.equal(b.products[0].stock, 6);
});
test('un guardado cuya respuesta se pierde se repite sin duplicar', async () => {
  const hoja = new FakeSheet(), a = new Almacen({ hoja, user }); a.create({ nombre: 'Arroz', unidades: 3 }); hoja.fail = 'despues';
  await assert.rejects(a.send(), NetworkError); assert.equal(a.pending.length, 2); await a.refresh();
  assert.equal(a.pending.length, 0); assert.equal(hoja.rows.Movimientos.length, 2); assert.equal(a.products.length, 1); assert.equal(a.products[0].stock, 3);
});
test('sin conexión se guarda en la copia y sale después', async () => {
  const hoja = new FakeSheet(); let kept; const a = new Almacen({ hoja, user, keep: async c => { kept = structuredClone(c); return true; } });
  hoja.fail = 'antes'; const id = a.create({ nombre: 'Pan', unidades: 1 }); await assert.rejects(a.send());
  const b = new Almacen({ hoja, user }).restore(kept); assert.equal(b.products[0].stock, 1); b.move(id, 1); await b.send(); assert.equal(hoja.rows.Movimientos.length, 2); assert.equal(b.products[0].stock, 2);
});
test('no hay existencias negativas', () => { const a = new Almacen({ hoja: new FakeSheet(), user }), id = a.create({ nombre: 'Sal', unidades: 1 }); assert.equal(a.move(id, -1), true); assert.equal(a.move(id, -1), false); assert.equal(a.products[0].stock, 0); });
test('las fotos propias se piden solo si faltan', async () => {
  const hoja = new FakeSheet(), a = new Almacen({ hoja, user }); a.create({ nombre: 'Miel', propia: 'data:image/webp;base64,AAAA' }); await a.refresh(); assert.equal(hoja.asked, undefined);
  const b = new Almacen({ hoja, user }); await b.refresh(); assert.equal(hoja.asked, 0); assert.equal(b.photo(b.products[0]), 'data:image/webp;base64,AAAA');
  a.create({ nombre: 'Te', propia: 'data:image/webp;base64,BBBB' }); await a.send(); await b.refresh(); assert.equal(hoja.asked, 1); assert.equal(b.photo(b.products[1]), 'data:image/webp;base64,BBBB');
});
test('las filas estropeadas a mano se saltan y una columna que falta se avisa', () => {
  const p = TABLES.Movimientos, d = decode('Movimientos', [p, ['m1', 'a', 2, '', ''], ['m2', 'a', 'dos', '', ''], [], ['m3', 'a', -1]]); assert.equal(d.rows.length, 2); assert.equal(d.damaged, 1);
  assert.throws(() => decode('Movimientos', [['id', 'unidades']]), /producto/);
  assert.equal(view({ Productos: [{ id: 'a', version: 1, nombre: 'X', codigos: '' }, { id: 'a', version: 2, nombre: 'Y', codigos: '' }] })[0].nombre, 'Y');
});
test('una foto con una dirección ajena no se carga', () => { const a = new Almacen({ hoja: new FakeSheet(), user }); assert.equal(a.photo({ foto: 'https://malo.example/x.jpg' }), ''); assert.equal(a.photo({ foto: 'https://images.openfoodfacts.org/images/products/1/front.200.jpg' }).length > 0, true); });
test('errores de Google', async () => {
  const api = (status, body = {}) => googleApi({ getToken: () => 't', wait: async () => {}, fetch: async () => ({ ok: false, status, json: async () => body }) });
  await assert.rejects(api(401)('u'), SessionError); await assert.rejects(api(404)('u'), AccessError); await assert.rejects(api(503)('u'), NetworkError);
  await assert.rejects(api(403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } })('u'), NetworkError); await assert.rejects(api(403, { error: { details: [{ reason: 'SERVICE_DISABLED' }] } })('u'), /activar una API/);
});
test('Open Food Facts: encontrado, no encontrado, ocupado y foto ajena', async () => {
  const f = (status, d) => ({ fetch: async () => ({ ok: status < 400, status, json: async () => d }) });
  assert.deepEqual(await lookup('3017620422003', f(200, { status: 1, product: { product_name: 'Nutella', brands: 'Ferrero,Nutella', quantity: '400 g', image_front_small_url: 'https://malo.example/a.jpg', nutriments: { 'energy-kcal_100g': 539 } } })), { nombre: 'Nutella', marca: 'Ferrero', contenido: '400 g', foto: '', kcal: 539 });
  assert.equal(await lookup('11111111', f(404, { status: 0 })), null); assert.equal(await lookup('../x', f(200, {})), null);
  await assert.rejects(lookup('22222222', f(429, {})), NetworkError);
});
test('sw.js guarda todos los archivos y su versión está al día', () => {
  for (const f of readdirSync(new URL('../src/', import.meta.url))) assert.ok(files.includes('src/' + f), 'falta src/' + f);
  assert.equal(current, expected(), 'ejecuta npm run version');
});
