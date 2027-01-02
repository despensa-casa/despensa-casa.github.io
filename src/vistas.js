/* Las cuatro secciones. Solo pintan: cada función devuelve HTML a partir de los datos. */
import { get, all, me, photoUrl } from "./datos.js";
import { h, num, eur, many, plain, shown, byName, today, day, plus, plusM, left, local, date, cap, mem, monday, unid, r2 } from "./util.js";
import { lots, stock, aside, status, tone, due, dueText, movements, placeName, children, inside, occupancy } from "./inventario.js";
import { inList, itemName, anyOf, lastStore, missing, purchases, totalOf, itemsOf, spent, breakdown, prices } from "./compras.js";
import { alerts, suggested, refill, state, short, level, spare, surplus, goal, endures, heads, usual, title, teamStock, calendar, worth, LEVELS } from "./reservas.js";
import { cfg, catName, chain, misfit, inherit, contentOf, amount, KEEP, STATE } from "./catalogo.js";
import { ic, iconOf } from "./iconos.js";
import { envase } from "./envases.js";
import { familyOf, siblings, gather, kinds, rule, shelfOf, proposals, refused } from "./familias.js";

export const TABS = { inicio: "Inicio", despensa: "Productos", compra: "Compra", comidas: "Comidas", menu: "Más" };
export const SLOTS = ["Almuerzo", "Cena"];
export const ui = { tab: "inicio", view: mem.get("view", "todo"), filter: mem.get("filter", "casa"), where: "", home: mem.get("home", "baldas"), q: "", buy: "lista", group: mem.get("group", "tipo"), cal: false, day: "", calMonth: today().slice(0, 7), month: today().slice(0, 7), week: monday(today()) };

/* ---------- piezas ---------- */
export const icon = p => photoUrl(p) ? `<img class="ico" src="${h(photoUrl(p))}" alt="" loading="lazy">` : `<span class="ico env-i">${envase(p || {}, "env", { full: true })}</span>`;
export const round = (a, id, i, label, more = "") => `<button type="button" class="r" data-a="${a}" data-id="${h(id)}" aria-label="${h(label)}" ${more}>${ic(i)}</button>`;
export const seg = (a, list, on) => `<div class="seg">${Object.entries(list).map(([k, t]) => `<button type="button" data-a="${a}" data-id="${k}" aria-pressed="${k === on}">${t}</button>`).join("")}</div>`;
const bar = (n, of, c = "k") => `<div class="bar"><i class="${c}" style="width:${of > 0 ? Math.max(n > 0 ? 1.5 : 0, Math.min(100, n / of * 100)) : 0}%"></i></div>`;
const more = (a, text, extra = "") => `<button data-a="${a}" ${extra}>${text}${ic("der")}</button>`;
const card = (t, act, body, c = "") => `<section class="card ${c}"><header><h2>${t}</h2>${act}</header>${body}</section>`;
export const matches = (p, words) => { const t = plain(p.name + " " + (p.tipo || "") + " " + (p.brand || "") + " " + (p.notes || "") + " " + (p.codes || []).join(" ")); return words.every(w => t.includes(w)); };

export function statusLine(p, other, kin) {
  const L = lots(p.id), B = L.filter(l => status(l) === "mal"), bad = B.reduce((s, l) => s + l.units, 0), next = L.find(l => status(l) === "pronto"), open = L.find(l => l.opened);
  if (bad) return `<small class="${B.some(l => tone(l) === "r") ? "r" : "o"}">${num(bad)} con ${B.every(l => due(l).by === "pref") ? "el consumo preferente pasado" : B.every(l => due(l).by === "abierto") ? "demasiado tiempo abierto" : "la fecha pasada"}</small>`;
  if (next) return `<small class="y">${h(dueText(next))}</small>`;
  if (short(p) && !kin) return `<small class="${state(p)}">${state(p) === "r" ? "Reserva crítica" : "Por debajo del mínimo"}${familyOf(p) ? " del grupo" : ""}, ${num(rule(p).min)}</small>`;
  if (open) return `<small>${h(dueText(open))}</small>`;
  return other ? `<small>${h(other)}</small>` : "";
}
/* dentro de su familia lo que distingue a cada uno es la marca y el tamaño */
const mark = p => { const c = contentOf(p); return p.brand ? [p.brand, c && amount(c.n, c.base)].filter(Boolean).join(", ") : ""; };
export function row(p, by, kin) {
  const s = stock(p.id), on = !!inList(p.id), n = shown(p.name), other = by === "tipos" ? get("places", p.place) && placeName(p.place) : catName(p.category);
  return `<div class="item${s ? "" : " cero"}"><button class="who" data-a="open" data-n="prod" data-id="${h(p.id)}">${icon(p)}<span class="t">${kin && mark(p) ? `${h(mark(p))}<small>${h(n)}</small>` : h(n)}${statusLine(p, kin ? "" : other, kin)}</span></button>
<div class="qty">${round("use", p.id, "menos", "Gastar una: " + n, s ? "" : "disabled")}<b>${num(s)}</b>${round("plus", p.id, "mas", "Una más: " + n)}</div>
<button class="act" data-a="cart" data-id="${h(p.id)}" aria-pressed="${on}" aria-label="${on ? "Quitar de la compra" : "Añadir a la compra"}: ${h(n)}">${ic(on ? "ok" : "compra")}</button></div>`;
}
/* lo mismo de varias marcas sale en un bloque, con una fila para cada una */
const sum = P => r2(P.reduce((s, p) => s + stock(p.id), 0));
const rows = (L, by) => gather(L).map(g => g.members.length < 2 ? row(g.members[0], by) : `<div class="familia"><button class="cab" data-a="open" data-n="family" data-id="${h(g.family.key)}"><b>${h(g.name)}</b><span${short(g.members[0]) ? ` class="${state(g.members[0])}"` : ""}>${num(sum(g.family.members))} en total${rule(g.members[0]).min ? `, mínimo ${num(rule(g.members[0]).min)}` : ""}</span>${ic("der")}</button>${g.members.map(p => row(p, by, true)).join("")}</div>`).join("");
const MOVE_ICON = { entrada: "mas", gasto: "menos", descarte: "basura", traslado: "mover", reserva: "reserva", correccion: "lapiz", apertura: "brik", baja: "x" };
export function moveRow(m, act = "") {
  const t = m.type === "traslado" ? `De ${placeName(m.from)} a ${placeName(m.to)}` : m.type === "correccion" ? m.units ? `${m.units > 0 ? "+" : "−"}${num(Math.abs(m.units))} al corregir` : "Datos del lote corregidos" : m.type === "apertura" ? m.units === 1 ? "Un envase abierto" : `${num(m.units)} de envase, abierto` : m.type === "reserva" ? `${num(m.units)}, ${(m.note || "").toLowerCase()}` : m.type === "baja" ? "Producto borrado" : `${m.type === "entrada" ? "+" : "−"}${num(m.units)}, ${(m.note || (m.type === "entrada" ? "entrada" : "gastado")).toLowerCase()}`;
  return `<div class="fila${m.undone ? " done" : ""}"><span class="ico">${ic(MOVE_ICON[m.type] || "caja")}</span><span class="t">${h(shown(get("products", m.product)?.name || m.name))}<small>${h(t)}${m.undone ? ", deshecho" : ""}${m.by && m.by !== me() ? `. ${h(m.by)}` : ""}</small></span>${act}</div>`;
}
const when = at => { const d = new Date(at), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, n = left(k); return (n === 0 ? "" : n === -1 ? "Ayer " : local(k, { day: "numeric", month: "short" }) + " ") + d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); };
const headline = (t, sub, acts = "") => `<div class="head"><div><h1>${h(t)}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${acts}</div>`;
const bell = () => { const n = alerts().length; return `<button class="icon solo-movil campana" data-a="open" data-n="alerts" aria-label="Avisos: ${n}">${ic("campana")}${n ? `<em>${n}</em>` : ""}</button>`; };
/* menú «Más»: [título, [icono, nombre, color, qué abre]] */
const sheet = (n, c) => `data-a="open" data-n="${n}"${c ? ` data-c="${c}"` : ""}`;
const MENU = [["Tu despensa", [["reserva", "Reserva", 6, 'data-a="tab" data-id="reserva"'], ["estante", "Sitios", 1, sheet("groups", "places")], ["cuadros", "Categorías", 5, sheet("groups", "categories")], ["historial", "Historial", 2, sheet("history")]]],
  ["Poner al día", [["juntar", "Juntar marcas", 3, sheet("families")], ["ok", "Completar fichas", 4, sheet("fill")], ["fruta", "Buscar nutrición", 7, sheet("nutrition")], ["meta", "Mínimos y objetivos", 6, sheet("reserves")]]],
  ["Ajustes", [["campana", "Avisos", 8, sheet("config")], ["ajustes", "Configuración", 8, sheet("settings")]]]];

