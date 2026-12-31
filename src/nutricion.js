/* De los textos leídos en la foto de una tabla nutricional a valores por 100 g o ml. No sabe nada de pantallas.
   La letra «g» de detrás se lee a menudo como un 9 o un 0, y la coma se pierde: «3,5 g» sale «3,59» o «35».
   Por eso cada cifra da varias lecturas posibles, y se queda la combinación que cuadra con la energía:
   9 kcal por gramo de grasa, 4 por gramo de hidratos o proteínas y 2 por gramo de fibra. */
const LABEL = {
  fat: /(^|[^a-zäöüß])(fett|grasas?|fat|mati[eè]res? grasses?|grassi)(?![a-zäöüß])/i, carb: /h?[lı]en ?hyd|hydrate|glucid|hidratos|carbohydr|carboidr/i,
  prot: /eiw[eoc][il1ıß]|prot[eéè][iín&]/i, fiber: /ballast|fib(re|er|ra)/i
};
const SKIP = /davon|ges[äa]tt|s[äa]uren|satur|zucker|sucres|az[uú]car|which|referenz|laktose/i, ENERGY = /brennwert|energ|kj|kcal/i;
const fix = s => s.replace(/(?<=\d)[oO]|[oO](?=[.,]\d)/g, '0').replace(/(?<=\d)[lI|](?=[.,\d])|(?<![a-zäöüß])[lIi|](?=\d)/g, '1').replace(/(?<=\d)\s?[.,;:]\s?(?=\d)/g, ',');
/* cifras de un trozo de línea; «g» dice si se ha visto la unidad detrás, y «%» se descarta */
function figures(t) {
  const out = []; for (const m of fix(t).matchAll(/([<>]\s*)?(\d+(?:,\d+)?)\s*(%|m[gl]\b|k?j\b|kcal|g(?![a-zäöüß]))?/gi)) { const u = (m[3] || '').toLowerCase(); if (u === '%' || u === 'mg') continue; out.push({ raw: m[2], g: u === 'g', less: Boolean(m[1]) }); } return out;
}
const val = s => parseFloat(s.replace(',', '.'));
/** Lecturas posibles de una cifra, con lo raro que es cada una. */
function readings({ raw, g, less }) {
  const out = new Map(), add = (t, cost) => { const v = val(t); if (Number.isFinite(v) && v <= 100 && !(out.get(v) <= cost)) out.set(v, cost); };
  /* «0 g» leído «09» o «0,9»: lo último es la «g» */
  if (!g && /^0,?9$/.test(raw)) { add('0', 0); add('0,9', 1); return [...out].map(([v, cost]) => ({ v, cost })); }
  /* «09 g» puede ser «0 g» o «0,9 g» y la energía no lo aclara: nunca se da por bueno */
  if (g && raw === '09') return [{ v: 0, cost: 1.3 }, { v: .9, cost: 1.3 }];
  /* un cero delante sin coma es «0,…» */
  if (/^0\d+$/.test(raw)) { if (raw.length === 2) add('0', g ? .8 : .2); raw = '0,' + raw.slice(1); }
  raw = raw.replace(/(,\d\d)\d+$/, '$1');
  const [a, b = ''] = raw.split(','), cut = raw.slice(0, -1).replace(/,$/, ''), late = /[905863]$/.test(raw);
  if (g) add(raw, b.length > 1 ? .5 : 0);
  else if (b.length > 1) { add(raw, late ? 2 : .5); if (late) add(cut, 0); }
  else if (b) { add(raw, .2); if (late) add(cut, 1); }
  else { add(raw, late && a.length > 1 ? .8 : .3); if (late && a.length > 1) add(cut, .6); }
  /* «<0,5 g» leído «<0,59g» */
  if (b.length > 1 && (g || less) && /9$/.test(b)) add(cut, less ? 0 : .8);
  if (!b && a.length > 1) { add(a.slice(0, -1) + ',' + a.slice(-1), g ? 1.2 : 1.5); if (late && a.length > 2) add(a.slice(0, -2) + ',' + a.slice(-2, -1), g ? 1.6 : 1.1); }
  return [...out].map(([v, cost]) => ({ v, cost }));
}
/** Pares kJ y kcal que cuadran entre sí (1 kcal = 4,184 kJ), en el orden en que aparecen. */
function energy(lines) {
  const pairs = [], alone = [];
  lines.forEach((l, i) => {
    if (!ENERGY.test(l)) return;
    const near = [l, lines[i + 1] || '', lines[i + 2] || ''].join(' '), N = [...fix(near).replace(/(?<=\d)[.\s](?=\d{3}(?!\d))/g, '').matchAll(/\d{1,4}/g)].map(m => +m[0]);
    for (const kj of N) for (const kcal of N) if (kcal >= 8 && kj !== 8400 && kj > kcal && Math.abs(kj / kcal - 4.184) < (kcal < 60 ? .22 : .1)) pairs.push(kcal);
    for (const m of l.matchAll(/(\d{1,3})\s*k?ca[l1]/gi)) if (+m[1] < 901) alone.push(+m[1]);
  });
  return { pairs: [...new Set(pairs)].filter(x => x <= 900), alone: [...new Set(alone)] };
}
/** lecturas: listas de líneas de texto, una por cada pasada. Devuelve { kcal, fat, carb, prot, ok, sure }; null lo que no se ha encontrado.
    «ok»: las cuatro cifras cuadran entre sí sin forzar la lectura. «sure»: además, no hace falta mirar más. */
