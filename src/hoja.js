// La hoja de Google como almacén de datos.
import { TABLES, decode } from './registros.js';
import { AccessError, AppError } from './errores.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets', DRIVE = 'https://www.googleapis.com/drive/v3';
const DATA = ['Productos', 'Movimientos', 'Config'];
// Los textos van como stringValue: Google nunca los toma por fórmulas, ni quita los ceros de un código de barras.
const cell = v => v === null || v === undefined || v === '' ? {} : { userEnteredValue: typeof v === 'number' ? { numberValue: v } : typeof v === 'boolean' ? { boolValue: v } : { stringValue: String(v) } };
const line = (table, row) => ({ values: TABLES[table].map(c => cell(row[c])) });

export const whoAmI = async call => { const { user } = await call(`${DRIVE}/about?fields=user(displayName,emailAddress)`); return { name: user.displayName || user.emailAddress, email: user.emailAddress }; };
export const sheetUrl = id => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

/** Crea la hoja, privada, en el Drive de quien entra. */
export async function createSheet(call, title) {
  const doc = await call(SHEETS, { method: 'POST', body: { properties: { title, locale: 'es_ES', timeZone: 'Europe/Berlin' }, sheets: Object.keys(TABLES).map((t, i) => ({
    properties: { sheetId: i + 1, title: t, gridProperties: { rowCount: 200, columnCount: TABLES[t].length, frozenRowCount: 1 } },
    data: [{ rowData: [{ values: TABLES[t].map(cell) }, ...(t === 'Config' ? [line(t, { clave: 'app', valor: 'almacen-familiar' }), line(t, { clave: 'version', valor: '1' })] : [])] }]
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
    if (Object.keys(TABLES).some(t => !(t in ids))) throw new AppError('Esa hoja no es del almacén.');
    this.ids = ids; this.canEdit = Boolean(f.capabilities?.canEdit); this.mine = Boolean(f.ownedByMe); return this;
  }
  async read(ranges) {
    const q = ranges.map(r => `ranges=${encodeURIComponent(r)}`).join('&');
    return (await this.call(this.url(`/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS`))).valueRanges.map(v => v.values || []);
  }
  async load() {
    const got = await this.read(DATA), out = { damaged: 0 };
    DATA.forEach((t, i) => { let d; try { d = decode(t, got[i]); } catch (e) { throw new AppError(e.message); } out[t] = d.rows; out.damaged += d.damaged; });
    if (out.Config.find(c => c.clave === 'app')?.valor !== 'almacen-familiar') throw new AppError('Esa hoja no es del almacén.');
    return out;
  }
  /** Las fotos pesan: solo se piden las filas que faltan. */
  async photos(from = 0) {
    const [head, rows = []] = await this.read(['Fotos!1:1', `Fotos!A${from + 2}:${String.fromCharCode(64 + TABLES.Fotos.length)}`]);
    return { rows: decode('Fotos', [head[0], ...rows]).rows, count: from + rows.length };
  }
  /** Una sola petición: Google la aplica entera o no la aplica. */
  async append(items) {
    if (!this.ids) await this.open();
    if (!this.canEdit) throw new AccessError('Con esta cuenta puedes ver el almacén, pero no cambiarlo.');
    const requests = Object.keys(TABLES).map(t => [t, items.filter(x => x.table === t)]).filter(([, l]) => l.length)
      .map(([t, l]) => ({ appendCells: { sheetId: this.ids[t], fields: 'userEnteredValue', rows: l.map(x => line(t, x.row)) } }));
    await this.call(this.url(':batchUpdate'), { method: 'POST', body: { requests } });
  }
  /** Da permiso de edición a un correo. Google no le escribe: el enlace lo manda la persona. */
  share(email) { return this.call(`${DRIVE}/files/${encodeURIComponent(this.id)}/permissions?sendNotificationEmail=false&supportsAllDrives=true&fields=id`, { method: 'POST', body: { type: 'user', role: 'writer', emailAddress: email } }); }
}
