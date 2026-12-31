// Consulta en directo a Open Food Facts. Solo sale el código de barras. Límite: 15 productos por minuto.
import { AppError, NetworkError } from './errores.js';
export const CREDIT = 'Datos y foto de Open Food Facts (ODbL, CC BY-SA)';
const FIELDS = 'product_name,product_name_es,product_name_de,brands,quantity,image_front_small_url,nutriments';
const known = new Map(), text = v => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
/** Datos del producto, o null si Open Food Facts no lo tiene. */
export async function lookup(code, { fetch = (...a) => globalThis.fetch(...a), ms = 12000 } = {}) {
  if (!/^\d{6,14}$/.test(code)) return null;
  if (known.has(code)) return known.get(code);
  let r, d;
  try { r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ms) }); } catch (cause) { throw new NetworkError('No se ha podido consultar Open Food Facts.', { cause }); }
  if (r.status === 429 || r.status >= 500) throw new NetworkError('Open Food Facts está ocupado. Prueba dentro de un minuto.', { status: r.status });
  try { d = await r.json(); } catch { throw new AppError('Open Food Facts ha respondido algo que no se entiende.', { status: r.status }); }
  if (!r.ok && r.status !== 404) throw new AppError(`Open Food Facts rechazó la consulta (${r.status}).`, { status: r.status });
  const p = r.ok && d.status !== 0 && d.product, name = p && (text(p.product_name_es) || text(p.product_name) || text(p.product_name_de)), img = p && text(p.image_front_small_url), kcal = Number(p?.nutriments?.['energy-kcal_100g']);
  const x = p && (name || p.brands) ? { nombre: name || text(p.brands), marca: text(p.brands).split(',')[0].trim(), contenido: text(p.quantity), foto: /^https:\/\/images\.openfoodfacts\.org\/[\w./-]+$/.test(img) ? img : '', kcal: Number.isFinite(kcal) && kcal > 0 ? Math.round(kcal) : null } : null;
  known.set(code, x); return x;
}
