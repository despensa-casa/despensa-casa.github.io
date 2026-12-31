// Consulta en directo a Open Food Facts. Solo sale el código de barras. Límite: 15 productos por minuto.
import { all } from './datos.js';
import { digits, plain } from './util.js';
import { AppError, NetworkError } from './errores.js';

export const CREDIT = 'Datos y fotos de Open Food Facts (ODbL, CC BY-SA)';
const FIELDS = 'product_name,product_name_es,product_name_de,brands,quantity,product_quantity,product_quantity_unit,categories_tags,image_front_small_url,nutriments';
const norm = c => digits(c).replace(/^0+/, '').padStart(4, '0'), known = new Map();
const text = (v, n = 120) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';

/* de sus etiquetas a un tipo, y del tipo a la categoría de la casa que más se parezca */
const KINDS = Object.entries({ bebida1: 'iced-tea|soft-drinks|plant-based-drinks$', huevo: 'eggs$|chicken-eggs', lacteo1: 'yogurts|fresh-cheeses|quarks', aceite: 'vegetable-oils|olive-oils|vinegars|cooking-oils', te: ':teas|tea-bags|herbal-teas|coffees|mate', condimento: 'spices|salts|herbs|condiment-mix|seasonings|bouillon|stock-cubes',
  untar: 'jams|honeys|spreads|nut-butters', salsa: ':sauces|ketchup|mustards|mayonnaises|dressings', sopa: 'soups', pescado: 'canned-fishes|canned-tunas|sardines|canned-meats', conserva: 'canned-|pickle|olives|tomato-purees|tomato-pastes|peeled-tomatoes|preserves|coconut-milks|coconut-creams',
  pasta: ':pastas|noodles|gnocchi|raviolis', arroz: ':rices|legumes|lentils|:beans|bulgur|couscous|chickpeas|quinoa', harina: 'flours|starches|baking|yeast|breadcrumbs|:sugars|sweeteners', desayuno: 'breakfast-cereals|mueslis|flakes|cocoa-and-chocolate-powders|porridge',
  fresco: 'frozen|ready-meals|meals|pizzas|fresh-foods', pan: 'breads|crackers|crispbread|buns|toasts|rusks', dulce: 'snacks|chocolates|biscuits|candies|desserts|puddings|cakes|confectioner|ice-creams|chewing|chips|nuts',
  lacteo: 'dairies|milks|cheeses|yogurts|creams|butters|milk-substitute|plant-based-milk', embutido: 'sausages|hams|prepared-meats|salami|cold-cuts', carne: ':meats|poultr|:fishes|seafood', bebida: 'beverages|waters|juices|beers|wines|drinks|sodas', fruta: ':fruits|fresh-fruits', verdura: ':vegetables|potatoes' }).map(([k, r]) => [k.replace(/\d/, ''), new RegExp(r)]);
const TYPES = { aceite: 'aceite', arroz: 'arroz|legumbre', bebida: 'bebida', carne: '^carne', condimento: 'condiment|especia', conserva: 'conserva|enlatad', desayuno: 'desayuno|cereal', dulce: 'chucher|dulce|snack', embutido: 'embutid', pescado: 'enlatad|conserva|pescad', harina: 'harina', lacteo: 'lacteo|leche|queso', pan: 'pan', pasta: 'pasta', salsa: 'salsa|condiment', sopa: 'sopa', te: '^te |infusion|cafe', verdura: 'verdura', fruta: 'fruta', fresco: 'fresco|congelad', untar: 'desayuno|dulce', huevo: 'fresco|huevo' };
const kind = tags => { const t = (Array.isArray(tags) ? tags : []).map(String).join(' '); return KINDS.find(([, r]) => t.split(' ').some(x => r.test(x)))?.[0] || ''; };
const category = t => (TYPES[t] || '').split('|').filter(Boolean).map(r => all('categories').find(c => RegExp(r).test(plain(c.name)))).find(Boolean)?.id || null;

