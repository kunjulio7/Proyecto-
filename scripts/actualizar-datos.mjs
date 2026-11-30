// Descarga tus datos de Strava, los convierte en las tablas que dibuja el panel
// y los publica cifrados en <salida>/data.enc.json.
//
// Uso: node scripts/actualizar-datos.mjs dist
// Secretos: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, PANEL_PASSWORD.
import {writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {cifrar} from './cifrado.mjs';
import {necesita, pedirToken, leerRefreshToken, guardarRefreshToken, api} from './strava.mjs';

const salida = process.argv[2] || 'dist';
const AÑOS = 3; // temporada actual y las dos anteriores
mkdirSync(salida, {recursive: true});

writeFileSync(join(salida, 'config.json'), JSON.stringify({
  client_id: process.env.STRAVA_CLIENT_ID || null,
  repo: process.env.GITHUB_REPOSITORY || null
}) + '\n');

const refresh = leerRefreshToken();
if (!refresh) {
  console.log('Strava aún no está conectado: se publica la web sin datos. Abre conectar.html para conectarlo.');
  process.exit(0);
}
const clave = necesita('PANEL_PASSWORD');

const tok = await pedirToken({grant_type: 'refresh_token', refresh_token: refresh});
if (tok.refresh_token && tok.refresh_token !== refresh) {
  guardarRefreshToken(tok.refresh_token);
  console.log('Strava ha renovado el refresh token; se guarda el nuevo.');
}
const token = tok.access_token;

const atleta = await api(token, '/athlete');
let zonas = null;
try { zonas = await api(token, '/athlete/zones'); } catch (e) { console.log(`Sin zonas: ${e.message}`); }

const hoy = new Date();
const desde = Date.UTC(hoy.getUTCFullYear() - (AÑOS - 1), 0, 1) / 1000;
const brutas = [];
for (let page = 1; page < 60; page++) {
  const lote = await api(token, '/athlete/activities', {after: desde, per_page: 200, page});
  brutas.push(...lote);
  if (lote.length < 200) break;
}
console.log(`${brutas.length} actividades descargadas desde ${new Date(desde * 1000).toISOString().slice(0, 10)}.`);

const r1 = (x) => Math.round(x * 10) / 10;
const actividades = brutas.map((a) => ({
  id: String(a.id),
  fecha: String(a.start_date_local || '').slice(0, 19),
  nombre: a.name || '',
  deporte: a.sport_type || a.type || '',
  km: Math.round((a.distance || 0) / 10) / 100,
  desnivel_m: Math.round(a.total_elevation_gain || 0),
  horas: Math.round((a.moving_time || 0) / 36) / 100,
  vel_kmh: a.average_speed ? r1(a.average_speed * 3.6) : null,
  esfuerzo: a.suffer_score ?? null,
  np: a.device_watts && a.weighted_average_watts ? Math.round(a.weighted_average_watts) : null,
  kudos: a.kudos_count ?? 0,
  prs: a.pr_count ?? 0
})).sort((a, b) => b.fecha.localeCompare(a.fecha));

// Racha: semanas seguidas (lunes a domingo) con al menos una actividad.
const lunes = (s) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const semanas = new Set(actividades.map((a) => lunes(a.fecha)));
const hoyLocal = new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}).slice(0, 10);
let semana = lunes(hoyLocal);
const estado = semanas.has(semana) ? 'En curso' : 'Pendiente esta semana';
if (!semanas.has(semana)) { const d = new Date(semana + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7); semana = d.toISOString().slice(0, 10); }
let n = 0, inicio = null;
while (semanas.has(semana)) { n++; inicio = semana; const d = new Date(semana + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7); semana = d.toISOString().slice(0, 10); }
const racha = [{semanas: n, desde: inicio || hoyLocal, actividades: inicio ? actividades.filter((a) => a.fecha.slice(0, 10) >= inicio).length : 0, estado}];

const material = [...(atleta.bikes || []).map((g) => ({...g, tipo: 'Bici'})), ...(atleta.shoes || []).map((g) => ({...g, tipo: 'Calzado'}))]
  .map((g) => ({id: String(g.id), tipo: g.tipo, nombre: (g.name || g.nickname || '').trim(), km: Math.round((g.distance || 0) / 1000), retirado: !!g.retired}));

const datos = {
  generado: new Date().toISOString(),
  datasets: {
    actividades,
    racha,
    zonas: [{ftp: atleta.ftp ?? null, fc_zonas: zonas?.heart_rate?.zones ?? null}],
    perfil: [{nombre: atleta.firstname || '', peso_kg: atleta.weight ?? null}],
    material
  }
};

writeFileSync(join(salida, 'data.enc.json'), JSON.stringify(cifrar(datos, clave)) + '\n');
console.log(`Datos cifrados en ${join(salida, 'data.enc.json')} · racha ${n} semanas · ${material.length} piezas de material.`);
