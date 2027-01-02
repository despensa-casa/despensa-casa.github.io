/* Reservas, reposición y avisos. Solo calcula: nunca cambia existencias ni escribe en la lista.
   mínimo   lo que no debe faltar          objetivo   hasta dónde reponer
   libre    lo que pasa del mínimo         excedente  lo que pasa del objetivo
   Cuenta todo lo que hay en casa menos las mochilas y lo caducado. En un grupo cuentan todas sus marcas juntas. */
import { get, all, write } from "./datos.js";
import { cfg, contentOf, chain, misfit, placeName } from "./catalogo.js";
import { lots, stock, available, aside, due, status, expired, movements, occupancy, inBag } from "./inventario.js";
import { inList, purchases, prices } from "./compras.js";
import { familyOf, rule, team } from "./familias.js";
import { num, many, shown, today, plus, left, r2 } from "./util.js";

const name = id => shown(get("products", id)?.name);
/* en los avisos de cantidad se nombra el grupo */
export const title = id => familyOf(get("products", id))?.name || name(id);
const dead = l => status(l) === "mal" && due(l).by === "cad";
const teamLots = p => team(p).flatMap(x => lots(x.id));
export const level = p => r2(teamLots(p).filter(l => !inBag(l) && !dead(l)).reduce((s, l) => s + l.units, 0));
export const goal = p => { const { min, target } = rule(p); return Math.max(min || 0, target || 0); };
export const teamStock = p => r2(team(p).reduce((s, x) => s + stock(x.id), 0));
/* uno por producto suelto y uno por grupo, con el nombre y el mínimo del grupo. El primero del grupo da un id que no cambia al gastar */
export const heads = () => all("products").filter(p => team(p)[0].id === p.id).map(p => { const f = familyOf(p); return f ? { ...p, ...rule(p), name: f.name, family: f } : p; });
/* la marca que se propone: la última comprada o, si no consta, la que más hay */
export const usual = p => { const T = team(p); if (T.length < 2) return T[0]; for (const b of purchases()) { const i = Object.values(b.items || {}).find(i => i && T.some(x => x.id === i.product)); if (i) return T.find(x => x.id === i.product); } return [...T].sort((a, b) => stock(b.id) - stock(a.id))[0]; };
export const listed = p => team(p).some(x => inList(x.id));

/* g suficiente, y cerca del mínimo o sin llegar al objetivo, o bajo el mínimo, r crítica, n sin configurar */
export const LEVELS = { r: ["aviso", "Crítica"], o: ["compra", "Hay que reponer"], y: ["reloj", "Cerca del mínimo"], g: ["ok", "Suficiente"], n: ["interrogante", "Sin reserva puesta"] };
export function state(p) {
  if (!goal(p)) return "n";
  const L = level(p), c = cfg(), { min, target } = rule(p);
  if (min > 0) return L < min * c.crit / 100 || !L ? "r" : L < min ? "o" : L < min * (1 + c.near / 100) && (L < goal(p) || goal(p) === min) ? "y" : "g";
  return L < target ? "y" : "g";
}
export const short = p => rule(p).min > 0 && level(p) < rule(p).min;
export const spare = p => r2(Math.max(0, level(p) - (rule(p).min || 0)));
export const surplus = p => { const { target } = rule(p); return target ? r2(Math.max(0, level(p) - target)) : 0; };

/* ---------- ritmo de gasto ---------- */
let seen = null, on = "", rates = new Map();
/* unidades al día en los últimos 30 días. Hacen falta dos semanas de historial y dos gastos: con menos no se predice */
export function rate(pid) {
  const M = all("movements"), t = today();
  if (seen !== M || on !== t) {
    seen = M; on = t; rates = new Map(); const H = movements().filter(m => !m.undone), first = H.at(-1), days = first ? Math.min(30, Math.floor((Date.now() - new Date(first.at)) / 864e5) + 1) : 0;
    if (days >= 14) {
      const by = {}; for (const m of H) if (m.type === "gasto" && Date.now() - new Date(m.at) < days * 864e5) (by[m.product] ||= []).push(m.units);
      for (const [k, u] of Object.entries(by)) if (u.length > 1) rates.set(k, u.reduce((a, b) => a + b, 0) / days);
    }
  }
  return rates.get(pid) || 0;
}
/* días que dura al ritmo actual lo que está para uso diario, o null si no se sabe */
export const lasts = pid => { const r = rate(pid); return r ? Math.floor(available(pid) / r) : null; };