export function nutrition(passes) {
  const found = { fat: [], carb: [], prot: [], fiber: [] }, E = { pairs: new Map(), alone: [] };
  passes.forEach((lines, n) => {
    const e = energy(lines); e.pairs.forEach((v, i) => { E.pairs.set(v, Math.min(E.pairs.get(v) ?? 9, i)); }); E.alone.push(...e.alone);
    lines.forEach((l, i) => { for (const k in LABEL) { const m = LABEL[k].exec(l); if (!m || (SKIP.test(l.slice(0, m.index + m[0].length + 2)) && k !== 'fiber')) continue; let F = figures(l.slice(m.index + m[0].length)); if (!F.length && lines[i + 1] && !Object.values(LABEL).some(r => r.test(lines[i + 1])) && !SKIP.test(lines[i + 1])) F = figures(lines[i + 1]); if (F[0]) found[k].push({ ...F[0], n }); /* una mancha delante se lee como una cifra suelta */ if (F[1] && !F[0].g && /^\d{1,2}$/.test(F[0].raw)) found[k].push({ ...F[1], n, second: true }); } });
  });
  /* cuantas más pasadas dan un valor, mejor */
  const options = k => {
    const M = new Map(); for (const f of found[k]) for (const { v, cost } of readings(f)) { const o = M.get(v) || { v, cost: 9, in: new Set() }; o.cost = Math.min(o.cost, cost + (f.second ? 1 : 0)); o.in.add(f.n); M.set(v, o); }
    const top = Math.max(1, ...[...M.values()].map(o => o.in.size)); return M.size ? [...M.values()].map(o => ({ v: o.v, cost: o.cost + (1 - o.in.size / top) * .8 })) : [{ v: null, cost: 0 }];
  };
  const O = Object.fromEntries(Object.keys(found).map(k => [k, options(k)])), K = [...E.pairs].map(([v, i]) => ({ v, cost: Math.min(2, i * .8) })).concat([...new Set(E.alone)].filter(v => !E.pairs.has(v)).map(v => ({ v, cost: 1 })));
  if (!K.length) K.push({ v: null, cost: 0 });
  /* el primer par es el de la columna «por 100 g»; los siguientes suelen ser por ración */
  const whole = ['fat', 'carb', 'prot'].every(k => O[k][0].v !== null); let best = null;
  for (const e of K) for (const f of O.fat) for (const c of O.carb) for (const p of O.prot) for (const b of whole ? O.fiber : O.fiber.slice(0, 1)) {
    if ((f.v || 0) + (c.v || 0) + (p.v || 0) > 101) continue;
    const sum = 9 * (f.v || 0) + 4 * (c.v || 0) + 4 * (p.v || 0) + 2 * (b.v || 0), off = e.v === null || !whole ? 0 : Math.abs(sum - e.v) / Math.max(20, e.v), cost = e.cost + f.cost + c.cost + p.cost + b.cost * .3 + (off < .04 ? off * 8 : off < .1 ? .3 + (off - .04) * 30 : 3 + off * 10);
    if (!best || cost < best.cost) best = { cost, off, kcal: e.v, fat: f.v, carb: c.v, prot: p.v };
  }
  if (!best) return { kcal: null, fat: null, carb: null, prot: null, ok: false, sure: false };
  const { kcal, fat, carb, prot } = best; return { kcal, fat, carb, prot, ok: whole && kcal !== null && best.off < .06 && best.cost < 1.3, sure: whole && kcal !== null && best.cost < .3 };
}
