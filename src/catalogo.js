/* Lo que se sabe de un producto, una categoría o un sitio, sin contar existencias.
   Un dato que falta en el producto se hereda de su categoría; en un sitio, del que lo contiene. */
import { get, all } from "./datos.js";
import { num, plain, shown } from "./util.js";

export const KIND = { pref: "Consumo preferente", cad: "Caducidad" };
export const KEEP = { seco: "Sitio seco, sin frío", fresco: "Nevera", congelado: "Congelador" };
export const PREP = { directo: "Listo para comer", fria: "Con agua fría", caliente: "Con agua caliente", breve: "Cocción breve", larga: "Cocción larga" };
export const PLACE = { despensa: "Despensa", nevera: "Nevera", congelador: "Congelador", armario: "Armario", estanteria: "Estantería", cajon: "Cajón", caja: "Caja", mochila: "Mochila", otro: "Otro" };
export const STATE = { revisar: "Necesita revisión", fuera: "Fuera de uso" };
export const NUT = { kcal: "Energía, kcal", fat: "Grasas, g", carb: "Hidratos, g", prot: "Proteínas, g" };

/* ajustes de reservas y avisos: near y crit en % del mínimo; soon, every y remind en días */
export const DEFAULTS = { near: 20, crit: 50, soon: 30, every: 7, remind: 7, budget: null, prio: {} };
export const cfg = () => ({ ...DEFAULTS, ...get("settings", "reserva") });

/* ---------- medidas ---------- */
/* cada medida, con su base y cuántas bases son una */
export const MEASURES = { g: ["g", "g", 1], kg: ["kg", "g", 1000], ml: ["ml", "ml", 1], l: ["litros", "ml", 1000], ud: ["piezas", "ud", 1] };
export const contentOf = p => p?.content > 0 && MEASURES[p.measure] ? { n: p.content * MEASURES[p.measure][2], base: MEASURES[p.measure][1] } : null;
export const amount = (n, base) => base === "ud" ? `${num(n)} ${n === 1 ? "pieza" : "piezas"}` : n >= 1000 ? `${num(n / 1000)} ${base === "g" ? "kg" : "l"}` : `${num(n)} ${base}`;

/* ---------- herencia y nombres ---------- */
/* de un sitio o categoría hacia arriba, empezando por él; aguanta ciclos */
export function chain(c, id) { const out = []; for (let o; id && !out.includes(id) && (o = get(c, id)); id = o.parent) out.push(id); return out; }
export const inherit = (c, id, k) => { for (const i of chain(c, id)) { const v = get(c, i)[k]; if (Array.isArray(v) ? v.length : v) return v; } return ""; };
export const pathName = (c, id, none) => chain(c, id).slice(0, 2).reverse().map(i => get(c, i).name).join(", ") || none;
export const placeName = id => pathName("places", id, "Sin sitio");
export const catName = id => pathName("categories", id, "");
export const children = (id, c = "places") => all(c).filter(p => (get(c, p.parent) ? p.parent : "") === (id || ""));
export function inside(id, c = "places") { const out = new Set([id]); for (let n = 0; n !== out.size;) { n = out.size; all(c).forEach(p => out.has(p.parent) && out.add(p.id)); } return out; }

export const productKind = p => p?.expKind || inherit("categories", p?.category, "expKind");
export const kindOf = l => l.kind || productKind(get("products", l.product));
export const keepOf = p => p?.keep || inherit("categories", p?.category, "keep");

/* por qué un producto no debería estar en un sitio, o "" */
export function misfit(p, place) {
  if (!get("places", place)) return "";
  const need = keepOf(p), has = inherit("places", place, "keep"), only = inherit("places", place, "allowed"), t = get("places", place).name;
  if (inherit("places", place, "state") === "fuera") return `${t} está fuera de uso`;
  if (need === "congelado" && has && has !== need) return `necesita congelador y ${t} no lo es`;
  if (need === "fresco" && has === "seco") return `necesita nevera y ${t} no tiene frío`;
  if (only && !only.some(c => chain("categories", p?.category).includes(c))) return `${t} no es para ${catName(p?.category) || "productos sin categoría"}`;
  return "";
}

/* contenido que ya viene escrito en el nombre ("Galletas 200 g"); null si hay duda */
export function guessContent(name) {
  const t = plain(shown(name));
  if (/beutel|bolsa|\d\s*x|x\s*\d/.test(t)) return null;
  const m = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|cl|litros?|liter|l)\b/g)];
  if (m.length !== 1) return null;
  const n = parseFloat(m[0][1].replace(",", ".")), u = m[0][2];
  if (!(n > 0)) return null;
  return u === "cl" ? { content: n * 10, measure: "ml" } : { content: n, measure: u === "gr" ? "g" : u[0] === "l" ? "l" : u };
}
export const guessKeep = o => /congel/.test(plain(o.name)) ? "congelado" : /frigo|nevera/.test(plain(o.name)) ? "fresco" : "";
