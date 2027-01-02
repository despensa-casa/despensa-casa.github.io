/* Hojas: fichas y formularios que se abren sobre una sección, y la pila que las gestiona. */
import { envase, ENVASE, autoEnvase } from "./envases.js";
import { get, all, photoUrl, current } from "./datos.js";
import { inviteLink } from "./sesion.js";
import { sheetUrl } from "./hoja.js";
import { $, h, num, eur, many, unid, plain, shown, byName, today, plus, plusM, local, date, cap, r2 } from "./util.js";
import { lots, stock, available, aside, newer, tone, dueText, expired, movements, usedLately, inside } from "./inventario.js";
import { state, level, goal, spare, surplus, lasts, alerts, ALERTS, PRIO, prioOf, LEVELS, heads } from "./reservas.js";
import { cfg, KIND, KEEP, PREP, PLACE, STATE, NUT, MEASURES, contentOf, amount, pathName, placeName, catName, productKind, keepOf, kindOf, inherit, misfit, guessContent, guessKeep } from "./catalogo.js";
import { inList, itemName, anyOf, missing, totalOf, itemsOf, stores, prices } from "./compras.js";
import { ic, iconOf, CHOICES } from "./iconos.js";
import { hint, fields as offFields, CREDIT } from "./openfood.js";
import { ui, icon, round, row, seg, statusLine, matches, moveRow } from "./vistas.js";
import { families, familyOf, siblings, proposals, refused, fits, kinds, rule, ruled, team, similar } from "./familias.js";

export const nav = { stack: [] };
export const cur = () => nav.stack.at(-1);
export const val = id => document.getElementById(id)?.value.trim() ?? "";
export const n = id => Math.max(0, r2(parseFloat(val(id).replace(",", ".")) || 0));
export const money = id => { const v = val(id); return v === "" ? null : n(id); };

const head = (t, extra = "") => `<div class="sh"><h2>${h(t)}</h2>${extra}<button type="button" class="icon" data-a="back" aria-label="Cerrar">${ic("x")}</button></div>`;
const stepper = (id, v, label, big) => `${big ? "" : `<label class="f" for="${id}">${label}</label>`}<div class="step${big ? " big" : ""}"><button type="button" data-a="step" data-for="${id}" data-d="-1" aria-label="Menos">${ic("menos")}</button><input id="${id}" ${big ? `aria-label="${label}"` : ""} type="number" inputmode="decimal" step="any" min="0" value="${h(v)}"><button type="button" data-a="step" data-for="${id}" data-d="1" aria-label="Más">${ic("mas")}</button></div>`;
const expiry = (id, v) => `<label class="f">Vence el<input id="${id}" type="date" value="${h(v || "")}"></label><div class="quick">${[["Sin fecha", ""], ["1 semana", plus(today(), 7)], ["1 mes", plusM(today(), 1)], ["6 meses", plusM(today(), 6)], ["1 año", plusM(today(), 12)], ["2 años", plusM(today(), 24)]].map(([t, d]) => `<button type="button" data-a="setDate" data-for="${id}" data-d="${d}">${t}</button>`).join("")}</div>`;
const pick = (list, sel, none) => (none ? `<option value="">${none}</option>` : "") + Object.entries(list).map(([k, t]) => `<option value="${k}" ${k === (sel || "") ? "selected" : ""}>${h(t)}</option>`).join("");
const field = (id, label, v, more = "") => `<label class="f">${label}<input id="${id}" autocomplete="off" value="${h(v ?? "")}" ${more}></label>`;
const number = (id, label, v) => field(id, label, v, 'type="number" inputmode="decimal" step="any" min="0"');
const select = (id, label, list, v, none) => `<label class="f">${label}<select id="${id}">${pick(list, v, none)}</select></label>`;
const pathOpts = (c, sel, none, skip = new Set()) => `<option value="">${none}</option>` + all(c).filter(o => !skip.has(o.id)).map(o => [pathName(c, o.id), o.id]).sort((a, b) => a[0].localeCompare(b[0], "es")).map(([t, id]) => `<option value="${h(id)}" ${id === sel ? "selected" : ""}>${h(t)}</option>`).join("");
const placeOpts = sel => pathOpts("places", sel, "Sin sitio");
const storeList = () => `<datalist id="stores">${stores().map(s => `<option value="${h(s)}">`).join("")}</datalist>`;
const lotName = l => `${l.reserved ? "Apartado. " : ""}${l.opened ? "Abierto. " : ""}${l.exp ? date(l.exp) : "Sin fecha"}, ${placeName(l.place)} (${num(l.units)})`;

/* dibujo de lo que queda: lo que cubre el mínimo, lo libre y lo que sale */
export function preview(pid, out) {
  const s = level({ ...get("products", pid), id: pid }), all_ = stock(pid), min = rule(get("products", pid)).min || 0, kin = familyOf(get("products", pid)) ? " entre todas las marcas" : "", rest = Math.max(0, r2(s - out)), o = Math.min(out, s);
  if (!s) return out > all_ ? `<p class="msg r">${ic("aviso")}Solo hay ${num(all_)}.</p>` : "";
  const keep = Math.min(min, rest), free = r2(rest - keep), whole = [s, min, o].every(Number.isInteger) && s <= 40;
  const draw = whole ? `<div class="cans">${[["k", keep], ["free", free], ["out", o]].map(([c, k]) => `<i class="${c}"></i>`.repeat(k)).join("")}</div>` : `<div class="cinta">${[["k", keep], ["free", free], ["out", o]].map(([c, k]) => k ? `<i class="${c}" style="flex:${k}"></i>` : "").join("")}</div>`;
  const leg = [min && ["k", `${num(keep)} del mínimo`], free && ["free", many(free, "libre", "libres")], o && ["out", many(o, "sale", "salen")]].filter(Boolean);
  const gap = r2(min - rest);
  return draw + `<div class="leg">${leg.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join("")}</div>` + (out > all_ ? `<p class="msg r">${ic("aviso")}Solo hay ${num(all_)}.</p>` : !min ? "" : gap > 0 ? `<p class="msg o">${ic("compra")}${rest === 1 ? "Quedará 1" : `Quedarán ${num(rest)}`}${kin}, ${gap === 1 ? "falta 1" : `faltan ${num(gap)}`} para el mínimo.</p>` : `<p class="msg g">${ic("ok")}${rest === 1 ? "Quedará 1" : `Quedarán ${num(rest)}`}${kin}. El mínimo no se toca.</p>`);
}

/* lo escrito en "Gastar", pasado a envases */
export const outUnits = () => { const f = parseFloat($("#us-in")?.value) || 1; return f === 1 ? n("us-n") : Math.round(n("us-n") * f * 1e6) / 1e6; };
/* envases, o la medida que lleva dentro: el valor es la parte de envase que es cada una */
const inOpts = p => { const c = contentOf(p); return !c ? "" : `<select id="us-in" aria-label="Contado en"><option value="1">Envases</option>${Object.values(MEASURES).filter(m => m[1] === c.base).map(m => `<option value="${m[2] / c.n}" data-step="${m[2] === 1 && c.base !== "ud" ? 50 : 1}">${m[0]}</option>`).join("")}</select>`; };
const DO = { gastar: "Gastar", meter: "Meter", mover: "Mover" };
const forms = {
  gastar(id, L, p) {
    if (!L.length) return `<p class="note">No queda ninguna unidad.</p>`;
    return `<form data-f="use">${stepper("us-n", 1, "Unidades que gastas", true)}<div class="quick">${L[0].opened ? `<button type="button" data-a="part" data-n="${L[0].units}">Lo abierto</button>` : ""}<button type="button" data-a="part" data-n="0.5" aria-label="Medio envase">½</button><button type="button" data-a="part" data-n="0.25" aria-label="Un cuarto de envase">¼</button>${L.some(l => !l.opened) ? `<button type="button" data-a="openPack" data-id="${h(id)}">Abrir uno</button>` : ""}${inOpts(p)}</div><div id="pv">${preview(id, 1)}</div>
<div class="par"><label class="f">Sale de<select id="us-lot"><option value="">Lo que toca</option>${L.map(l => `<option value="${h(l.id)}">${h(lotName(l))}</option>`).join("")}</select></label><label class="f">Motivo<select id="us-why"><option value="">Consumido</option><option>Fecha pasada</option><option>Estropeado</option><option>Tirado</option><option>Regalado</option></select></label></div><button class="btn top">Gastar</button></form>`;
  },
  meter(id, L, p) {
    return `<form data-f="add">${stepper("ad-n", 1, "Unidades que metes", true)}${expiry("ad-exp", "")}${select("ad-kind", "Qué fecha es", KIND, productKind(p), "No lo sé")}<label class="f">Dónde<select id="ad-place">${placeOpts(p.place)}</select></label>
<details id="ad-more"><summary>Precio, tienda y número de lote</summary><div class="par"><label class="f">Importe pagado, €<input id="ad-price" type="number" inputmode="decimal" step="any" min="0"></label><label class="f">Tienda<input id="ad-store" list="stores" maxlength="60" autocomplete="off"></label></div>${storeList()}${field("ad-batch", "Número de lote", "", 'maxlength="40"')}</details><button class="btn top">Meter</button></form>`;
  },
  mover(id, L) {
    if (!L.length) return `<p class="note">No queda ninguna unidad que mover.</p>`;
    return `<form data-f="move">${stepper("mv-n", L[0].units, "Unidades que mueves", true)}<label class="f">De<select id="mv-lot">${L.map(l => `<option value="${h(l.id)}">${h(lotName(l))}</option>`).join("")}</select></label><label class="f">A<select id="mv-to">${L.some(l => !l.reserved) ? `<option value="@apartar">Apartar para emergencias, sin moverlas</option>` : ""}${L.some(l => l.reserved) ? `<option value="@libre">Devolver al uso diario, sin moverlas</option>` : ""}${placeOpts("").replace('<option value="">', '<option value="" selected>')}</select></label><button class="btn top">Mover</button></form>`;
  }
};

