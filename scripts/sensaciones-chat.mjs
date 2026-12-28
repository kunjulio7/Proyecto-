// Sensaciones que mandas por el chat (días sin actividad o notas del día), guardadas
// cifradas en plan/sensaciones.cifrado. Cada línea es un mensaje cifrado aparte, así
// se pueden añadir sin descifrar lo anterior:
//   - La clave privada (X25519) se deriva de PANEL_PASSWORD; solo el workflow la tiene.
//   - La clave pública no es secreta: el workflow la escribe en el log y con ella se
//     cifra cada línea nueva: node scripts/sensaciones-chat.mjs cifrar <pública> "texto"
// El texto de cada línea es "AAAA-MM-DD | piernas 2 · energía 5 · sueño 6".
import {createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes} from 'node:crypto';
import {leerHidratos, leerSensaciones} from './sensaciones.mjs';

const PKCS8 = Buffer.from('302e020100300506032b656e04220420', 'hex');
const SPKI = Buffer.from('302a300506032b656e032100', 'hex');
const INFO = 'pe-sensaciones-chat';

const privadaDe = (password) => createPrivateKey({key: Buffer.concat([PKCS8, Buffer.from(hkdfSync('sha256', String(password), 'pe-sensaciones', 'x25519', 32))]), format: 'der', type: 'pkcs8'});
const crudaPub = (k) => (k.type === 'public' ? k : createPublicKey(k)).export({format: 'der', type: 'spki'}).subarray(-32);
const pubDe = (b64) => createPublicKey({key: Buffer.concat([SPKI, Buffer.from(b64, 'base64')]), format: 'der', type: 'spki'});
const claveAes = (secreto, epk) => Buffer.from(hkdfSync('sha256', secreto, epk, INFO, 32));

export const clavePublica = (password) => crudaPub(privadaDe(password)).toString('base64');

export function cifrarLinea(publica, texto) {
  const {privateKey, publicKey} = generateKeyPairSync('x25519');
  const epk = crudaPub(publicKey), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', claveAes(diffieHellman({privateKey, publicKey: pubDe(publica)}), epk), iv);
  const ct = Buffer.concat([c.update(String(texto), 'utf8'), c.final(), c.getAuthTag()]);
  return [epk, iv, ct].map((b) => b.toString('base64')).join('.');
}

export function descifrarLinea(password, linea) {
  const [epk, iv, ct] = String(linea).trim().split('.').map((s) => Buffer.from(s, 'base64'));
  const d = createDecipheriv('aes-256-gcm', claveAes(diffieHellman({privateKey: privadaDe(password), publicKey: pubDe(epk.toString('base64'))}), epk), iv);
  d.setAuthTag(ct.subarray(-16));
  return Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]).toString('utf8');
}

// Devuelve [{id, fecha, nombre, ...sensaciones}] (en cada dato manda la última nota del día) y
// los gramos de hidratos de la salida de cada día, aparte ({dia, hc_g}), para que una
// nota solo de hidratos no borre las sensaciones de ese día ni al revés.
// Las líneas que no se pueden descifrar se cuentan y se saltan.
export function leerSensacionesChat(password, texto = '') {
  const porDia = new Map(), hcDia = new Map();
  let malas = 0;
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    let claro;
    try { claro = descifrarLinea(password, l); } catch { malas++; continue; }
    const m = claro.match(/^\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(.*)$/s);
    const s = m && leerSensaciones(m[2]);
    // Varias notas del mismo día se juntan; en cada dato manda la última.
    if (s) porDia.set(m[1], {...porDia.get(m[1]), id: `chat-${m[1]}`, fecha: `${m[1]}T09:00:00`, nombre: 'Nota del día', ...s});
    const hc = m && leerHidratos(m[2]);
    if (hc?.hc_g || s?.estomago != null) hcDia.set(m[1], {...hcDia.get(m[1]), dia: m[1], ...(hc?.hc_g ? {hc_g: hc.hc_g} : {}), ...(s?.estomago != null ? {estomago: s.estomago} : {})});
  }
  return {filas: [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)), malas,
    hidratos: [...hcDia.values()].sort((a, b) => a.dia.localeCompare(b.dia))};
}

// Token de GitHub del formulario, guardado cifrado igual (plan/token.cifrado, línea
// "token | github_pat_…") para que el panel lo reparta a cualquier dispositivo que lo
// abra con la contraseña. Devuelve el de la última línea válida, o null.
export const TOKEN_RE = /^(github_pat_|ghp_)\w{20,}$/;
export function leerTokenChat(password, texto = '') {
  let token = null;
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    try {
      const m = descifrarLinea(password, l).match(/^token\s*\|\s*(\S+)\s*$/);
      if (m && TOKEN_RE.test(m[1])) token = m[1];
    } catch { /* línea de otra contraseña: se salta */ }
  }
  return token;
}