/* ---------- baldas ---------- */
function shelfLine(p) {
  const s = stock(p.id), c = familyOf(p) ? "" : state(p), L = lots(p.id).filter(l => !l.opened || l.units), next = L.find(l => status(l) === "pronto"), n = next ? left(due(next).on) : 0;
  if (!s) return `<small class="r">Se ha acabado</small>`;
  if (c === "r" || c === "o") return `<small class="${c}">${s === 1 ? "Queda" : "Quedan"} ${num(s)}</small>`;
  if (L.some(l => tone(l) === "r" && due(l).by === "cad")) return `<small class="r">Caducado</small>`;
  if (next && n >= 0) return `<small class="y">${n === 0 ? "Vence hoy" : n === 1 ? "Vence mañana" : `En ${n} días`}</small>`;
  return `<small>Hay ${num(s)}${L.some(l => status(l) === "mal") ? `<span title="Con la fecha pasada" aria-label=", con la fecha pasada" role="img">${ic("aviso")}</span>` : ""}</small>`;
}
/* en la balda, una familia es un solo envase con la suma */
function familyTile(f, key) {
  const P = f.members, s = sum(P), c = state(P[0]), low = c === "r" || c === "o", L = P.flatMap(p => lots(p.id)).filter(l => !l.opened || l.units), next = L.filter(l => status(l) === "pronto").map(l => left(due(l).on)).filter(n => n >= 0).sort((a, b) => a - b)[0], rep = [...P].sort((a, b) => stock(b.id) - stock(a.id))[0];
  return `<button data-a="open" data-n="family" data-id="${h(f.key)}">${envase(rep, "env", { key })}<b>${h(f.name)}</b>${!s ? `<small class="r">Se ha acabado</small>` : `<small${low ? ` class="${c}"` : ""}>${!low ? "Hay" : s === 1 ? "Queda" : "Quedan"} ${num(s)}${L.some(l => status(l) === "mal") ? `<span title="Con la fecha pasada" aria-label=", con la fecha pasada" role="img">${ic("aviso")}</span>` : ""}</small>`}${next !== undefined ? `<small class="y">${next === 0 ? "Vence hoy" : next === 1 ? "Vence mañana" : `En ${next} días`}</small>` : `<small>${kinds(f)}</small>`}</button>`;
}
const shelf = (key, t, L, act = "") => L.length ? `<section class="balda"><h2>${h(t)}${act}</h2><div>${L.map(p => p.members ? familyTile(p, key) : `<button data-a="open" data-n="prod" data-id="${h(p.id)}">${envase(p, "env", { key })}<b>${h(shown(p.name))}</b>${shelfLine(p)}</button>`).join("")}</div></section>` : "";
function shelves() {
  const P = [...all("products")].sort(byName), by = {}, W = alerts(), sug = suggested(), id = x => ({ ...get("products", x), id: x });
  P.filter(p => stock(p.id) || goal(p)).forEach(p => (by[get("categories", chain("categories", shelfOf(p)).at(-1))?.name || "Sin categoría"] ||= []).push(p));
  const soon = [...new Map(P.flatMap(p => lots(p.id)).filter(l => status(l) === "pronto").sort((a, b) => (due(a).on || "").localeCompare(due(b).on || "")).map(l => [l.product, id(l.product)])).values()].slice(0, 12);
  const top = W.length ? `<button class="falta" ${W[0].act[1]}><span><b class="${W[0].tone}">${h(W[0].title)}</b>${h(W[0].why)}</span>${ic("der")}</button>` : `<p class="falta"><span><b>Todo en orden</b>No hay avisos pendientes.</span></p>`;
  return top + shelf("a", "Se está acabando", sug.slice(0, 12).map(g => familyOf(id(g.id)) || id(g.id)), more("toBuy", "Comprar")) + shelf("b", "Gasta primero", soon, more("dates", "Fechas")) + Object.keys(by).sort((a, b) => a.localeCompare(b, "es")).map((k, i) => shelf("c" + i, k, gather(by[k]).map(g => g.family || g.product))).join("");
}