/* lo mismo, con todas las marcas de su grupo */
const teamRate = p => team(p).reduce((s, x) => s + rate(x.id), 0);
export const endures = p => { const r = teamRate(p); return r ? Math.floor(team(p).reduce((s, x) => s + available(x.id), 0) / r) : null; };

/* ---------- reposición ---------- */
/* qué comprar de un producto y por qué, o null si no hace falta. Mira hasta la próxima compra */
export function refill(p) {
  const want = goal(p); if (!want) return null;
  const c = cfg(), L = level(p), use = teamRate(p) * c.every, { min, target } = rule(p), st = state(p);
  const rot = teamLots(p).filter(l => !inBag(l) && due(l).on && ["cad", "abierto"].includes(due(l).by) && left(due(l).on) >= 0 && left(due(l).on) < c.every).reduce((s, l) => s + l.units, 0);
  const after = r2(Math.max(0, L - Math.max(use, rot))), floor = min || target;
  if (after >= floor) return null;
  let units = Math.max(1, Math.ceil(Math.max(want - (L - rot), floor - after) - .005)); if (p.pack > 1) units = Math.ceil(units / p.pack) * p.pack;
  const why = L < floor ? `Hay ${num(L)}, ${min ? "mínimo" : "objetivo"} ${num(floor)}` : rot > use ? `${num(rot)} ${rot === 1 ? "se pasa" : "se pasan"} antes de la próxima compra` : `Al ritmo actual quedarían ${num(Math.round(after * 10) / 10)}, mínimo ${num(floor)}`;
  const fit = room(p), price = prices(p.id)[0]?.unit || 0;
  return { id: p.id, units, why, note: fit !== null && fit < units ? `En ${placeName(p.place)} solo caben ${num(fit)}` : "", prio: st === "r" ? 0 : L < floor ? 1 : 2, cost: r2(price * units) };
}
/* envases que aún caben en su sitio habitual, o null si no se puede saber */
function room(p) {
  let out = null;
  for (const id of chain("places", p.place)) {
    const o = occupancy(id), c = contentOf(p); if (!o) continue;
    const one = o.unit === "ud" ? 1 : c && c.base === (o.unit === "kg" ? "g" : "ml") ? c.n / 1000 : 0; if (!one) continue;
    const k = Math.max(0, Math.floor((o.of - o.used) / one)); out = out === null ? k : Math.min(out, k);
  }
  return out;
}
/* cuántas pedir al añadirlo a mano */
export const gap = p => refill(p)?.units || Math.max(1, Math.ceil(goal(p) - level(p)));
/* lo que la app propone comprar y todavía no está en la lista, lo más urgente primero */
export const suggested = () => heads().filter(p => goal(p) && !listed(p) && !hidden("compra-" + p.id)).map(p => refill(usual(p))).filter(Boolean).sort((a, b) => a.prio - b.prio || title(a.id).localeCompare(title(b.id), "es"));
/* próxima compra prevista: la última más el intervalo, y nunca en el pasado */
export const nextBuy = () => { const l = purchases()[0]; if (!l) return ""; const d = plus(l.date, cfg().every); return d < today() ? today() : d; };

