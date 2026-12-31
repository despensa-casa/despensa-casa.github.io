// La hoja de Google como almacén de datos.
import { TABLES, PHOTO, table } from './registros.js';
import { AccessError, AppError } from './errores.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets', DRIVE = 'https://www.googleapis.com/drive/v3', APP = 'almacen-familiar', VERSION = '2';
// Los textos van como stringValue: Google nunca los toma por fórmulas, ni quita los ceros de un código de barras.
const cell = v => v === null || v === undefined || v === '' ? {} : { userEnteredValue: typeof v === 'number' ? { numberValue: v } : typeof v === 'boolean' ? { boolValue: v } : { stringValue: String(v) } };
const line = (t, row) => ({ values: TABLES[t].map(c => cell(row[c])) });
const last = t => String.fromCharCode(64 + TABLES[t].length);
const FORMAT = { userEnteredFormat: { textFormat: { bold: true } } };

export const whoAmI = async call => { const { user } = await call(`${DRIVE}/about?fields=user(displayName,emailAddress)`); return { name: user.displayName || user.emailAddress, email: user.emailAddress }; };
export const sheetUrl = id => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

/** Crea la hoja, privada, en el Drive de quien entra. */
export async function createSheet(call, title) {
  const doc = await call(SHEETS, { method: 'POST', body: { properties: { title, locale: 'es_ES', timeZone: 'Europe/Berlin' }, sheets: Object.keys(TABLES).map((t, i) => ({
    properties: { sheetId: i + 1, title: t, gridProperties: { rowCount: t === 'Existencias' ? 3000 : 200, columnCount: TABLES[t].length, frozenRowCount: 1 } },
    data: [{ rowData: [{ values: TABLES[t].map(v => ({ ...cell(v), ...FORMAT })) }, ...(t === 'Config' ? [line(t, { clave: 'app', valor: APP }), line(t, { clave: 'version', valor: VERSION })] : [])] }]
  })) } });
  return doc.spreadsheetId;
}
export class Hoja {
  constructor(call, id) { this.call = call; this.id = id; this.ids = null; }
  url(path) { return `${SHEETS}/${encodeURIComponent(this.id)}${path}`; }
  /** Comprueba que esta cuenta puede usar la hoja y que es de esta app. */
  async open() {
    const f = await this.call(`${DRIVE}/files/${encodeURIComponent(this.id)}?fields=trashed,ownedByMe,capabilities(canEdit)&supportsAllDrives=true`);
    if (f.trashed) throw new AccessError('La hoja está en la papelera de Google Drive.');
    const { sheets } = await this.call(this.url('?fields=sheets.properties(sheetId,title)')), ids = Object.fromEntries(sheets.map(s => [s.properties.title, s.properties.sheetId]));
    if ('Productos' in ids && 'Movimientos' in ids && 'Config' in ids) throw new AppError('Esa es la hoja de la prueba pequeña. La app completa usa una hoja nueva.');
    if (Object.keys(TABLES).some(t => !(t in ids))) throw new AppError('Esa hoja no es de la despensa.');
    const conf = table('Config', ...(([h, ...b]) => [h, b])((await this.read(['Config']))[0])), val = k => String(conf.find(c => c.clave === k)?.valor ?? '');
    if (val('app') !== APP) throw new AppError('Esa hoja no es de la despensa.');
    if (val('version') !== VERSION) throw new AppError('La hoja es de otra versión de la app. Cierra la app y vuelve a abrirla para actualizarla.');
    this.ids = ids; this.canEdit = Boolean(f.capabilities?.canEdit); return this;
  }
  async read(ranges) {
    const q = ranges.map(r => `ranges=${encodeURIComponent(r)}`).join('&');
    return (await this.call(this.url(`/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS`))).valueRanges.map(v => v.values || []);
  }
  /** Filas a partir de una, incluida; la fila 1 es la cabecera. */
  async rows(t, from) {
    const [head, body = []] = await this.read([`${t}!1:1`, `${t}!A${from}:${last(t)}`]);
    return table(t, head[0], body);
  }
  changes(from) { return this.rows('Cambios', from); }
  /** Las fotos pesan: solo se piden las filas que faltan. */
  async photos(from) { const R = await this.rows('Fotos', from + 2); return { count: from + R.length, list: R.filter(r => r.id && PHOTO.test(r.datos)).map(r => [String(r.id), r.datos]) }; }
  async send(requests) {
    if (!this.ids) await this.open();
    if (!this.canEdit) throw new AccessError('Con esta cuenta puedes ver la despensa, pero no cambiarla. Pide permiso de editor.');
    await this.call(this.url(':batchUpdate'), { method: 'POST', body: { requests: requests(this.ids) } });
  }
  /** Una sola petición: Google la aplica entera o no la aplica. */
  append(rows) { return this.send(ids => Object.entries(rows).filter(([, l]) => l.length).map(([t, l]) => ({ appendCells: { sheetId: ids[t], fields: 'userEnteredValue', rows: l.map(r => line(t, r)) } }))); }
  /** Tabla para leer la hoja a simple vista. La app nunca lee de ella. */
  list(rows, note) {
    const head = [...TABLES.Existencias]; head[head.length - 1] = note;
    return this.send(ids => [{ updateCells: { range: { sheetId: ids.Existencias }, fields: 'userEnteredValue', rows: [head, ...rows.slice(0, 2900)].map(r => ({ values: r.map(cell) })) } }]);
  }
  /** Da permiso de edición a un correo. Google no le escribe: el enlace lo manda la persona. */
  share(email) { return this.call(`${DRIVE}/files/${encodeURIComponent(this.id)}/permissions?sendNotificationEmail=false&supportsAllDrives=true&fields=id`, { method: 'POST', body: { type: 'user', role: 'writer', emailAddress: email } }); }
}
