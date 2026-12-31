// Lista de lo que esta versión de prueba tiene que demostrar. Se marca sola según se usa la app.
import { mem } from './util.js';
export const CHECKS = {
  entrar: 'Entrar con Google', hoja: 'Leer y guardar en la hoja', camara: 'Leer un código con la cámara en directo',
  consulta: 'Consultar Open Food Facts en directo', foto: 'Guardar una foto hecha por ti', sinred: 'Abrir la app sin conexión', invitado: 'Abrir la hoja desde un enlace de invitación'
};
export const results = () => mem.get('pruebas', {});
export function mark(k, ok = true, note = '') { const r = results(); if (!ok && r[k]?.ok) return; if (r[k]?.ok === ok && r[k].note === note) return; mem.set('pruebas', { ...r, [k]: { ok, note } }); }
export const report = () => Object.entries(CHECKS).map(([k, t]) => { const r = results()[k]; return `${r ? r.ok ? 'BIEN' : 'FALLO' : 'sin probar'}: ${t}${r?.note ? ' (' + r.note + ')' : ''}`; }).join('\n') + `\n${navigator.userAgent}`;
