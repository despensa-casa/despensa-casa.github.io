/* Lista de la compra, compras hechas y gasto. */
import { get, all, write } from "./datos.js";
import { available } from "./inventario.js";
import { catName } from "./catalogo.js";
import { familyOf, rule } from "./familias.js";
import { shown, uid, r2, today } from "./util.js";

export const inList = pid => all("shopping").find(s => s.product === pid);
export function want(pid, units = 1, any = false) {
  const s = inList(pid);
  if (s) return s.units >= units && !s.cart ? null : write("update", "shopping", s.id, { units: Math.max(s.units, units), cart: false });
  return write("set", "shopping", pid, { product: pid, name: "", units, cart: false, ...(any ? { any } : {}) });
}
/* «any»: lo pidió el mínimo del grupo, así que vale cualquier marca; product es la de la última vez */
export const anyOf = s => s.any && familyOf(get("products", s.product)) || null;
export const itemName = s => anyOf(s) ? anyOf(s).name : s.product ? shown(get("products", s.product)?.name || "Producto borrado") : s.name;
/* lo que falta para un conjunto de comidas */
export function missing(meals) {
  const need = {};
  for (const m of meals) for (const i of get("dishes", m.dish)?.ingredients || []) need[i.product] = (need[i.product] || 0) + i.units;
  return Object.entries(need).map(([pid, u]) => ({ pid, units: Math.ceil(u - available(pid)) })).filter(x => x.units > 0 && get("products", x.pid));
}

/* ---------- compras hechas ---------- */
const lines = p => Object.values(p.items || {}).filter(Boolean);
export const itemsOf = lines;
/* total del ticket si se apuntó; si no, la suma de los importes */
export const totalOf = p => p.total ?? r2(lines(p).reduce((s, i) => s + (i.price || 0), 0));
export const purchases = () => [...all("purchases")].sort((a, b) => b.date.localeCompare(a.date) || (b.at || "").localeCompare(a.at || ""));
/* tienda donde se compró por última vez */
export const lastStore = pid => purchases().find(p => p.store && lines(p).some(i => i.product === pid))?.store || "";
export const stores = () => [...new Set(purchases().map(p => p.store).filter(Boolean))];
/* items: [{product, name, units, price}]. Las entradas sueltas del mismo día y tienda van a la misma compra. */
export function record(items, { store = "", total = null, date = today(), join = false } = {}) {
  const map = Object.fromEntries(items.map((i, k) => [uid() + k, i])), same = join && purchases().find(p => p.date === date && (p.store || "") === store && p.total == null);
  const id = same ? same.id : uid();
  write(same ? "update" : "set", "purchases", id, same ? { items: map } : { date, at: new Date().toISOString(), store, total, items: map });
  return () => {
    const now = get("purchases", id); if (!now) return;
    /* si no queda nada más en esa compra, no se deja vacía */
    return Object.keys(now.items || {}).some(k => now.items[k] && !map[k]) ? write("update", "purchases", id, { items: Object.fromEntries(Object.keys(map).map(k => [k, null])) }) : write("delete", "purchases", id);
  };
}
/* precios por unidad de un producto, del más reciente al más antiguo */
export const prices = pid => purchases().flatMap(p => lines(p).filter(i => i.product === pid && i.price > 0 && i.units > 0).map(i => ({ date: p.date, store: p.store, unit: i.price / i.units })));
export const spent = month => r2(purchases().filter(p => p.date.startsWith(month)).reduce((s, p) => s + totalOf(p), 0));
/* gasto de un mes por tienda, por categoría o según tenga reserva; lo que no lleva importe por producto queda como "Sin detallar" */
export function breakdown(month, by) {
  const out = {}, add = (k, n) => { if (n > .004) out[k] = r2((out[k] || 0) + n); };
  for (const p of purchases().filter(p => p.date.startsWith(month))) {
    if (by === "store") { add(p.store || "Sin tienda", totalOf(p)); continue; }
    let sum = 0;
    for (const i of lines(p)) if (i.price) { sum += i.price; const x = get("products", i.product); add(by === "reserve" ? x && (rule(x).min || rule(x).target) ? "Con reserva" : "Sin reserva" : catName(get("products", i.product)?.category) || "Otros", i.price); }
    add("Sin detallar", totalOf(p) - sum);
  }
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
}
