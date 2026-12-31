/* Existencias: lotes, movimientos y cómo deshacerlos. No sabe nada de pantallas. */
import { get, all, write, me } from "./datos.js";
import { today, left, plus, uid, r2, mem, rel, span } from "./util.js";
import { cfg, kindOf, contentOf, inside, chain, inherit, misfit, placeName } from "./catalogo.js";
export { placeName, children, inside } from "./catalogo.js";

export const TYPES = { entrada: "Entrada", gasto: "Gastado", descarte: "Tirado", traslado: "Movido", correccion: "Corregido", apertura: "Abierto", reserva: "Apartado", baja: "Producto borrado" };
/* cantidades con cuatro decimales, para poder gastar 100 g de un envase de 300 */
const ru = n => Math.round(n * 1e4) / 1e4, NADA = .005;
/* cuándo hay que gastar un lote y por qué: por su fecha, o por llevar abierto demasiado */
export function due(l) {
  const days = l.opened && get("products", l.product)?.openDays, a = days ? plus(l.opened, days) : "";
  return a && (!l.exp || a < l.exp) ? { on: a, by: "abierto" } : { on: l.exp || "", by: l.exp ? kindOf(l) : "" };
}
export const status = l => { const { on } = due(l); return !on ? "" : left(on) < 0 ? "mal" : left(on) <= cfg().soon ? "pronto" : ""; };
/* pasarse del consumo preferente no es lo mismo que caducar */
export const tone = l => ({ mal: due(l).by === "pref" ? "o" : "r", pronto: "y" })[status(l)] || "";
export function dueText(l) {
  const { on, by } = due(l), n = on ? left(on) : 0, ago = l.opened ? -left(l.opened) : 0;
  if (by === "abierto") return n < 0 ? `Abierto, pasado de plazo hace ${span(n)}` : n === 0 ? "Abierto, gastar hoy" : `Abierto, gastar en ${span(n)}`;
  const t = !on ? "" : by === "cad" ? n < 0 ? "Caducó hace " + span(n) : n === 0 ? "Caduca hoy" : "Caduca en " + span(n) : by === "pref" ? n < 0 ? `Consumo preferente pasado hace ${span(n)}` : n === 0 ? "Consumo preferente hoy" : "Consumo preferente en " + span(n) : rel(on);
  return l.opened ? (ago > 0 ? `Abierto hace ${span(ago)}` : "Abierto hoy") + (t ? ". " + t : "") : t;
}

/* lo que va en una mochila o se ha apartado para emergencias no se gasta en el día a día */
export const inBag = l => inherit("places", l.place, "kind") === "mochila";
export const aside = l => !!l.reserved || inBag(l);

let index = null, seen = null, seenP = null, seenS = null;
/* lotes de un producto en el orden en que conviene gastarlos: lo abierto y luego lo que antes vence */
export function lots(pid) {
  const L = all("lots"), P = all("products"), S = all("places");
  if (seen !== L || seenP !== P || seenS !== S) {
    seen = L; seenP = P; seenS = S; index = new Map();
    for (const l of L) if (l.units > 0) index.has(l.product) ? index.get(l.product).push(l) : index.set(l.product, [l]);
    for (const g of index.values()) g.sort((a, b) => aside(a) - aside(b) || !a.opened - !b.opened || (due(a).on || "9999").localeCompare(due(b).on || "9999") || (a.added || "").localeCompare(b.added || ""));
  }
  return index.get(pid) || [];
}
export const stock = pid => ru(lots(pid).reduce((s, l) => s + l.units, 0));
export const available = pid => ru(lots(pid).filter(l => !aside(l)).reduce((s, l) => s + l.units, 0));
/* lotes pasados de fecha; con by, solo los de esa clase: cad, pref, abierto o "" (no se sabe) */
export const expired = by => all("lots").filter(l => l.units > 0 && status(l) === "mal" && get("products", l.product) && (by === undefined || !l.opened && due(l).by === by));
let usedOf = null, usedOn = "", used = null;
/* gastado en los últimos 30 días */
export function usedLately(pid) {
  const M = movements();
  if (M !== usedOf || usedOn !== today()) { usedOf = M; usedOn = today(); used = new Map(); const from = new Date(Date.now() - 30 * 864e5).toISOString(); for (const m of M) { if (m.at < from) break; if (m.type === "gasto" && !m.undone) used.set(m.product, (used.get(m.product) || 0) + m.units); } }
  return ru(used.get(pid) || 0);
}
/* lo que ocupa un sitio con sus subdivisiones, en su unidad de capacidad; "sin" son los envases que no se pueden medir */
export function occupancy(id) {
  const o = get("places", id); if (!o?.capacity) return null;
  const I = inside(id); let used = 0, sin = 0;
  for (const l of all("lots")) if (l.units > 0 && I.has(l.place)) {
    const c = contentOf(get("products", l.product));
    if ((o.capUnit || "ud") === "ud") used += l.units; else if (c && c.base === (o.capUnit === "kg" ? "g" : "ml")) used += l.units * c.n / 1000; else sin += l.units;
  }
  return { used: r2(used), of: o.capacity, unit: o.capUnit || "ud", sin: ru(sin) };
}
/* aviso al dejar un producto en un sitio, o "" */
export function warn(pid, place) {
  const bad = misfit(get("products", pid), place); if (bad) return "Ojo: " + bad + ".";
  const full = chain("places", place).find(i => { const c = occupancy(i); return c && c.used > c.of; });
  return full ? `Ojo: ${placeName(full)} supera su capacidad.` : "";
}


