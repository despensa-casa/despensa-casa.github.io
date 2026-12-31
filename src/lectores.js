/* Lectura de códigos de barras: cámara en directo o foto. Avisa con onCode(código) y say(texto). */
import { $, digits } from "./util.js";
let stream = null, timer = 0, session = 0, lastCode = "", lastAt = 0, twice = "", zx = null, detector = null;
let onCode = () => { }, say = () => { };
export const setup = (code, text) => { onCode = code; say = text; };
export const forget = () => { lastCode = twice = ""; };

/* luz del móvil: solo si la cámara dice que la tiene, y algunas tardan un momento en decirlo */
const track = () => stream?.getVideoTracks()[0], light = () => $("#torch");
function offer(me) { for (const ms of [0, 400, 1500]) setTimeout(() => { if (me === session && track()?.getCapabilities?.().torch) light().hidden = false; }, ms); }
/** Enciende o apaga. Falso si el móvil no deja. */
export async function torch() {
  const t = track(), b = light(), on = b.getAttribute("aria-pressed") !== "true"; if (!t) return false;
  try { await t.applyConstraints({ advanced: [{ torch: on, ...(t.getCapabilities().focusMode?.includes("continuous") ? { focusMode: "continuous" } : {}) }] }); } catch { return false; }
  if (t.getSettings().torch === !on) return false;
  if (t === track()) b.setAttribute("aria-pressed", on); return true;
}
export function camStop() { light().hidden = true; light().setAttribute("aria-pressed", false); session++; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; $("#video").srcObject = null; }
export async function camStart() {
  camStop(); const me = session;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (me !== session) return s.getTracks().forEach(t => t.stop());
    stream = s; const v = $("#video"); v.srcObject = s; await v.play(); offer(me);
    s.getVideoTracks()[0]?.applyConstraints?.({ advanced: [{ focusMode: "continuous" }] }).catch(() => { });
    await reader();
    if (me !== session) return;
    say("Centra el código en el recuadro"); loop(me);
  } catch {
    if (me !== session) return;
    camStop(); $("#scan").classList.add("nocam");
    say("La cámara en directo no está disponible aquí. Haz una foto del código o escribe el número.");
  }
}
async function reader() {
  if (detector || zx) return;
  try { if ("BarcodeDetector" in window) { const f = await BarcodeDetector.getSupportedFormats(), use = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"].filter(x => f.includes(x)); if (use.includes("ean_13")) { detector = new BarcodeDetector({ formats: use }); return; } } } catch { }
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/zxing-0.21.3.min.js"; s.onload = ok; s.onerror = () => { s.remove(); no(Error("lector")); }; document.head.append(s); });
  zx = new ZXing.MultiFormatReader();
  zx.setHints(new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E, ZXing.BarcodeFormat.CODE_128]], [ZXing.DecodeHintType.TRY_HARDER, true]]));
}
async function decode(c) {
  if (detector) { try { const r = await detector.detect(c); if (r[0]) return r[0].rawValue; } catch { } return ""; }
  try { return zx.decodeWithState(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c)))).getText(); } catch { return ""; } finally { zx.reset(); }
}
const frame = document.createElement("canvas");
async function loop(me) {
  if (me !== session) return;
  const v = $("#video");
  if (!$("#sheet").open && v.videoWidth) {
    const w = v.videoWidth, k = v.videoHeight; frame.width = w; frame.height = Math.round(k * .6);
    frame.getContext("2d", { willReadFrequently: true }).drawImage(v, 0, k * .2, w, k * .6, 0, 0, w, frame.height);
    const c = digits(await decode(frame));
    if (me !== session) return;
    /* dos lecturas iguales seguidas, para no aceptar un número mal leído */
    if (c && c === twice) { if (c !== lastCode || Date.now() - lastAt > 2500) onCode(c); lastCode = c; lastAt = Date.now(); }
    if (c) twice = c;
  } else if ($("#sheet").open) { lastAt = Date.now(); }
  timer = setTimeout(() => loop(me), detector ? 90 : 160);
}
export async function canvasOf(file, max, turn) {
  const b = await createImageBitmap(file), s = Math.min(1, max / Math.max(b.width, b.height)), w = Math.round(b.width * s), k = Math.round(b.height * s), c = document.createElement("canvas");
  c.width = turn ? k : w; c.height = turn ? w : k; const x = c.getContext("2d", { willReadFrequently: true });
  if (turn) { x.translate(k, 0); x.rotate(Math.PI / 2); }
  x.drawImage(b, 0, 0, w, k); b.close(); return c;
}
export async function readPhoto(file) {
  say("Leyendo la foto…");
  try {
    await reader();
    for (const [m, t] of [[1600], [900], [1600, 1], [2600], [600]]) { const c = digits(await decode(await canvasOf(file, m, t))); if (c) { say("Código " + c); return onCode(c); } }
    say("No se lee el código. Acércate más, sin reflejos, o escribe el número.");
  } catch { say("No se ha podido leer la foto. Escribe el número."); }
}
/* UPC-A = EAN-13 con un 0 delante; los códigos 2… de carne y queso llevan el precio dentro y cambian en cada paquete */
export function find(code, P) {
  const norm = c => digits(c).replace(/^0+/, ""), exact = P.filter(p => (p.codes || []).some(c => norm(c) === norm(code)));
  if (exact.length || !/^2\d{12}$/.test(code)) return exact;
  return P.filter(p => (p.codes || []).some(c => /^2\d{12}$/.test(c) && c.slice(0, 7) === code.slice(0, 7)));
}
