import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
const { TABLES, CELL, table, split } = await import('../src/registros.js');
const { Almacen } = await import('../src/almacen.js');
const { googleApi } = await import('../src/api.js');
const { NetworkError, SessionError, AccessError } = await import('../src/errores.js');
const D = await import('../src/datos.js'), I = await import('../src/inventario.js'), { lookup, size, hint, gaps } = await import('../src/openfood.js');
const { current, expected, files } = await import('./version.js');

/* hoja simulada: guarda celdas, como la de verdad */
class FakeSheet {
  constructor() { this.id = 'x'; this.cells = { Cambios: [TABLES.Cambios], Fotos: [TABLES.Fotos] }; this.fail = null; this.reads = []; }
  async append(rows) { if (this.fail === 'antes') { this.fail = null; throw new NetworkError('sin red'); } for (const t in rows) this.cells[t].push(...rows[t].map(r => TABLES[t].map(c => r[c] ?? ''))); if (this.fail === 'despues') { this.fail = null; throw new NetworkError('respuesta perdida'); } }
  async changes(from) { this.reads.push(from); return structuredClone(table('Cambios', this.cells.Cambios[0], this.cells.Cambios.slice(from - 1))); }
  async photos(from) { this.asked = from; const R = this.cells.Fotos.slice(from + 1); return { count: from + R.length, list: R.map(r => [r[0], r[1]]) }; }
}
const user = n => ({ email: n + '@example.com', name: n }), person = (hoja, n = 'a') => new Almacen({ hoja, user: user(n) });
const as = (a, f) => { D.use(a, () => {}); return f(); };
const setup = async () => { const hoja = new FakeSheet(), a = person(hoja), b = person(hoja, 'b'); as(a, () => { D.write('set', 'products', 'p', { name: 'Leche' }); I.put('p', 5, '', null); }); await a.sync(); await b.sync(); return { hoja, a, b }; };
const stock = a => as(a, () => I.stock('p'));

