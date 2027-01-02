/* Arranque, navegación y acciones: une los datos con las pantallas. */
import * as OFF from "./openfood.js";
import * as sesion from "./sesion.js";
import { get, all, write, ready, backup, checkBackup, restore, wipe, addPhoto, failed } from "./datos.js";
import { $, h, uid, num, many, unid, digits, shown, today, plus, plusM, mem, csv, byName, r2 } from "./util.js";
import { lots, stock, take, useOne, available, openPack, warn, put, move, setAside, rotate, correct, discard, removeProduct, undo, expired, placeName, movements } from "./inventario.js";
import { gap, suggested, refill, short, alerts, hide, ALERTS, heads, usual, title } from "./reservas.js";
import { inList, want, itemName, anyOf, missing, record, itemsOf } from "./compras.js";
import { cfg, KIND, kindOf, contentOf, catName, amount } from "./catalogo.js";
import { V, TABS, ui } from "./vistas.js";
import { nav, cur, val, n, money, open, back, closeAll, show, reset, live, fields, hungry, search as feeding, pickList, preview, outUnits, suggestions, whenPlaced } from "./hojas.js";
import { ic } from "./iconos.js";
import { families, familyOf, proposals, refuse, fits, key, rule, ruled, setRule, team } from "./familias.js";
import * as cam from "./lectores.js";
import { readTable } from "./tabla.js";

/* milisegundos entre consultas seguidas a Open Food Facts */
const PACE = 4200;
const name = pid => shown(get("products", pid)?.name);

/* ---------- pintar ---------- */
let due = false; const last = {};
function put_(el, html) {
  if (last[el.id] === html) return;
  const f = document.activeElement, key = f && el.contains(f) && f.dataset.a ? `[data-a="${f.dataset.a}"][data-id="${CSS.escape(f.dataset.id || "")}"]` : "";
  last[el.id] = html; el.innerHTML = html;
  if (key) el.querySelector(key)?.focus({ preventScroll: true });
}
/* mientras hay un dedo en la pantalla no se redibuja: el toque se perdería */
let held = false;
function paint() { if (due) return; due = true; requestAnimationFrame(() => { if (!held) { due = false; draw(); } }); }
const release = () => { held = false; if (due) setTimeout(() => { if (due && !held) { due = false; draw(); } }, 40); };
addEventListener("pointerdown", () => { held = true; }, true); addEventListener("pointerup", release, true); addEventListener("pointercancel", release, true);
function draw() {
  document.body.classList.toggle("fuera", !ready());
  if (!ready()) { put_($("#main"), sesion.gate()); return; }
  tabs(); put_($("#sync"), sesion.bar());
  /* no rehacer la cabecera mientras se escribe en el buscador */
  if (document.activeElement?.id !== "q") put_($("#top"), V[ui.tab].top());
  $("#fab").hidden = false;
  put_($("#main"), V[ui.tab].main());
  if (live()) show(true);
}
function tabs() {
  const buy = all("shopping").filter(s => !s.cart).length + (ready() ? suggested().length : 0), W = ready() ? alerts().length : 0;
  put_($("#tabs"), `<p class="brand"><i></i>Almacén<br>familiar</p>` + Object.keys(TABS).map(k => `<button data-a="tab" data-id="${k}" ${k === ui.tab ? 'aria-current="page"' : ""}>${ic(k)}${TABS[k]}${k === "compra" && buy ? `<em>${buy}</em>` : ""}</button>`).join("") + `<button class="solo-ancho pie" data-a="open" data-n="alerts">${ic("campana")}Avisos${W ? `<em>${W}</em>` : ""}</button><button class="solo-ancho" data-a="open" data-n="history">${ic("historial")}Historial</button><button class="solo-ancho" data-a="open" data-n="settings">${ic("ajustes")}Ajustes</button>`);
}
function go(t) { if (!V[t]) return; document.activeElement?.blur(); if (ui.tab !== t) ui.q = ""; ui.tab = t; if (location.hash !== "#" + t) location.hash = t; draw(); $("#main").scrollTop = 0; }
const top = () => { draw(); $("#main").scrollTop = 0; };

/* ---------- avisos ---------- */
let tt;
const place = () => { const t = $("#toast"), d = $("#sheet"), to = d.open ? d : document.body; if (t.parentNode !== to) to.append(t); };
whenPlaced(place);
function toast(text, undoIt, label = "Deshacer") {
  const t = $("#toast"); place(); t.innerHTML = `<span>${h(text)}</span>${undoIt ? `<button>${label}</button>` : ""}`; t.hidden = false;
  if (undoIt) t.querySelector("button").onclick = () => { t.hidden = true; if (undoIt() === false) toast("Ya no se puede deshacer: esas unidades han cambiado."); };
  clearTimeout(tt); tt = setTimeout(() => t.hidden = true, undoIt ? 7000 : 3500);
}

