/* Familias: el mismo producto de marcas o tamaños distintos, que se ve junto y se lleva por separado.
   Es un nombre común en cada ficha (products.tipo). El mínimo y el objetivo son de todo el grupo, da igual la marca: settings/grupos.
   Nunca toca existencias ni lotes. */
import { all, get, write } from "./datos.js";
import { mem, plain, shown } from "./util.js";

export const key = s => plain(s).replace(/\s+/g, " ").trim();

/* ---------- lo que ya está junto ---------- */
let from = null, groups = new Map();
/** clave → { name, members }. Solo con dos productos o más hay algo que juntar. */
export function families() {
  const P = all("products");
  if (from !== P) {
    from = P; groups = new Map();
    for (const p of P) { const k = key(p.tipo); if (!k) continue; const g = groups.get(k); g ? g.members.push(p) : groups.set(k, { key: k, name: String(p.tipo).trim(), members: [p] }); }
    for (const [k, g] of groups) if (g.members.length < 2) groups.delete(k);
  }
  return groups;
}
export const familyOf = p => p && families().get(key(p.tipo)) || null;
/** Los demás de su familia. */
export const siblings = p => familyOf(p)?.members.filter(x => x.id !== p.id) || [];
/** Lista de productos a lista de { family, members } o { product }, ordenada por el nombre que se ve. */
export function gather(list) {
  const out = new Map();
  for (const p of list) { const f = familyOf(p), k = f ? "f:" + f.key : "p:" + p.id; out.has(k) ? out.get(k).members.push(p) : out.set(k, f ? { family: f, name: f.name, members: [p] } : { product: p, name: shown(p.name), members: [p] }); }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
}

/** Todos los que cuentan para el mismo mínimo: su familia, o él solo. */
export const team = p => familyOf(p)?.members || [p];
const kept = k => { const d = get("settings", "grupos"); return k && d && Object.hasOwn(d, k) ? d[k] : null; };
/** Clave del grupo que pone el mínimo de un producto, o "" si lo pone él. */
export const ruled = tipo => { const k = key(tipo); return k && (families().has(k) || kept(k)) ? k : ""; };
/** { min, target } que valen para un producto. Mientras nadie ponga el del grupo, es la suma de los que tenía cada marca. */
export function rule(p) {
  const k = ruled(p?.tipo); if (!k) return { min: p?.min || null, target: p?.target || null };
  const own = kept(k); if (own) return { min: own.min || null, target: own.target || null };
  const M = families().get(k).members, add = f => M.reduce((s, x) => s + (f(x) || 0), 0) || null, min = add(x => x.min);
  return { min, target: M.some(x => x.target) ? add(x => Math.max(x.min || 0, x.target || 0)) : null };
}
export const setRule = (k, { min, target }) => write("merge", "settings", "grupos", { [k]: { min: min || null, target: target || null } });