/* ---------- reserva ---------- */
function resRow(p) {
  const c = state(p), L = level(p), g = refill(p), over = surplus(p), left_ = endures(p), away = (p.family?.members || [p]).flatMap(x => lots(x.id)).filter(aside).reduce((s, l) => s + l.units, 0);
  const T = [p.min ? `Mínimo ${num(p.min)}` : "", p.target ? `objetivo ${num(p.target)}` : "", p.min && spare(p) ? many(spare(p), "libre", "libres") : "", over ? `${num(over)} de sobra` : "", away ? many(away, "apartada", "apartadas") : "", left_ !== null ? `queda para ${many(left_, "día", "días")}` : ""].filter(Boolean).join(", ");
  return `<button class="rs" data-a="open" data-n="${p.family ? "family" : "prod"}" data-id="${h(p.family?.key || p.id)}"><span class="l1"><strong>${h(shown(p.name))}</strong><span class="tag ${c}">${ic(LEVELS[c][0])}${g ? `Reponer ${num(g.units)}` : `Hay ${num(L)}`}</span></span>${bar(L, goal(p), c)}<span class="l2"><span>${g ? `Hay ${num(L)}. ` : ""}${cap(T)}</span></span></button>`;
}
function reserva() {
  const P = heads().sort(byName), by = { r: [], o: [], y: [], g: [], n: [] }; P.forEach(p => by[state(p)].push(p));
  const set = P.length - by.n.length, okay = by.g.length + by.y.length, A = [...all("products")].sort(byName).flatMap(p => lots(p.id).filter(aside)), setBtn = `<button class="btn${set ? " line" : ""} top" data-a="open" data-n="reserves">${set ? "Cambiar mínimos y objetivos" : "Poner reservas"}</button>`;
  const hero = set ? `<section class="hero"><div class="big"><p>Reservas cubiertas</p><div class="n">${num(okay)}<span>de ${num(set)}</span></div><p class="why">${by.r.length + by.o.length ? `<b>${many(by.r.length + by.o.length, "producto está", "productos están")} por debajo de su mínimo.</b> Ya salen en la lista de la compra.` : "<b>Ningún producto está por debajo de su mínimo.</b>"}</p></div><div class="lanes">${["g", "y", "o", "r"].map(k => `<div class="lane"><span class="nm">${ic(LEVELS[k][0])}${LEVELS[k][1]}</span>${bar(by[k].length, set, k)}<b>${by[k].length}</b></div>`).join("")}<p class="key">${many(by.n.length, "producto", "productos")} sin reserva puesta</p></div></section>`
    : `<div class="empty"><p>Di cuánto quieres tener siempre en casa de cada producto importante. La app te avisará antes de que falte y lo pondrá en la compra.</p></div>`;
  return hero + ["r", "o", "y", "g"].map(k => by[k].length ? `<section class="card grupo"><header><h2>${LEVELS[k][1]}</h2><span>${by[k].length}</span></header>${by[k].map(resRow).join("")}</section>` : "").join("")
    + `<section class="card grupo"><header><h2>Apartado para emergencias</h2><span>${A.length || ""}</span></header>${A.map(l => `<button class="fila" data-a="open" data-n="lot" data-lot="${h(l.id)}">${icon(get("products", l.product))}<span class="t">${h(shown(get("products", l.product).name))}<small class="${tone(l)}">${dueText(l) ? h(dueText(l)) + ", " : ""}${h(placeName(l.place))}</small></span><b>${num(l.units)}</b>${ic("der")}</button>`).join("") || `<p class="note">Nada apartado. En un producto, entra en «Mover» y elige «Apartar para emergencias». Lo apartado y lo que hay en mochilas no se gasta al tocar el −.</p>`}</section>` + setBtn;
}

