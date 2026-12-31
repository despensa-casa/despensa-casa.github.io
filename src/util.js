export const $ = s => document.querySelector(s);
export const h = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const digits = s => String(s).replace(/\D/g, '');
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const mem = {
  get(k, d = null) { try { return JSON.parse(localStorage.getItem('almacen-web.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { if (v === null) localStorage.removeItem('almacen-web.' + k); else localStorage.setItem('almacen-web.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
};