/* ---------- propuestas ---------- */
/* [nombre, lo que tiene que decir, lo que no]. Gana la primera. Junta por lo que es, sin mirar marca, tamaño ni corte; los sabores (té, sopas, muesli) no se proponen */
const R = [
  ["Espaguetis", /spag?h?ett?i|espagu?eti/, /sauce|salsa|eis\b|vollkorn|integral/], ["Fusilli", /fuss?illi/, /vollkorn|integral/], ["Penne", /\bpenne/, /vollkorn|integral/], ["Bucatini", /\bbucc?at/], ["Farfalle", /farfalle|moñito|monito/], ["Tortiglioni", /tortiglioni/], ["Rigatoni", /rigatoni/], ["Tallarines", /tagliatelle|tallarin|bandnudel/], ["Macarrones", /macc?h?er?oni|makkaroni|macarron/], ["Láminas de lasaña", /lasagn|lasan/, /bolognese|congelad|fertig/], ["Fideos finos", /fadennudel|faden nester|fideos? (sopa|finos?)/], ["Ñoquis", /gnocchi|noquis/, /tomat|kase|queso|spinat|espinac/],
  ["Arvejas", /\berbsen|guisante|arveja/, /back|kicher|mohr|karott|zanah|suppe|sopa|snack|wasabi/], ["Maíz", /\bmais\b|\bmaiz|gemusemais|zuckermais/, /mehl|harina|starke|waffel|popcorn|tortilla|erbsen/], ["Porotos rojos", /kidney|porotos? rojos?|rote bohnen/, /chili|mais/], ["Porotos blancos", /bohnen,? weiss|weisse (riesen)?bohnen|porotos? blancos?|alubias? blancas?/, /tomat/], ["Garbanzos", /kichererbsen|garbanzo/, /mehl|harina|humm?us/], ["Lentejas rojas", /rote linsen|lentejas? rojas?/, /suppe|sopa|nudel|pasta/],
  ["Puré de tomate con albahaca", /(pure.*tomate|passier|passata).*(basilik|albahac)/], ["Puré de tomate", /pure.*tomate|passierte tomaten|passata/], ["Concentrado de tomate", /tomatenmark|concentrado de tomate/], ["Tomate en trozos", /gehackte tomaten|stuckige tomaten|tomates? (en trozos|picados?)/], ["Atún en aceite", /(atun|thunfisch).*(aceite|\bol\b|sonnenblumenol)/, /salat|ensalada/], ["Atún al natural", /(atun|thunfisch).*(natural|eigenen saft|\bsaft)/, /salat|ensalada/], ["Leche de coco", /kokos ?-?milch|leche de coco/, /light|drink/],
  ["Aceite de girasol", /sonnenblumenol|aceite (de )?girasol/, /atun|thunfisch|sardin/], ["Aceite de oliva", /olivenol|aceite (de )?oliva/, /atun|thunfisch|sardin/], ["Aceite de colza", /rapsol|aceite (de )?colza/, /atun|thunfisch|sardin/],
  ["Arroz largo", /langkornreis|arroz largo/], ["Arroz basmati", /basmati/], ["Arroz con leche, grano", /milchreis/, /becher|zimt|schoko/], ["Cuscús", /couscous|cuscus/, /salat/], ["Avena fina", /(ha|he)f+er+flo\w+ zart|avena.*zart/, /musli/], ["Avena en copos gruesos", /(ha|he)f+er+flo\w+ kernig|avena.*kernig/, /musli/],
  ["Azúcar moreno", /braun\w* ?zucker|rohrzucker|azucar moren/], ["Azúcar glas", /puderzucker|azucar glas/], ["Azúcar", /feinzucker|rubenzucker|kristallzucker|^zucker$|azucar (blanc|remolacha|remolcha)/, /vanill|pudding/], ["Sal", /^(sal|salz)\b|jodsalz|speisesalz|meersalz/, /condimentad|frites|krauter|hierbas|stang|bad/],
  ["Dulce de leche", /dulce de leche/], ["Pan rallado", /pan rallado|paniermehl|semmelbrosel/], ["Maicena", /speisestarke|maisstarke|maicena/], ["Polvo de hornear", /^backpulver/], ["Levadura seca", /trockenbackhefe|trockenhefe|levadura seca/],
  ["Leche 3,5 %", /(milch|milh|vollm?l?ich|leche).*3,[58] ?%?|^volll?milch/, /brot|schoko|kokos/], ["Leche 1,5 %", /(milch|leche).*1,5 ?%/, /brot|schoko/],
  ["Yerba mate", /yerba mate/], ["Manzanilla", /kamille|manzanilla/, /creme|shampoo|gel\b/], ["Infusión de menta", /pfefferminz|infusion de menta/, /bonbon|kaugummi|zahn/],
  ["Champiñones", /champignon|champinon/, /pastete|suppe|sopa|sauce|salsa|creme|pizza|pate/], ["Pepinillos", /pepinillo|gewurzgurke|cornichon|essiggurke|gurkensticks|gurken\b/, /salat|ensalada/], ["Aceitunas negras", /(aceituna|olive).*(negra|schwarz)|(negra|schwarze).*(aceituna|olive)/], ["Aceitunas verdes", /aceituna|\boliven\b/, /aceite|paste/], ["Zanahorias en conserva", /mohrchen/, /erbsen/], ["Arvejas con zanahoria", /(erbsen|arveja).*(mohr|karott|zanah)/], ["Chucrut", /sauerkraut|chucrut/], ["Lombarda", /rotkohl|lombarda|blaukraut/], ["Judías verdes", /(grune|brech|prinzess|schnitt) ?-?bohnen|judias? verdes?|chauchas?/], ["Lentejas", /linsen|lenteja/, /rote|roja|suppe|sopa|nudel|pasta|chips/], ["Espárragos", /spargel|esparrago/, /suppe|sopa|sauce|salsa/], ["Pimiento en conserva", /paprika.*(streifen|glas)|gerostete paprika|pimientos? asados?/], ["Piña en conserva", /\banana|\bpina\b/, /saft|zumo|nektar/], ["Melocotón en almíbar", /pfirsich|melocoton|durazno/, /tee|saft|zumo|nektar|liebe|joghurt|yogur/], ["Cóctel de frutas", /(coctel|cocktail).*frut|fruchtcocktail/], ["Sardinas", /sardin/], ["Caballa", /makrele|caballa/], ["Ravioli en lata", /ravioli/, /frisch/],
  ["Mayonesa", /ma[yj]on+[ea]/, /salat|ensalada/], ["Ketchup al curry", /curry.*ketch?up|ketch?up.*curry/], ["Ketchup", /ketch?up|catsup/], ["Mostaza", /\bsenf\b|mostaza/, /honig|miel|dressing|sauce|salsa/], ["Salsa de soja", /soja ?-?so(ss|s)e|soja ?-?sauce|salsa de soja/], ["Pesto verde", /pesto.*(verde|genovese|basilik)/], ["Pesto rojo", /pesto.*(rosso|rojo)/], ["Vinagre de manzana", /apfelessig|vinagre.*manzana/], ["Vinagre balsámico", /balsamic/, /creme|crema|dressing/], ["Vinagre", /tafelessig|branntweinessig|weinessig|^vinagre/], ["Caldo de verduras", /gemusebruhe|caldo.*verdura/], ["Caldo de pollo", /huhnerbruhe|caldo.*pollo/], ["Caldo de carne", /rinder ?-?(bouillon|bruhe)|fleischbruhe|caldo.*(carne|res|ternera)/], ["Ajo en polvo", /knoblauch(granulat|pulver)|ajo.*(polvo|granulad)/], ["Pimentón", /pimenton|paprika ?-?pulver/], ["Orégano", /oregano/], ["Comino", /comino|kreuzkummel/, /infusion|tee/], ["Curry en polvo", /curry (en )?polvo|curry ?-?pulver/],
  ["Miel", /\bmiel\b|honig\b/, /senf|mostaza|sauce|salsa|musli|bonbon|tee/], ["Mermelada", /mermelada|marmelade|konfiture|fruchtaufstrich/], ["Crema de avellanas", /nutella|nuss ?-?nougat ?-?creme|crema de (avellana|cacao)/], ["Cacao en polvo", /cacao en polvo|trinkkakao|kakaopulver|nesquic?k|\bkaba\b/], ["Pudin de chocolate", /pudding.*(schoko|choco)|(schoko|choco).*pudding/], ["Pudin de vainilla", /pudding.*vai?nil|vai?nil.*pudding/], ["Café molido", /gemahlener kaffee|filterkaffee|cafe molido/], ["Café en grano", /kaffeebohnen|cafe en grano/], ["Café soluble", /loslicher kaffee|instantkaffee|cafe (soluble|instantaneo)/],
  ["Agua", /mineralwasser|^agua\b/, /oxigenada/], ["Nata", /schlagsahne|^nata\b/], ["Mantequilla", /^butter\b|mantequilla/, /keks|toast|geback/], ["Panecillos de leche", /milch ?-?brotchen/], ["Pan tostado integral", /vollkorn ?-?toast/], ["Pan crujiente", /knusperbrot|knackebrot/], ["Puré de patata", /pure (de )?(patata|papa)|kartoffelpuree?/], ["Bierschinken", /bierschinken/], ["Huevos", /^huevos|^eier\b/],
  ["Detergente de lavavajillas", /detergente.*lava(plato|vajilla)|spulmittel/], ["Bolsas bio", /bolsas? bio|kompostbeutel|biomullbeutel/], ["Bolsas de basura", /mullbeutel|bolsas? (de )?basura/], ["Bolsas con cierre", /zipper|safe ?lo+c?k/], ["Film de cocina", /film (de )?cocina|frischhaltefolie/], ["Papel de horno", /backpapier|papel (de )?horno/], ["Pañuelos de papel", /panuelos?|taschentucher/], ["Bastoncillos", /wattestabchen|bastoncillo/], ["Desodorante", /\bdeo\b|desodorante/], ["Gel de ducha", /duschgel|cremedusche|duschol|gel (de )?ducha/, /shampoo|kids|nino/], ["Cepillo de dientes", /cepillo (de )?dientes|zahnburste/], ["Enjuague bucal", /enjuag\w* bucal|gel bucal|mundspulung/], ["Jabón de manos líquido", /ja[bv]on.*gel.*manos|flussigseife|handseife/], ["Compresas", /\bbinden\b|compresas/], ["Salvaslips", /slipen?lagen|salvaslip/], ["Crema de manos", /crema de manos|handcreme/],
  ["Pasta de dientes", /pasta (de )?die(n)?tes|zahnpasta|zahncreme/, /nino|kinder|junior/], ["Papel higiénico", /papel higienic|toilettenpapier|klopapier/], ["Papel de aluminio", /alufolie|papel (de )?aluminio/], ["Champú anticaspa", /shampo+o?.*schup+e|anticaspa|head ?& ?shou/], ["Champú", /shampo+o?|champu/, /dusch|showe|kids|nino/], ["Acondicionador", /spulung|acondicionador/, /mund|toilette/], ["Jabón de manos en barra", /(ja[bv]on).*mano.*barra|seifenstuck/]
];
/* platos, dulces y bebidas que solo llevan el ingrediente en el nombre */
const DISH = /eintopf|snack|chips|crisps|riegel|barrita|likor|licor|limonade|\bsoda\b|\beis\b|eiscreme|helado|joghurt|yogur|smoothie|drink|energy|pfanne|gericht|waffel|galleta|keks|croissant|bonbon|caramelo|gummi|sirup|schorle|smalz/;
const GRAIN = [["espelta", /dinkel|espelta/], ["centeno", /roggen|centeno/], ["trigo", /weizen|trigo/]];
/* harinas: cada tipo (405, 550, 630…) va aparte; la marca y el tamaño del paquete dan igual */
function flour(t) {
  if (!/mehl\b|harina/.test(t) || /paniermehl|mehlwurm|mehlig/.test(t)) return "";
  if (/selbsttreib|selbstback|selbstgehend|backfertig|(mit|con) (backpulver|polvo)|leudante|self.?rais/.test(t)) return "Harina leudante";
  const other = /(mais|maiz|reis|arroz|kichererbsen|garbanzo|mandel|almendra|kokos|coco|buchweizen|hafer|avena)/.exec(t); if (other) return "";
  const kind = /\b(405|550|630|812|997|1050|1150|1370|1600|1740)\b/.exec(t)?.[1], g = GRAIN.find(x => x[1].test(t))?.[0];
  if (/vollkorn|integral/.test(t)) return g ? `Harina integral de ${g}` : "";
  if (!kind) return "";
  return `Harina ${g && g !== "trigo" ? `de ${g} ` : ""}${g ? "" : kind === "630" ? "de espelta " : ""}${kind}`;
}
const words = p => key(shown(p.name)).replace(/ß/g, "ss");
/** Nombre de familia que le tocaría a un producto, o "". */
export function guess(p) {
  const t = words(p), f = flour(t); if (f) return f;
  return (!/mehl\b|harina/.test(t) && !DISH.test(t) && R.find(([, yes, no]) => yes.test(t) && !no?.test(t))?.[0]) || "";
}
/* el nombre sin marca ni tamaño: dos productos que se llaman igual también son el mismo */
const bare = p => { let t = words(p); for (const b of key(p.brand).split(/[\s-]+/)) if (b.length > 2) t = t.replaceAll(b, " "); return t.replace(/\b\d+([.,]\d+)?\s*(x\s*\d+)?\s*(kg|g|gr|ml|l|liter|litros?|ud|stuck)?\b/g, " ").replace(/[^\p{L}\p{N}%]+/gu, " ").trim(); };
let last = null, ready = [];
/** Grupos que se pueden hacer con lo que aún va suelto: [{ name, members, grows }]. No guarda nada. */
export function proposals() {
  if (last === all("products")) return ready; last = all("products");
  const by = new Map(), have = new Map([...families()].map(([k, g]) => [k, g.name])), alone = all("products").filter(p => !key(p.tipo));
  const add = (k, name, p) => by.has(k) ? by.get(k).members.push(p) : by.set(k, { key: k, name, members: [p], grows: have.has(k) });
  for (const p of alone) { const g = guess(p), b = bare(p), own = !g && [...have].find(([k]) => `${words(p)} `.startsWith(k + " ")); if (own) add(...own, p); else if (g) add(key(g), have.get(key(g)) || g, p); else if (b.length > 3) add(have.has(b) ? b : "=" + b, have.get(b) || b[0].toUpperCase() + b.slice(1), p); }
  /* con el mismo nombre se respeta cómo lo escribió la persona */
  return ready = [...by.values()].filter(g => g.members.length > 1 || g.grows).map(g => g.key[0] === "=" ? { ...g, name: shown(g.members[0].name) } : g).sort((a, b) => a.name.localeCompare(b.name, "es"));
}
/** Familia que ya existe y en la que encaja un producto nuevo, o "". */
export const fits = p => families().get(key(guess(p)))?.name || "";