/* ---------- secciones ---------- */
export const V = {
  menu: { top: () => headline("Más", "", bell()), main: () => MENU.map(([t, L]) => `<h2>${t}</h2><div class="menu">${L.map(([i, n, c, to]) => `<button ${to}><span class="c${c}">${ic(i)}</span>${n}</button>`).join("")}</div>`).join("") },
  reserva: { top: () => `<div class="head"><button class="icon" data-a="tab" data-id="menu" aria-label="Volver a Más">${ic("izq")}</button><div><h1>Reserva</h1></div>${bell()}</div>`, main: reserva },
  inicio: {
    top: () => headline("Mi despensa", h(cap(local(today(), { weekday: "long", day: "numeric", month: "long" }))), `<div class="acts"><button class="btn plain" data-a="searchAll">${ic("buscar")}Buscar</button><button class="btn plain" data-a="scan" data-mode="sacar">${ic("menos")}Gastar</button><button class="btn plain" data-a="scan" data-mode="meter">${ic("mas")}Meter</button></div>` + `<button class="icon solo-movil" data-a="searchAll" aria-label="Buscar">${ic("buscar")}</button>` + bell()),
    main() {
      const P = all("products"), home = P.filter(p => stock(p.id)), L = home.flatMap(p => lots(p.id)), units = L.reduce((s, l) => s + l.units, 0);
      if (!P.length) return `<section class="card nada"><h2>La despensa está vacía</h2><p>Toca «Escanear» y pasa el primer producto por la cámara. Si ya tienes una copia de tus datos, cárgala.</p><label class="btn top">Cargar una copia<input type="file" id="restore"></label><button class="btn plain" data-a="open" data-n="prodForm">Crear un producto a mano</button></section>`;
      const pick = `<div class="barra">${seg("home", { baldas: "Baldas", resumen: "Resumen" }, ui.home)}</div>`; if (ui.home !== "resumen") return pick + shelves();
      const sum = f => L.filter(f).reduce((s, l) => s + l.units, 0), W = alerts(), sug = suggested();
      const G = [["ok", "Al día", sum(l => due(l).on && !status(l)), "g"], ["reloj", `Vence en ${cfg().soon} días`, sum(l => status(l) === "pronto"), "y"], ["aviso", "Fecha pasada", sum(l => status(l) === "mal"), "r"], ["interrogante", "Sin fecha", sum(l => !due(l).on), "n"]];
      const hero = `<section class="hero"><div class="ahora"><h2>${W.length ? h(W[0].title) : "Todo en orden"}</h2><p class="why">${W.length ? h(W[0].why) : "No hay avisos pendientes."}</p>${W.length ? `<div class="two"><button class="btn" ${W[0].act[1]}>${W[0].act[0]}</button>${W.length > 1 ? `<button class="btn line" data-a="open" data-n="alerts">${W.length} avisos</button>` : ""}</div>` : ""}</div>
<div class="lanes">${G.map(([i, t, n, c]) => `<div class="lane"><span class="nm">${ic(i)}${t}</span>${bar(n, units, c)}<b>${num(n)}</b></div>`).join("")}<p class="key">${many(home.length, "producto", "productos")} en casa, ${unid(units)}</p></div></section>`;
      const lowCard = card("Reponer", more("tab", "Reserva", 'data-id="reserva"'), sug.slice(0, 4).map(g => { const p = { ...get("products", g.id), id: g.id }, c = state(p); const f = familyOf(p); return `<button class="rs" data-a="open" data-n="${f ? "family" : "prod"}" data-id="${h(f?.key || p.id)}"><span class="l1"><strong>${h(title(p.id))}</strong><span class="tag ${c}">${ic(LEVELS[c][0])}Comprar ${num(g.units)}</span></span>${bar(level(p), goal(p), c)}<span class="l2"><span>${h(g.why)}</span></span></button>`; }).join("") + (sug.length > 4 ? more("toBuy", `Ver los ${sug.length}`) : "") || `<p class="note">${P.some(goal) ? "Nada que reponer ahora, o ya está en la lista." : "Pon cuánto quieres tener siempre en casa de lo importante, y aquí verás qué reponer."}</p>${P.some(goal) ? "" : more("open", "Poner reservas", 'data-n="reserves"')}`);
      const next = L.filter(l => due(l).on ? left(due(l).on) >= 0 : l.opened).sort((a, b) => (due(a).on || "").localeCompare(due(b).on || "")).slice(0, 4);
      const nextCard = card("Gastar primero", more("dates", "Fechas"), next.map(l => { const p = get("products", l.product), { on } = due(l), n = on ? left(on) : 0; return `<button class="fila" data-a="open" data-n="prod" data-id="${h(l.product)}">${icon(p)}<span class="t">${h(shown(p.name))}<small>${l.opened ? "Abierto, " : ""}${num(l.units)} en ${h(placeName(l.place).toLowerCase())}</small></span><em class="${on && n <= cfg().soon ? "y" : ""}">${!on ? "" : n === 0 ? "Hoy" : n === 1 ? "Mañana" : local(on, n > 300 ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" })}</em></button>`; }).join("") || `<p class="note">Ningún lote tiene una fecha por delante. Ponla al meter lo que compres.</p>`);
      const M = today().slice(0, 7), B = purchases().slice(0, 2), S = all("shopping"), now = spent(M);
      const buyCard = card("Compra", more("tab", "Lista", 'data-id="compra"'), `<div class="duo"><p><b>${S.length + sug.length}</b>por comprar</p><p><b>${eur(now)}</b>gastado en ${local(today(), { month: "long" })}</p></div>${B.map(p => `<button class="fila" data-a="open" data-n="purchase" data-id="${h(p.id)}"><span class="ico">${ic("compra")}</span><span class="t">${h(p.store || "Compra")}<small>${many(itemsOf(p).length, "producto", "productos")}, ${h(local(p.date, { day: "numeric", month: "short" }))}</small></span><em>${totalOf(p) ? eur(totalOf(p)) : ""}</em></button>`).join("")}`);
      const A = movements().filter(m => !m.undone).slice(0, 4);
      const actCard = card("Actividad", more("open", "Historial", 'data-n="history"'), A.map(m => moveRow(m, `<em class="q">${when(m.at)}</em>`)).join("") || `<p class="note">Lo que metas, gastes o muevas irá saliendo aquí.</p>`);
      const by = [...children("").map(o => { const I = inside(o.id); return [o, sum(l => I.has(l.place))]; }), [{ id: "-", name: "Sin sitio" }, sum(l => !get("places", l.place))]].filter(x => x[1]).sort((a, b) => b[1] - a[1]);
      const placeCard = card("Dónde está todo", more("places", "Sitios"), `<div class="lanes chica">${by.slice(0, 7).map(([o, n]) => `<button class="lane" data-a="place" data-id="${h(o.id)}"><span class="nm">${h(o.name)}</span>${bar(n, by[0][1])}<b>${num(n)}</b></button>`).join("")}</div>`);
      return pick + hero + `<div class="grid">${lowCard + nextCard + buyCard + actCard + placeCard}</div>`;
    }
  },
  despensa: {
    top() {
      const place = ui.view === "sitios" && ui.where && !ui.q;
      return `<div class="head">${place ? `<button class="icon" data-a="place" data-id="${h(get("places", ui.where)?.parent || "")}" aria-label="Volver">${ic("izq")}</button>` : ""}<div><h1>${h(place ? ui.where === "-" ? "Sin sitio" : get("places", ui.where)?.name || "Sitios" : "Productos")}</h1></div><button class="icon" data-a="open" data-n="prodForm" aria-label="Producto nuevo">${ic("mas")}</button></div>
<div class="busca">${ic("buscar")}<input id="q" type="search" placeholder="Buscar producto o código" aria-label="Buscar producto" autocomplete="off" value="${h(ui.q)}"></div>`;
    },
    main() {
      const words = plain(ui.q).split(/\s+/).filter(Boolean), P = [...all("products")].sort(byName), { view, filter, where } = ui;
      if (words.length) {
        const L = P.filter(p => matches(p, words));
        return rows(L) || `<div class="empty"><p>Ningún producto coincide con «${h(ui.q)}».</p><button class="btn" data-a="open" data-n="prodForm" data-name="${h(ui.q)}">Crear «${h(ui.q)}»</button></div>`;
      }
      const F = { casa: "En casa", minimo: "Bajo mínimo", agotado: "Agotados", todos: "Todos" };
      const top = `<div class="barra">${seg("view", { todo: "Todo", sitios: "Sitios", tipos: "Tipos", fechas: "Fechas" }, view)}${view === "fechas" ? "" : `<select id="filter" aria-label="Mostrar">${Object.keys(F).map(k => `<option value="${k}" ${k === filter ? "selected" : ""}>${F[k]}</option>`).join("")}</select>`}</div>`;
      if (view === "fechas") return top + dates();
      let L = P.filter(p => filter === "minimo" ? short(p) : filter === "agotado" ? !teamStock(p) : filter === "todos" || stock(p.id) > 0);
      const nothing = `<p class="empty">${{ casa: "No hay nada con stock aquí. Escanea un producto para meterlo.", minimo: "Nada por debajo del mínimo. El mínimo de cada producto se pone al editarlo.", agotado: "No hay nada agotado.", todos: "Todavía no hay productos. Crea el primero con el botón +." }[filter]}</p>`;
      if (view === "sitios") {
        /* con stock cuenta dónde están los lotes; sin stock, el sitio habitual */
        const at = p => { const l = lots(p.id); return l.length ? l.map(x => x.place) : [p.place]; };
        const here = id => id === "-" ? L.filter(p => at(p).some(x => !get("places", x))) : (I => L.filter(p => at(p).some(x => I.has(x))))(inside(id));
        const kids = where === "-" ? [] : [...children(where)].sort(byName), none = where ? 0 : here("-").length;
        const list = kids.map(o => [o, here(o.id).length]).concat(none ? [[{ id: "-", name: "Sin sitio" }, none]] : []).map(([o, n]) => `<button class="fila" data-a="place" data-id="${h(o.id)}"><span class="ico">${ic(iconOf(o))}</span><span class="t">${h(o.name)}<small>${many(n, "producto", "productos")}</small></span>${ic("der")}</button>`).join("");
        const info = where && where !== "-" ? placeInfo(where) : "";
        if (!where) return top + list + `<button class="btn line top" data-a="open" data-n="group" data-c="places">Añadir sitio</button>`;
        const G = where === "-" ? here("-") : L.filter(p => at(p).includes(where));
        return top + info + list + (G.length ? (kids.length ? `<h2>En ${h(get("places", where)?.name || "")}, sin subdividir</h2>` : "") + rows(G, view) : kids.length ? "" : nothing) + (where === "-" ? "" : `<button class="btn line top" data-a="open" data-n="group" data-c="places" data-parent="${h(where)}">Añadir una subdivisión</button>`);
      }
      if (!L.length) return top + nothing;
      if (view === "todo") return top + tip() + rows(L);
      const by = new Map(); L.forEach(p => { const c = shelfOf(p), k = get("categories", c) ? c : ""; by.has(k) ? by.get(k).push(p) : by.set(k, [p]); });
      return top + [...by].map(([k, g]) => [k ? catName(k) : "Sin categoría", g]).sort((a, b) => a[0].localeCompare(b[0], "es")).map(([t, g]) => `<section><h2>${h(t)} <small>${g.length}</small></h2>${rows(g, view)}</section>`).join("");
    }
  },
  compra: {
    top: () => headline("Compra", "", `<button class="icon" data-a="open" data-n="pick" data-why="shop" aria-label="Añadir a la lista">${ic("mas")}</button>`),
    main: () => `<div class="barra">${seg("buyTab", { lista: "Lista", compras: "Compras", gasto: "Gasto" }, ui.buy)}</div>` + { lista, compras, gasto }[ui.buy]()
  },
  comidas: {
    top: () => headline("Comidas", "", `<button class="btn plain" data-a="open" data-n="dishes">Platos</button>`),
    main() {
      const M = all("meals"), t = today(), week = ui.week, end = plus(week, 6), miss = missing(M.filter(m => !m.cooked && m.date >= t && m.date >= week && m.date <= end)).filter(x => !inList(x.pid));
      const same = week.slice(0, 7) === end.slice(0, 7);
      return `<div class="semana"><button class="icon" data-a="week" data-d="-7" aria-label="Semana anterior">${ic("izq")}</button><p>${local(week, same ? { day: "numeric" } : { day: "numeric", month: "long" })} al ${local(end, { day: "numeric", month: "long" })}</p><button class="icon" data-a="week" data-d="7" aria-label="Semana siguiente">${ic("der")}</button></div><div class="dias">` + [0, 1, 2, 3, 4, 5, 6].map(i => {
        const d = plus(week, i);
        return `<section class="card dia${d === t ? " hoy" : ""}"><h2>${cap(local(d, { weekday: "long" }))} ${+d.slice(8)}${d === t ? "<small>Hoy</small>" : ""}</h2>${SLOTS.map(s => `<div class="turno"><span>${s}</span><div>${M.filter(m => m.date === d && m.slot === s).map(m => {
          const n = m.cooked ? 0 : missing([m]).length;
          return `<button class="plato${m.cooked ? " cocinado" : ""}" data-a="open" data-n="meal" data-id="${h(m.id)}">${h(get("dishes", m.dish)?.name || "Plato borrado")}${n ? `<small class="o">${n === 1 ? "Falta 1 ingrediente" : `Faltan ${n} ingredientes`}</small>` : ""}</button>`;
        }).join("")}</div><button class="act" data-a="open" data-n="pickDish" data-date="${d}" data-slot="${s}" aria-label="Añadir plato: ${s}, ${h(date(d))}">${ic("mas")}</button></div>`).join("")}</section>`;
      }).join("") + "</div>" + (miss.length ? `<button class="btn top" data-a="buyWeek">Comprar lo que falta esta semana (${miss.length})</button>` : "");
    }
  }
};

