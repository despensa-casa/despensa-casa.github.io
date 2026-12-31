/* Entrar con Google, abrir la hoja y mantenerla al día. No sabe nada de las secciones de la app. */
import * as google from './google.js';
import { googleApi } from './api.js';
import { Hoja, createSheet, whoAmI } from './hoja.js';
import { Almacen } from './almacen.js';
import { disk, eraseCopy, forgetTrial, readCopy } from './copia.js';
import { current, ready, retryPhotos, use } from './datos.js';
import { AccessError, AppError, NetworkError, SessionError } from './errores.js';
import { h, mem, num } from './util.js';

const TITLE = 'Mi despensa';
const call = googleApi({ getToken: google.getToken, dropToken: google.signOut });
const s = { user: null, invite: null, busy: '', error: '', problem: '', refused: false, retry: 0 };
let paint = () => {}, toast = () => {}, listing = () => [];
export const inside = () => ready();
export const inviteLink = () => `${location.origin}${location.pathname}#hoja=${current().hoja.id}`;

/* ---------- pantallas de entrada ---------- */
const btn = (a, t, cls = '') => `<button class="btn ${cls}" data-a="${a}" ${s.busy ? 'disabled' : ''}>${h(t)}</button>`;
export function gate() {
  const note = (s.error ? `<p class="mal" role="alert">${h(s.error)}</p>` : '') + (s.busy ? `<p role="status">${h(s.busy)}</p>` : ''), page = (t, p, more) => `<div class="puerta"><img src="assets/icon-192.png" alt=""><h1>${t}</h1><p>${p}</p>${note}${more}</div>`;
  if (!s.user || !google.getToken()) return s.invite ? page('Te han invitado a la despensa', 'Entra con la cuenta de Google a la que te han dado acceso.', btn('enter', 'Entrar con Google')) : page('Mi despensa', 'Entra con tu cuenta de Google. La app solo ve los archivos que crees o elijas con ella.', btn('enter', 'Entrar con Google'));
  if (s.invite) return page('Confirma la hoja', `Has entrado como ${h(s.user.email)}. Google te enseñará solo la hoja de la despensa: tócala y pulsa «Seleccionar». Es una sola vez.`, btn('confirmSheet', 'Ver la hoja') + btn('enterOther', 'Usar otra cuenta', 'plain') + `<p class="note">Si no aparece ninguna, pide que la compartan con ${h(s.user.email)}.</p>`);
  return page('¿Dónde guardamos la despensa?', `Has entrado como ${h(s.user.email)}.`, btn('createSheet', 'Crear una hoja nueva') + btn('chooseSheet', 'Ya tengo la hoja de la despensa', 'line'));
}
const when = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Solo aparece cuando hay algo que saber o que hacer. */
export function bar() {
  const a = current(); if (!a) return '';
  const n = a.pending, live = google.getToken(), wait = n === 1 ? 'Un cambio por enviar' : `${num(n)} cambios por enviar`;
  const [text, act] = s.busy ? [s.busy, ''] : s.problem ? [s.problem, live ? 'Reintentar' : 'Conectar'] : !navigator.onLine ? [`Sin conexión. ${n ? wait : 'Datos del ' + when(a.readAt)}`, ''] : !live ? [n ? wait : `Datos del ${when(a.readAt)}`, 'Conectar'] : n && !a.syncing ? [wait, 'Enviar'] : ['', ''];
  return text ? `<p role="status">${h(text)}</p>${act ? `<button data-a="connect">${act}</button>` : ''}` : '';
}