/* ---------- avisos ---------- */
export const PRIO = { alta: "Alta", normal: "Normal", baja: "Baja", no: "No avisar" };
export const ALERTS = {
  critica: ["Reserva crítica", "alta"], caducado: ["Productos caducados", "alta"], abierto: ["Abiertos demasiado tiempo", "alta"], reponer: ["Hay que reponer", "normal"], agotar: ["Se acaban pronto", "normal"], rotar: ["Rotar lo apartado", "normal"],
  pronto: ["Vencen pronto", "normal"], pasada: ["Fecha pasada por revisar", "normal"], capacidad: ["Sitios llenos", "normal"], sitio: ["Mal guardados", "normal"], revisar: ["Sitios por revisar", "baja"], sinsitio: ["Sin sitio", "baja"], cerca: ["Cerca del mínimo", "baja"], sobra: ["Reserva de sobra", "baja"]
};
export const prioOf = k => cfg().prio?.[k] || ALERTS[k][1];
const seenDoc = () => get("settings", "vistos") || {};
/* oculto hasta su fecha, salvo que haya aparecido algo nuevo */
const hidden = (k, ids = []) => { const v = seenDoc()[k]; return !!v && v.until > today() && ids.every(i => v.ids?.includes(i)); };
export function hide(k, ids = [], days = cfg().remind) {
  const was = seenDoc()[k] || null; write("merge", "settings", "vistos", { [k]: { until: plus(today(), days), ids } });
  return () => { write("merge", "settings", "vistos", { [k]: was || { until: "", ids: [] } }); };
}
const list = (L, f) => L.slice(0, 3).map(f).join(", ") + (L.length > 3 ? ` y ${L.length - 3} más` : "");
const byProduct = L => [...new Set(L.map(l => l.product))];
/* cada aviso dice qué pasa, por qué sale y qué hacer. Uno por clase, para no saturar */
export function alerts(every = false) {
  const c = cfg(), P = heads(), L = all("lots").filter(l => l.units > 0 && get("products", l.product)), out = [];
  const add = (id, tone, items, title, why, act) => { if (items.length) out.push({ id, tone, ids: items, title, why, act }); };
  const R = P.filter(p => state(p) === "r"), O = P.filter(p => state(p) === "o"), say = p => `${title(p.id)} (${num(level(p))} de ${num(p.min)})`, buy = ["Qué comprar", 'data-a="toBuy"'];
  add("critica", "r", R.map(p => p.id), many(R.length, "reserva crítica", "reservas críticas"), `${list(R, say)}. Queda menos del ${num(c.crit)} % del mínimo.`, buy);
  add("reponer", "o", O.map(p => p.id), many(O.length, "producto bajo el mínimo", "productos bajo el mínimo"), `${list(O, say)}. Repón para recuperar la reserva.`, buy);
  const X = expired("cad"), dates = ["Revisar fechas", 'data-a="dates"'], one = l => name(l.product);
  add("caducado", "r", X.map(l => l.id), many(X.length, "lote caducado", "lotes caducados"), `${list(X, one)}. Pasada la fecha de caducidad no se debe consumir.`, dates);
  const A = L.filter(l => l.opened && status(l) === "mal" && !aside(l)); add("abierto", "r", A.map(l => l.id), many(A.length, "envase lleva abierto demasiado", "envases llevan abiertos demasiado"), `${list(A, one)}. Han pasado los días que pusiste en su ficha o su fecha.`, dates);
  const rot = L.filter(l => aside(l) && status(l)); add("rotar", "y", rot.map(l => l.id), many(rot.length, "lote apartado por rotar", "lotes apartados por rotar"), `${list(rot, one)}. Cámbialos por otros más nuevos y gasta estos en el día a día.`, ["Ver lo apartado", 'data-a="tab" data-id="reserva"']);
  const S = L.filter(l => status(l) === "pronto" && !aside(l)); add("pronto", "y", S.map(l => l.id), many(S.length, "lote vence pronto", "lotes vencen pronto"), `${list(S.sort((a, b) => due(a).on.localeCompare(due(b).on)), one)}. Les quedan ${num(c.soon)} días o menos: gástalos primero.`, dates);
  const E = P.filter(p => { const d = endures(p); return d !== null && d < c.every && teamStock(p) && !short(p) && !listed(p); }); add("agotar", "o", E.map(p => p.id), many(E.length, "producto se acaba pronto", "productos se acaban pronto"), `${list(E, p => `${title(p.id)} (${many(endures(p), "día", "días")})`)}. Calculado con lo gastado en los últimos 30 días.`, E.length === 1 ? ["Abrir producto", E[0].family ? `data-a="open" data-n="family" data-id="${E[0].family.key}"` : `data-a="open" data-n="prod" data-id="${E[0].id}"`] : ["Añadir a la compra", 'data-a="buyEnding"']);
  const V = [...expired("pref"), ...expired("")]; add("pasada", "o", V.map(l => l.id), many(V.length, "lote con la fecha pasada", "lotes con la fecha pasada"), "Son de consumo preferente o no consta el tipo de fecha. Pueden estar bien: míralos antes de tirar nada.", dates);
  const F = all("places").filter(o => { const k = occupancy(o.id); return k && k.used > k.of; }); add("capacidad", "o", F.map(o => o.id), many(F.length, "sitio por encima de su capacidad", "sitios por encima de su capacidad"), `${list(F, o => placeName(o.id))}. Mueve algo a otro sitio o no compres más de momento.`, F.length && ["Abrir el sitio", `data-a="place" data-id="${F[0]?.id}"`]);
  const B = L.filter(l => misfit(get("products", l.product), l.place)); add("sitio", "o", byProduct(B), many(byProduct(B).length, "producto mal guardado", "productos mal guardados"), `${list(byProduct(B), name)}. Su conservación o su categoría no encajan con el sitio.`, B.length && ["Abrir el primero", `data-a="open" data-n="prod" data-id="${B[0]?.product}"`]);
  const Q = all("places").filter(o => o.state === "revisar"); add("revisar", "y", Q.map(o => o.id), many(Q.length, "sitio necesita revisión", "sitios necesitan revisión"), `${list(Q, o => placeName(o.id))}. Cuando esté arreglado, cambia su estado.`, Q.length && ["Abrir el sitio", `data-a="place" data-id="${Q[0]?.id}"`]);
  const N = byProduct(L.filter(l => !get("places", l.place))); add("sinsitio", "n", N, many(N.length, "producto sin sitio", "productos sin sitio"), `${list(N, name)}. Indica dónde están para encontrarlos.`, ["Ver cuáles", 'data-a="place" data-id="-"']);
  const Y = P.filter(p => p.min > 0 && state(p) === "y"); add("cerca", "y", Y.map(p => p.id), many(Y.length, "producto cerca del mínimo", "productos cerca del mínimo"), `${list(Y, say)}. Todavía no hace falta comprar.`, ["Ver la reserva", 'data-a="tab" data-id="reserva"']);
  const Z = P.filter(p => p.target && level(p) >= p.target * 2); add("sobra", "n", Z.map(p => p.id), many(Z.length, "producto tiene el doble de su objetivo", "productos tienen el doble de su objetivo"), `${list(Z, p => `${title(p.id)} (${num(level(p))}, objetivo ${num(p.target)})`)}. No compres más y gasta lo que antes vence.`, ["Ver la reserva", 'data-a="tab" data-id="reserva"']);
  const rank = { alta: 0, normal: 1, baja: 2 };
  return out.map(a => ({ ...a, prio: prioOf(a.id), hidden: hidden(a.id, a.ids) })).filter(a => a.prio !== "no" && (every || !a.hidden)).sort((a, b) => rank[a.prio] - rank[b.prio]);
}

/* ---------- calendario ---------- */
/* lo previsto en un mes: { "AAAA-MM-DD": [{tone, lot | buy}] } */
export function calendar(month) {
  const D = {}, add = (d, e) => { if (d.startsWith(month)) (D[d] ||= []).push(e); };
  for (const l of all("lots")) if (l.units > 0 && get("products", l.product) && due(l).on) add(due(l).on, { lot: l, tone: due(l).by === "pref" ? "o" : "r", aside: aside(l) });
  const b = nextBuy(); if (b) for (let d = b, i = 0; d.slice(0, 7) <= month && i < 400; d = plus(d, Math.max(1, cfg().every)), i++) add(d, { buy: true, tone: "k" });
  return D;
}
/* lo que vale lo que hay, según el último precio de cada producto; "sin" son los que no lo tienen */
export function worth() { let sum = 0, sin = 0; for (const p of all("products")) { const s = stock(p.id); if (!s) continue; const x = prices(p.id)[0]; x ? sum += s * x.unit : sin++; } return { sum: r2(sum), sin }; }