/* ---------- acciones ---------- */
function save(filename, data, done) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type: filename.endsWith("csv") ? "text/csv" : "application/json" })); a.download = filename;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast(done);
}
/* se dice al momento si el gasto ha dejado la reserva por debajo */
const low = id => { const p = { ...get("products", id), id }; return short(p) ? `. ${familyOf(p) ? `${title(id)}, por debajo del mínimo entre todas las marcas` : "Reserva por debajo del mínimo"}: repón ${num(gap(p))}` : ""; };
const LEFT = "Lo que queda está apartado para emergencias. Para gastarlo, elige su lote en la ficha.";
const buy = meals => { const L = missing(meals).filter(x => !inList(x.pid)); L.forEach(x => want(x.pid, x.units)); toast(many(L.length, "producto", "productos") + " en la lista"); };
const poke = (id, v) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };
const A = {
  tab: d => { closeAll(); go(d.id); },
  open: ({ a, n: sheet, ...args }) => open(sheet, args),
  swap: ({ a, n: sheet, ...args }) => { nav.stack.pop(); nav.stack.push({ n: sheet, a: args }); show(); },
  back,
  scan: d => { if (d.mode) { mode = d.mode; mem.set("mode", mode); } scanOpen(); },
  searchAll: () => { go("despensa"); $("#q")?.focus(); },
  view: d => { ui.view = d.id; ui.where = ""; mem.set("view", d.id); top(); },
  place: d => { closeAll(); ui.view = "sitios"; ui.where = d.id; ui.tab === "despensa" ? top() : go("despensa"); },
  places: () => A.place({ id: "" }),
  dates: () => { closeAll(); ui.cal = false; ui.view = "fechas"; go("despensa"); },
  lowAll: () => { ui.view = "todo"; ui.filter = "minimo"; go("despensa"); },
  toBuy: () => { closeAll(); ui.buy = "lista"; go("compra"); },
  home: d => { ui.home = d.id; mem.set("home", d.id); top(); },
  dview: d => { ui.cal = d.id === "cal"; top(); },
  calMonth: d => { ui.calMonth = plusM(ui.calMonth + "-01", +d.d).slice(0, 7); draw(); },
  calDay: d => { ui.day = d.id; draw(); },
  /* una propuesta pasa a la lista cuando se toca; al marcarla va al carro */
  takeSug: d => { const g = refill({ ...get("products", d.id), id: d.id }); if (g) write("set", "shopping", d.id, { product: d.id, name: "", units: g.units + (d.cart ? 0 : 1), cart: !!d.cart, ...(familyOf(get("products", d.id)) ? { any: true } : {}) }); },
  noSug: d => toast(`${title(d.id)}: no se propone en ${many(cfg().remind, "día", "días")}`, hide("compra-" + team({ ...get("products", d.id), id: d.id })[0].id)),
  buyEnding: () => { const w = alerts(true).find(x => x.id === "agotar"); w?.ids.forEach(i => { const p = usual({ ...get("products", i), id: i }); want(p.id, gap(p), !!familyOf(p)); }); if (w) toast(many(w.ids.length, "producto", "productos") + " en la lista"); },
  seen: d => { const w = alerts(true).find(x => x.id === d.id); if (w) toast(`Visto: ${ALERTS[d.id][0].toLowerCase()}`, hide(d.id, w.ids)); },
  unhide: d => { hide(d.id, [], 0); },
  allAlerts: () => { cur().a.all = true; show(); },
  aside: d => { const l = get("lots", d.lot), u = setAside(d.lot, l.units, !l.reserved); back(); toast(l.reserved ? `${name(l.product)} vuelve al uso diario` : `${unid(l.units)} de ${name(l.product)} para emergencias`, u); },
  rotate: d => { const l = get("lots", d.lot), u = rotate(d.lot); back(); toast(u ? `Rotado. Gasta primero lo que vencía antes de ${name(l.product)}` : "No hay un lote más nuevo para rotar.", u); },
  fromStock: d => { let k = 0; for (const i of document.getElementById(d.id).querySelectorAll("[data-has]")) if (!i.value && +i.dataset.has > 0) { i.value = i.dataset.has; k++; } toast(k ? `${many(k, "mínimo puesto", "mínimos puestos")}. Revísalos y guarda` : "No hay nada que rellenar aquí."); },
  buyTab: d => { ui.buy = d.id; top(); },
  month: d => { ui.month = plusM(ui.month + "-01", +d.d).slice(0, 7); draw(); },
  setMonth: d => { ui.month = d.id; draw(); },
  prodTab: d => { cur().a.tab = d.id; reset(); },
  openMove: d => { nav.stack = nav.stack.filter(e => e.n !== "lot" && !(e.n === "prod" && e.a.id === d.id)); open("prod", { id: d.id, tab: "mover" }); poke("mv-lot", d.lot); $("#mv-n").value = get("lots", d.lot).units; },
  /* una más, sin fecha; "Poner fecha" la deshace y abre la entrada completa */
  plus: d => { const u = put(d.id, 1, "", get("products", d.id).place); toast(`Una más de ${name(d.id)}`, () => { u(); open("prod", { id: d.id, tab: "meter" }); }, "Poner fecha"); },
  use: d => { const o = lots(d.id)[0]?.opened, u = useOne(d.id); toast(u ? (o ? `Terminado el envase abierto de ${name(d.id)}` : `Gastada 1 de ${name(d.id)}`) + low(d.id) : LEFT, u); },
  openPack: d => { const u = openPack(d.id, d.lot); if (cur()?.n === "lot") back(); else reset(); const days = get("products", d.id).openDays; toast(u ? `Abierto un envase de ${name(d.id)}${days ? `. Aguanta ${many(days, "día", "días")}` : ""}` : "Ese envase ya está abierto.", u); },
  part: d => { if ($("#us-in")) $("#us-in").value = "1"; cur().a.was = 1; poke("us-n", d.n); },
  cart: d => { const s = inList(d.id); if (s) { const { id, name: x, ...o } = s; write("delete", "shopping", id); toast(`${name(d.id)}, fuera de la lista`, () => { write("set", "shopping", id, { name: x, ...o }); }); } else { const p = get("products", d.id); want(d.id, gap({ ...p, id: d.id })); toast(`${name(d.id)}, en la lista de la compra`); } },
  step: d => { const i = document.getElementById(d.for); poke(d.for, r2(Math.max(0, (parseFloat(i.value) || 0) + d.d * (d.for === "us-n" && $("#us-in")?.selectedOptions[0].dataset.step || 1)))); },
  setDate: d => poke(d.for, d.d),
  dropLot: d => { const l = { ...get("lots", d.lot), id: d.lot }, u = discard([l], "Tirado"); if (cur()?.n === "lot") back(); toast(`Lote de ${name(l.product)} tirado`, u); },
  clearExpired: d => { const L = expired(d.by), u = discard(L); closeAll(); toast(`${many(L.length, "lote tirado", "lotes tirados")}`, u); },
  delProd: d => { removeProduct(d.id); closeAll(); toast("Producto borrado"); },
  undo: d => toast(undo(d.doc, d.id) ? "Movimiento deshecho" : "No se puede deshacer: esas unidades ya han cambiado."),
  older: () => {
    const a = cur().a, have = movements().length; a.show += 150;
    if (have >= a.show) return show(true);
    toast("No hay movimientos más antiguos.");
  },
  check: d => write("update", "shopping", d.id, { cart: !get("shopping", d.id).cart }),
  more: d => write("update", "shopping", d.id, { units: get("shopping", d.id).units + 1 }),
  less: d => { const s = get("shopping", d.id); if (s.units > 1) write("update", "shopping", d.id, { units: s.units - 1 }); else { write("delete", "shopping", d.id); toast("Fuera de la lista", () => { write("set", "shopping", d.id, s); }); } },
  /* deslizar una fila de la lista: primero al carro y, desde el carro, a casa */
  pick: d => { const s = get("shopping", d.id); if (!s) return; write("update", "shopping", d.id, { cart: true }); toast(`${itemName(s)}, en el carro`, () => { if (get("shopping", d.id)) write("update", "shopping", d.id, { cart: false }); }); },
  pickSug: d => { A.takeSug({ id: d.id, cart: "1" }); toast(`${title(d.id)}, en el carro`, () => { write("delete", "shopping", d.id); }); },
  arrive: d => {
    const s = get("shopping", d.id); if (!s) return; if (anyOf(s) && !d.as) return open("brand", { id: d.id });
    if (d.as) back();
    const { id: _, ...o } = s, pid = d.as || s.product, p = get("products", pid), say = d.as ? name(pid) : itemName(s);
    const back_ = p ? put(pid, s.units, null, p.place) : null, unbuy = record([{ product: p ? pid : null, name: say, units: s.units, price: null }], { join: true });
    write("delete", "shopping", d.id);
    toast(p ? `${say}: ${s.units === 1 ? "1 unidad" : num(s.units) + " unidades"} en el almacén, sin fecha` : `${say}, comprado`, () => { if (back_ && back_() === false) return false; unbuy(); write("set", "shopping", d.id, o); });
  },
  free: d => { write("set", "shopping", uid(), { product: null, name: d.name, units: 1, cart: false }); back(); toast(`${d.name}, en la lista`); },
  picked: d => {
    const e = cur(), p = get("products", d.id);
    if (e.a.why === "shop") { want(d.id); back(); toast(`${name(d.id)}, en la lista`); }
    if (e.a.why === "code") A.isThis({ id: d.id, code: e.a.code });
    if (e.a.why === "fam") { nav.stack.pop(); const L = cur().a.ids; if (!L.includes(d.id)) L.push(d.id); show(); }
    if (e.a.why === "ing") { nav.stack.pop(); const L = cur().a.ing, i = L.find(x => x.product === d.id); i ? i.units++ : L.push({ product: d.id, units: 1 }); show(); }
  },
  isThis: d => { const p = get("products", d.id); if (!p) return show(); write("update", "products", d.id, { codes: [...new Set([...(p.codes || []), d.code])] }); nav.stack.pop(); known(d.id); fill(d.id).catch(() => { });
    /* un toque equivocado deja el producto como estaba, también lo que se haya rellenado */
    if (mode === "meter") toast(`Código guardado en ${name(d.id)}`, () => { const { id, ...was } = p; write("set", "products", d.id, was); back(); toast("Código quitado"); }); },
  takeOff: d => { const x = OFF.hint(d.code); if (!x || cam.find(d.code, all("products")).length) return back(); const id = uid(); write("set", "products", id, { ...OFF.fields(x), ...(x.img ? { photo: x.img, off: d.code } : {}), tipo: fits(OFF.fields(x)) || null, codes: [d.code], place: null, min: null, notes: "" }); created(id); },
  fillOff: async d => { toast("Preguntando a Open Food Facts…"); try { toast(await fill(d.id) ? "Añadido lo que faltaba" : "Open Food Facts no tiene nada nuevo de este producto."); } catch (e) { toast(e.message); } },
  feed: async () => {
    if (feeding.on) return; const P = hungry(), wait = ms => new Promise(r => setTimeout(r, ms)); let busy = 0;
    Object.assign(feeding, { on: true, done: 0, total: P.length, found: 0, wait: false, said: "" }); paint();
    try {
      /* una consulta cada algo más de 4 segundos; al cerrar la pantalla se para */
      for (const { id } of P) {
        for (const c of get("products", id)?.codes || []) {
          for (; ;) {
            if (!feeding.on || cur()?.n !== "nutrition") return;
            const asked = OFF.hint(c) === undefined;
            try { const x = await OFF.lookup(c), p = get("products", id); busy = 0; if (x && p) { const o = OFF.gaps(p, x, c); if (Object.keys(o).length) write("update", "products", id, o); if (o.nut) feeding.found++; } if (asked) await wait(PACE); break; }
            catch (e) { if (!e.status || ++busy > 2) { feeding.said = `${e.message} Lo encontrado está guardado; puedes seguir luego.`; return; } feeding.wait = true; paint(); await wait(PACE * 15); feeding.wait = false; }
          }
          if (Object.values(get("products", id)?.nut || {}).some(v => v != null)) break;
        }
        feeding.done++; paint();
      }
    } finally { const n = many(feeding.found, "producto", "productos"); feeding.said ||= feeding.done < feeding.total ? `Parado. Nutrición añadida en ${n}.` : feeding.found ? `Terminado. Nutrición añadida en ${n}.` : "Terminado. Open Food Facts no tiene la nutrición de estos productos."; feeding.on = false; paint(); }
  },
  feedStop: () => { feeding.on = false; paint(); },
  which: d => { nav.stack.pop(); known(d.id); },
  again: d => { const L = itemsOf(get("purchases", d.id)).filter(i => get("products", i.product)); L.forEach(i => want(i.product, i.units)); closeAll(); toast(many(L.length, "producto", "productos") + " en la lista"); },
  delPurchase: d => { const o = get("purchases", d.id); write("delete", "purchases", d.id); back(); toast("Compra borrada", () => { write("set", "purchases", d.id, o); }); },
  week: d => { ui.week = plus(ui.week, +d.d); draw(); },
  plan: d => { const e = cur().a; write("set", "meals", uid(), { date: e.date, slot: e.slot, dish: d.id, cooked: false }); closeAll(); },
  unplan: d => { const m = get("meals", d.id); write("delete", "meals", d.id); closeAll(); toast("Quitado del día", () => { write("set", "meals", d.id, m); }); },
  cook: d => {
    const m = get("meals", d.id), dish = get("dishes", m.dish);
    if (m.cooked) { write("update", "meals", d.id, { cooked: false }); toast("Marcado como no cocinado. El almacén no cambia."); return; }
    const u = (dish?.ingredients || []).filter(i => get("products", i.product)).map(i => take(i.product, i.units, { note: dish.name })).filter(Boolean);
    write("update", "meals", d.id, { cooked: true }); closeAll();
    toast(u.length ? "Cocinado y descontado del almacén" : "Marcado como cocinado", () => { write("update", "meals", d.id, { cooked: false }); return u.map(f => f()).every(Boolean); });
  },
  buyMeal: d => buy([get("meals", d.id)]),
  buyWeek: () => buy(all("meals").filter(m => !m.cooked && m.date >= today() && m.date >= ui.week && m.date <= plus(ui.week, 6))),
  ing: d => { const e = cur(), k = parseInt(d.id), i = e.a.ing[k]; i.units += d.id.endsWith("+") ? 1 : -1; if (i.units <= 0) e.a.ing.splice(k, 1); show(true); },
  outFamily: d => { const a = cur().a; a.ids = a.ids.filter(id => id !== d.id); show(true); },
  splitFamily: d => { const f = families().get(d.id), L = f.members.map(p => p.id); nav.stack = nav.stack.filter(e => !/^family(Form)?$/.test(e.n)); L.forEach(id => write("update", "products", id, { tipo: null })); show(); toast(`${f.name}: ya no se ven juntos`, () => { L.forEach(id => write("update", "products", id, { tipo: f.name })); }); },
  delDish: d => { const o = get("dishes", d.id); write("delete", "dishes", d.id); closeAll(); toast("Plato borrado", () => { write("set", "dishes", d.id, o); }); },
  icon: d => { cur().a.icon = d.id; show(true); },
  allow: d => { const L = cur().a.allowed, i = L.indexOf(d.id); i < 0 ? L.push(d.id) : L.splice(i, 1); show(true); },
  skip: d => { const L = cur().a.skip, i = L.indexOf(d.id); i < 0 ? L.push(d.id) : L.splice(i, 1); show(true); },
  delGroup: d => { const o = get(d.c, d.id); write("delete", d.c, d.id); back(); toast(`${o.name}, borrado`, () => { write("set", d.c, d.id, o); }); },
  backup: () => save(`despensa-copia-${today()}.json`, JSON.stringify(backup()), "Copia descargada"),
  restore: () => { const b = cur().a.data; closeAll(); try { restore(b); toast("Copia cargada"); } catch { toast("Esta copia no se ha podido cargar entera."); } top(); },
  wipeCopy: () => { A.backup(); cur().a.saved = true; show(true); },
  wipe: () => { const { mode, saved } = cur().a; if (!mode || !saved) return; const u = wipe(mode); closeAll(); go(mode === "productos" ? "inicio" : "despensa"); if (mode !== "productos") { ui.view = "todo"; ui.filter = "todos"; top(); } toast(mode === "productos" ? "Productos borrados. Ya puedes empezar a escanear" : "Unidades a cero. Ya puedes meter lo que tengas", u); },
  torch: async () => { if (!await cam.torch()) toast("Este móvil no deja encender la luz desde aquí."); },
  ...sesion.actions, leave: () => { closeAll(); return sesion.actions.leave(); },
  sendLink: async d => { const data = { title: "Mi despensa", text: "Entra en la despensa de casa", url: d.link }; if (navigator.share) try { return await navigator.share(data); } catch (e) { if (e.name === "AbortError") return; } await navigator.clipboard.writeText(d.link); toast("Enlace copiado"); },
  csv: () => {
    const R = [["Producto", "Grupo", "Marca", "Categoría", "Contenido", "Sitio", "Mínimo", "Objetivo", "Códigos", "Unidades", "Fecha", "Tipo de fecha", "Entrada", "Abierto", "Número de lote"]];
    [...all("products")].sort(byName).forEach(p => { const L = lots(p.id); (L.length ? L : [{ units: 0, place: p.place }]).forEach(l => R.push([shown(p.name), p.tipo, p.brand, catName(p.category), contentOf(p) ? amount(contentOf(p).n, contentOf(p).base) : "", placeName(l.place), rule(p).min || "", rule(p).target || "", (p.codes || []).join(" "), num(l.units), l.exp, l.exp && KIND[kindOf({ ...l, product: p.id })], l.added, l.opened, l.batch])); });
    save(`despensa-${today()}.csv`, csv(R), "Tabla descargada");
  },
  theme: d => { window.tema.set(d.id); show(); },
  scanMode: d => { mode = d.id; mem.set("mode", mode); scanUI(); },
  scanClose
};

