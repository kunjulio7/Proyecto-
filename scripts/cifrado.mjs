// Cifrado AES-256-GCM con clave derivada de una contraseña (PBKDF2-SHA256).
// El formato es el mismo que descifra site/app.js con WebCrypto.
//
// v1: sal aleatoria en cada cifrado, JSON sin comprimir (lo usa el token).
// v2: JSON comprimido con gzip antes de cifrar y sal fija por panel. La sal fija
//     permite que el navegador guarde la clave ya derivada (no extraíble) en lugar
//     de la contraseña, y solo cambia el IV, que es aleatorio en cada publicación.
import {randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv, createHash} from 'node:crypto';
import {gzipSync, gunzipSync} from 'node:zlib';

const ITER_V1 = 310000;
export const ITER_V2 = 600000;

export const salPanel = (id) => createHash('sha256').update(`panel-entrenamiento:${id}`).digest().subarray(0, 16);

function aes(datos, key) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  return {iv, data: Buffer.concat([c.update(datos), c.final(), c.getAuthTag()])};
}

export function cifrar(objeto, clave) {
  const salt = randomBytes(16);
  const {iv, data} = aes(Buffer.from(JSON.stringify(objeto), 'utf8'), pbkdf2Sync(clave, salt, ITER_V1, 32, 'sha256'));
  return {v: 1, iter: ITER_V1, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64')};
}

// Cifrado del panel: comprime y cifra con la sal fija de `id` (p. ej. "usuario/repo").
export function cifrarPanel(objeto, clave, id) {
  const salt = salPanel(id);
  const {iv, data} = aes(gzipSync(Buffer.from(JSON.stringify(objeto), 'utf8'), {level: 9}), pbkdf2Sync(clave, salt, ITER_V2, 32, 'sha256'));
  return {v: 2, gz: true, iter: ITER_V2, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64')};
}

export function descifrar(sobre, clave) {
  const key = pbkdf2Sync(clave, Buffer.from(sobre.salt, 'base64'), sobre.iter, 32, 'sha256');
  const todo = Buffer.from(sobre.data, 'base64');
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(sobre.iv, 'base64'));
  d.setAuthTag(todo.subarray(todo.length - 16));
  let plano = Buffer.concat([d.update(todo.subarray(0, todo.length - 16)), d.final()]);
  if (sobre.gz) plano = gunzipSync(plano);
  return JSON.parse(plano.toString('utf8'));
}

// Actividades por columnas: [{a:1,b:2},{a:3,b:4}] → {cols:['a','b'], rows:[[1,2],[3,4]]}.
// Ahorra repetir los nombres de los campos en miles de filas.
export function aColumnas(filas) {
  const cols = [...new Set(filas.flatMap((f) => Object.keys(f)))];
  return {cols, rows: filas.map((f) => cols.map((c) => (f[c] === undefined ? null : f[c])))};
}

export function deColumnas(t) {
  if (!t || !Array.isArray(t.cols)) return t;
  return t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]])));
}