export const S = {
  prod(a) {
    const p = get("products", a.id) && { ...get("products", a.id), id: a.id }; if (!p) return null;
    const L = lots(a.id), s = stock(a.id), item = inList(a.id), H = movements().filter(m => m.product === a.id), pr = prices(a.id), tab = a.tab ||= L.length ? "gastar" : "meter", c = contentOf(p), used = usedLately(a.id), away = r2(s - available(a.id)), bad = [...new Set(L.map(l => misfit(p, l.place)).filter(Boolean))];
    return head(shown(p.name), `<button type="button" class="icon" data-a="open" data-n="prodForm" data-id="${h(a.id)}" aria-label="Editar">${ic("lapiz")}</button>`)
      + `<div class="hay">${photoUrl(p) ? `<img class="cara" src="${h(photoUrl(p))}" alt="">` : envase(p, "env", { key: "s" })}<p><b>${s ? unid(s) : "Agotado"}${s && c ? `, ${amount(s * c.n, c.base)}` : ""}</b>${away ? `<small>${unid(away)} para emergencias</small>` : ""}${statusLine({ ...p, id: a.id }, [p.brand, catName(p.category)].filter(Boolean).join(", "))}</p><button class="btn plain" data-a="cart" data-id="${h(a.id)}" aria-pressed="${!!item}">${ic(item ? "ok" : "compra")}${item ? "En la lista" : "Comprar"}</button></div>
${bad.map(t => `<p class="msg o">${ic("aviso")}${h(t[0].toUpperCase() + t.slice(1))}.</p>`).join("")}${familyOf(p) ? `<button class="fila suya" data-a="open" data-n="family" data-id="${h(familyOf(p).key)}"><span class="t">${h(familyOf(p).name)}<small>${kinds(familyOf(p))}, ${num(r2(familyOf(p).members.reduce((s, x) => s + stock(x.id), 0)))} en total</small></span>${ic("der")}</button>` : ""}${seg("prodTab", DO, tab)}${forms[tab](a.id, L, p)}
<h2>Lotes <small>${L.length}</small></h2>${L.map(l => `<button class="fila" data-a="open" data-n="lot" data-lot="${h(l.id)}"><span class="t">${l.exp ? h(date(l.exp)) : "Sin fecha"}<small class="${tone(l)}">${l.reserved ? "Apartado. " : ""}${dueText(l) ? h(dueText(l)) + ", " : ""}${h(placeName(l.place))}${l.batch ? ", lote " + h(l.batch) : ""}</small></span><b>${num(l.units)}</b>${ic("der")}</button>`).join("") || `<p class="note">No queda ningún lote.</p>`}
${pr.length ? `<h2>Precio por unidad</h2>${pr.slice(0, 4).map(x => `<div class="fila"><span class="t">${h(x.store || "Sin tienda")}<small>${h(date(x.date))}${c ? `, ${eur(x.unit / c.n * (c.base === "ud" ? 1 : 1000))} por ${{ g: "kilo", ml: "litro", ud: "pieza" }[c.base]}` : ""}</small></span><b>${eur(x.unit)}</b></div>`).join("")}` : ""}
<h2>Historial ${H.length > 3 ? `<button data-a="open" data-n="history" data-id="${h(a.id)}">Ver todo</button>` : ""}</h2>${H.slice(0, 3).map(m => moveRow(m, undoBtn(m))).join("") || `<p class="note">Todavía no hay movimientos.</p>`}
<h2>Ficha <button data-a="open" data-n="prodForm" data-id="${h(a.id)}">Editar</button></h2>${ficha(p, s, used)}
${photoUrl(p) ? `<img class="foto" src="${h(photoUrl(p, true))}" alt="">${p.off ? `<p class="note credito">Foto de Open Food Facts (CC BY-SA)</p>` : ""}` : ""}<div class="two">${p.codes?.length && (!p.photo || !fed(p)) ? `<button class="btn line" data-a="fillOff" data-id="${h(a.id)}">${!p.photo ? "Buscar foto y datos" : "Buscar nutrición"}</button>` : ""}${fed(p) ? "" : `<label class="btn line ancho">Leer la tabla con una foto<input type="file" id="tabla" accept="image/*" capture="environment" data-id="${h(a.id)}"></label>`}<label class="btn line">${p.photo ? "Cambiar foto" : "Poner foto"}<input type="file" id="photo" accept="image/*" data-id="${h(a.id)}"></label><button class="btn bad" data-a="open" data-n="delProd" data-id="${h(a.id)}">Borrar producto</button></div>`;
  },
  prodForm(a) {
    const found = !a.id && a.code && hint(a.code), p = a.id ? get("products", a.id) : { name: a.name || "", ...(found ? offFields(found) : {}), codes: a.code ? [a.code] : [], tipo: fits(found ? offFields(found) : { name: a.name || "" }), place: ui.view === "sitios" && ui.where !== "-" ? ui.where : "" }; if (!p) return null;
    return head(a.id ? "Editar producto" : "Producto nuevo") + `<form data-f="prodForm" novalidate><p class="note">Solo el nombre es obligatorio. Se rellena una vez y sirve para todas las compras.</p>
<label class="f">Nombre<input id="pf-name" required maxlength="120" autocomplete="off" value="${h(p.name)}"></label>
${field("pf-brand", "Marca", p.brand, 'maxlength="60" list="brands"')}<datalist id="brands">${[...new Set(all("products").map(x => x.brand).filter(Boolean))].map(b => `<option value="${h(b)}">`).join("")}</datalist>
${field("pf-tipo", "Se ve junto a <small>lo mismo de otras marcas</small>", p.tipo, 'maxlength="60" list="tipos" placeholder="Por ejemplo, Harina 405"')}<datalist id="tipos">${[...families().values()].map(f => `<option value="${h(f.name)}">`).join("")}</datalist>
<label class="f">Categoría<select id="pf-cat">${pathOpts("categories", p.category, "Sin categoría")}</select></label>
${select("pf-envase", "Envase <small>cómo se dibuja</small>", ENVASE, p.envase, `Automático: ${ENVASE[autoEnvase(p)].toLowerCase()}`)}
<label class="f">Sitio habitual<select id="pf-place">${placeOpts(p.place)}</select></label>
<div class="par">${number("pf-content", "Contenido de un envase", p.content || "")}${select("pf-measure", "Medida", Object.fromEntries(Object.entries(MEASURES).map(([k, m]) => [k, m[0]])), p.measure || "g")}</div>
${ruled(p.tipo) ? `<p class="note">El mínimo y el objetivo son de todo el grupo «${h(familyOf({ tipo: p.tipo })?.name || p.tipo)}», da igual la marca.</p>` : ""}${stepper("pf-min", rule(p).min || 0, `Mínimo ${ruled(p.tipo) ? "del grupo" : "en casa"} <small>(0 = no avisar)</small>`)}
<div class="par">${number("pf-target", "Objetivo <small>hasta dónde reponer</small>", rule(p).target)}${number("pf-pack", "Se compra de <small>en paquetes de</small>", p.pack)}</div>
<label class="f">Códigos de barras <small>separados por comas</small><input id="pf-codes" inputmode="text" autocomplete="off" value="${h((p.codes || []).join(", "))}"></label>
<details id="pf-d1"><summary>Conservación y fechas</summary>${select("pf-kind", "Qué fecha lleva", KIND, p.expKind, inherited("expKind", KIND, p))}${select("pf-keep", "Dónde se conserva", KEEP, p.keep, inherited("keep", KEEP, p))}${number("pf-open", "Días que aguanta abierto", p.openDays)}</details>
<details id="pf-d2"><summary>Preparación</summary>${select("pf-prep", "Cómo se prepara", PREP, p.prep, "Sin indicar")}<div class="par">${number("pf-time", "Minutos", p.prepMin)}${number("pf-water", "Agua por envase, ml", p.water)}</div></details>
<details id="pf-d3"><summary>Nutrición por cada 100 g o ml</summary><label class="btn line">Leer la tabla con una foto<input type="file" id="tabla" accept="image/*" capture="environment" data-form="1"></label><div class="par">${Object.entries(NUT).map(([k, t]) => number("pf-" + k, t, p.nut?.[k])).join("")}</div></details>
<label class="f">Descripción o notas<textarea id="pf-notes" maxlength="1000">${h(p.notes)}</textarea></label>
<button class="btn top">${a.id ? "Guardar cambios" : "Crear y meter unidades"}</button></form>`;
  },
  lot(a) {
    const l = get("lots", a.lot), p = l && get("products", l.product); if (!p) return null;
    return head("Corregir lote") + `<p><b>${h(shown(p.name))}</b>${l.added ? `. Entró el ${h(date(l.added))}.` : ""}</p><form data-f="lot">${stepper("lo-units", l.units, "Unidades que hay de verdad")}${expiry("lo-exp", l.exp)}${select("lo-kind", "Qué fecha es", KIND, kindOf(l), "No lo sé")}
<label class="f">Dónde<select id="lo-place">${placeOpts(l.place)}</select></label><div class="par">${field("lo-opened", "Abierto el <small>vacío = cerrado</small>", l.opened, `type="date" max="${today()}"`)}${field("lo-batch", "Número de lote", l.batch, 'maxlength="40"')}</div><button class="btn top">Guardar corrección</button></form><div class="two"><button class="btn line" data-a="openMove" data-id="${h(l.product)}" data-lot="${h(a.lot)}">Mover</button><button class="btn line" data-a="aside" data-lot="${h(a.lot)}">${l.reserved ? "Volver a uso diario" : "Apartar"}</button>${l.reserved && newer({ ...l, id: a.lot }) ? `<button class="btn line ancho" data-a="rotate" data-lot="${h(a.lot)}">Rotar: apartar el de ${h(date(newer({ ...l, id: a.lot }).exp))}</button>` : ""}<button class="btn bad ancho" data-a="dropLot" data-lot="${h(a.lot)}">Tirar lote</button></div>${aside({ ...l }) ? `<p class="note">Está para emergencias: no se gasta al tocar el −.</p>` : ""}`;
  },
  delProd(a) { const p = get("products", a.id); return p && head("¿Borrar producto?") + `<p>Se borra <b>${h(shown(p.name))}</b> con sus lotes, y sale de la lista de la compra y de los platos. No se puede deshacer.</p><div class="two"><button class="btn line" data-a="back">Conservar</button><button class="btn peligro" data-a="delProd" data-id="${h(a.id)}">Borrar producto</button></div>`; },
  clearExpired(a) { const L = expired(a.by); return L.length ? head(a.by === "cad" ? "¿Tirar todo lo caducado?" : "¿Tirar todo lo de fecha pasada?") + `<p>Se quitan ${many(L.length, "lote", "lotes")} con la fecha pasada. Los productos se quedan, con las unidades que siguen en fecha.</p>${a.by === "cad" ? "" : `<p class="note">Algunas fechas pueden ser de consumo preferente: el producto puede seguir bien después. Si no lo has mirado, revísalos uno a uno.</p>`}<div class="two"><button class="btn line" data-a="back">Conservar</button><button class="btn peligro" data-a="clearExpired" data-by="${h(a.by ?? "")}">Tirar ${many(L.length, "lote", "lotes")}</button></div>` : null; },
  pick(a) { return head({ shop: "Añadir a la lista", code: "¿Qué producto es?", ing: "Añadir ingrediente", fam: "Añadir al grupo" }[a.why]) + `<input id="pk-q" type="search" autocomplete="off" placeholder="Buscar producto" aria-label="Buscar producto"><div id="pk-list">${pickList(a, "")}</div>`; },
  /* la app busca primero entre lo que ya hay; quien escanea solo confirma */
  unknown(a) {
    const x = hint(a.code), code = `data-code="${h(a.code)}"`, mine = `<button class="btn line top" data-a="swap" data-n="pick" data-why="code" ${code}>Buscarlo en mis productos</button>`;
    if (!x) return head("Código nuevo") + (x === undefined && !a.off ? `<p role="status">Buscando el ${h(a.code)} en Open Food Facts…</p>` : `<p>El ${h(a.code)} no está en ningún producto tuyo${a.off ? ", y ahora no se puede consultar Open Food Facts" : " ni en Open Food Facts, así que no puedo decirte qué es"}.</p>`) + `<button class="btn top" data-a="swap" data-n="prodForm" ${code}>Crear producto</button>${mine}`;
    const size = p => p.content ? `${num(p.content)} ${MEASURES[p.measure][0]}` : "", { same, kin } = similar(x);
    const line = (p, tap) => { const n = stock(p.id), t = `${icon(p)}<span class="t">${h(shown(p.name))}<small>${h([p.brand, size(p), tap && p.codes?.length ? "tiene otro código" : ""].filter(Boolean).join(", "))}</small><small>${n ? `En casa: ${num(n)}` : "Ahora no queda"}</small></span>`; return tap ? `<button class="fila" data-a="isThis" data-id="${h(p.id)}" ${code}>${t}<b class="es">Es este</b></button>` : `<div class="fila">${t}</div>`; };
    const list = (t, L, tap) => L.length ? `<h2>${t}</h2><div class="parecidos">${L.map(p => line(p, tap)).join("")}</div>` : "";
    return head(same.length ? "Puede que ya lo tengas" : kin.length ? "Tienes algo parecido" : "Parece nuevo") + `<div class="hallado">${x.img ? `<img src="${h(x.img)}" alt="">` : envase({ ...offFields(x), id: "" }, "env", { full: true })}<p><b>${h(x.name)}</b><small>${h([x.brand, size(x)].filter(Boolean).join(", "))}</small>${x.nut.kcal != null ? `<small>${num(x.nut.kcal)} kcal por 100 ${x.measure === "ml" || x.measure === "l" ? "ml" : "g"}</small>` : ""}</p></div>`
      + (same.length || kin.length ? list("¿Es alguno de estos?", same, true) + list("De otra marca, tamaño o variedad", same.length ? kin.slice(0, 2) : kin, false) : `<p>No veo nada parecido entre tus productos.</p>`)
      + `<button class="btn top${same.length ? " line" : ""}" data-a="takeOff" ${code}>${same.length ? "No, es otro: añadirlo" : "Añadirlo como nuevo"}</button><button class="btn line top" data-a="swap" data-n="prodForm" ${code}>Cambiar algo y añadirlo</button>${mine}<p class="note credito">${CREDIT}. Compruébalo con el envase.</p>`; },
  which(a) { return head("¿Cuál de ellos?") + `<p class="note">Este código está en varios productos.</p>` + a.ids.split(",").map(id => get("products", id) && `<button class="fila" data-a="which" data-id="${h(id)}"><span class="t">${h(shown(get("products", id).name))}<small>Quedan ${num(stock(id))}</small></span>${ic("der")}</button>`).filter(Boolean).join(""); },
  /* el mínimo es del grupo, pero lo que entra es de una marca */
  brand(a) {
    const s = get("shopping", a.id), f = s && anyOf(s); if (!f) return null;
    return head("¿Qué marca has traído?") + `<p>${h(f.name)}, ${unid(s.units)}.</p>${brands(s).map(p => `<button class="fila" data-a="arrive" data-id="${h(a.id)}" data-as="${h(p.id)}">${icon(p)}<span class="t">${h(brandName(p))}<small>Quedan ${num(stock(p.id))}</small></span>${ic("der")}</button>`).join("")}<p class="note">¿Es una marca nueva, o has traído de varias? Cierra esto y escanea cada una con «Meter».</p>`;
  },
  store() {
    const C = all("shopping").filter(s => s.cart), P = C.filter(s => get("products", s.product)), X = C.filter(s => !P.includes(s)); if (!C.length) return null;
    return head("Guardar lo comprado") + `<p>Revisa cuántas has traído. Fecha, precio y tienda son opcionales.</p><form data-f="store"><div class="par"><label class="f">Tienda<input id="st-store" list="stores" maxlength="60" autocomplete="off"></label><label class="f">Total del ticket, €<input id="st-total" type="number" inputmode="decimal" step="any" min="0"></label></div>${storeList()}
${P.map(s => `<fieldset class="lote"><legend>${h(itemName(s))}</legend>${anyOf(s) ? `<label class="todo">Marca que has traído<select id="st-b-${h(s.id)}">${brands(s).map(p => `<option value="${h(p.id)}">${h(brandName(p))}</option>`).join("")}</select></label>` : ""}<label>Unidades<input id="st-u-${h(s.id)}" type="number" step="any" min="0" inputmode="decimal" value="${h(s.units)}"></label><label>Importe, €<input id="st-p-${h(s.id)}" type="number" step="any" min="0" inputmode="decimal"></label><label>Vence el<input id="st-d-${h(s.id)}" type="date"></label><label>Sitio<select id="st-l-${h(s.id)}">${placeOpts(get("products", s.product).place)}</select></label></fieldset>`).join("")}
${X.map(s => `<fieldset class="lote"><legend>${h(itemName(s))}</legend><label>Unidades<input id="st-u-${h(s.id)}" type="number" step="any" min="0" inputmode="decimal" value="${h(s.units)}"></label><label>Importe, €<input id="st-p-${h(s.id)}" type="number" step="any" min="0" inputmode="decimal"></label></fieldset>`).join("")}${X.length ? `<p class="note">${h(X.map(itemName).join(", "))}: ${X.length === 1 ? "queda" : "quedan"} en la compra, pero no ${X.length === 1 ? "entra" : "entran"} en el almacén porque no ${X.length === 1 ? "es un producto creado" : "son productos creados"}.</p>` : ""}<button class="btn top">Guardar en el almacén</button></form>`;
  },
  purchase(a) {
    const p = get("purchases", a.id); if (!p) return null; const I = itemsOf(p);
    return head(p.store || "Compra") + `<p>${h(cap(local(p.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })))}</p><div class="big"><div class="n chico">${totalOf(p) ? eur(totalOf(p)) : "Sin importe"}</div></div>
${I.map(i => `<${get("products", i.product) ? `button data-a="open" data-n="prod" data-id="${h(i.product)}"` : "div"} class="fila"><span class="t">${h(shown(get("products", i.product)?.name || i.name))}<small>${unid(i.units)}${i.price && i.units !== 1 ? `, a ${eur(i.price / i.units)}` : ""}</small></span><b>${i.price ? eur(i.price) : ""}</b></${get("products", i.product) ? "button" : "div"}>`).join("")}
<form data-f="purchase"><div class="par"><label class="f">Tienda<input id="pu-store" list="stores" maxlength="60" autocomplete="off" value="${h(p.store)}"></label><label class="f">Fecha<input id="pu-date" type="date" required value="${h(p.date)}"></label></div>${storeList()}<label class="f">Total del ticket, € <small>vacío = suma de los importes</small><input id="pu-total" type="number" inputmode="decimal" step="any" min="0" value="${h(p.total ?? "")}"></label><button class="btn line top">Guardar cambios</button></form>
<div class="two">${I.some(i => get("products", i.product)) ? `<button class="btn line" data-a="again" data-id="${h(a.id)}">Repetir compra</button>` : ""}<button class="btn bad" data-a="delPurchase" data-id="${h(a.id)}">Borrar compra</button></div><p class="note">Borrarla quita el gasto, no lo que hay en el almacén.</p>`;
  },
  history(a) {
    const H = movements().filter(m => !a.id || m.product === a.id).slice(0, a.show ||= 150); let last = "";
    return head(a.id ? `Historial de ${shown(get("products", a.id)?.name)}` : "Historial") + (H.map(m => { const d = new Date(m.at), t = cap(d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })), x = t === last ? "" : `<h2>${h(t)}</h2>`; last = t; return x + moveRow(m, undoBtn(m)); }).join("") || `<p class="note">Todavía no hay movimientos.</p>`)
      + `<button class="btn line top" data-a="older">Ver más antiguos</button>`;
  },
  pickDish(a) {
    const by = {}; [...all("dishes")].sort(byName).forEach(d => (by[d.category || "Otros"] ||= []).push(d));
    return head(`${a.slot}, ${local(a.date, { weekday: "long", day: "numeric" })}`) + `<form data-f="quickDish"><label class="f">Plato nuevo<input id="qd-name" maxlength="120" autocomplete="off"></label><button class="btn line top">Crear y añadir</button></form>`
      + Object.keys(by).sort((x, y) => x.localeCompare(y, "es")).map(c => `<h2>${h(c)}</h2>${by[c].map(d => `<button class="fila" data-a="plan" data-id="${h(d.id)}"><span class="t">${h(d.name)}</span>${ic("mas")}</button>`).join("")}`).join("");
  },
  meal(a) {
    const m = get("meals", a.id), d = m && get("dishes", m.dish); if (!m) return null;
    const I = (d?.ingredients || []).filter(i => get("products", i.product)), miss = missing([m]).filter(x => !inList(x.pid));
    return head(d?.name || "Plato borrado") + `<p>${h(m.slot)}, ${h(local(m.date, { weekday: "long", day: "numeric", month: "long" }))}</p>${d?.notes ? `<p class="note">${h(d.notes)}</p>` : ""}
${I.map(i => { const s = stock(i.product); return `<button class="fila" data-a="open" data-n="prod" data-id="${h(i.product)}"><span class="t">${h(shown(get("products", i.product).name))}<small class="${s < i.units ? "o" : ""}">${s < i.units ? `Hacen falta ${num(i.units)}, hay ${num(s)}` : `${num(i.units)} de ${num(s)} en casa`}</small></span>${ic("der")}</button>`; }).join("") || (d ? `<p class="note">Este plato no tiene ingredientes. Añádelos y la app te dirá qué falta y lo descontará al cocinar.</p>` : "")}
${miss.length && !m.cooked ? `<button class="btn line top" data-a="buyMeal" data-id="${h(a.id)}">Comprar lo que falta (${miss.length})</button>` : ""}
<button class="btn top" data-a="cook" data-id="${h(a.id)}">${m.cooked ? "Marcar como no cocinado" : I.length ? "Cocinado: descontar del almacén" : "Marcar como cocinado"}</button>
<div class="two">${d ? `<button class="btn line" data-a="open" data-n="dishForm" data-id="${h(m.dish)}">Editar plato</button>` : ""}<button class="btn bad" data-a="unplan" data-id="${h(a.id)}">Quitar del día</button></div>`;
  },
  dishes() { return head("Platos") + `<button class="btn" data-a="open" data-n="dishForm">Plato nuevo</button>` + [...all("dishes")].sort(byName).map(d => `<button class="fila" data-a="open" data-n="dishForm" data-id="${h(d.id)}"><span class="t">${h(d.name)}<small>${h(d.category || "Sin tipo")}, ${many((d.ingredients || []).length, "ingrediente", "ingredientes")}</small></span>${ic("der")}</button>`).join(""); },
  dishForm(a) {
    const d = a.id ? get("dishes", a.id) : {}; if (!d) return null;
    a.ing ||= (d.ingredients || []).map(i => ({ ...i }));
    return head(a.id ? "Editar plato" : "Plato nuevo") + `<form data-f="dishForm"><label class="f">Nombre<input id="df-name" required maxlength="120" autocomplete="off" value="${h(d.name)}"></label>
<label class="f">Tipo<input id="df-cat" maxlength="60" list="df-cats" autocomplete="off" placeholder="Arroz, Carne, Pasta…" value="${h(d.category)}"></label><datalist id="df-cats">${[...new Set(all("dishes").map(x => x.category).filter(Boolean))].map(c => `<option value="${h(c)}">`).join("")}</datalist>
<h2>Ingredientes</h2>${a.ing.map((i, k) => `<div class="fila"><span class="t">${h(shown(get("products", i.product)?.name || "Producto borrado"))}</span><div class="qty">${round("ing", k + "-", i.units > 1 ? "menos" : "x", "Menos")}<b>${num(i.units)}</b>${round("ing", k + "+", "mas", "Más")}</div></div>`).join("")}
<button type="button" class="btn line top" data-a="open" data-n="pick" data-why="ing">Añadir ingrediente</button>
<label class="f">Notas o receta<textarea id="df-notes" maxlength="4000">${h(d.notes)}</textarea></label><button class="btn top">Guardar plato</button></form>${a.id ? `<button class="btn bad" data-a="delDish" data-id="${h(a.id)}">Borrar plato</button>` : ""}`;
  },
  settings() {
    const link = (i, t, sub, attrs) => `<button class="fila" ${attrs}><span class="ico">${ic(i)}</span><span class="t">${t}<small>${sub}</small></span>${ic("der")}</button>`;
    return head("Ajustes") + `<h2>Aspecto en este móvil</h2>` + seg("theme", { light: "Claro", dark: "Oscuro", auto: "Como el móvil" }, window.tema.get()) + link("gente", "Invitar a la familia", "Dar acceso a otra cuenta de Google", 'data-a="open" data-n="invite"') + link("estante", "Sitios", many(all("places").length, "sitio", "sitios"), 'data-a="open" data-n="groups" data-c="places"') + link("despensa", "Juntar marcas", `${many(families().size, "grupo", "grupos")} de lo mismo en marcas distintas`, 'data-a="open" data-n="families"') + link("caja", "Categorías", many(all("categories").length, "categoría", "categorías"), 'data-a="open" data-n="groups" data-c="categories"') + link("reserva", "Reservas", "Mínimos y objetivos, de golpe", 'data-a="open" data-n="reserves"') + link("campana", "Avisos y umbrales", "Cuándo avisar, presupuesto y próxima compra", 'data-a="open" data-n="config"') + link("ok", "Completar fichas", "Contenido, tipo de fecha y conservación, de golpe", 'data-a="open" data-n="fill"') + link("fruta", "Buscar nutrición", `Falta en ${many(all("products").filter(p => !fed(p)).length, "producto", "productos")}`, 'data-a="open" data-n="nutrition"') + link("historial", "Historial", "Entradas, gastos, traslados y correcciones", 'data-a="open" data-n="history"')
      + `<h2>Copia de seguridad</h2>` + `<p>Un archivo con todo: productos, lotes, listas, compras, comidas e historial, con las fotos que hayas hecho.</p><button class="btn top" data-a="backup">Descargar copia completa</button><button class="btn line top" data-a="csv">Descargar tabla para Excel</button>`
      + `<label class="btn plain top">Restaurar una copia<input type="file" id="restore"></label>`
      + (all("products").length ? `<h2>Empezar de cero</h2><p>Borra los productos, o solo sus unidades. Las categorías y los sitios se quedan.</p><button class="btn bad top" data-a="open" data-n="wipe">Empezar de cero</button>` : "")
      + `<h2>Tu cuenta</h2><p>${h(current().user.email)}</p>${current().damaged ? `<p class="msg o">${ic("aviso")}Hay ${many(current().damaged, "fila cambiada", "filas cambiadas")} a mano en la hoja que no se entienden.</p>` : ""}<a class="btn line top" href="${h(sheetUrl(current().hoja.id))}" target="_blank" rel="noopener">Abrir la hoja de Google</a><button class="btn bad top" data-a="open" data-n="leave">Salir en este móvil</button>`;
  },
  invite(a) {
    return head("Invitar a la familia") + (a.done ? `<p><b>${h(a.done)}</b> ya tiene acceso. Ahora mándale el enlace.</p><p class="note">Al abrirlo entrará con su cuenta y confirmará la hoja una sola vez.</p><button class="btn top" data-a="sendLink" data-link="${h(inviteLink())}">Enviar el enlace</button><button class="btn plain" data-a="swap" data-n="invite">Invitar a otra persona</button>`
      : `<p>Escribe el correo de su cuenta de Google. Podrá ver y cambiar toda la despensa.</p><form data-f="invite"><label class="f">Correo<input id="in-email" type="email" required autocomplete="off" inputmode="email"></label><button class="btn top">Dar acceso</button></form>`);
  },
  leave() {
    const k = current().pending;
    return head("¿Salir en este móvil?") + `<p>${k ? `<b>${k === 1 ? "Hay un cambio sin enviar que se perderá." : `Hay ${k} cambios sin enviar que se perderán.`}</b> Conéctate antes para guardarlos.` : "Se borra la copia de este móvil. La hoja de Google no se toca, y puedes volver a entrar cuando quieras."}</p><div class="two"><button class="btn line" data-a="back">Quedarme</button><button class="btn peligro" data-a="leave">${k ? "Salir y perderlos" : "Salir"}</button></div>`;
  },
  restore(a) {
    const b = a.data.data, k = c => Object.keys(b[c]).length;
    const info = `<p>Es del ${h(new Date(a.data.date).toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short" }))}. Tiene ${many(k("products"), "producto", "productos")}, ${many(k("lots"), "lote", "lotes")} y ${many(k("purchases"), "compra", "compras")}.</p>`;
    if (!all("products").length) return head("¿Cargar esta copia?") + info + `<button class="btn top" data-a="restore">Cargar la copia</button>`;
    return head("¿Restaurar esta copia?") + info + `<p>Todo lo que hay ahora se sustituye por la copia. Lo que hayas apuntado después de esa fecha se pierde.</p>${all("products").length ? `<button class="btn line top" data-a="backup">Descargar antes una copia de lo actual</button>` : ""}<div class="two"><button class="btn line" data-a="back">Cancelar</button><button class="btn peligro" data-a="restore">Restaurar</button></div>`;
  },
  /* dos pasos: elegir, y borrar solo después de guardar una copia */
  wipe(a) {
    const P = all("products").length, L = all("lots").filter(l => l.units > 0).length, keep = `${many(all("categories").length, "categoría", "categorías")} y ${many(all("places").length, "sitio", "sitios")}`;
    if (!a.mode) return head("Empezar de cero") + `<p>Tus ${keep} no se tocan. ¿Qué quieres vaciar?</p>
<button class="fila" data-a="open" data-n="wipe" data-mode="productos"><span class="t">Borrar los productos<small>Se van los ${num(P)}, con sus unidades, la lista de la compra, las compras y el historial. Empiezas a escanear desde cero.</small></span>${ic("der")}</button>
<button class="fila" data-a="open" data-n="wipe" data-mode="existencias"><span class="t">Dejar las unidades a cero<small>Las fichas se quedan, con su foto, códigos, grupos y mínimos. Solo metes lo que tengas de verdad.</small></span>${ic("der")}</button>`;
    const all_ = a.mode === "productos";
    return head(all_ ? "¿Borrar los productos?" : "¿Dejar las unidades a cero?") + (all_ ? `<p>Se borran <b>${many(P, "producto", "productos")}</b> y ${many(L, "lote", "lotes")}, la lista de la compra, las compras y el historial. Los platos se quedan, sin ingredientes.</p>` : `<p>Se quitan <b>${many(L, "lote", "lotes")}</b> y el historial. Los ${num(P)} productos se quedan, y los que tengan mínimo saldrán en la compra hasta que metas sus unidades.</p>`)
      + `<p class="sep">Se quedan tus ${keep}. El cambio vale para todos los que usan esta despensa.</p><p class="note">Antes guarda una copia: con ella puedes volver a como está ahora, en Ajustes, «Restaurar una copia».</p>
<button class="btn ${a.saved ? "line" : ""} top" data-a="wipeCopy">${a.saved ? `${ic("ok")}Copia descargada` : "1. Guardar una copia"}</button><button class="btn peligro top" data-a="wipe" ${a.saved ? "" : "disabled"}>2. ${all_ ? "Borrar los productos" : "Dejar las unidades a cero"}</button><button class="btn plain top" data-a="back">Cancelar</button>`;
  },
  alerts(a) {
    const W = alerts(a.all), off = a.all ? 0 : alerts(true).length - W.length;
    return head("Avisos") + (W.map(w => `<section class="alerta"><p class="msg ${w.tone}">${ic(LEVELS[w.tone][0])}${h(w.title)}</p><p>${h(w.why)}</p><div class="two"><button class="btn" ${w.act[1]}>${w.act[0]}</button>${w.hidden ? `<button class="btn line" data-a="unhide" data-id="${w.id}">Volver a avisar</button>` : `<button class="btn line" data-a="seen" data-id="${w.id}">Visto</button>`}</div></section>`).join("") || `<p class="note">Todo en orden. No hay avisos pendientes.</p>`)
      + `<p class="note">«Visto» lo oculta ${many(cfg().remind, "día", "días")}, o hasta que haya algo nuevo.</p>${off ? `<button class="btn line" data-a="allAlerts">Ver ${many(off, "aviso pospuesto", "avisos pospuestos")}</button>` : ""}<button class="btn plain" data-a="open" data-n="config">Ajustar avisos</button>`;
  },
  config() {
    const c = cfg();
    return head("Avisos y umbrales") + `<form data-f="config"><h2>Reserva</h2><div class="par">${number("cf-near", "Amarillo: a menos de un % sobre el mínimo", c.near)}${number("cf-crit", "Rojo: por debajo de este % del mínimo", c.crit)}</div>
<h2>Compras</h2><div class="par">${number("cf-every", "Días entre compras", c.every)}${number("cf-budget", "Presupuesto al mes, €", c.budget)}</div>
<h2>Fechas y recordatorios</h2><div class="par">${number("cf-soon", "Avisar antes de vencer, días", c.soon)}${number("cf-remind", "Repetir un aviso visto, a los días", c.remind)}</div>
<h2>Prioridad de cada aviso</h2><div class="prios">${Object.keys(ALERTS).map(k => select("cf-p-" + k, ALERTS[k][0], PRIO, prioOf(k))).join("")}</div><p class="note">Los avisos salen dentro de la app, al abrirla. No llegan al móvil con la app cerrada.</p><button class="btn top">Guardar</button></form>`;
  },
  reserves() {
    const by = new Map(); heads().sort(byName).forEach(p => { const k = catName(p.category) || "Sin categoría"; by.has(k) ? by.get(k).push(p) : by.set(k, [p]); });
    return head("Reservas") + `<p>El mínimo es lo que no debe faltar. El objetivo, hasta dónde reponer; si lo dejas vacío, se repone hasta el mínimo. Rellena solo lo importante. En un grupo cuentan todas las marcas juntas.</p><form data-f="reserves" novalidate>${[...by].sort((x, y) => x[0].localeCompare(y[0], "es")).map(([t, P], i) => `<details id="rs-${i}"><summary>${h(t)}<small>${P.filter(goal).length} de ${P.length}</small></summary><button type="button" class="btn line" data-a="fromStock" data-id="rs-${i}">Usar lo que hay como mínimo</button><div class="tabla"><span></span><span>Mínimo</span><span>Objetivo</span>${P.map(p => `<p>${h(shown(p.name))}<small>Hay ${num(level(p))}${p.family ? ` entre ${kinds(p.family)}` : ""}</small></p><input id="rs-m-${h(p.id)}" data-has="${Math.floor(level(p))}" type="number" inputmode="decimal" step="any" min="0" value="${p.min || ""}" aria-label="Mínimo de ${h(shown(p.name))}"><input id="rs-t-${h(p.id)}" type="number" inputmode="decimal" step="any" min="0" value="${p.target || ""}" aria-label="Objetivo de ${h(shown(p.name))}">`).join("")}</div></details>`).join("")}<button class="btn top pega">Guardar reservas</button></form>`;
  },
  fill(a) {
    const P = suggestions(), skip = new Set(a.skip ||= []), on = P.filter(x => !skip.has(x.id)), left = all("products").filter(p => !contentOf(p)).length - P.length;
    const cold = all("places").filter(o => !inherit("places", o.id, "keep") && guessKeep(o));
    return head("Completar fichas") + `<p>Rellena de una vez lo que se repite. Si un producto es distinto, cámbialo en su ficha.</p><form data-f="fill" class="junto">
${cold.length ? `<h2>Sitios con frío</h2>${cold.map(o => `<fieldset class="lote"><legend>${h(placeName(o.id))}</legend><label>Condiciones<select id="fi-p-${h(o.id)}">${pick(KEEP, guessKeep(o), "Sin indicar")}</select></label></fieldset>`).join("")}` : ""}
${P.length ? `<h2>Contenido, según el nombre <small>${on.length} de ${P.length}</small></h2><p class="note">Quita la marca si alguno no es correcto.</p>${P.map(x => `<button type="button" class="fila" role="checkbox" aria-checked="${!skip.has(x.id)}" data-a="skip" data-id="${h(x.id)}"><span class="t">${h(shown(x.name))}<small>${num(x.content)} ${MEASURES[x.measure][0]} por envase</small></span>${ic(skip.has(x.id) ? "x" : "ok")}</button>`).join("")}` : ""}
<h2>Categorías</h2>${all("categories").map(o => ({ ...o, name: catName(o.id) })).sort(byName).map(o => `<fieldset class="lote"><legend>${h(o.name)}</legend><label>Qué fecha lleva<select id="fi-e-${h(o.id)}">${pick(KIND, o.expKind, "Sin indicar")}</select></label><label>Dónde se conserva<select id="fi-k-${h(o.id)}">${pick(KEEP, o.keep, "Sin indicar")}</select></label></fieldset>`).join("")}
<button class="btn top">Guardar</button></form>${left > 0 ? `<p class="note">${left === 1 ? "Queda 1 producto" : `Quedan ${left} productos`} sin contenido indicado. Puedes ponerlo en su ficha cuando lo compres.</p>` : ""}`;
  },
  /* lo leído en la foto del envase: no se guarda nada sin que la persona lo mire */
  table(a) {
    const r = a.read, v = r?.values, lost = v ? Object.keys(NUT).filter(k => v[k] == null).length : 0;
    if (!r) return head("Leyendo la tabla") + `<p role="status">Un momento. La primera vez descarga el lector, unos 5 MB.</p><p class="note">La foto no sale de tu móvil.</p>`;
    return head("¿Está bien leído?") + `<img class="tabla-foto" src="${h(r.image)}" alt="La tabla en tu foto"><p class="msg ${v.ok ? "g" : "o"}">${ic(v.ok ? "ok" : "aviso")}${v.ok ? "Los números cuadran entre sí. Compáralos con la foto." : lost === 4 ? "No se ha podido leer. Escríbelos tú o repite la foto." : lost ? "Falta algo por leer. Revisa los números y completa los vacíos." : "Los números no cuadran entre sí. Revísalos uno a uno."}</p>
<form data-f="table" novalidate><p class="f">Por cada 100 g o ml, no por ración</p><div class="par">${Object.entries(NUT).map(([k, t]) => number("ta-" + k, t, v[k] ?? "")).join("")}</div><button class="btn top">${a.form ? "Usar estos números" : "Guardar"}</button></form><label class="btn line top">Repetir la foto<input type="file" id="tabla" accept="image/*" capture="environment" data-again="1"></label><p class="note">Mejor de cerca, recta, sin brillos y con la tabla llenando la foto.</p>`;
  },
  /* la búsqueda de golpe la lleva app.js; aquí solo se ve cómo va */
  nutrition() {
    const P = all("products"), left = hungry().length, none = P.filter(p => !fed(p) && !p.codes?.length).length, s = search, bare = P.filter(p => !fed(p) && stock(p.id)).sort(byName);
    return head("Buscar nutrición") + `<p>${many(P.filter(fed).length, "producto tiene", "productos tienen")} ya su nutrición. ${left ? `A ${num(left)} con código de barras le${left === 1 ? "" : "s"} falta, y se puede preguntar a Open Food Facts.` : "No falta en ninguno que tenga código de barras."} Lo que hayas escrito tú no se cambia.</p>`
      + (s.on ? `<div class="bar top"><i class="k" style="width:${s.total ? s.done / s.total * 100 : 0}%"></i></div><p class="note" role="status">${num(s.done)} de ${num(s.total)}. Encontrada en ${num(s.found)}.${s.wait ? " Open Food Facts pide esperar un minuto." : ""} Deja esta pantalla abierta.</p><button class="btn line top" data-a="feedStop">Parar</button>`
        : (s.said ? `<p class="msg top" role="status">${h(s.said)}</p>` : "") + (left ? `<button class="btn top" data-a="feed">Buscar en ${num(left)}</button><p class="note">Tarda unos ${many(Math.max(1, Math.ceil(left / 14)), "minuto", "minutos")}: Open Food Facts solo deja preguntar por 15 productos cada minuto.</p>` : ""))
      + (none ? `<p class="note">${many(none, "producto no tiene", "productos no tienen")} código. Escanéalo y toca «Ya lo tengo: añadirle este código» para buscar también sus datos.</p>` : "") + (s.on || !bare.length ? "" : `<h2>Leer del envase <small>${bare.length}</small></h2><p>Lo que tienes en casa sin nutrición. Toca uno y haz una foto a su tabla.</p>${bare.slice(0, 80).map(p => `<button class="fila" data-a="open" data-n="prod" data-id="${h(p.id)}">${icon(p)}<span class="t">${h(shown(p.name))}</span>${ic("der")}</button>`).join("")}`) + `<p class="note credito">${CREDIT}. Compruébalo con el envase.</p>`;
  },
  /* lo mismo de varias marcas: cada una con sus unidades */
  family(a) {
    const f = families().get(a.id); if (!f) return null;
    const P = [...f.members].sort((x, y) => stock(y.id) - stock(x.id) || byName(x, y)), s = r2(P.reduce((n, p) => n + stock(p.id), 0)), C = P.filter(p => stock(p.id)).map(p => [contentOf(p), stock(p.id)]), base = C[0]?.[0]?.base, same = C.length && C.every(([c]) => c && c.base === base);
    return head(f.name, `<button type="button" class="icon" data-a="open" data-n="familyForm" data-id="${h(a.id)}" aria-label="Cambiar el grupo">${ic("lapiz")}</button>`)
      + `<p><b>${s ? unid(s) : "Agotado"}${same ? `, ${amount(C.reduce((n, [c, u]) => n + c.n * u, 0), base)}` : ""}</b> entre ${kinds(f)}</p>${rule(f.members[0]).min || rule(f.members[0]).target ? `<p class="msg ${state(f.members[0])}">${ic(LEVELS[state(f.members[0])][0])}${[rule(f.members[0]).min && `Mínimo ${num(rule(f.members[0]).min)}`, rule(f.members[0]).target && `objetivo ${num(rule(f.members[0]).target)}`].filter(Boolean).join(", ").replace(/^o/, "O")}, de cualquier marca</p>` : ""}${P.map(p => row(p, "", true)).join("")}<p class="note">Cada uno lleva sus unidades y fechas. Toca uno para abrir su ficha.</p><button class="btn line top" data-a="open" data-n="familyForm" data-id="${h(a.id)}">${rule(f.members[0]).min ? "Cambiar el mínimo o el grupo" : "Poner un mínimo o cambiar el grupo"}</button>`;
  },
  familyForm(a) {
    const f = a.id && families().get(a.id); if (a.id && !f) return null;
    a.ids ||= f ? f.members.map(p => p.id) : [];
    return head(a.id ? "Cambiar el grupo" : "Grupo nuevo") + `<form data-f="familyForm" novalidate><label class="f">Nombre<input id="ff-name" maxlength="60" autocomplete="off" placeholder="Por ejemplo, Harina 405" value="${h(f?.name || "")}"></label>${stepper("ff-min", f ? rule(f.members[0]).min || 0 : 0, "Mínimo en casa <small>entre todas las marcas (0 = no avisar)</small>")}${number("ff-target", "Objetivo <small>hasta dónde reponer</small>", f && rule(f.members[0]).target)}<p class="note">Cuenta envases, sean del tamaño que sean.</p><h2>Productos <small>${a.ids.length}</small></h2>${a.ids.filter(id => get("products", id)).map(id => { const p = get("products", id); return `<div class="fila">${icon({ ...p, id })}<span class="t">${h(shown(p.name))}<small>${h(p.brand || "Sin marca")}</small></span>${round("outFamily", id, "x", "Sacar del grupo: " + shown(p.name))}</div>`; }).join("") || `<p class="note">Añade los productos que quieras ver juntos.</p>`}
<button type="button" class="btn line top" data-a="open" data-n="pick" data-why="fam">Añadir producto</button><button class="btn top">Guardar grupo</button></form>${a.id ? `<button class="btn bad" data-a="splitFamily" data-id="${h(a.id)}">Deshacer el grupo</button><p class="note">Los productos conservan sus unidades. Dejan de verse juntos, y el mínimo del grupo deja de valer.</p>` : ""}`;
  },
  families(a) {
    const F = [...families().values()].sort((x, y) => x.name.localeCompare(y.name, "es")), G = proposals(), skip = new Set(a.skip ||= G.filter(refused).map(g => g.key)), on = G.filter(g => !skip.has(g.key)).length, list = P => P.map(p => h([shown(p.name), p.brand].filter(Boolean).join(", "))).join("<br>");
    return head("Juntar marcas") + `<p>Lo mismo de marcas o tamaños distintos se ve junto y comparte un solo mínimo. Cada producto sigue con sus unidades y fechas.</p>`
      + (G.length ? `<form data-f="families"><h2>Propuestas, según el nombre <small>${on} de ${G.length}</small></h2><p class="note">Están todas elegidas. Toca las que no quieras juntar. Después podrás cambiar cada grupo.</p>${G.map(g => `<button type="button" class="fila grupos" role="checkbox" aria-checked="${!skip.has(g.key)}" data-a="skip" data-id="${h(g.key)}"><span class="t">${h(g.name)}<small>${g.grows ? "Se añade al grupo que ya tienes:<br>" : ""}${list(g.members)}</small></span>${ic(skip.has(g.key) ? "x" : "ok")}</button>`).join("")}<button class="btn top pega">${on ? `Juntar ${many(on, "grupo", "grupos")}` : "No juntar ninguno"}</button></form>` : "")
      + (F.length ? `<h2>Tus grupos <small>${F.length}</small></h2>${F.map(f => `<button class="fila" data-a="open" data-n="family" data-id="${h(f.key)}"><span class="t">${h(f.name)}<small>${kinds(f)}</small></span>${ic("der")}</button>`).join("")}` : "") + `<button class="btn line top" data-a="open" data-n="familyForm">Hacer un grupo a mano</button>`;
  },
  groups(a) {
    const cat = a.c === "categories", L = all(a.c).map(o => ({ ...o, name: pathName(a.c, o.id) })).sort(byName);
    return head(cat ? "Categorías" : "Sitios") + `<button class="btn" data-a="open" data-n="group" data-c="${a.c}">Añadir ${cat ? "categoría" : "sitio"}</button>` + L.map(o => `<button class="fila" data-a="open" data-n="group" data-c="${a.c}" data-id="${h(o.id)}"><span class="ico">${ic(iconOf(get(a.c, o.id)))}</span><span class="t">${h(o.name)}</span>${ic("der")}</button>`).join("");
  },
  group(a) {
    const o = a.id ? get(a.c, a.id) : { name: "", parent: a.parent }; if (!o) return null;
    const cat = a.c === "categories", kids = a.id ? inside(a.id, a.c) : new Set(), used = !a.id ? 0 : cat ? all("products").filter(p => p.category === a.id).length : new Set([...all("lots").filter(l => l.place === a.id).map(l => l.product), ...all("products").filter(p => p.place === a.id).map(p => p.id)]).size;
    a.allowed ||= [...(o.allowed || [])];
    a.icon ||= a.id || !cat && a.parent ? iconOf(o) : "caja";
    return head(cat ? "Categoría" : "Sitio") + `<form data-f="group"><label class="f">Nombre<input id="gr-name" required maxlength="60" autocomplete="off" value="${h(o.name)}"></label><label class="f">Dentro de<select id="gr-parent">${pathOpts(a.c, o.parent, cat ? "Ninguna, es principal" : "Ningún otro, va suelto", kids)}</select></label>
${cat ? select("gr-expkind", "Qué fecha llevan sus productos", KIND, o.expKind, o.parent ? "Como la que la contiene" : "Sin indicar") + select("gr-keep", "Dónde se conservan", KEEP, o.keep, o.parent ? "Como la que la contiene" : "Sin indicar")
 : `<div class="par">${select("gr-kind", "Tipo", PLACE, o.kind, "Sin indicar")}${select("gr-keep", "Condiciones", KEEP, o.keep, o.parent ? "Como el que lo contiene" : "Sin indicar")}</div><div class="par">${number("gr-cap", "Capacidad", o.capacity)}${select("gr-unit", "Medida", { ud: "envases", kg: "kg", l: "litros" }, o.capUnit || "ud")}</div>${select("gr-state", "Estado", STATE, o.state, "En buen estado")}
<details id="gr-d1"><summary>Categorías permitidas${a.allowed.length ? ` (${a.allowed.length})` : ""}</summary><p class="note">Si no marcas ninguna, vale para todo.</p><div class="quick">${all("categories").map(x => ({ id: x.id, name: catName(x.id) })).sort(byName).map(x => `<button type="button" data-a="allow" data-id="${h(x.id)}" aria-pressed="${a.allowed.includes(x.id)}">${h(x.name)}</button>`).join("")}</div></details>
<label class="f">Observaciones<textarea id="gr-notes" maxlength="1000">${h(o.notes)}</textarea></label>`}
<p class="f">Icono</p><div class="iconos">${Object.entries(CHOICES).map(([k, t]) => `<button type="button" data-a="icon" data-id="${k}" aria-pressed="${k === a.icon}" aria-label="${t}">${ic(k)}</button>`).join("")}</div><button class="btn top">Guardar</button></form>${!a.id ? "" : used || kids.size > 1 ? `<p class="note">${used ? `Tiene ${many(used, "producto", "productos")}.` : cat ? "Tiene subcategorías." : "Tiene subdivisiones."} Para ${cat ? "borrarla, vacíala" : "borrarlo, vacíalo"} antes.</p>` : `<button class="btn bad" data-a="delGroup" data-c="${a.c}" data-id="${h(a.id)}">Borrar</button>`}`;
  }
};
const fed = p => Object.values(p.nut || {}).some(v => v != null);
/* sin nutrición y con código por el que preguntar */
export const hungry = () => all("products").filter(p => !fed(p) && p.codes?.length).sort(byName);
export const search = { on: false, done: 0, total: 0, found: 0, wait: false, said: "" };
/* productos sin contenido cuyo nombre ya lo dice */
export const suggestions = () => all("products").filter(p => !contentOf(p)).map(p => { const g = guessContent(p.name); return g && { id: p.id, name: p.name, ...g }; }).filter(Boolean).sort(byName);
const inherited = (k, list, p) => { const v = inherit("categories", p.category, k); return v ? `Como su categoría: ${list[v].toLowerCase()}` : "Sin indicar"; };
/* solo salen los datos que hay */
function ficha(p, s, used) {
  const c = contentOf(p), kcal = p.nut?.kcal, dated = productKind(p), keep = keepOf(p), prep = [PREP[p.prep], p.prepMin && `${num(p.prepMin)} min`, p.water && `${amount(p.water, "ml")} de agua por envase`].filter(Boolean).join(", ");
  const R = rule(p), D = [["Marca", p.brand], ["Se ve junto a", siblings(p).map(x => [shown(x.name), x.brand].filter(Boolean).join(", ")).join("; ")], ["Contenido", c && `${amount(c.n, c.base)} por envase`], ["Sitio habitual", placeName(p.place)], [ruled(p.tipo) ? "Mínimo del grupo" : "Mínimo", R.min ? num(R.min) : "Sin mínimo"], ["Objetivo", R.target && num(R.target)], ["Reserva", goal(p) && `${LEVELS[state(p)][1]}. ${R.min ? many(spare(p), "libre", "libres") : ""}${surplus(p) ? `, ${num(surplus(p))} de sobra` : ""}`.replace(/\. $/, "")], ["Se compra de", p.pack > 1 && `${num(p.pack)} en ${num(p.pack)}`], ["Gasto", used && `${num(used)} en los últimos 30 días${lasts(p.id) !== null ? `. Queda para ${many(lasts(p.id), "día", "días")}` : ""}`], ["Fecha", dated && KIND[dated]], ["Conservación", keep && KEEP[keep]], ["Una vez abierto", p.openDays && many(p.openDays, "día", "días")], ["Preparación", prep],
    ["Por 100 g o ml", Object.entries({ kcal: "kcal", fat: "g de grasas", carb: "g de hidratos", prot: "g de proteínas" }).filter(([k]) => p.nut?.[k] != null).map(([k, t]) => `${num(p.nut[k])} ${t}`).join(", ")], ["Energía en casa", kcal && c && c.base !== "ud" && s ? `${num(Math.round(kcal * s * c.n / 100))} kcal` : ""], ["Códigos", (p.codes || []).join(", ") || "Ninguno"], ["Notas", p.notes]];
  return `<dl class="datos">${D.filter(x => x[1]).map(([t, v]) => `<dt>${t}</dt><dd>${h(v)}</dd>`).join("")}</dl>`;
}
const brands = s => { const T = team({ ...get("products", s.product), id: s.product }); return [...T].sort((a, b) => (b.id === s.product) - (a.id === s.product) || stock(b.id) - stock(a.id)); };
const brandName = p => [p.brand, shown(p.name)].filter(Boolean).join(", ");
const undoBtn = m => m.lots && !m.undone ? `<button class="mini" data-a="undo" data-doc="${h(m.doc)}" data-id="${h(m.id)}">Deshacer</button>` : "";
export function pickList(a, text) {
  const words = plain(text).split(/\s+/).filter(Boolean), P = all("products").filter(p => matches(p, words)).sort(byName).slice(0, 60);
  return (a.why === "shop" && text.trim() ? `<button class="fila" data-a="free" data-name="${h(text.trim())}"><span class="t">Añadir «${h(text.trim())}»<small>Solo a la lista, sin crear producto</small></span>${ic("mas")}</button>` : "")
    + P.map(p => `<button class="fila" data-a="picked" data-id="${h(p.id)}">${icon(p)}<span class="t">${h(shown(p.name))}<small>Quedan ${num(stock(p.id))}${a.why === "shop" && inList(p.id) ? ", ya en la lista" : ""}</small></span>${ic("mas")}</button>`).join("")
    + (P.length === 60 ? `<p class="note">Escribe para ver el resto.</p>` : "");
}