test('dos personas cambian a la vez y no se pierde nada', async () => {
  const { a, b } = await setup(); as(a, () => I.useOne('p')); as(b, () => I.put('p', 2, '', null)); as(b, () => D.write('update', 'products', 'p', { brand: 'X' })); as(a, () => D.write('update', 'products', 'p', { min: 3 }));
  await Promise.all([a.sync(), b.sync()]); await a.sync(); await b.sync();
  assert.equal(stock(a), 6); assert.equal(stock(b), 6); assert.deepEqual(a.get('products', 'p'), { name: 'Leche', brand: 'X', min: 3 }); assert.deepEqual([...a.view.lots], [...b.view.lots]);
});
test('gastar lo último los dos a la vez no deja unidades negativas', async () => {
  const { a, b } = await setup(); as(a, () => I.take('p', 5)); as(b, () => I.take('p', 5)); await a.sync(); await b.sync(); await a.sync(); assert.equal(stock(a), 0); assert.equal(stock(b), 0);
});
test('si los dos deshacen lo mismo cuenta una vez', async () => {
  const { a, b } = await setup(); as(a, () => I.take('p', 2)); await a.sync(); await b.sync();
  for (const x of [a, b]) as(x, () => { const m = I.movements().find(m => m.type === 'gasto'); assert.equal(I.undo(m.doc, m.id), true); }); await a.sync(); await b.sync(); await a.sync(); assert.equal(stock(a), 5); assert.equal(stock(b), 5);
});
test('gastar medio envase, corregir y deshacer', async () => {
  const { a } = await setup(); as(a, () => { const u = I.take('p', .5); assert.equal(I.stock('p'), 4.5); assert.equal(I.lots('p').length, 2); assert.equal(u(), true); assert.equal(I.stock('p'), 5); assert.equal(I.lots('p').length, 1);
    const c = I.correct(I.lots('p')[0].id, { units: 9, exp: '2030-01-01' }); assert.equal(I.stock('p'), 9); c(); assert.equal(I.stock('p'), 5); assert.equal(I.lots('p')[0].exp, null); });
  await a.sync(); const b = person(a.hoja, 'c'); await b.sync(); assert.equal(stock(b), 5);
});
test('un guardado cuya respuesta se pierde se repite sin duplicar', async () => {
  const { hoja, a } = await setup(), n = hoja.cells.Cambios.length; as(a, () => I.put('p', 1, '', null)); hoja.fail = 'despues'; await assert.rejects(a.sync(), NetworkError); assert.equal(a.pending, 2); await a.sync(); assert.equal(a.pending, 0); assert.equal(hoja.cells.Cambios.length, n + 2); assert.equal(stock(a), 6);
  /* reabrir la app con la cola vieja tampoco duplica */
  as(a, () => I.put('p', 1, '', null)); const queue = [...a.queue.values()].map(x => ({ ...x })), base = structuredClone(a.snapshot()); await a.sync();
  const c = person(hoja).restore({ base, queue }); await c.sync(); assert.equal(stock(c), 7); assert.equal(hoja.cells.Cambios.length, n + 4);
});
test('sin conexión se guarda en el móvil y sale después', async () => {
  const { hoja, a } = await setup(); as(a, () => I.useOne('p')); hoja.fail = 'antes'; await assert.rejects(a.sync());
  const c = person(hoja).restore({ base: structuredClone(a.snapshot()), queue: structuredClone([...a.queue.values()]) }); assert.equal(stock(c), 4); await c.sync(); assert.equal(stock(c), 4); assert.equal(c.queue.size, 0);
});
test('solo se lee lo nuevo, y si alguien toca filas a mano se lee todo', async () => {
  const { hoja, a, b } = await setup(); as(b, () => I.useOne('p')); await b.sync(); hoja.reads = []; await a.sync(); assert.deepEqual(hoja.reads, [4]); assert.equal(stock(a), 4);
  hoja.cells.Cambios.splice(4, 1); hoja.cells.Cambios.push(['z', '', '', 'Lote', 'sumar', 'q', '', 1, '{mal']); hoja.reads = []; hoja.cells.Cambios.splice(5, 1); hoja.cells.Cambios.push(['z', '', '', 'Lote', 'sumar', 'q', '', 1, '{mal']);
  await a.sync(); assert.equal(hoja.reads.at(-1), 1); assert.equal(a.damaged, 1);
});
test('las fotos propias se piden solo si faltan', async () => {
  const { hoja, a, b } = await setup(), pic = 'data:image/webp;base64,AAAA'; as(a, () => D.write('update', 'products', 'p', { photo: D.addPhoto(pic) })); await a.sync(); assert.equal(hoja.asked, undefined); assert.equal(a.queue.size, 0);
  await b.sync(); assert.equal(hoja.asked, 0); assert.equal(as(b, () => D.photoUrl(b.get('products', 'p'))), pic);
});
test('copia de seguridad: ida y vuelta a otra hoja, con fotos', async () => {
  const { a } = await setup(); as(a, () => { D.write('update', 'products', 'p', { photo: D.addPhoto('data:image/webp;base64,AAAA') }); I.useOne('p'); }); const b = as(a, () => JSON.parse(JSON.stringify(D.backup()))); assert.equal(D.checkBackup(b), '');
  const c = person(new FakeSheet()); await c.sync(); as(c, () => { D.write('set', 'products', 'sobra', { name: 'x' }); D.restore(b); }); await c.sync(); const d = person(c.hoja); await d.sync(); assert.equal(stock(d), 4); assert.equal(d.get('products', 'sobra'), undefined); assert.equal(as(d, () => D.photoUrl(d.get('products', 'p'))), 'data:image/webp;base64,AAAA');
  assert.match(D.checkBackup({ ...b, photos: { x: 'javascript:1' } }), /fotos/); assert.match(D.checkBackup({}), /no es una copia/);
});
test('un mes largo de historial se reparte en varias celdas', () => {
  const items = Object.fromEntries(Array.from({ length: 900 }, (_, i) => ['m' + i, { name: 'x'.repeat(150) }])), parts = split('set', { month: '2030-01', items }); assert.ok(parts.length > 3); assert.ok(parts.every(([, d]) => JSON.stringify(d).length <= CELL)); assert.equal(parts.reduce((n, [, d]) => n + Object.keys(d.items).length, 0), 900);
});
test('una columna que falta se avisa', () => assert.throws(() => table('Cambios', ['id']), /cuando, quien/));