/* ---------- sesión ---------- */
/** Una operación con aviso de lo que hace; los errores se enseñan donde toque. */
async function step(text, fn) {
  if (s.busy) return;
  s.busy = text; s.error = s.problem = ''; s.refused = false; paint();
  try { return await fn(); } catch (e) { fail(e); } finally { s.busy = ''; paint(); }
}
function fail(e) {
  console.warn(e.name, e.status ?? '', e.message);
  const t = e instanceof AppError ? e.message : 'Algo ha fallado. Prueba otra vez.'; current() ? s.problem = t : s.error = t;
}
let entering = null;
const login = options => entering ??= (async () => { await google.signIn(options); s.user = await whoAmI(call); if (current()) current().user = s.user; })().finally(() => { entering = null; });
const make = (id, user) => new Almacen({ hoja: new Hoja(call, id), user, onChange: paint, disk });
async function openSheet(id) {
  const a = make(id, s.user); await a.hoja.open(); await eraseCopy(); await a.sync();
  start_(a); s.invite = null; mem.set('hoja', id); navigator.storage?.persist?.().catch(() => {});
}
const start_ = a => use(a, wrote);
/** La primera vez hay que elegir la hoja en la ventana de Google; después se abre sola. */
async function openInvite() {
  try { return await openSheet(s.invite); } catch (e) { if (!(e instanceof AccessError)) throw e; }
  const got = await google.pick(s.invite); if (got) await openSheet(got);
}
async function enter(choose = false) {
  if (!google.getToken()) await login({ email: (current()?.user || s.user)?.email, choose });
  if (current()) return current().sync();
  if (s.invite) return openInvite();
  const id = mem.get('hoja'); if (id) try { await openSheet(id); } catch (e) { if (!(e instanceof AccessError)) throw e; mem.set('hoja', null); }
}
/* ---------- envío ---------- */
let queued = false, listTimer = 0;
function wrote(saved) { saved?.then?.(ok => { if (!ok && current()?.pending) toast('Este móvil no puede guardar cambios sin conexión. No cierres la app hasta que se envíen.'); }); if (queued) return; queued = true; queueMicrotask(() => { queued = false; flush(); }); }
/** Tras un cambio: si hay sesión sale ya; si no, este mismo toque sirve para pedirla, una vez. */
export async function flush() {
  const a = current(); if (!a || s.busy) return;
  try {
    if (!google.getToken()) { if (!a.pending || !navigator.onLine || !google.ready() || s.refused || entering || navigator.userActivation?.isActive === false) return; await login({ email: a.user?.email }); }
    /* lo escrito mientras se enviaba sale en otra vuelta */
    do await a.sync(); while (current() === a && a.pending);
    s.problem = ''; s.retry = 0; relist();
  } catch (e) {
    if (e instanceof NetworkError) { if (s.retry < 5) setTimeout(flush, 4000 * 2 ** s.retry++); }
    else { fail(e); if (!(e instanceof SessionError)) s.refused = true; }
  } finally { paint(); }
}
/* la pestaña Existencias se rehace cuando paran los cambios */
function relist() {
  clearTimeout(listTimer); const a = current(); if (!a?.unlisted) return;
  listTimer = setTimeout(async () => { if (!google.getToken()) return; a.unlisted = false; try { await a.hoja.list(listing(), `Actualizado el ${when(Date.now())}. La escribe la app: cambiar algo aquí no cambia la despensa.`); } catch { a.unlisted = true; } }, 8000);
}
const freshen = () => { const a = current(); if (!document.hidden && a && !a.syncing && google.getToken() && Date.now() - a.readAt > 45000) flush(); };

/* ---------- acciones y arranque ---------- */
export const actions = {
  enter: () => step('Esperando a Google…', () => enter()), enterOther: () => { google.signOut(); return step('Esperando a Google…', () => enter(true)); },
  connect: () => step('Conectando con la hoja…', async () => { await enter(); relist(); }),
  confirmSheet: () => step('Esperando a Google…', openInvite),
  createSheet: () => step('Creando la hoja…', async () => openSheet(await createSheet(call, TITLE))),
  chooseSheet: () => step('Esperando a Google…', async () => { const id = await google.pick(); if (id) await openSheet(id); }),
  leave: async () => { clearTimeout(listTimer); google.signOut(); use(null); await eraseCopy(); mem.set('hoja', null); Object.assign(s, { user: null, error: '', problem: '' }); paint(); }
};
/** Da acceso a un correo. Devuelve el problema, o "". */
export async function invite(email) {
  try { if (!google.getToken()) await login({ email: current().user.email }); await current().hoja.share(email); return ''; }
  catch (e) { return e instanceof AccessError ? 'Solo puede invitar quien creó la hoja.' : e.status === 400 ? 'Google no reconoce ese correo como cuenta de Google.' : e.message; }
}
function readInvite() { const m = /^#hoja=([\w-]{20,100})$/.exec(location.hash); if (!m) return false; history.replaceState(null, '', location.pathname); s.invite = m[1]; return true; }
const prepare = () => google.prepare().then(paint, e => { if (navigator.onLine) { fail(e); paint(); } });
export async function start(o) {
  ({ paint, toast, listing } = o); forgetTrial();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const invited = readInvite(), kept = await readCopy();
  if (kept?.base.shape === 2 && (!invited || kept.base.sheet === s.invite || kept.queue.length)) {
    if (invited && kept.base.sheet !== s.invite) toast('En este móvil hay cambios sin enviar de otra despensa. Envíalos antes de abrir la invitación.');
    s.user = kept.base.user; start_(make(kept.base.sheet, s.user).restore(kept)); s.invite = null;
  }
  paint(); prepare();
  addEventListener('online', () => { if (retryPhotos()) paint(); prepare(); flush(); }); addEventListener('offline', paint);
  addEventListener('hashchange', () => {
    if (!readInvite()) return;
    if (current()?.hoja.id === s.invite) { s.invite = null; return; }
    if (current()?.pending) { s.invite = null; return toast('Envía antes los cambios pendientes de esta despensa.'); }
    use(null); paint();
  });
  document.addEventListener('visibilitychange', freshen); setInterval(freshen, 60000);
}