const tip = () => { const G = proposals().filter(g => !refused(g)); return G.length ? `<button class="falta" data-a="open" data-n="families"><span><b>Junta tus marcas</b>${G.length === 1 ? `«${h(G[0].name)}» se puede ver junto` : `${G.length} grupos se pueden ver juntos`}, cada uno con sus unidades.</span>${ic("der")}</button>` : ""; };
const CAP = { ud: "envases", kg: "kg", l: "litros" };
function placeInfo(id) {
  const o = get("places", id), c = occupancy(id), keep = inherit("places", id, "keep"), st = inherit("places", id, "state"), I = inside(id);
  const out = [...new Set(all("lots").filter(l => l.units > 0 && I.has(l.place) && get("products", l.product)).filter(l => misfit(get("products", l.product), l.place)).map(l => l.product))];
  const T = [keep && KEEP[keep], st && `<b class="o">${STATE[st]}</b>`].filter(Boolean).join(". ");
  return `<section class="card sitio"><header><p>${T || "Sin condiciones indicadas"}</p><button data-a="open" data-n="group" data-c="places" data-id="${h(id)}">Editar${ic("der")}</button></header>${c ? `${bar(c.used, c.of, c.used > c.of ? "r" : c.used > c.of * .9 ? "y" : "k")}<p class="key">${num(c.used)} de ${num(c.of)} ${CAP[c.unit]}${c.used > c.of ? ", por encima de su capacidad" : ""}${c.sin ? `. ${unid(c.sin)} sin contar, porque ${c.sin === 1 ? "su ficha no dice" : "sus fichas no dicen"} cuánto ${c.unit === "kg" ? "pesan" : "contienen"}` : ""}</p>` : ""}${o.notes ? `<p class="key">${h(o.notes)}</p>` : ""}${out.length ? `<p class="msg o">${ic("aviso")}${many(out.length, "producto no debería", "productos no deberían")} estar aquí</p>${out.slice(0, 5).map(p => `<button class="fila" data-a="open" data-n="prod" data-id="${h(p)}"><span class="t">${h(shown(get("products", p).name))}<small>${h(why(p, I))}</small></span>${ic("der")}</button>`).join("")}` : ""}</section>`;
}
const why = (p, I) => { const t = misfit(get("products", p), lots(p).find(l => I.has(l.place) && misfit(get("products", p), l.place)).place); return t[0].toUpperCase() + t.slice(1); };