// Lugar del parte del tiempo de «Hoy» (plan/lugar.cifrado, línea
// "lugar | Nombre | lat | lon"): cifrado para no dejar en el repo público dónde entrenas.
export function leerLugarChat(password, texto = '') {
  let lugar = null;
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    try {
      const [k, nombre, lat, lon] = descifrarLinea(password, l).split('|').map((x) => x.trim());
      if (k === 'lugar' && nombre && Math.abs(+lat) <= 90 && Math.abs(+lon) <= 180 && lat !== '' && lon !== '') lugar = {nombre, lat: +lat, lon: +lon};
    } catch { /* línea de otra contraseña: se salta */ }
  }
  return lugar;
}

// Guías del día para «Hoy» (plan/guias.cifrado, línea "guias | {json}"): qué comer en
// los fondos, la sesión de pesas, el material antes de una carrera y el ritmo de la
// Gigante. Llevan datos de salud y de dieta, así que van cifradas. La última línea válida
// manda: para cambiar una guía se añade una línea nueva con el JSON entero.
export function leerGuiasChat(password, texto = '') {
  let guias = null;
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    try {
      const m = descifrarLinea(password, l).match(/^guias\s*\|\s*(\{.*\})\s*$/s);
      const g = m && JSON.parse(m[1]);
      if (g && typeof g === 'object' && !Array.isArray(g)) guias = g;
    } catch { /* línea de otra contraseña o JSON roto: se salta */ }
  }
  return guias;
}

// Copia de los hidratos para Claude (plan/hidratos-claude.cifrado): el formulario cifra
// también "AAAA-MM-DD | hc 300 g" con la clave pública de plan/clave-claude.pub. La
// secreta está fuera del repo, en los archivos del proyecto; con ella Claude lee los
// gramos sin la contraseña del panel. Devuelve [{dia, hc_g}], la última del día manda.
export function leerHidratosClaude(secreto, texto = '') {
  const porDia = new Map();
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    try {
      const m = descifrarLinea(secreto, l).match(/^\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(.*)$/s);
      const hc = m && leerHidratos(m[2]), s = m && leerSensaciones(m[2]);
      if (hc?.hc_g || s?.estomago != null) porDia.set(m[1], {...porDia.get(m[1]), dia: m[1], ...(hc?.hc_g ? {hc_g: hc.hc_g} : {}), ...(s?.estomago != null ? {estomago: s.estomago} : {})});
    } catch { /* línea de otra clave: se salta */ }
  }
  return [...porDia.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}

// Píldoras del entrenador (plan/entrenador.cifrado, línea "entrenador | {json}" con
// {fecha, pildoras: [{tipo: mejora|bien|ojo, titulo, texto}]}): las escribe la revisión de
// cada lunes. Devuelve las dos últimas tandas válidas, la más nueva primero.
export function leerEntrenadorChat(password, texto = '') {
  const tandas = [];
  for (const l of String(texto).split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
    try {
      const m = descifrarLinea(password, l).match(/^entrenador\s*\|\s*(\{.*\})\s*$/s);
      const e = m && JSON.parse(m[1]);
      if (e && /^\d{4}-\d{2}-\d{2}$/.test(e.fecha) && Array.isArray(e.pildoras)) tandas.push({fecha: e.fecha, pildoras: e.pildoras.filter((p) => p && p.texto).slice(0, 8)});
    } catch { /* línea de otra contraseña o JSON roto: se salta */ }
  }
  return tandas.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 2);
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'cifrar') {
  console.log(cifrarLinea(process.argv[3], process.argv.slice(4).join(' ')));
}
// node scripts/sensaciones-chat.mjs hidratos <archivo con la clave de Claude> plan/hidratos-claude.cifrado
if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'hidratos') {
  const {readFileSync, existsSync} = await import('node:fs');
  const ruta = process.argv[4] || new URL('../plan/hidratos-claude.cifrado', import.meta.url);
  for (const {dia, hc_g, estomago} of leerHidratosClaude(readFileSync(process.argv[3], 'utf8').trim(), existsSync(ruta) ? readFileSync(ruta, 'utf8') : '')) console.log(`${dia}\t${hc_g ? `${hc_g} g` : '—'}${estomago != null ? `\testómago ${estomago}` : ''}`);
}
// node scripts/sensaciones-chat.mjs entrenador <pública> entrenador.json >> plan/entrenador.cifrado
if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'entrenador') {
  const {readFileSync} = await import('node:fs');
  console.log(cifrarLinea(process.argv[3], `entrenador | ${JSON.stringify(JSON.parse(readFileSync(process.argv[4], 'utf8')))}`));
}
// node scripts/sensaciones-chat.mjs guias <pública> guias.json >> plan/guias.cifrado
if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'guias') {
  const {readFileSync} = await import('node:fs');
  console.log(cifrarLinea(process.argv[3], `guias | ${JSON.stringify(JSON.parse(readFileSync(process.argv[4], 'utf8')))}`));
}
