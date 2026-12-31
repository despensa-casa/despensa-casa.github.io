// Renueva VERSION en sw.js con el contenido de los archivos que guarda.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), sw = readFileSync(new URL('sw.js', root), 'utf8');
export const files = JSON.parse(/const FILES = (\[.*?\]);/s.exec(sw)[1].replaceAll("'", '"'));
export const current = /const VERSION = '(\w+)'/.exec(sw)[1];
export const expected = () => { const x = createHash('sha256'); for (const f of files) x.update(f).update(readFileSync(new URL(f === './' ? 'index.html' : f, root))); return x.digest('hex').slice(0, 16); };
if (process.argv[1]?.endsWith('version.js')) { writeFileSync(new URL('sw.js', root), sw.replace(/const VERSION = '\w+'/, `const VERSION = '${expected()}'`)); console.log(expected()); }