const DVIEW = { lista: "Lista", cal: "Calendario" };
function calView() {
  const m = ui.calMonth, D = calendar(m), first = m + "-01", pad = -((day(first).getDay() + 6) % 7), n = +plus(plusM(first, 1), -1).slice(8), t = today(), sel = ui.day.startsWith(m) ? ui.day : t.startsWith(m) ? t : Object.keys(D).sort()[0] || first, E = D[sel] || [];
  const cells = Array.from({ length: n }, (_, i) => { const d = plus(first, i), e = D[d] || [], tones = [...new Set(e.map(x => x.tone))]; return `<button data-a="calDay" data-id="${d}" aria-pressed="${d === sel}" class="${d === t ? "hoy" : ""}" aria-label="${h(date(d))}: ${e.length ? many(e.length, "cosa", "cosas") : "nada"}" ${i ? "" : `style="grid-column:${1 - pad}"`}>${i + 1}<span>${tones.map(c => `<i class="${c}"></i>`).join("")}</span></button>`; }).join("");
  return `<section class="card cal"><div class="semana"><button class="icon" data-a="calMonth" data-d="-1" aria-label="Mes anterior">${ic("izq")}</button><p>${cap(local(first, { month: "long", year: "numeric" }))}</p><button class="icon" data-a="calMonth" data-d="1" aria-label="Mes siguiente">${ic("der")}</button></div><div class="mes">${["L", "M", "X", "J", "V", "S", "D"].map(x => `<b>${x}</b>`).join("")}${cells}</div><div class="leg"><span><i class="r"></i>Caduca o sin aclarar</span><span><i class="o"></i>Consumo preferente</span><span><i class="k"></i>Compra prevista</span></div></section>
<h2>${cap(local(sel, { weekday: "long", day: "numeric", month: "long" }))}</h2>` + (E.map(e => e.buy ? `<button class="fila" data-a="toBuy"><span class="ico">${ic("compra")}</span><span class="t">Compra prevista<small>Cada ${many(cfg().every, "día", "días")}, según la última que apuntaste</small></span>${ic("der")}</button>` : `<button class="fila" data-a="open" data-n="lot" data-lot="${h(e.lot.id)}">${icon(get("products", e.lot.product))}<span class="t">${h(shown(get("products", e.lot.product).name))}<small>${e.aside ? "Apartado: toca rotarlo. " : ""}${num(e.lot.units)} en ${h(placeName(e.lot.place))}</small></span>${ic("der")}</button>`).join("") || `<p class="note">Nada previsto para este día.</p>`);
}
function dates() {
  return `<div class="barra">${seg("dview", DVIEW, ui.cal ? "cal" : "lista")}</div>` + (ui.cal ? calView() : dateList());
}
function dateList() {
  const X = all("products").flatMap(p => lots(p.id).map(l => ({ ...l, p, d: due(l).on ? left(due(l).on) : null })));
  if (!X.length) return `<p class="empty">No hay ningún lote en casa.</p>`;
  const L = X.filter(l => l.d !== null).sort((a, b) => a.d - b.d), none = X.filter(l => l.d === null && !l.opened).sort((a, b) => byName(a.p, b.p));
  const line = x => `<div class="fila"><button class="who" data-a="open" data-n="lot" data-lot="${h(x.id)}">${icon(x.p)}<span class="t">${h(shown(x.p.name))}<small class="${tone(x)}">${x.reserved ? "Apartado. " : ""}${dueText(x) ? h(dueText(x)) + (x.d === null ? "" : ", " + h(date(due(x).on))) : h(placeName(x.place))}</small></span></button><b>${num(x.units)}</b><button class="act" data-a="dropLot" data-lot="${h(x.id)}" aria-label="Tirar lote: ${h(shown(x.p.name))}">${ic("basura")}</button></div>`;
  const past = by => L.filter(x => x.d < 0 && !x.opened && due(x).by === by).reverse();
  const G = [["Envases abiertos", X.filter(x => x.opened)], ["Caducados", past("cad"), "cad"], ["Fecha pasada", past(""), ""], ["Consumo preferente pasado", past("pref")], ["Próximos 7 días", L.filter(x => x.d >= 0 && x.d <= 7)], ["Próximos 30 días", L.filter(x => x.d > 7 && x.d <= 30)], ["Próximos 90 días", L.filter(x => x.d > 30 && x.d <= 90)], ["Próximos 6 meses", L.filter(x => x.d > 90 && x.d <= 182)], ["Próximo año", L.filter(x => x.d > 182 && x.d <= 365)], ["Más adelante", L.filter(x => x.d > 365)], ["Sin fecha", none]];
  for (const g of G.slice(4)) g[1] = g[1].filter(x => !x.opened);
  return G.map(([t, g, by]) => g.length ? `<section><h2>${t} <small>${many(g.length, "lote", "lotes")}</small>${by === undefined ? "" : `<button data-a="open" data-n="clearExpired" data-by="${by}">Tirar todo</button>`}</h2>${by === "" ? `<p class="note">No consta si es caducidad o consumo preferente. Puedes indicarlo por categorías en Ajustes, Completar fichas.</p>` : t === "Consumo preferente pasado" ? `<p class="note">Pueden seguir en buen estado. Mira, huele y prueba antes de decidir.</p>` : by === "cad" ? `<p class="note">Pasada la fecha de caducidad no se debe consumir, aunque parezca estar bien. Lo recomienda el <a href="https://www.bfr.bund.de/cm/343/essen-nachhaltig-und-sicher-geniessen-so-gehts.pdf" target="_blank" rel="noopener">BfR alemán</a>.</p>` : ""}${g.map(line).join("")}</section>` : "").join("");
}
function lista() {
  const S = all("shopping"), G = suggested(), buy = S.filter(s => !s.cart), cart = S.filter(s => s.cart), prod = id => get("products", id), by = {};
  const BY = { tipo: ["Por tipo", id => prod(id) && catName(shelfOf(prod(id))) || "Otros"], tienda: ["Por tienda", id => lastStore(id) || "Tienda sin apuntar"], prioridad: ["Por prioridad", (id, g) => ["1. Reserva crítica", "2. Bajo el mínimo", "3. Antes de que falte"][g?.prio] || "4. Añadido a mano"], sitio: ["Por sitio", id => prod(id) && placeName(prod(id).place) || "Otros"] };
  const inAll = s => S.filter(x => x === s || familyOf(prod(x.product)) && familyOf(prod(x.product)) === familyOf(prod(s.product))).reduce((n, x) => n + x.units, 0);
  const need = s => { const g = !s.cart && refill({ ...prod(s.product), id: s.product }); return g ? h(g.why) + (g.units > inAll(s) ? `. Conviene traer ${num(g.units)}` : "") : ""; };
  /* lo que hay de las otras marcas, por si no hace falta comprar */
  const kin = id => { const f = familyOf(prod(id)), n = f ? sum(siblings({ ...prod(id), id })) : 0; return n && !goal({ ...prod(id), id }) ? `. Otras marcas o tamaños: ${num(n)}` : ""; }, any = id => { const u = prod(id)?.brand; return `Cualquier marca${u ? `, como ${h(u)}` : ""}. `; }, sortBy = (id, t) => (familyOf(prod(id))?.name || "") + " " + t;
  const line = s => `<div class="item" data-swipe="${s.cart ? "arrive" : "pick"}" data-id="${h(s.id)}" data-say="${s.cart ? "En casa" : "Al carro"}"><button class="check" role="checkbox" aria-checked="${!!s.cart}" data-a="check" data-id="${h(s.id)}" aria-label="En el carro: ${h(itemName(s))}"><i>${ic("ok")}</i></button>
<button class="who${s.cart ? " done" : ""}" ${anyOf(s) ? `data-a="open" data-n="family" data-id="${h(anyOf(s).key)}"` : get("products", s.product) ? `data-a="open" data-n="prod" data-id="${h(s.product)}"` : "disabled"}><span class="t">${h(itemName(s))}${get("products", s.product) ? `<small${need(s) ? ' class="o"' : ""}>${anyOf(s) ? any(s.product) : ""}${need(s) || `Quedan ${num(anyOf(s) ? sum(anyOf(s).members) : stock(s.product))}`}${anyOf(s) ? "" : kin(s.product)}</small>` : ""}</span></button>
<div class="qty">${round("less", s.id, s.units > 1 ? "menos" : "x", (s.units > 1 ? "Una menos: " : "Quitar de la lista: ") + itemName(s))}<b>${num(s.units)}</b>${round("more", s.id, "mas", "Una más: " + itemName(s))}</div></div>`;
  /* lo propone la app: no se guarda en la lista hasta que se toca */
  const idea = g => `<div class="item" data-swipe="pickSug" data-id="${h(g.id)}" data-say="Al carro"><button class="check" role="checkbox" aria-checked="false" data-a="takeSug" data-id="${h(g.id)}" data-cart="1" aria-label="En el carro: ${h(title(g.id))}"><i>${ic("ok")}</i></button>
<button class="who" data-a="open" data-n="${familyOf(prod(g.id)) ? "family" : "prod"}" data-id="${h(familyOf(prod(g.id))?.key || g.id)}"><span class="t">${h(title(g.id))}<small class="${g.prio ? "o" : "r"}">${familyOf(prod(g.id)) ? any(g.id) : ""}${h(g.why)}${g.note ? ". " + h(g.note) : ""}</small></span></button>
<div class="qty">${round("noSug", g.id, "x", "Ahora no: " + title(g.id))}<b>${num(g.units)}</b>${round("takeSug", g.id, "mas", "Una más: " + title(g.id))}</div></div>`;
  if (!S.length && !G.length) return `<p class="empty">La lista está vacía. Lo que baje de su mínimo saldrá aquí solo. También puedes añadir productos con su carrito o con el botón +.</p>`;
  const put = (k, x) => (by[k] ||= []).push(x), [, key] = BY[ui.group] || BY.tipo;
  G.forEach(g => put(key(g.id, g), [sortBy(g.id, shown(prod(g.id).name)).trim(), idea(g)])); buy.forEach(s => put(key(s.product, prod(s.product) && refill({ ...prod(s.product), id: s.product })), [sortBy(s.product, itemName(s)).trim(), line(s)]));
  const c = cfg(), cost = r2(G.reduce((s, g) => s + g.cost, 0) + buy.reduce((s, x) => s + (prices(x.product)[0]?.unit || 0) * x.units, 0)), blind = G.filter(g => !g.cost).length + buy.filter(x => !prices(x.product)[0]).length, rest = c.budget ? r2(c.budget - spent(today().slice(0, 7))) : null;
  const info = [G.length && `${many(G.length, "producto propuesto", "productos propuestos")} para mantener tu reserva`, cost && `Estimado ${eur(cost)}${blind ? `, sin contar ${blind} sin precio` : ""}`, rest !== null && (rest < 0 ? `Presupuesto del mes superado en ${eur(-rest)}` : `Quedan ${eur(rest)} del presupuesto del mes`)].filter(Boolean);
  const top = `<div class="barra"><p class="note lleno${rest !== null && cost > rest ? " pasa" : ""}">${info.join(". ")}</p><select id="group" aria-label="Ordenar la lista">${Object.entries(BY).map(([k, v]) => `<option value="${k}" ${k === ui.group ? "selected" : ""}>${v[0]}</option>`).join("")}</select></div>`;
  return top + Object.keys(by).sort((a, b) => a.localeCompare(b, "es")).map(k => `<h2>${h(k.replace(/^\d\. /, ""))}</h2>${by[k].sort((a, b) => a[0].localeCompare(b[0], "es")).map(x => x[1]).join("")}`).join("")
    + (cart.length || !(buy.length + G.length) ? "" : `<p class="note solo-movil">Al coger un producto, desliza su fila a la derecha para pasarlo al carro.</p>`)
    + (cart.length ? `<h2>En el carro <small>${cart.length} de ${S.length}</small></h2><p class="note">Desliza a la derecha para confirmar la compra y meterlo en el almacén. Para poner fecha, precio o tienda, usa «Guardar lo comprado».</p>${cart.map(line).join("")}<button class="btn top" data-a="open" data-n="store">${ic("despensa")}Guardar lo comprado</button>` : "");
}
function compras() {
  const by = {}; purchases().forEach(p => (by[p.date.slice(0, 7)] ||= []).push(p));
  return Object.entries(by).map(([m, g]) => `<h2>${cap(local(m, { month: "long", year: "numeric" }))} <small>${eur(spent(m))}</small></h2>${g.map(p => `<button class="fila" data-a="open" data-n="purchase" data-id="${h(p.id)}"><span class="ico">${ic("compra")}</span><span class="t">${h(p.store || "Compra")}<small>${h(cap(local(p.date, { weekday: "short", day: "numeric", month: "short" })))}, ${many(itemsOf(p).length, "producto", "productos")}</small></span><em>${totalOf(p) ? eur(totalOf(p)) : "Sin importe"}</em>${ic("der")}</button>`).join("")}`).join("")
    || `<p class="empty">Aún no hay compras. Marca lo que cojas en la lista y pulsa «Guardar lo comprado». Podrás poner tienda y precio.</p>`;
}
function gasto() {
  const val = worth();
  const m = ui.month, now = today().slice(0, 7), prev = plusM(m + "-01", -1).slice(0, 7), total = spent(m), before = spent(prev);
  if (!purchases().length) return `<p class="empty">Cuando guardes compras con su importe, aquí verás el gasto por mes, tienda y categoría.</p>`;
  const H = [5, 4, 3, 2, 1, 0].map(i => plusM(m + "-01", -i).slice(0, 7)).map(k => [k, spent(k)]), top = Math.max(...H.map(x => x[1])), y = purchases().filter(p => p.date.slice(0, 4) === m.slice(0, 4)).reduce((s, p) => s + totalOf(p), 0);
  const list = by => { const B = breakdown(m, by); return B.length ? `<div class="lanes chica">${B.map(([k, n]) => `<div class="lane"><span class="nm">${h(k)}</span>${bar(n, B[0][1])}<b>${eur(n)}</b></div>`).join("")}</div>` : `<p class="note">Sin gasto este mes.</p>`; };
  return `<div class="semana"><button class="icon" data-a="month" data-d="-1" aria-label="Mes anterior">${ic("izq")}</button><p>${cap(local(m, { month: "long", year: "numeric" }))}</p><button class="icon" data-a="month" data-d="1" ${m >= now ? "disabled" : ""} aria-label="Mes siguiente">${ic("der")}</button></div>
<div class="grid dos"><section class="card"><div class="big"><div class="n chico">${eur(total)}</div><p>${before ? `${eur(Math.abs(total - before))} ${total >= before ? "más" : "menos"} que en ${local(prev, { month: "long" })}` : `Sin gasto apuntado en ${local(prev, { month: "long" })}`}. En ${m.slice(0, 4)} van ${eur(y)}.</p></div>
<div class="meses">${H.map(([k, n]) => `<button data-a="setMonth" data-id="${k}" aria-label="${cap(local(k, { month: "long" }))}: ${eur(n)}" ${k === m ? 'aria-current="true"' : ""}><span>${n && (k === m || n === top) ? eur(n) : ""}</span><i style="height:${top ? Math.max(n ? 3 : 1, n / top * 110) : 1}px"></i>${local(k, { month: "short" })}</button>`).join("")}</div></section>
${card("Por tienda", "", list("store")) + card("Por categoría", "", list("category")) + card("Valor de lo que hay", "", `<div class="big"><div class="n chico">${eur(val.sum)}</div><p>Con el último precio de cada producto${val.sin ? `. ${many(val.sin, "producto no tiene", "productos no tienen")} precio y no ${val.sin === 1 ? "cuenta" : "cuentan"}` : ""}.</p></div>`) + card("Reserva y día a día", "", list("reserve"))}</div>`;
}