const UNITS = { g: ['g', 1], gr: ['g', 1], gramm: ['g', 1], kg: ['kg', 1], ml: ['ml', 1], l: ['l', 1], liter: ['l', 1], litre: ['l', 1], litro: ['l', 1], litros: ['l', 1], cl: ['ml', 10], stück: ['ud', 1], stk: ['ud', 1], pcs: ['ud', 1] };
const value = s => { s = s.replace(/\s/g, ''); return parseFloat((/^\d{1,3}\.\d{3}$/.test(s) ? s.replace('.', '') : s).replace(',', '.')); };
/** Tamaño del envase: «6 x 200 ml» son 1200 ml; ante la duda, nada. */
export function size(q) {
  q = text(q, 80).toLowerCase(); const m = /^(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*([a-zü]+)/.exec(q), s = m || /^(\d+(?:[.,]\d+)?)\s*([a-zü]+)/.exec(q);
  if (!s) return {}; const [k, n, u] = m ? [+m[1], m[2], m[3]] : [1, s[1], s[2]]; if (!UNITS[u]) return {};
  const v = Math.round(value(n) * k * UNITS[u][1] * 100) / 100; return v > 0 && v < 50000 && !(UNITS[u][0] === 'ud' && v === 1) ? { content: v, measure: UNITS[u][0] } : {};
}
/** Valores imposibles fuera: los escribe cualquiera. */
function nutrition(n = {}) {
  const v = Object.fromEntries(Object.entries({ kcal: 'energy-kcal_100g', fat: 'fat_100g', carb: 'carbohydrates_100g', prot: 'proteins_100g' }).map(([k, f]) => [k, n[f] === undefined || n[f] === '' || !Number.isFinite(Number(n[f])) ? null : Math.round(Number(n[f]) * 10) / 10]));
  return Object.values(v).some(x => x < 0) || v.kcal > 900 || v.fat + v.carb + v.prot > 100 ? { kcal: null, fat: null, carb: null, prot: null } : v;
}
/* ficha del producto, null si no está, undefined si aún no se ha mirado */
export const hint = code => known.get(norm(code));
export async function lookup(code, { fetch = (...a) => globalThis.fetch(...a), ms = 12000 } = {}) {
  const key = norm(code), ask = digits(code); if (!/^\d{6,14}$/.test(ask)) return null;
  if (known.has(key)) return known.get(key);
  let r, d;
  try { r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${ask}.json?fields=${FIELDS}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ms) }); } catch (cause) { throw new NetworkError('No se ha podido consultar Open Food Facts.', { cause }); }
  if (r.status === 429 || r.status >= 500) throw new NetworkError('Open Food Facts está ocupado. Prueba dentro de un minuto.', { status: r.status });
  try { d = await r.json(); } catch { throw new AppError('Open Food Facts ha respondido algo que no se entiende.', { status: r.status }); }
  if (!r.ok && r.status !== 404) throw new AppError(`Open Food Facts rechazó la consulta (${r.status}).`, { status: r.status });
  const p = r.ok && d.status !== 0 && d.product || null, name = p && (text(p.product_name_es) || text(p.product_name) || text(p.product_name_de)), brand = p ? text(p.brands).split(',')[0].trim().slice(0, 60) : '', img = p ? text(p.image_front_small_url, 300) : '';
  const box = p && (size(p.quantity).content ? size(p.quantity) : size(`${p.product_quantity ?? ''} ${p.product_quantity_unit ?? ''}`));
  const x = name || brand ? { name: name || brand, brand, content: box.content || null, measure: box.measure || null, nut: nutrition(p.nutriments), type: kind(p.categories_tags), img: /^https:\/\/images\.openfoodfacts\.org\/[\w./-]+$/.test(img) ? img : '' } : null;
  known.set(key, x); return x;
}
export const fields = x => ({ name: x.name, brand: x.brand, content: x.content, measure: x.measure, nut: x.nut, category: category(x.type) });
/* lo que le falta a un producto y se sabe: nunca cambia lo ya escrito */
export function gaps(p, x, code) {
  const o = {}, f = fields(x);
  for (const k of ['brand', 'category']) if (!p[k] && f[k]) o[k] = f[k];
  if (!p.content && f.content) { o.content = f.content; o.measure = f.measure; }
  if (!Object.values(p.nut || {}).some(v => v != null) && Object.values(f.nut).some(v => v != null)) o.nut = f.nut;
  if (!p.photo && x.img) { o.photo = x.img; o.off = code; }
  return o;
}
