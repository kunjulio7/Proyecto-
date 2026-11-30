// Acceso a la API de Strava y al token guardado (cifrado) en el repositorio.
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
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

export async function api(token, ruta, query = {}) {
  const url = `https://www.strava.com/api/v3${ruta}?${new URLSearchParams(query)}`;
  const r = await fetch(url, {headers: {authorization: `Bearer ${token}`}});
  if (!r.ok) {
    const e = new Error(`GET ${ruta} → ${r.status} ${await r.text().catch(() => '')}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}
