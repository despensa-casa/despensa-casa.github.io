import * as google from './google.js';
import { googleApi } from './api.js';
import { Hoja, createSheet, sheetUrl, whoAmI } from './hoja.js';
import { Almacen, isWaiting } from './almacen.js';
import { eraseCopy, readCopy, writeCopy } from './copia.js';
import { CREDIT, lookup } from './openfood.js';
import { camStart, camStop, canvasOf, find, forget, readPhoto, setup } from './lectores.js';
import { CHECKS, mark, report, results } from './pruebas.js';
import { AccessError, SessionError } from './errores.js';
import { $, digits, h, mem } from './util.js';

const TITLE = 'Despensa (prueba)';
const call = googleApi({ getToken: google.getToken, dropToken: google.signOut });
const state = { user: null, store: null, invite: null, busy: '', error: '', problem: '', form: null };
const I = { mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18', menu: 'M5 7h14M5 12h14M5 17h14', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9v6M12 9v6M16 9v6' };
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const pic = (p, src) => src ? `<img class="pic" src="${h(src)}" alt="" loading="lazy">` : `<span class="pic no" aria-hidden="true">${h((p.nombre[0] || '?').toUpperCase())}</span>`;

/* ---------- pantalla ---------- */
let toastTimer = 0;
function say(t) { const e = $('#toast'); ($('#sheet').open ? $('#sheet') : document.body).append(e); e.textContent = t; e.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.hidden = true; }, 4500); }
function sheet(html) { $('#body').innerHTML = html; if (!$('#sheet').open) $('#sheet').showModal(); }
const head = t => `<div class="sh"><h2>${h(t)}</h2><button class="icon" data-a="close" aria-label="Cerrar">${ic('x')}</button></div>`;
const btn = (a, t, cls = '') => `<button class="btn ${cls}" data-a="${a}" ${state.busy ? 'disabled' : ''}>${h(t)}</button>`;

