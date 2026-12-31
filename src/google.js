// Sesión de Google y selector de archivos. El permiso vive solo en memoria y dura una hora.
import { CLIENT_ID, SCOPE } from './config.js';
import { AppError, NetworkError } from './errores.js';

let token = null, expires = 0, client = null, pending = null, picker = null;
const script = src => new Promise((ok, ko) => {
  const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok;
  s.onerror = () => { s.remove(); ko(new NetworkError('No se pudo cargar el acceso de Google. Revisa la conexión.')); };
  document.head.append(s);
});
const settle = (kind, value) => { const p = pending; pending = null; p?.[kind](value); };

export const ready = () => Boolean(client);
let loading = null;
/** Se carga al abrir la página: al tocar «Entrar» ya no puede haber esperas, o el navegador bloquea la ventana. */
export const prepare = () => loading ??= (async () => {
  if (!CLIENT_ID) throw new AppError('Falta conectar la app con Google. Es un paso de la configuración, no es culpa de tu cuenta.');
  await script('https://accounts.google.com/gsi/client');
  client = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID, scope: SCOPE,
    callback: r => {
      if (r.error) return settle('ko', new AppError(r.error === 'access_denied' ? 'Google no dio permiso a esta cuenta. Si la app está en pruebas, hay que añadir su correo como usuario de prueba.' : 'Google no pudo completar el acceso.'));
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return settle('ko', new AppError('Falta marcar la casilla del permiso. Vuelve a entrar y márcala.'));
      token = r.access_token; expires = Date.now() + (Number(r.expires_in) - 60) * 1000; settle('ok');
    },
    error_callback: e => settle('ko', new AppError(({ popup_failed_to_open: 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para esta página.', popup_closed: 'Se cerró la ventana de Google antes de terminar.' })[e.type] || 'Google no pudo completar el acceso.'))
  });
})().catch(e => { loading = null; throw e; });
/** Hay que llamarla directamente desde un toque. */
export function signIn({ email, choose = false } = {}) {
  if (!client) return Promise.reject(new NetworkError('El acceso de Google aún se está cargando. Prueba otra vez en un momento.'));
  settle('ko', new AppError('Se inició otro acceso.'));
  return new Promise((ok, ko) => { pending = { ok, ko }; client.requestAccessToken({ prompt: choose ? 'select_account' : '', ...(email && !choose ? { login_hint: email } : {}) }); });
}
export const getToken = () => token && Date.now() < expires ? token : null;
export const signOut = () => { token = null; expires = 0; };

/** Elegir el archivo es lo que da permiso a la app. Con id, la ventana enseña solo esa hoja. Devuelve null si se cancela. */
export async function pick(id) {
  picker ??= script('https://apis.google.com/js/api.js').then(() => new Promise((ok, ko) => gapi.load('picker', { callback: ok, onerror: () => ko(new NetworkError('No se pudo cargar la ventana de Google Drive.')) })));
  try { await picker; } catch (e) { picker = null; throw e; }
  const P = google.picker, view = () => new P.DocsView(P.ViewId.SPREADSHEETS).setMode(P.DocsViewMode.LIST);
  const views = id ? [view().setFileIds(id)] : [view().setOwnedByMe(true), view().setOwnedByMe(false)];
  return new Promise((ok, ko) => {
    // setAppId lleva el número de proyecto: sin él Google no asocia el archivo elegido a la app.
    const b = new P.PickerBuilder().setAppId(CLIENT_ID.split('-')[0]).setOAuthToken(getToken()).setOrigin(location.origin).setLocale('es').setMaxItems(1)
      .setSize(Math.min(innerWidth - 16, 720), Math.min(innerHeight - 16, 620))
      .setCallback(d => { if (d.action === P.Action.PICKED) ok(d.docs[0].id); else if (d.action === P.Action.CANCEL) ok(null); else if (d.action === 'error') ko(new AppError('La ventana de Google Drive dio un error.')); });
    views.forEach(v => b.addView(v)); b.build().setVisible(true);
  });
}
