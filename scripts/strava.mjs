// Acceso a la API de Strava y al token guardado (cifrado) en el repositorio.
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {setTimeout as dormir} from 'node:timers/promises';
import {cifrar, descifrar} from './cifrado.mjs';

export const TOKEN_FILE = '.strava/token.enc.json';

export function necesita(nombre) {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta el secreto ${nombre} en GitHub (Settings → Secrets and variables → Actions).`);
  return v;
}

export async function pedirToken(params) {
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({client_id: necesita('STRAVA_CLIENT_ID'), client_secret: necesita('STRAVA_CLIENT_SECRET'), ...params})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Strava rechazó la petición de token (${r.status}): ${j.message || ''} ${JSON.stringify(j.errors || '')}`);
  return j;
}

export function leerRefreshToken() {
  if (!existsSync(TOKEN_FILE)) return null;
  return descifrar(JSON.parse(readFileSync(TOKEN_FILE, 'utf8')), necesita('STRAVA_CLIENT_SECRET')).refresh_token;
}

export function guardarRefreshToken(token) {
  mkdirSync(dirname(TOKEN_FILE), {recursive: true});
  writeFileSync(TOKEN_FILE, JSON.stringify(cifrar({refresh_token: token}, necesita('STRAVA_CLIENT_SECRET'))) + '\n');
}

// Límites de Strava: por defecto 100 lecturas cada 15 minutos y 1.000 al día.
// Las ventanas de 15 minutos empiezan en :00, :15, :30 y :45 (UTC).
export const uso = {u15: 0, l15: 100, ud: 0, ld: 1000, llamadas: 0};
const limiteMinutos = Number(process.env.MAX_MINUTOS || 75);
const fin = Date.now() + limiteMinutos * 60000;
export const quedaTiempo = (ms = 0) => Date.now() + ms < fin;

export class LimiteStrava extends Error {}

function leerUso(r) {
  const get = (h) => (r.headers && typeof r.headers.get === 'function' ? r.headers.get(h) : null);
  for (const [u, l] of [['x-readratelimit-usage', 'x-readratelimit-limit'], ['x-ratelimit-usage', 'x-ratelimit-limit']]) {
    const uu = get(u), ll = get(l);
    if (uu && ll) {
      const [a, b] = uu.split(',').map(Number), [c, d] = ll.split(',').map(Number);
      if ([a, b, c, d].every(Number.isFinite)) Object.assign(uso, {u15: a, ud: b, l15: c, ld: d});
      return;
    }
  }
}

const hastaVentana = () => {
  const n = new Date();
  return (15 - (n.getUTCMinutes() % 15)) * 60000 - n.getUTCSeconds() * 1000 - n.getUTCMilliseconds() + 5000;
};

async function esperarVentana() {
  const ms = hastaVentana();
  if (!quedaTiempo(ms)) throw new LimiteStrava('No queda tiempo para esperar a la siguiente ventana de Strava.');
  console.log(`Límite de 15 minutos de Strava: espero ${Math.round(ms / 1000)} s…`);
  await dormir(ms);
  uso.u15 = 0;
}

// `reserva`: peticiones que se dejan libres en la ventana (para las imprescindibles).
export async function api(token, ruta, query = {}, {reserva = 0} = {}) {
  if (uso.ud >= uso.ld - 10 - reserva) throw new LimiteStrava('Límite diario de Strava alcanzado.');
  if (uso.u15 >= uso.l15 - 2 - reserva) await esperarVentana();
  for (let intento = 0; intento < 3; intento++) {
    const url = `https://www.strava.com/api/v3${ruta}?${new URLSearchParams(query)}`;
    const r = await fetch(url, {headers: {authorization: `Bearer ${token}`}});
    uso.llamadas++;
    leerUso(r);
    if (r.status === 429) { await esperarVentana(); continue; }
    if (!r.ok) {
      const e = new Error(`GET ${ruta} → ${r.status} ${await r.text().catch(() => '')}`);
      e.status = r.status;
      throw e;
    }
    return r.json();
  }
  throw new LimiteStrava(`Strava sigue limitando las peticiones (${ruta}).`);
}
