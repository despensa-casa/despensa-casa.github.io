/* Textos, números y fechas. Sin estado. Las fechas son siempre locales, "AAAA-MM-DD". */
export const $ = s => document.querySelector(s);
export const h = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
export const r2 = n => Math.round(n * 100) / 100;
export const num = n => Number(n || 0).toLocaleString("es-ES", { maximumFractionDigits: 2 });
export const eur = n => Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
export const plain = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const digits = s => String(s).replace(/\D/g, "");
export const many = (n, one, more) => num(n) + " " + (n === 1 ? one : more);
export const unid = n => many(n, "unidad", "unidades");
export const byName = (a, b) => shown(a.name).localeCompare(shown(b.name), "es", { sensitivity: "base" });
/* los nombres importados traen emojis; en pantalla no se enseñan */
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu;
export const shown = name => String(name ?? "").replace(EMOJI, "").replace(/\s+/g, " ").trim() || String(name ?? "");

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const day = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d || 1); };
export const today = () => iso(new Date());
export const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
export const plusM = (s, n) => { const d = day(s), t = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(t, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
export const left = s => Math.round((day(s) - day(today())) / 864e5);
export const monday = s => plus(s, -((day(s).getDay() + 6) % 7));
export const local = (s, o) => day(s).toLocaleDateString("es-ES", o);
export const date = s => local(s, { day: "numeric", month: "short", year: "numeric" });
export const cap = s => s && s[0].toUpperCase() + s.slice(1);
export function span(n) { n = Math.abs(n); return n < 60 ? many(n, "día", "días") : n < 730 ? Math.round(n / 30.4) + " meses" : Math.floor(n / 365) + " años"; }
export function rel(s) { const n = left(s); return n < 0 ? "Venció hace " + span(n) : n === 0 ? "Vence hoy" : n === 1 ? "Vence mañana" : "Vence en " + span(n); }
export function csv(rows) {
  const c = v => { v = String(v ?? ""); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return "\ufeff" + rows.map(r => r.map(c).join(";")).join("\r\n");
}
export const mem = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("despensa." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("despensa." + k, JSON.stringify(v)); } catch { } }
};