/* ---------- pila ---------- */
/* hojas que se repintan solas cuando cambian los datos */
const LIVE = new Set(["nutrition", "alerts", "prod", "meal", "dishes", "settings", "which", "brand", "family", "families", "history", "purchase", "groups"]);
export const live = () => cur() && LIVE.has(cur().n);
let shownHtml = "", onPlace = () => { };
export const whenPlaced = f => onPlace = f;
export const fields = () => Object.fromEntries([...$("#sheetbody").querySelectorAll("input:not([type=file]),select,textarea")].filter(e => e.id && e.value !== (e.tagName === "SELECT" ? ([...e.options].find(o => o.defaultSelected) || e.options[0])?.value : e.defaultValue)).map(e => [e.id, e.value]));
export function show(keep) {
  const d = $("#sheet"), e = cur();
  if (!e) { shownHtml = ""; if (d.open) d.close(); onPlace(); return; }
  const html = S[e.n]?.(e.a);
  if (!html) { nav.stack.pop(); return show(); }
  if (keep && html === shownHtml) return;
  const body = $("#sheetbody"), y = keep ? body.scrollTop : 0, f = keep && body.contains(document.activeElement) ? document.activeElement.id : "", opened = keep ? [...body.querySelectorAll("details[open]")].map(d => d.id) : [];
  if (keep) e.f = fields();
  shownHtml = html; body.innerHTML = html;
  for (const id in e.f || {}) { const x = document.getElementById(id); if (x) x.value = e.f[id]; }
  if (e.n === "pick" && e.f?.["pk-q"]) $("#pk-list").innerHTML = pickList(e.a, e.f["pk-q"]);
  for (const id of opened) if (document.getElementById(id)) document.getElementById(id).open = true;
  if ($("#pv")) $("#pv").innerHTML = preview(e.a.id, outUnits());
  if (!d.open) d.showModal();
  if (f) document.getElementById(f)?.focus({ preventScroll: true });
  body.scrollTop = y;
  onPlace();
}
export function open(name, args = {}) { $("#toast").hidden = true; if (cur()) cur().f = fields(); nav.stack.push({ n: name, a: args }); show(); }
export function back() { nav.stack.pop(); show(); }
export function closeAll() { nav.stack = []; show(); }
/* limpia lo escrito tras guardar y vuelve a pintar la misma hoja */
export function reset() { if (cur()) { cur().f = null; cur().a.was = 1; shownHtml = ""; $("#sheetbody").innerHTML = ""; show(); } }