const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
test('Google: guardar no se repite solo, leer sí, y cada fallo tiene su mensaje', async () => {
  let n = 0; const call = (...R) => { n = 0; return googleApi({ getToken: () => 't', wait: async () => {}, fetch: async () => R[Math.min(n++, R.length - 1)] }); };
  await assert.rejects(call(reply(503))('u', { method: 'POST' }), NetworkError); assert.equal(n, 1); assert.deepEqual(await call(reply(503), reply(200, { a: 1 }))('u'), { a: 1 });
  await assert.rejects(call(reply(401))('u'), SessionError); await assert.rejects(call(reply(404))('u'), AccessError);
});
test('Open Food Facts', async () => {
  assert.deepEqual(size('6 x 200 ml'), { content: 1200, measure: 'ml' }); assert.deepEqual(size('33 cl'), { content: 330, measure: 'ml' }); assert.deepEqual(size('una caja'), {}); assert.deepEqual(size('1.000 g'), { content: 1000, measure: 'g' });
  const x = await lookup('4000000000013', { fetch: async () => reply(200, { status: 1, product: { product_name: 'Tomaten', brands: 'Marca, Otra', quantity: '400 g', categories_tags: ['en:canned-foods', 'en:peeled-tomatoes'], image_front_small_url: 'https://images.openfoodfacts.org/images/products/4/front.200.jpg', nutriments: { 'energy-kcal_100g': 9999 } } }) });
  assert.equal(x.brand, 'Marca'); assert.equal(x.type, 'conserva'); assert.equal(x.nut.kcal, null); assert.equal(hint('4000000000013'), x); assert.equal(gaps({ brand: 'Mía' }, x, '1').brand, undefined);
  assert.equal(await lookup('4000000000020', { fetch: async () => reply(404, { status: 0 }) }), null); await assert.rejects(lookup('4000000000037', { fetch: async () => reply(429) }), NetworkError);
  assert.equal((await lookup('4000000000044', { fetch: async () => reply(200, { product: { product_name: 'a', image_front_small_url: 'https://otra.example/x.jpg' } }) })).img, '');
});
test('la lista de sw.js está completa y su versión al día', () => { for (const f of readdirSync(new URL('../src', import.meta.url))) assert.ok(files.includes('src/' + f), f); assert.equal(current, expected()); });
test('leer la tabla de nutrición de las líneas de una foto', async () => {
  const { nutrition } = await import('../src/nutricion.js'), read = (...lines) => { const { sure, ...x } = nutrition([lines]); return x; };
  const right = { kcal: 250, fat: 10, carb: 30, prot: 10, ok: true };
  assert.deepEqual(read('Brennwert 1046 kJ / 250 kcal', 'Fett 10 g', 'davon gesättigte Fettsäuren 4 g', 'Kohlenhydrate 30 g', 'davon Zucker 5 g', 'Eiweiß 10 g', 'Salz 1 g'), right);
  /* con columna por ración se queda la de 100 g */
  assert.deepEqual(read('Brennwert 1046 kJ / 250 kcal 523 kJ / 125 kcal', 'Fett 10 g 5 g', 'Kohlenhydrate 30 g 15 g', 'Eiweiß 10 g 5 g'), right);
  /* la «g» leída como 9: acierta, pero si duda no dice que cuadra */
  assert.deepEqual(read('Brennwert 1046 kJ / 250 kcal', 'Fett 109', 'Kohlenhydrate 309', 'Eiweiß 109'), { ...right, ok: false });
  assert.equal(read('Brennwert 1674 kJ / 400 kcal', 'Fett 33,8 g', 'Kohlenhydrate 09', 'Eiweiß 24 g').carb, 0);
  assert.equal(read('Brennwert 1674 kJ / 400 kcal', 'Fett 33,8 g', 'Kohlenhydrate 09 g', 'Eiweiß 24 g').ok, false);
  assert.equal(read('Brennwert 1046 kJ / 250 kcal', 'Fett 10 g', 'Kohlenhydrate 75 g', 'Eiweiß 10 g').ok, false);
  assert.deepEqual(read('Zutaten: Wasser, Salz'), { kcal: null, fat: null, carb: null, prot: null, ok: false });
});
test('juntar marcas de lo mismo', async () => {
  const F = await import('../src/familias.js'); let P = []; D.use({ all: c => c === 'products' ? P : [], get: () => undefined, photos: new Map() }, () => { });
  const g = name => F.guess({ name });
  assert.equal(g('Weizenmehl Type 405 2 kg'), 'Harina 405'); assert.equal(g('Mehl Typ 405'), 'Harina 405'); assert.equal(g('Weizenmehl Type 550'), 'Harina 550'); assert.equal(g('Dinkelmehl Type 630'), 'Harina de espelta 630'); assert.equal(g('Backmehl mit Backpulver Typ 405'), 'Harina leudante'); assert.equal(g('Maismehl'), '');
  assert.equal(g('Spaghetti Nr. 5'), 'Espaguetis'); assert.equal(g('Delikatess Mayonnaise'), 'Mayonesa'); assert.equal(g('Gewürzgurken'), 'Pepinillos'); assert.equal(g('Bananas'), ''); assert.equal(g('Erbsen Eintopf'), ''); assert.equal(g('Kichererbsen'), 'Garbanzos');
  P = [{ id: 'a', name: 'Spaghetti', brand: 'Una' }, { id: 'b', name: 'Espaguetis n.º 5', brand: 'Otra' }, { id: 'c', name: 'Penne', brand: 'Una' }, { id: 'd', name: 'Galletas Una 200 g', brand: 'Una' }, { id: 'e', name: 'Galletas', brand: 'Otra' }];
  assert.deepEqual(F.proposals().map(x => [x.name, x.members.map(p => p.id).join()]), [['Espaguetis', 'a,b'], ['Galletas Una 200 g', 'd,e']]); assert.equal(F.families().size, 0);
  P = P.map(p => 'ab'.includes(p.id) ? { ...p, tipo: p.id === 'a' ? 'Espaguetis' : ' espaguetis' } : p).concat({ id: 'f', name: 'Spaghetti Vollkorn' }, { id: 'g', name: 'Spaghetti 1 kg' });
  assert.deepEqual(F.siblings(P[0]).map(p => p.id), ['b']); assert.equal(F.kinds(F.familyOf(P[0])), '2 marcas'); assert.deepEqual(F.proposals().find(x => x.grows).members.map(p => p.id), ['g']); assert.equal(F.fits({ name: 'Spaghettini' }), 'Espaguetis');
  assert.deepEqual(F.gather(P).map(x => x.members.length), [2, 1, 1, 1, 1, 1]);
});
test('un solo mínimo para todas las marcas de un grupo', async () => {
  const F = await import('../src/familias.js'), R = await import('../src/reservas.js'), { itemName } = await import('../src/compras.js'), a = new Almacen({ hoja: new FakeSheet(), user: { name: 'x', email: 'x' } }); D.use(a, () => { });
  const P = (id, o) => a.write('set', 'products', id, { name: id, codes: [], ...o }), L = (product, units) => a.write('set', 'lots', 'l' + product, { product, units, place: '', exp: null }), p = id => ({ ...a.get('products', id), id });
  P('a', { tipo: 'Pasta', brand: 'Una', min: 2 }); P('b', { tipo: 'pasta', brand: 'Otra', min: 3, target: 6 }); P('c', { min: 4 }); L('a', 3); L('b', 1); L('c', 4);
  /* sin tocar nada valen los de antes, sumados */
  assert.deepEqual(F.rule(p('a')), { min: 5, target: 8 }); assert.equal(R.level(p('b')), 4); assert.equal(R.state(p('a')), 'o'); assert.equal(R.heads().length, 2);
  F.setRule('pasta', { min: 4, target: null }); assert.equal(R.short(p('b')), false); assert.deepEqual(R.suggested(), []); assert.deepEqual(F.rule(p('c')), { min: 4, target: null });
  /* una sola propuesta, de la marca comprada la última vez, que desaparece al apuntar cualquiera */
  F.setRule('pasta', { min: 10 }); a.write('set', 'purchases', 'k', { date: '2026-01-01', items: { x: { product: 'b', units: 1 } } });
  const G = R.suggested(); assert.equal(G.length, 1); assert.equal(G[0].id, 'b'); assert.equal(G[0].units, 6); assert.equal(R.alerts(true).find(x => x.id === 'critica' || x.id === 'reponer').ids.length, 1);
  a.write('set', 'shopping', 'a', { product: 'a', units: 1, cart: false, any: true }); assert.deepEqual(R.suggested(), []); assert.equal(itemName(a.get('shopping', 'a')), 'Pasta');
  a.write('delete', 'products', 'b'); a.write('delete', 'lots', 'lb'); assert.equal(F.rule(p('a')).min, 10); assert.equal(R.level(p('a')), 3);
});
test('empezar de cero deja categorías, sitios y platos', async () => {
  const make = () => { const a = new Almacen({ hoja: new FakeSheet(), user: { name: 'x', email: 'x' } }); D.use(a, () => { }); const w = (c, id, d) => a.write('set', c, id, d); w('products', 'p', { name: 'P', codes: [], min: 2 }); w('lots', 'l', { product: 'p', units: 3, place: 's' }); w('categories', 'c', { name: 'C' }); w('places', 's', { name: 'S' }); w('shopping', 'p', { product: 'p', units: 1 }); w('dishes', 'd', { name: 'D', ingredients: [{ product: 'p', units: 1 }] }); w('meals', 'm', { dish: 'd', date: '2027-01-01' }); w('movements', 'h', { items: {} }); w('purchases', 'k', { date: '2027-01-01', items: {} }); w('settings', 'grupos', { x: { min: 1 } }); w('settings', 'reserva', { every: 9 }); return a; };
  const left = a => Object.fromEntries(Object.entries(a.view).map(([c, M]) => [c, [...M.keys()].join()]));
  let a = make(), was = JSON.stringify(D.backup().data), undo = D.wipe('productos');
  assert.deepEqual(left(a), { products: '', lots: '', categories: 'c', places: 's', shopping: '', dishes: 'd', meals: 'm', purchases: '', movements: '', settings: 'reserva' }); assert.deepEqual(a.get('dishes', 'd').ingredients, []);
  await a.sync(); const b = new Almacen({ hoja: a.hoja, user: { name: 'y', email: 'y' } }); await b.sync(); assert.deepEqual(left(b), left(a));
  undo(); const sort = s => Object.fromEntries(Object.entries(JSON.parse(s)).map(([c, o]) => [c, Object.fromEntries(Object.entries(o).sort())])); assert.deepEqual(sort(JSON.stringify(D.backup().data)), sort(was));
  a = make(); D.wipe('existencias'); assert.equal(a.get('products', 'p').min, 2); assert.equal(a.view.lots.size, 0); assert.equal(a.view.shopping.size, 1); assert.equal(a.view.purchases.size, 1); assert.equal(a.view.movements.size, 0);
});
test('al escanear algo nuevo dice si ya hay algo parecido', async () => {
  const F = await import('../src/familias.js'), a = new Almacen({ hoja: new FakeSheet(), user: { name: 'x', email: 'x' } }); D.use(a, () => { });
  const P = (id, name, brand, content, measure = 'g', codes = []) => a.write('set', 'products', id, { name, brand, content, measure, codes }), look = (name, brand, content, measure = 'g') => { const r = F.similar({ name, brand, content, measure }); return [r.same.map(p => p.id).join(), r.kin.map(p => p.id).join()]; };
  P('las', 'Lasagnes laminas', 'Marca A', 500); P('ace', 'Aceitunas negras', 'Marca B', 300); P('esp', 'Espagueti', '', 500); P('nad', 'Detergente', 'Marca C', 1, 'l');
  assert.deepEqual(look('Lasagne Platten', 'Marca A', 500), ['las', '']); assert.deepEqual(look('Lasagne Platten', 'Otra', 500), ['', 'las']); assert.deepEqual(look('Lasagne Platten', 'Marca A', 1, 'kg'), ['', 'las']);
  assert.deepEqual(look('Oliven schwarz', 'Marca B', 300), ['ace', '']); assert.deepEqual(look('Spaghetti', 'Otra', 500), ['esp', '']);
  P('beb', 'Hafer Drink', 'Marca D', 1, 'l'); assert.deepEqual(look('Haferflocken', 'Marca D', 500)[0], '');
  assert.deepEqual(look('Erdnussbutter', 'Marca A', 350), ['', '']); assert.deepEqual(look('قهوة', '', null), ['', '']);
});