/* lo que la persona ya dejó sin juntar no se vuelve a avisar en este móvil, salvo que aparezca otro producto */
const sign = g => g.key + ":" + g.members.map(p => p.id).sort().join();
export const refused = g => mem.get("sueltos", []).includes(sign(g));
export const refuse = (no, yes) => { const out = new Set(yes.map(sign)); mem.set("sueltos", [...new Set([...mem.get("sueltos", []).filter(x => !out.has(x)), ...no.map(sign)])].slice(-300)); };
/** Dónde se enseña: todos los de una familia, en la misma categoría. */
export const shelfOf = p => (familyOf(p)?.members.find(x => x.category) || p).category;
/** «2 marcas», o lo que toque si no todas tienen marca distinta. */
export const kinds = f => { const n = f.members.length, b = new Set(f.members.map(p => key(p.brand)).filter(Boolean)).size; return b === n ? `${n} marcas` : `${n} productos`; };

/* ---------- ¿ya lo tengo? ---------- */
const VAGUE = new Set('bio organic classic original feine feiner fein extra natur premium mini pack und mit ohne aus von der die das con sin para los las del grande pequena pequeno lata bote botella bolsa paquete dose glas'.split(' '));
const bits = s => key(s).replace(/ß/g, 'ss').split(/[^\p{L}\p{N}%]+/u).filter(w => w.length > 2 && !VAGUE.has(w) && !/^\d+(g|gr|kg|ml|l)?$/.test(w)).map(one);
/* el envase habla alemán y la lista está en español: las palabras que más se repiten, a una sola */
const SAME = [['salz', /^(sal|jodsalz|speisesalz)$/], ['oliven', /^aceitun/], ['seife', /^(ja[bv]on|cremeseife)/], ['milch', /^(leche|h-milch|vollmilch)$/], ['tomaten', /^(tomate|tomaten)$/], ['huhn', /^(huhner|hahnchen|pollo)$/], ['lachs', /^(salmon|wildlachs)/], ['gurken', /^(pepinill|gurken)/], ['brot', /^pan$/], ['reiniger', /reinig|^limpia/], ['mundwasser', /^(enjuague|bucal)$/], ['zucker', /^azucar$/], ['linsen', /^lentejas?$/], ['bohnen', /^(alubias?|judias?|frijoles)$/], ['thunfisch', /^(atun|thunfisch)/], ['saft', /^(zumo|jugo)$/], ['kakao', /^cacao$/], ['schokolade', /^(chocolate|schoko)$/], ['honig', /^miel$/], ['essig', /^vinagre$/], ['reis', /^arroz$/], ['mehl', /^harina$/], ['kaffee', /^cafe$/], ['gewurz', /wurzmischung$|^gewurz|^condimento$/], ['mullbeutel', /^basura$/]];
const one = w => SAME.find(([, r]) => r.test(w))?.[0] || w;
/* escrito a mano: vale una letra de diferencia, o que una palabra empiece por la otra */
function alike(a, b) {
  if (a === b) return true; if (Math.min(a.length, b.length) < 5) return false; if (a.startsWith(b) || b.startsWith(a)) return true; if (a[0] !== b[0] || Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, miss = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++miss > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return miss + (a.length - i) + (b.length - j) <= 1;
}
const HOUSE = /^(k[ -]?classic|k[ -]?bio|k-.*|kaufland)/, maker = b => { const k = key(b); return HOUSE.test(k) ? 'kaufland' : k.replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); };
const brandSays = (x, p) => { const a = maker(x.brand), b = maker(p.brand); if (!a) return 0; const name = key(p.name); if (!b) return name.includes(key(x.brand)) ? 1 : 0; return a === b || a.split(' ').some(w => w.length > 3 && b.split(' ').includes(w)) || name.includes(key(x.brand)) ? 1 : -1; };
const inBase = p => p.content > 0 ? { g: [1, 'g'], kg: [1000, 'g'], ml: [1, 'ml'], l: [1000, 'ml'], ud: [1, 'ud'] }[p.measure]?.map((v, i) => i ? v : v * p.content) : null;
/** Lo que ya hay parecido a un producto recién escaneado: { same } puede ser el mismo; { kin } es lo mismo de otra marca o tamaño. */
export function similar(x) {
  const type = guess(x), own = bits(x.brand), W = bits(x.name).filter(w => !own.includes(w)), size = inBase(x), same = [], kin = [];
  for (const p of all("products")) {
    const t = guess(p), B = bits(p.brand), V = bits(p.name).filter(w => !B.includes(w) && !own.includes(w)), hit = W.filter(w => V.some(v => alike(w, v))).length, near = hit / Math.max(1, Math.min(W.length, V.length)), strong = W.some(w => w.length > 3 && V.some(v => alike(w, v)));
    const twin = type && t === type; const b = brandSays(x, p);
    if (!twin && (!strong || near < (b > 0 ? .5 : .6) || type && t && b < 1)) continue;
    const s = inBase(p), other = size && s && (size[1] !== s[1] || Math.abs(size[0] - s[0]) > size[0] * .03), loose = !twin && b < 1 && hit / Math.max(W.length, V.length) < .5;
    (b < 0 || other || loose ? kin : same).push({ p, score: near + (twin ? .5 : 0) + b * .5 + (size && s && !other ? .2 : 0) });
  }
  const best = L => L.sort((a, b) => b.score - a.score).slice(0, 4).map(o => o.p); return { same: best(same), kin: best(kin) };
}
