/* Lee la tabla nutricional de una foto, en el propio móvil: la foto no sale de él.
   Mira la foto entera, busca dónde está la tabla, la recorta, la endereza y la vuelve a leer más grande. */
import { canvasOf } from './lectores.js';
import { nutrition } from './nutricion.js';

const DIR = new URL('../vendor/tesseract-7.0.0/', import.meta.url).href;
const MARK = /n[äa]hrwert|brennwert|^energi|^energ[ií]a|^energy|^carbohydr|^fett$|^grasas?$|kohlenhyd|^hidratos|^eiwei|^prote[ií]n|^salz$|^sal$|zucker$|ges[äa]ttigt|^glucid|^sucres|ballast/i;
let worker = null, idle = 0;
/* 5 MB que solo se descargan la primera vez; el lector se suelta al rato para no ocupar memoria */
const reader = () => worker ??= import(DIR + 'tesseract.esm.min.js').then(m => (m.default?.createWorker || m.createWorker)('deu', 1, { workerPath: DIR + 'worker.min.js', corePath: DIR + 'tesseract-core-simd-lstm.wasm.js', langPath: DIR.replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', gzip: true })).catch(e => { worker = null; throw e; });
async function look(canvas, mode) {
  const w = await reader(); await w.setParameters({ tessedit_pageseg_mode: String(mode), user_defined_dpi: '300' });
  const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
  return (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.map(l => l.words.map(x => ({ t: x.text, ...x.bbox })))));
}
const lines = L => L.map(l => l.map(w => w.t).join(' '));
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pen = c => c.getContext('2d', { willReadFrequently: true });
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

/** Recorte ampliado a una altura de letra cómoda de leer. */
function cut(src, x, y, w, h, scale) {
  const c = canvas(Math.max(8, Math.round(w * scale)), Math.max(8, Math.round(h * scale))), p = pen(c); p.imageSmoothingQuality = 'high'; p.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
}
function turn(src, side) { const c = canvas(src.height, src.width), p = pen(c); side > 0 ? p.translate(c.width, 0) : p.translate(0, c.height); p.rotate(side * Math.PI / 2); p.drawImage(src, 0, 0); return c; }
/** A grises, con el contraste estirado. */
function grey(c) {
  const p = pen(c), I = p.getImageData(0, 0, c.width, c.height), d = I.data, H = new Uint32Array(256), n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) H[d[i] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0]++;
  let lo = 0, hi = 255; for (let s = 0; lo < 255 && (s += H[lo]) < n / 100;) lo++; for (let s = 0; hi > 0 && (s += H[hi]) < n / 100;) hi--;
  const k = 255 / Math.max(1, hi - lo); for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] - lo) * k;
  p.putImageData(I, 0, 0); return c;
}
/** Copia con el fondo igualado y sin las rayas de la tabla. */
function clean(src) {
  const w = src.width, h = src.height, c = canvas(w, h), p = pen(c); p.drawImage(src, 0, 0); const I = p.getImageData(0, 0, w, h), d = I.data, n = w * h;
  const blur = a => { /* media local, con sumas acumuladas */
    const r = 24, S = new Float64Array((w + 1) * (h + 1)), o = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { s += a[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + s; }
    for (let y = 0; y < h; y++) { const t = Math.max(0, y - r), b = Math.min(h, y + r); for (let x = 0; x < w; x++) { const l = Math.max(0, x - r), q = Math.min(w, x + r); o[y * w + x] = (S[b * (w + 1) + q] - S[t * (w + 1) + q] - S[b * (w + 1) + l] + S[t * (w + 1) + l]) / ((b - t) * (q - l)); } }
    return o;
  };
  const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = d[i * 4];
  const m = blur(v), q = new Float32Array(n); let skew = 0; for (let i = 0; i < n; i++) { v[i] -= m[i]; skew += v[i] ** 3; q[i] = v[i] * v[i]; }
  /* letra clara sobre fondo oscuro: se le da la vuelta */
  const sign = skew > 0 ? -1 : 1, s = blur(q), out = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) out[i] = 225 + sign * v[i] / Math.max(22, Math.sqrt(s[i])) * 70;
  const kill = new Uint8Array(n), run = (len, step, count, jump, min) => { for (let a = 0; a < count; a++) for (let i = 0, from = 0, miss = 0; i <= len; i++) { const dark = i < len && out[a * jump + i * step] < 150; if (dark) { miss = 0; continue; } if (i < len && i > from && ++miss < 3) continue; if (i - miss - from >= min) for (let j = from; j < i; j++) kill[a * jump + j * step] = 1; from = i + 1; miss = 0; } };
  run(w, 1, h, w, 110); run(h, w, w, 1, 75);
  for (let i = 0; i < n; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = kill[i] || kill[i - 1] || kill[i + 1] || kill[i - w] || kill[i + w] ? 225 : out[i];
  p.putImageData(I, 0, 0); return c;
}
/** Dónde está la tabla, por las palabras que siempre lleva. */
function place(P, w, h) {
  let W = P.flat(2).filter(x => MARK.test(x.t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))); if (W.length < 2) return null;
  const size = median(W.map(x => x.y1 - x.y0)), mid = median(W.map(x => x.y0)); W = W.filter(x => Math.abs(x.y0 - mid) < 14 * size);
  const x = Math.max(0, Math.min(...W.map(x => x.x0)) - 1.5 * size), y = Math.max(0, Math.min(...W.map(x => x.y0)) - 2.5 * size);
  return { size, n: W.length, x, y, w: Math.min(w, x + 43 * size) - x, h: Math.min(h, Math.max(...W.map(x => x.y1)) + 2.5 * size) - y };
}
/** Devuelve { values, image }: lo leído, que siempre revisa la persona, y el recorte de la tabla para compararlo. */
export async function readTable(file) {
  clearTimeout(idle);
  try {
    let big = await canvasOf(file, 4000); const long = Math.max(big.width, big.height); let page = grey(cut(big, 0, 0, big.width, big.height, long < 1400 ? 1400 / long : Math.min(1, 2000 / long)));
    let P = [await look(page, 6)], N = nutrition(P.map(lines)), at = null;
    if (!N.sure) {
      P.push(await look(page, 11)); at = place(P, page.width, page.height);
      /* foto tumbada: se prueba girándola */
      if (!at) for (const side of [1, -1]) { const t = turn(page, side), Q = await look(t, 11), a = place([Q], t.width, t.height); if (a?.n > 2) { page = t; big = turn(big, side); at = a; P = [await look(t, 6)]; break; } }
      /* se vuelve a mirar el original, que tiene más detalle, solo donde está la tabla */
      if (at) {
        const q = big.width / page.width, k = Math.min(4, 34 / at.size / q, 2600 / Math.max(at.w, at.h) / q), zoom = grey(cut(big, at.x * q, at.y * q, at.w * q, at.h * q, k));
        P = [P[0]]; for (const [c, mode] of [[() => zoom, 6], [() => zoom, 4], [() => clean(zoom), 6]]) { P.push(await look(c(), mode)); N = nutrition(P.map(lines)); if (N.sure) break; }
      } else N = nutrition(P.map(lines));
    }
    at ||= place(P.slice(0, 1), page.width, page.height); const b = at || { x: 0, y: 0, w: page.width, h: page.height };
    return { values: N, image: cut(page, b.x, b.y, b.w, b.h, Math.min(1, 900 / b.w)).toDataURL('image/jpeg', .8) };
  } finally { idle = setTimeout(() => { worker?.then(w => w.terminate(), () => {}); worker = null; }, 60000); }
}