/* ---------- historial ---------- */
const device = mem.get("device") || uid(); mem.set("device", device);
const bare = ({ id, name, ...l }) => l;
/* cada equipo escribe en su documento del mes, para que dos móviles no se pisen */
function log(list) {
  if (!list.length) return [];
  const month = today().slice(0, 7), items = {}, ids = [];
  let n = 0, doc;
  while (Object.keys(get("movements", doc = `${month}_${device}_${n}`)?.items || {}).length > 600) n++;
  list.forEach((m, i) => { const id = uid() + i; items[id] = { at: new Date().toISOString(), by: me(), undone: false, ...m }; ids.push([doc, id]); });
  write("merge", "movements", doc, { month, items });
  return ids;
}
let moves = [], movesOf = null;
/* del más reciente al más antiguo; el historial crece, así que solo se ordena cuando cambia */
export function movements() {
  const M = all("movements"); if (M !== movesOf) { movesOf = M; moves = M.flatMap(d => Object.entries(d.items || {}).filter(([, m]) => m?.at).map(([id, m]) => ({ ...m, id, doc: d.id }))).sort((a, b) => String(b.at).localeCompare(String(a.at))); }
  return moves;
}

/* las unidades viajan como suma o resta, para que dos personas a la vez no se pisen; sin unidades, el lote desaparece */
const change = (id, l, d, more) => { const { units, ...x } = bare(l); write("add", "lots", id, { l: x, d: ru(d), ...more }); };
const entry = (type, pid, units, L, more) => ({ type, product: pid, name: get("products", pid)?.name || "", units: ru(units), lots: L, ...more });
const undoer = ids => () => ids.map(([d, i]) => undo(d, i)).every(Boolean);

/* Deshace un movimiento aplicando lo contrario a cada lote. Falso si ya no es posible. */
export function undo(doc, id) {
  const m = get("movements", doc)?.items?.[id];
  if (!m || m.undone || !m.lots || !get("products", m.product)) return false;
  const L = Object.entries(m.lots);
  if (L.some(([lid, x]) => ru((get("lots", lid)?.units || 0) - x.d) < -NADA)) return false;
  for (const [lid, x] of L) change(lid, x.prev || get("lots", lid) || x.l, -x.d, { undo: [doc, id], ...(x.prev ? { all: true } : {}) });
  write("update", "movements", doc, { items: { [id]: { undone: true } } });
  return true;
}