const nutBad = n => n.fat + n.carb + n.prot > 100 ? "Grasas, hidratos y proteínas no pueden sumar más de 100 g por cada 100." : n.kcal > 900 ? "La energía no puede pasar de 900 kcal por cada 100 g. Mira si has puesto kJ." : "";
/* tras gastar o meter: si se está escaneando se vuelve a la cámara; si no, la ficha queda al día */
const after = () => $("#scan").hidden ? reset() : closeAll();
const F = {
  table() {
    const a = cur().a, nut = Object.fromEntries(["kcal", "fat", "carb", "prot"].map(k => [k, money("ta-" + k)]));
    if (Object.values(nut).every(v => v === null)) return toast("Escribe al menos un número.");
    if (nutBad(nut)) return toast(nutBad(nut));
    if (!a.form) { write("update", "products", a.id, { nut }); back(); return toast("Nutrición guardada"); }
    nav.stack.pop(); const e = cur(); e.f = { ...e.f, ...Object.fromEntries(Object.entries(nut).map(([k, v]) => ["pf-" + k, v ?? ""])) }; show(); $("#pf-d3").open = true; $("#pf-d3").scrollIntoView({ block: "center" }); toast("Puestos. Guarda la ficha para conservarlos.");
  },
  async invite() { const email = val("in-email"), b = $("#sheetbody form .btn"); if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Escribe el correo entero."); b.disabled = true; const bad = await sesion.invite(email); if (bad) { b.disabled = false; return toast(bad); } if (cur()?.n === "invite") { nav.stack.pop(); open("invite", { done: email }); } },
  prodForm() {
    const a = cur().a, o = { name: val("pf-name"), category: val("pf-cat") || null, envase: val("pf-envase") || null, place: val("pf-place") || null, min: n("pf-min") || null, codes: [...new Set(val("pf-codes").split(/[,;\s]+/).map(digits).filter(Boolean))], notes: val("pf-notes"),
      tipo: val("pf-tipo") || null, brand: val("pf-brand"), content: n("pf-content") || null, measure: n("pf-content") ? val("pf-measure") : null, target: n("pf-target") || null, pack: Math.round(n("pf-pack")) || null, expKind: val("pf-kind"), keep: val("pf-keep"), openDays: Math.round(n("pf-open")) || null,
      prep: val("pf-prep"), prepMin: n("pf-time") || null, water: n("pf-water") || null, nut: { kcal: money("pf-kcal"), fat: money("pf-fat"), carb: money("pf-carb"), prot: money("pf-prot") } };
    if (!o.name) return toast("Escribe el nombre del producto.");
    if (o.target && o.min && o.target < o.min) return toast("La cantidad objetivo no puede ser menor que el mínimo.");
    if (nutBad(o.nut)) return toast(nutBad(o.nut));
    const x = !a.id && a.code && o.codes.includes(a.code) && OFF.hint(a.code); if (x?.img) Object.assign(o, { photo: x.img, off: a.code });
    /* si el mínimo que se veía era el del grupo, se guarda en el grupo y no en esta marca */
    const was = a.id ? ruled(get("products", a.id).tipo) : ruled(o.tipo), all_ = was && ruled(o.tipo) === was;
    if (was) { const now = rule({ tipo: was }), { min, target } = o, p = a.id ? get("products", a.id) : {}; o.min = p.min || null; o.target = p.target || null; if (all_ && (now.min !== min || now.target !== target)) setRule(was, { min, target }); }
    if (a.id) { write("update", "products", a.id, o); back(); toast("Cambios guardados"); }
    else { const id = uid(); write("set", "products", id, o); created(id); }
  },
  use() {
    const id = cur().a.id, k = outUnits(), lot = val("us-lot"), why = val("us-why"), max = lot ? get("lots", lot)?.units || 0 : available(id);
    if (!k) return toast("Pon cuántas gastas.");
    if (k > max + .005) return toast(lot ? `En ese lote solo hay ${num(max)}.` : max < stock(id) ? `Para uso diario hay ${num(max)}. El resto está apartado: elige su lote si lo quieres gastar.` : `Solo hay ${num(max)}.`);
    const u = take(id, k, { lot, note: why, type: !why || why === "Regalado" ? "gasto" : "descarte" }); const how = $("#us-in")?.selectedIndex > 0 ? `Gasto de ${num(n("us-n"))} ${$("#us-in").selectedOptions[0].text}` : k === 1 ? "Gastada 1" : k < 1 ? `Gastado ${num(k)} de envase` : `Gastadas ${num(k)}`;
    after(); toast(`${how} de ${name(id)}${k % 1 && lots(id)[0]?.opened ? ". Queda uno abierto" : ""}${low(id)}`, u);
  },
  add() {
    const id = cur().a.id, k = n("ad-n"), price = money("ad-price"), store = val("ad-store"); if (!k) return toast("Pon cuántas metes.");
    const kind = val("ad-kind"), to = val("ad-place"), p = get("products", id);
    if (kind && !p.expKind && val("ad-exp") && kind !== kindOf({ product: id })) write("update", "products", id, { expKind: kind }); /* se recuerda para la próxima */
    const u = put(id, k, val("ad-exp"), to, { kind, batch: val("ad-batch") }), v = price || store ? record([{ product: id, name: name(id), units: k, price }], { store, join: true }) : null;
    after(); toast(`${unid(k)} de ${name(id)} en el almacén. ${warn(id, to)}`.trim(), () => { const ok = u(); if (ok) v?.(); return ok; });
  },
  move() {
    const id = cur().a.id, k = n("mv-n"), l = get("lots", val("mv-lot")), to = val("mv-to"); if (!k || !l) return toast("Pon cuántas mueves.");
    if (k > l.units) return toast(`En ese lote solo hay ${num(l.units)}.`);
    if (to[0] === "@") { const u = setAside(val("mv-lot"), k, to === "@apartar"); if (!u) return toast(to === "@apartar" ? "Ese lote ya está apartado." : "Ese lote ya es de uso diario."); after(); return toast(`${unid(k)} de ${name(id)} ${to === "@apartar" ? "para emergencias" : "para uso diario"}`, u); }
    const u = move(val("mv-lot"), k, to); if (!u) return toast("Ya están en ese sitio. Elige otro.");
    after(); toast(`${unid(k)} de ${name(id)} a ${placeName(to)}. ${warn(id, to)}`.trim(), u);
  },
  lot() {
    const id = cur().a.lot, k = n("lo-units"); if (val("lo-opened") > today()) return toast("La fecha en que se abrió no puede ser futura.");
    if (val("lo-opened") && k > 1) return toast("Un lote abierto es un solo envase. Usa «Abrir uno» en la ficha.");
    if (!k) return toast("Si no queda nada, usa «Tirar lote» o gástalo.");
    const u = correct(id, { units: k, exp: val("lo-exp") || null, place: val("lo-place") || null, kind: val("lo-exp") ? val("lo-kind") : "", batch: val("lo-batch"), opened: val("lo-opened") || null }); back(); toast(u ? "Corrección guardada" : "No había cambios", u);
  },
  store() {
    const items = []; let k = 0;
    for (const s of all("shopping").filter(s => s.cart)) {
      if (!document.getElementById("st-u-" + s.id)) continue;
      const units = n("st-u-" + s.id), pid = val("st-b-" + s.id) || s.product, real = !!get("products", pid);
      if (units) { items.push({ product: real ? pid : null, name: real ? name(pid) : itemName(s), units, price: money("st-p-" + s.id) }); if (real) { k++; put(pid, units, val("st-d-" + s.id), val("st-l-" + s.id)); } }
      write("delete", "shopping", s.id);
    }
    if (items.length) record(items, { store: val("st-store"), total: money("st-total") });
    closeAll(); toast(many(k, "producto guardado", "productos guardados") + " en el almacén");
  },
  /* juntar solo cambia el nombre común de cada ficha */
  families() {
    const a = cur().a, skip = new Set(a.skip), G = proposals(), yes = G.filter(g => !skip.has(g.key)), ids = yes.flatMap(g => g.members.map(p => p.id));
    refuse(G.filter(g => skip.has(g.key)), yes); yes.forEach(g => g.members.forEach(p => write("update", "products", p.id, { tipo: g.name }))); a.skip = null; closeAll(); paint();
    toast(yes.length ? `${many(yes.length, "grupo junto", "grupos juntos")}` : "Nada que juntar. Puedes cambiarlo en Ajustes", yes.length ? () => { ids.forEach(id => write("update", "products", id, { tipo: null })); } : null);
  },
  familyForm() {
    const a = cur().a, t = val("ff-name"), P = a.ids.filter(id => get("products", id)), was = a.id ? families().get(a.id).members.map(p => p.id) : [], min = n("ff-min") || null, target = n("ff-target") || null, old = a.id ? rule({ tipo: a.id }) : { min: null, target: null }; if (!t) return toast("Escribe un nombre para el grupo.");
    if (min && target && target < min) return toast("El objetivo no puede ser menor que el mínimo.");
    if (P.length < 2) return toast("Un grupo necesita dos productos o más.");
    was.filter(id => !P.includes(id)).forEach(id => write("update", "products", id, { tipo: null })); P.filter(id => get("products", id).tipo !== t).forEach(id => write("update", "products", id, { tipo: t }));
    /* se apunta también al renombrar o al cambiar de productos, para que el mínimo no varíe solo */
    if (min !== old.min || target !== old.target || a.id && (min || target) && (key(t) !== a.id || was.join() !== P.join())) setRule(key(t), { min, target });
    nav.stack.pop(); if (cur()?.n === "family") cur().a.id = key(t); show(); toast("Grupo guardado");
  },
  purchase() { write("update", "purchases", cur().a.id, { store: val("pu-store"), date: val("pu-date") || today(), total: money("pu-total") }); back(); toast("Cambios guardados"); },
  quickDish() { const t = val("qd-name"); if (!t) return toast("Escribe el nombre del plato."); const id = uid(); write("set", "dishes", id, { name: t, category: "", notes: "", ingredients: [] }); A.plan({ id }); },
  dishForm() { const a = cur().a, o = { name: val("df-name"), category: val("df-cat"), notes: val("df-notes"), ingredients: a.ing }; if (!o.name) return toast("Escribe el nombre del plato."); write(a.id ? "update" : "set", "dishes", a.id || uid(), o); back(); toast("Plato guardado"); },
  group() { const a = cur().a, o = { name: val("gr-name"), icon: a.icon }; if (!o.name) return toast("Escribe un nombre."); o.parent = val("gr-parent") || null; o.keep = val("gr-keep");
    if (a.c === "places") Object.assign(o, { kind: val("gr-kind"), capacity: n("gr-cap") || null, capUnit: val("gr-unit"), state: val("gr-state"), allowed: a.allowed.filter(c => get("categories", c)), notes: val("gr-notes") }); else o.expKind = val("gr-expkind");
    write(a.id ? "update" : "set", a.c, a.id || uid(), o); back(); toast("Guardado"); },
  config() {
    const o = { near: n("cf-near"), crit: Math.min(100, n("cf-crit")), every: Math.max(1, Math.round(n("cf-every"))), soon: Math.round(n("cf-soon")), remind: Math.max(1, Math.round(n("cf-remind"))), budget: n("cf-budget") || null, prio: Object.fromEntries(Object.keys(ALERTS).map(k => [k, val("cf-p-" + k)])) };
    write("merge", "settings", "reserva", o); back(); toast("Ajustes guardados");
  },
  reserves() {
    const W = [], put = (p, o) => p.family ? setRule(p.family.key, o) : write("update", "products", p.id, o);
    for (const p of heads()) {
      const m = document.getElementById("rs-m-" + p.id); if (!m) continue;
      const min = n("rs-m-" + p.id) || null, target = n("rs-t-" + p.id) || null;
      if (min && target && target < min) { m.closest("details").open = true; m.focus(); return toast(`El objetivo de ${title(p.id)} no puede ser menor que su mínimo.`); }
      if ((p.min || null) !== min || (p.target || null) !== target) W.push([p, { min, target }, { min: p.min || null, target: p.target || null }]);
    }
    W.forEach(([p, o]) => put(p, o)); back();
    toast(W.length ? many(W.length, "reserva guardada", "reservas guardadas") : "No había cambios", W.length ? () => { W.forEach(([p, , o]) => put(p, o)); } : null);
  },
  fill() {
    const back_ = [], set = (c, id, o) => { const old = get(c, id), prev = Object.fromEntries(Object.keys(o).map(k => [k, old[k] ?? null])); if (Object.keys(o).every(k => (old[k] || "") === (o[k] || ""))) return; back_.push(() => write("update", c, id, prev)); write("update", c, id, o); };
    for (const o of all("categories")) if (document.getElementById("fi-e-" + o.id)) set("categories", o.id, { expKind: val("fi-e-" + o.id), keep: val("fi-k-" + o.id) });
    for (const o of all("places")) if (document.getElementById("fi-p-" + o.id)) set("places", o.id, { keep: val("fi-p-" + o.id) });
    const skip = new Set(cur().a.skip); for (const x of suggestions()) if (!skip.has(x.id)) set("products", x.id, { content: x.content, measure: x.measure });
    closeAll(); toast(back_.length ? `${many(back_.length, "ficha completada", "fichas completadas")}` : "No había cambios", back_.length ? () => { back_.forEach(f => f()); } : null);
  }
};

/* ---------- escáner ---------- */
let mode = mem.get("mode", "meter");
const MODES = { meter: ["Meter", "Escanea lo que entra y pon cuántas y cuándo vence."], sacar: ["Gastar", "Cada lectura gasta una unidad, empezando por la que antes vence."], comprar: ["Comprar", "Cada lectura añade el producto a la lista de la compra."] };
function scanUI(msg) {
  $("#scanmode").innerHTML = Object.keys(MODES).map(k => `<button data-a="scanMode" data-id="${k}" aria-pressed="${k === mode}">${MODES[k][0]}</button>`).join("");
  $("#scanhint").textContent = MODES[mode][1];
  if (msg !== undefined) $("#scanmsg").textContent = msg;
}
function scanOpen() { if (!ready()) return; closeAll(); $("#scan").hidden = false; $("#scan").classList.remove("nocam"); cam.forget(); scanUI("Abriendo la cámara…"); cam.camStart(); }
function scanClose() { cam.camStop(); $("#scan").hidden = true; paint(); sesion.flush(); }
function onCode(code) {
  navigator.vibrate?.(60);
  const L = cam.find(code, all("products"));
  if (!L.length) { open("unknown", { code }); search(code); } else if (L.length > 1) open("which", { ids: L.map(p => p.id).join(",") }); else known(L[0].id);
}
/* se pregunta en directo: la hoja se repinta si sigue abierta */
async function search(code) {
  let off = ""; try { await OFF.lookup(code); } catch { off = "1"; }
  const e = cur(); if (e?.n === "unknown" && e.a.code === code) { e.a.off = off; show(); }
}
/** La foto va dentro de la hoja, así que se reduce hasta caber en una celda (50.000 caracteres). */
async function shrink(file) {
  for (const [side, q] of [[480, .75], [400, .7], [320, .65], [240, .6]]) { const c = await cam.canvasOf(file, side); for (const type of ["image/webp", "image/jpeg"]) { const u = c.toDataURL(type, q); if (u.startsWith("data:" + type) && u.length < 45000) return u; } }
  throw Error("foto");
}
async function fill(id) {
  let hit = false;
  for (const c of get("products", id)?.codes || []) {
    const x = await OFF.lookup(c), p = get("products", id); if (!x || !p) continue;
    const o = OFF.gaps(p, x, c); if (Object.keys(o).length) { write("update", "products", id, o); hit = true; }
  }
  return hit;
}
function created(id) { nav.stack.pop(); if ($("#scan").hidden || mode === "meter") open("prod", { id, tab: "meter" }); else known(id); }
function known(id) {
  if ($("#scan").hidden) { nav.stack = []; return open("prod", { id }); }
  scanUI(name(id));
  if (mode === "meter") return open("prod", { id, tab: "meter" });
  show();
  if (mode === "sacar") { const u = useOne(id); toast(u ? `Gastada 1 de ${name(id)}. Quedan ${num(stock(id))}${low(id) || "."}` : stock(id) ? LEFT : `No queda ${name(id)} en el almacén.`, u); }
  else { const s = inList(id), done = want(id, s && !s.cart ? s.units + 1 : 1); if (done) toast(`${name(id)}, en la lista (${num(inList(id).units)})`); }
}
cam.setup(onCode, scanUI);

/* ---------- eventos ---------- */
addEventListener("click", e => { const b = e.target.closest?.("[data-a]"); if (b && !b.disabled) A[b.dataset.a]?.({ ...b.dataset }); });
/* gesto: a la derecha y pasado el umbral. En vertical manda el desplazamiento de la página */
let sw = null, swiped = 0;
const swEnd = run => { const s = sw; sw = null; if (!s) return; s.el.classList.remove("desliza", "listo"); s.el.style.removeProperty("--dx"); if (s.on) swiped = Date.now(); if (run && s.on && s.dx >= s.need) A[s.el.dataset.swipe](s.el.dataset); };
addEventListener("pointerdown", e => { swEnd(false); const el = e.isPrimary && e.button === 0 && e.target.closest?.("[data-swipe]"); if (el) sw = { el, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, need: Math.min(120, el.clientWidth * .3) }; });
addEventListener("pointermove", e => {
  if (!sw || e.pointerId !== sw.id) return; const dx = e.clientX - sw.x, dy = Math.abs(e.clientY - sw.y);
  if (!sw.on) { if (dy > 12 || dx < -12) { sw = null; return; } if (dx < 12 || dx < dy * 1.5) return; sw.on = true; sw.el.classList.add("desliza"); try { sw.el.setPointerCapture(sw.id); } catch { /* sin captura también vale */ } }
  sw.dx = Math.max(0, dx); sw.el.style.setProperty("--dx", sw.dx + "px"); sw.el.classList.toggle("listo", sw.dx >= sw.need);
});
addEventListener("pointerup", e => { if (sw?.id === e.pointerId) swEnd(true); });
addEventListener("pointercancel", () => swEnd(false));
/* soltar el dedo no debe abrir la ficha */
addEventListener("click", e => { if (Date.now() - swiped < 350 && e.target.closest?.("[data-swipe]")) { e.stopPropagation(); e.preventDefault(); } }, true);
addEventListener("submit", e => { e.preventDefault(); if (e.target.id === "scan-manual") { const c = digits($("#scan-code").value); if (c) { $("#scan-code").value = ""; onCode(c); } return; } F[e.target.dataset.f]?.(); });
addEventListener("input", e => {
  const t = e.target;
  if (t.id === "q") { ui.q = t.value; paint(); }
  if (t.id === "pk-q") $("#pk-list").innerHTML = pickList(cur().a, t.value);
  if (t.id === "us-n") $("#pv").innerHTML = preview(cur().a.id, outUnits());
});
addEventListener("change", async e => {
  const t = e.target, f = t.files?.[0];
  if (t.id === "group") { ui.group = t.value; mem.set("group", ui.group); t.blur(); top(); }
  if (t.id === "filter") { ui.filter = t.value; mem.set("filter", ui.filter); t.blur(); top(); }
  if (t.id === "us-in") { const a = cur().a, was = a.was || 1, f = +t.value; $("#us-n").value = r2(n("us-n") * was / f); a.was = f; $("#pv").innerHTML = preview(cur().a.id, outUnits()); }
  if (t.id === "gr-kind" && !val("gr-keep")) $("#gr-keep").value = { nevera: "fresco", congelador: "congelado" }[t.value] || "";
  if (t.id === "mv-lot") $("#mv-n").value = get("lots", t.value)?.units || 1;
  if (t.id === "scan-photo" && f) { t.value = ""; cam.readPhoto(f); }
  if (t.id === "restore" && f) {
    t.value = ""; let b; try { b = JSON.parse(await f.text()); } catch { }
    const bad = checkBackup(b); bad ? toast(bad) : open("restore", { data: b });
  }
  if (t.id === "tabla" && f) {
    const { again, id, form } = t.dataset; t.value = "";
    if (again) { cur().a.read = null; cur().f = null; } else { cur().f = fields(); nav.stack.push({ n: "table", a: { id, form: !!form } }); }
    const e = cur(); show();
    try { e.a.read = await readTable(f); if (cur() === e) show(); }
    catch (x) { console.warn(x); if (cur() === e) { back(); toast(navigator.onLine ? "No se ha podido leer esa foto." : "Para leer la primera foto hace falta conexión."); } }
  }
  if (t.id === "photo" && f) {
    const id = t.dataset.id; t.value = "";
    try { const u = await shrink(f); write("update", "products", id, { photo: addPhoto(u), off: null }); toast("Foto guardada"); }
    catch { toast("No se ha podido usar esa foto."); }
  }
});
$("#sheet").addEventListener("cancel", e => { e.preventDefault(); back(); });
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet" && live()) closeAll(); });
addEventListener("hashchange", () => { const t = location.hash.slice(1); if (V[t] && t !== ui.tab) go(t); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (!$("#scan").hidden) cam.camStop(); } else { paint(); if (!$("#scan").hidden && !$("#scan").classList.contains("nocam")) cam.camStart(); } });

/* ---------- arranque ---------- */
/* una foto que no carga deja paso al dibujo */
addEventListener("error", e => { if (e.target.tagName === "IMG" && failed(e.target.src)) { paint(); if (cur() && !live()) e.target.remove(); } }, true);
if (V[location.hash.slice(1)]) ui.tab = location.hash.slice(1);
/* lo que se escribe en la pestaña Existencias, para leer la hoja a simple vista */
const listing = () => [...all("products")].sort(byName).map(p => { const L = lots(p.id), next = L.map(l => l.exp).filter(Boolean).sort()[0]; return [shown(p.name), p.brand, catName(p.category), stock(p.id), rule(p).min || "", next || "", [...new Set((L.length ? L : [p]).map(l => placeName(l.place)))].join(", ")]; });
sesion.start({ paint, toast, listing });