function gate() {
  const e = state.error ? `<p class="bad" role="alert">${h(state.error)}</p>` : '', busy = state.busy ? `<p class="mut" role="status">${h(state.busy)}</p>` : '';
  const logo = '<img src="assets/icon-192.png" alt="">';
  if (!google.getToken() || !state.user) return `<div class="gate">${logo}<h1>${state.invite ? 'Te han invitado a la despensa' : 'La despensa de casa'}</h1><p class="mut">${state.invite ? 'Entra con la cuenta de Google a la que te han dado acceso.' : 'Entra con tu cuenta de Google. La app solo ve los archivos que crees o elijas con ella.'}</p>${e}${busy}${btn('enter', 'Entrar con Google')}</div>`;
  if (state.invite) return `<div class="gate">${logo}<h1>Confirma la hoja</h1><p class="mut">Has entrado como ${h(state.user.email)}. Google te enseñará solo la hoja de la despensa: tócala y pulsa «Seleccionar». Es una sola vez.</p>${e}${busy}${btn('confirm', 'Ver la hoja')}${btn('enterOther', 'Usar otra cuenta', 'plain')}<p class="mut"><small>Si no aparece ninguna, pide que la compartan con ${h(state.user.email)}.</small></p></div>`;
  return `<div class="gate">${logo}<h1>¿Dónde guardamos la despensa?</h1><p class="mut">Has entrado como ${h(state.user.email)}.</p>${e}${busy}${btn('create', 'Crear una hoja nueva')}${btn('choose', 'Ya tengo la hoja de la despensa', 'line')}</div>`;
}
function sync() {
  const s = state.store, n = s.pending.length, live = google.getToken();
  if (state.problem) return [state.problem, live ? 'Reintentar' : 'Conectar'];
  if (state.busy) return [state.busy, ''];
  if (n) return [n === 1 ? 'Un cambio por enviar a la hoja' : `${n} cambios por enviar a la hoja`, live ? 'Enviar' : 'Conectar'];
  return [s.readAt ? 'Al día ' + new Date(s.readAt).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Sin leer todavía', live ? 'Actualizar' : 'Conectar'];
}
function main() {
  const s = state.store, list = s.products, [text, action] = sync();
  return `<header><h1>Despensa</h1><button class="icon" data-a="menu" aria-label="Menú">${ic('menu')}</button></header>
  <div class="sync" role="status"><span>${h(text)}</span>${action ? `<button data-a="sync">${h(action)}</button>` : ''}</div>
  ${list.length ? `<ul class="list">${list.map(p => `<li>${pic(p, s.photo(p))}<div class="name">${h(p.nombre)}<small>${h([p.marca, p.contenido].filter(Boolean).join(', '))}</small></div><div class="qty"><button data-a="less" data-id="${h(p.id)}" aria-label="Quitar uno de ${h(p.nombre)}" ${p.stock < 1 ? 'disabled' : ''}>${ic('menos')}</button><b>${p.stock}</b><button data-a="more" data-id="${h(p.id)}" aria-label="Añadir uno de ${h(p.nombre)}">${ic('mas')}</button></div></li>`).join('')}</ul>` : '<div class="empty"><h2>Aún no hay nada</h2><p class="mut">Escanea el primer producto. La app lo buscará en internet y te enseñará su foto.</p></div>'}
  <button id="fab" class="btn" data-a="scan">${ic('scan')}Escanear</button>`;
}
/* Mientras hay un dedo en la pantalla no se redibuja: el toque se perdería. */
let drawing = false, held = false;
const paint = () => { drawing = false; $('#app').innerHTML = state.store ? main() : gate(); };
function draw() { if (drawing) return; drawing = true; queueMicrotask(() => { if (!held) paint(); }); }
const release = () => { held = false; if (drawing) setTimeout(() => { if (drawing && !held) paint(); }, 30); };
addEventListener('pointerdown', () => { held = true; }, true); addEventListener('pointerup', release, true); addEventListener('pointercancel', release, true);

/* ---------- sesión y hoja ---------- */
const newStore = (id, user) => new Almacen({ hoja: new Hoja(call, id), user, onChange: draw, keep: async c => { const ok = await writeCopy(c); if (!ok && c.pending.length) say('Este móvil no puede guardar cambios sin conexión. No cierres la app hasta que se envíen.'); return ok; } });
/** Una operación con aviso de lo que hace; los errores se enseñan donde toque. */
async function step(text, fn) {
  state.busy = text; state.error = state.problem = ''; draw();
  try { return await fn(); } catch (e) { console.warn(e.name, e.status ?? '', e.message); if (state.store) state.problem = e.message; else state.error = e.name === 'Error' || e.name === 'TypeError' ? 'Algo ha fallado. Prueba otra vez.' : e.message; throw e; } finally { state.busy = ''; draw(); }
}
const quiet = p => p.catch(() => {});
async function login(options) { await google.signIn(options); state.user = await whoAmI(call); mark('entrar'); }
async function openSheet(id, invited) {
  const s = newStore(id, state.user); await s.hoja.open(); await s.refresh();
  state.store = s; state.invite = null; mem.set('hoja', id); mark('hoja'); if (invited) mark('invitado'); navigator.storage?.persist?.().catch(() => {});
}
/** La primera vez hay que elegir la hoja en la ventana de Google; después se abre sola. */
async function openInvite() {
  const id = state.invite;
  try { return await openSheet(id, true); } catch (e) { if (!(e instanceof AccessError)) throw e; }
  const got = await google.pick(id); if (!got) return;
  try { await openSheet(got, true); } catch (e) { mark('invitado', false, e.message); throw e; }
}
async function connect(choose = false) {
  const s = state.store;
  if (!google.getToken()) await login({ email: (s?.user || state.user)?.email, choose });
  if (s) { s.user = state.user; await s.refresh(); mark('hoja'); return; }
  if (state.invite) return openInvite();
  const id = mem.get('hoja'); if (id) try { await openSheet(id); } catch (e) { if (!(e instanceof AccessError)) throw e; mem.set('hoja', null); }
}
/** Tras un cambio: si hay sesión sale ya; si no, este mismo toque sirve para pedirla. */
function flush() {
  const s = state.store; state.problem = '';
  const go = async () => { if (!google.getToken()) await login({ email: s.user?.email }); await s.send(); mark('hoja'); };
  if (!google.getToken() && (!navigator.onLine || !google.ready())) return draw();
  go().catch(e => { console.warn(e.name, e.message); if (!isWaiting(e) || e instanceof SessionError) state.problem = e.message; }).finally(draw);
}
function readInvite() { const m = /^#hoja=([\w-]{20,100})$/.exec(location.hash); if (!m) return false; history.replaceState(null, '', location.pathname); state.invite = m[1]; return true; }
async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const invited = readInvite(), kept = await readCopy();
  if (kept?.shape === 1 && (!invited || kept.id === state.invite)) { state.user = kept.user; state.store = newStore(kept.id, kept.user).restore(kept); state.invite = null; if (!navigator.onLine) mark('sinred'); }
  else if (invited && kept?.pending?.length) state.error = 'En este móvil hay cambios sin enviar de otra despensa. Ábrela antes desde su icono y envíalos.';
  draw(); prepare();
}
const prepare = () => google.prepare().catch(e => { if (navigator.onLine) { if (state.store) state.problem = e.message; else state.error = e.message; draw(); } });
addEventListener('online', prepare);
addEventListener('hashchange', () => { if (!readInvite()) return; if (state.store?.pending.length) { state.invite = null; return say('Envía antes los cambios pendientes de esta despensa.'); } if (state.store?.hoja.id === state.invite) { state.invite = null; return; } state.store = null; draw(); });

/* ---------- escáner y ficha ---------- */
async function onCode(code, live) {
  if (live) mark('camara');
  const p = find(code, state.store.products)[0]; if (p) return openProduct(p.id);
  state.form = { code, unidades: 1, propia: '', foto: '' };
  sheet(head('Buscando…') + `<p class="mut">Código ${h(code)}. Preguntando a Open Food Facts.</p>`);
  const form = state.form; let x = null, note = '';
  try { x = await lookup(code); mark('consulta'); note = x ? '' : 'Open Food Facts no tiene este producto. Ponle nombre y, si quieres, hazle una foto.'; } catch (e) { mark('consulta', false, `${e.message} ${e.cause?.name ?? ''} ${e.status ?? ''}`.trim()); note = e.message + ' Puedes escribirlo tú.'; }
  if (state.form !== form) return;
  Object.assign(form, x || {}, { found: Boolean(x), note }); productForm();
}
function productForm() {
  const f = state.form, src = f.propia || f.foto;
  sheet(head(f.found ? '¿Es este?' : 'Producto nuevo') + `${f.note ? `<p class="mut">${h(f.note)}</p>` : ''}${src ? `<img class="big" src="${h(src)}" alt="Foto del producto">` : ''}${f.kcal ? `<p class="mut" style="text-align:center">${f.kcal} kcal por 100 g o ml</p>` : ''}
  <form id="product"><label class="f">Nombre<input name="nombre" required maxlength="120" autocomplete="off" value="${h(f.nombre)}"></label><label class="f">Marca<input name="marca" maxlength="80" autocomplete="off" value="${h(f.marca)}"></label><label class="f">Contenido<input name="contenido" maxlength="60" autocomplete="off" placeholder="Por ejemplo, 500 g" value="${h(f.contenido)}"></label>
  <label class="btn line">${src ? 'Cambiar la foto' : 'Hacer una foto'}<input id="own" type="file" accept="image/*" capture="environment"></label>
  <div class="units"><button type="button" data-a="fewer" aria-label="Una menos">${ic('menos')}</button><output aria-label="Unidades">${f.unidades}</output><button type="button" data-a="another" aria-label="Una más">${ic('mas')}</button></div>
  <button class="btn">Guardar en la despensa</button></form>${f.found ? `<p style="text-align:center;margin-top:12px"><small>${CREDIT}</small></p>` : ''}`);
}
const keepForm = () => { const f = $('#product'); if (f) Object.assign(state.form, Object.fromEntries(['nombre', 'marca', 'contenido'].map(k => [k, f.elements[k].value.trim()]))); };
/** La foto va dentro de la hoja, así que se reduce hasta caber en una celda (50.000 caracteres). */
async function shrink(file) {
  for (const [side, q] of [[480, .75], [400, .7], [320, .65], [240, .6]]) { const c = await canvasOf(file, side); for (const type of ['image/webp', 'image/jpeg']) { const u = c.toDataURL(type, q); if (u.startsWith('data:' + type) && u.length < 45000) return u; } }
  throw new Error('foto');
}
function openProduct(id) {
  const s = state.store, p = s.products.find(x => x.id === id), src = s.photo(p);
  sheet(head(p.nombre) + `${src ? `<img class="big" src="${h(src)}" alt="">` : ''}<p class="mut" style="text-align:center">Ya lo tienes en la despensa</p><div class="units"><button data-a="less" data-id="${h(id)}" aria-label="Quitar uno" ${p.stock < 1 ? 'disabled' : ''}>${ic('menos')}</button><output>${p.stock}</output><button data-a="more" data-id="${h(id)}" aria-label="Añadir uno">${ic('mas')}</button></div>${btn('close', 'Listo')}`);
  $('#body').dataset.id = id;
}
function closeScan() { camStop(); $('#scan').hidden = true; }
function move(id, n) { if (state.store.move(id, n)) flush(); if ($('#sheet').open && $('#body').dataset.id === id) openProduct(id); }

/* ---------- menú, invitación y pruebas ---------- */
function menu() {
  const s = state.store;
  sheet(head('Menú') + btn('invite', 'Invitar a la familia') + btn('tests', 'Ver cómo va la prueba', 'line') + `<a class="btn line" href="${h(sheetUrl(s.hoja.id))}" target="_blank" rel="noopener">Abrir la hoja de Google</a>` + btn('leave', 'Salir y borrar la copia de este móvil', 'plain') + `<p class="mut" style="text-align:center"><small>${h(s.user.email)}</small></p>`);
}
function invite(done) {
  const link = `${location.origin}${location.pathname}#hoja=${state.store.hoja.id}`;
  sheet(head('Invitar a la familia') + (done ? `<p>${h(done)} ya puede usar la hoja. Ahora mándale el enlace.</p><p class="mut">Al abrirlo entrará con su cuenta y confirmará la hoja una sola vez.</p><button class="btn" data-a="sendLink" data-link="${h(link)}">Enviar el enlace</button>${btn('invite', 'Invitar a otra persona', 'plain')}`
    : `<p class="mut">Escribe el correo de su cuenta de Google. Podrá ver y cambiar la hoja de la despensa.</p><form id="share"><label class="f">Correo<input name="email" type="email" required autocomplete="off" inputmode="email"></label><button class="btn">Dar acceso</button></form>`));
}
function tests() {
  const r = results();
  sheet(head('Cómo va la prueba') + `<ul class="checks">${Object.entries(CHECKS).map(([k, t]) => `<li><em class="${r[k] ? r[k].ok ? 'ok' : 'bad' : ''}" aria-hidden="true">${r[k] ? r[k].ok ? '✓' : '✕' : '○'}</em><span>${h(t)}<small>${r[k] ? r[k].ok ? 'Funciona' : h('Ha fallado. ' + r[k].note) : 'Sin probar'}</small></span></li>`).join('')}</ul>${btn('copy', 'Copiar el resultado para Claude')}`);
}

/* ---------- acciones ---------- */
const actions = {
  enter: () => step('Esperando a Google…', () => connect()), enterOther: () => { google.signOut(); return step('Esperando a Google…', () => connect(true)); },
  confirm: () => step('Esperando a Google…', openInvite),
  create: () => step('Creando la hoja…', async () => openSheet(await createSheet(call, TITLE))),
  choose: () => step('Esperando a Google…', async () => { const id = await google.pick(); if (id) await openSheet(id); }),
  sync: () => step('Conectando con la hoja…', () => connect()),
  scan: () => { $('#scan').hidden = false; $('#scan').classList.remove('nocam'); forget(); return camStart(); }, closeScan, menu, tests, invite: () => invite(),
  close: () => $('#sheet').close(), more: b => move(b.dataset.id, 1), less: b => move(b.dataset.id, -1),
  another: () => { keepForm(); state.form.unidades++; $('#product output').textContent = state.form.unidades; }, fewer: () => { state.form.unidades = Math.max(1, state.form.unidades - 1); $('#product output').textContent = state.form.unidades; },
  sendLink: async b => { const data = { title: 'Despensa', text: 'Entra en la despensa de casa', url: b.dataset.link }; if (navigator.share) { try { return await navigator.share(data); } catch (e) { if (e.name === 'AbortError') return; } } await navigator.clipboard.writeText(data.url); say('Enlace copiado'); },
  copy: async () => { await navigator.clipboard.writeText(report()); say('Copiado. Pégalo en el chat.'); },
  leave: async () => {
    const n = state.store.pending.length; if (n && !$('#body').dataset.sure) { $('#body').dataset.sure = 1; return say(`Hay ${n} sin enviar y se perderán. Toca otra vez para salir.`); }
    google.signOut(); await eraseCopy(); mem.set('hoja', null); state.store = state.user = null; $('#sheet').close(); draw();
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const r = actions[b.dataset.a](b); if (r?.catch) quiet(r); });
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'scan-manual') { const c = digits($('#scan-code').value); if (c.length < 6) return say('Escribe el número entero del código.'); $('#scan-code').value = ''; return onCode(c); }
  if (f.id === 'product') {
    keepForm(); const x = state.form; if (!x.nombre) return say('Falta el nombre.');
    state.store.create({ nombre: x.nombre, marca: x.marca, contenido: x.contenido, codigo: x.code, foto: x.foto, propia: x.propia, unidades: x.unidades }); if (x.propia) mark('foto');
    state.form = null; $('#sheet').close(); closeScan(); say('Guardado: ' + x.nombre); return flush();
  }
  if (f.id === 'share') {
    const email = f.elements.email.value.trim(), b = f.querySelector('button'); b.disabled = true;
    try { if (!google.getToken()) await login({ email: state.store.user.email }); await state.store.hoja.share(email); invite(email); } catch (err) { say(err instanceof AccessError ? 'Solo puede invitar quien creó la hoja.' : err.status === 400 ? 'Google no reconoce ese correo como cuenta de Google.' : err.message); b.disabled = false; }
  }
});
document.addEventListener('change', async e => {
  const file = e.target.files?.[0]; if (!file) return; e.target.value = '';
  if (e.target.id === 'scan-photo') return readPhoto(file);
  if (e.target.id === 'own') { keepForm(); const form = state.form; try { form.propia = await shrink(file); if (state.form === form) productForm(); } catch { mark('foto', false, 'no se pudo leer la foto'); say('No se ha podido usar esa foto.'); } }
});
$('#sheet').addEventListener('close', () => { state.form = null; delete $('#body').dataset.id; delete $('#body').dataset.sure; $('#body').innerHTML = ''; document.body.append($('#toast')); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!$('#scan').hidden) camStop(); } else if (!$('#scan').hidden && !$('#sheet').open) camStart(); });
setup(onCode, t => { $('#scanmsg').textContent = t; });
start();