/* ---------- operaciones: todas devuelven cómo deshacerlas, o null ---------- */
const same = (l, x) => ["exp", "place", "kind", "batch", "opened", "reserved"].every(k => (l[k] || "") === (x[k] || ""));
/* saca n unidades, del lote indicado o en el orden de lots() sin tocar lo apartado. Si gasta parte de un envase cerrado, el resto queda como abierto */
export function take(pid, n, { lot = "", type = "gasto", note = "" } = {}) {
  const L = {}; let rest = ru(n), out = 0;
  for (const l of lots(pid).filter(l => lot ? l.id === lot : !aside(l))) {
    if (rest <= NADA) break;
    const t = Math.min(rest, l.units), whole = l.opened ? t : Math.min(Math.ceil(ru(t - NADA)), l.units), over = ru(whole - t); rest = ru(rest - t); out += t;
    L[l.id] = { d: -whole, l: bare(l) }; change(l.id, l, -whole);
    if (over > NADA) { const id = uid(), o = { ...bare(l), units: 0, opened: today() }; L[id] = { d: over, l: o }; change(id, o, over); }
  }
  return out ? undoer(log([entry(type, pid, out, L, note ? { note } : {})])) : null;
}
/* un toque: termina lo abierto o gasta una entera */
export const useOne = pid => { const l = lots(pid)[0]; return l && !aside(l) ? take(pid, l.opened ? Math.min(1, l.units) : 1) : null; };
/* abre un envase sin gastar nada: pasa a su propio lote */
export function openPack(pid, lid = "") {
  const l = lots(pid).find(l => !l.opened && (lid ? l.id === lid : !aside(l))); if (!l) return null;
  const units = Math.min(1, l.units), id = uid(), o = { ...bare(l), units: 0, opened: today() };
  change(l.id, l, -units); change(id, o, units);
  return undoer(log([entry("apertura", pid, units, { [l.id]: { d: -units, l: bare(l) }, [id]: { d: units, l: o } })]));
}
export function put(pid, units, exp, place, { kind = "", batch = "" } = {}) {
  const x = { product: pid, units: 0, exp: exp || null, place: place || null, added: today(), ...(exp && kind ? { kind } : {}), ...(batch ? { batch } : {}) };
  /* misma fecha, clase, número de lote y sitio: es el mismo lote */
  const old = lots(pid).find(l => same(l, x)), id = old?.id || uid(), l = old ? bare(old) : x;
  change(id, l, units);
  return undoer(log([entry("entrada", pid, units, { [id]: { d: units, l } }, { to: place || null })]));
}
/* cambia de sitio sin contar como gasto ni como compra */
export const move = (lid, n, to) => shift(lid, n, { place: to || null }, "traslado");
/* aparta unidades para emergencias, o las devuelve al uso diario, sin moverlas */
export const setAside = (lid, n, on) => shift(lid, n, { reserved: on }, "reserva");
/* cambia lo apartado por el lote de uso diario que más tarda en vencer; nunca aparta más de lo que había */
export function newer(l) { const d = due(l).on; return lots(l.product).filter(x => !aside(x) && !x.opened && due(x).on && due(x).on > d && status(x) !== "mal").sort((a, b) => due(b).on.localeCompare(due(a).on))[0]; }
export function rotate(lid) {
  const l = all("lots").find(x => x.id === lid), by = l?.reserved && newer(l); if (!by) return null;
  const n = Math.min(l.units, by.units), a = setAside(lid, n, false), b = setAside(by.id, n, true);
  return () => [b, a].map(f => f?.()).every(Boolean);
}
function shift(lid, n, set, type) {
  const l = all("lots").find(x => x.id === lid); if (!l || same(l, { ...l, ...set })) return null;
  const units = Math.min(ru(n), l.units); if (units <= 0) return null;
  const old = lots(l.product).find(x => x.id !== lid && same(x, { ...l, ...set })), id = old?.id || uid(), dest = old ? bare(old) : { ...bare(l), units: 0, ...set };
  change(lid, l, -units); change(id, dest, units);
  return undoer(log([entry(type, l.product, units, { [lid]: { d: -units, l: bare(l) }, [id]: { d: units, l: dest } }, type === "traslado" ? { from: l.place || null, to: set.place } : { note: set.reserved ? "Apartado para emergencias" : "Vuelve al uso diario" })]));
}
/* corrige un lote: unidades, fechas, sitio o número mal apuntados */
export function correct(lid, next) {
  const l = all("lots").find(x => x.id === lid); if (!l) return null;
  const prev = bare(l), d = ru(next.units - l.units);
  if (!d && same(l, { ...l, ...next })) return null;
  write("set", "lots", lid, { ...prev, ...next });
  return undoer(log([entry("correccion", l.product, d, { [lid]: { d, l: prev, prev } })]));
}
export function discard(list, note = "Fecha pasada") {
  return undoer(log(list.map(l => { change(l.id, l, -l.units); return entry("descarte", l.product, l.units, { [l.id]: { d: -l.units, l: bare(l) } }, { note }); })));
}
export function removeProduct(pid) {
  const p = get("products", pid), n = stock(pid);
  all("shopping").filter(s => s.product === pid).forEach(s => write("delete", "shopping", s.id));
  all("dishes").filter(x => x.ingredients?.some(i => i.product === pid)).forEach(x => write("update", "dishes", x.id, { ingredients: x.ingredients.filter(i => i.product !== pid) }));
  lots(pid).forEach(l => write("delete", "lots", l.id));
  write("delete", "products", pid);
  log([{ type: "baja", product: pid, name: p.name, units: n }]);
}
