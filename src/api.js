// Llamadas a Google con el permiso que hay en memoria.
import { AccessError, AppError, NetworkError, SessionError } from './errores.js';

export function googleApi({ getToken, dropToken = () => {}, fetch = (...a) => globalThis.fetch(...a), wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  return async function call(url, { method = 'GET', body } = {}) {
    for (let n = 0; ; n++) {
      const token = getToken(); if (!token) throw new SessionError('Toca «Conectar» para entrar con Google.');
      let r = null;
      try { r = await fetch(url, { method, cache: 'no-store', signal: AbortSignal.timeout(30000), credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { /* sin red */ }
      if (r?.ok) return r.json();
      if (r?.status === 401) { dropToken(); throw new SessionError('La sesión de Google ha caducado. Toca «Conectar».'); }
      if (!r || r.status === 429 || r.status >= 500) {
        // Solo se repite lo que no cambia nada; los guardados los repite la cola.
        if (method === 'GET' && n < 2) { await wait(500 * 2 ** n); continue; }
        throw new NetworkError(r ? 'Google no responde ahora mismo.' : 'No hay conexión a internet.');
      }
      const detail = (await r.json().catch(() => ({}))).error, why = JSON.stringify([detail?.errors?.[0]?.reason, detail?.details?.map(d => d.reason)]);
      if (/rateLimit/i.test(why)) throw new NetworkError('Google pide esperar un momento.');
      if (/accessNotConfigured|SERVICE_DISABLED/.test(why)) throw new AppError('Falta activar una API de Google en la configuración de la app.', { status: r.status });
      if (r.status === 403 || r.status === 404) throw new AccessError('Esta cuenta no puede abrir la hoja.', { status: r.status });
      throw new AppError(`Google rechazó la operación (${r.status}).`, { status: r.status });
    }
  };
}
