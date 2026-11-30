// Descarga tus datos de Strava, los convierte en las tablas que dibuja el panel
// y los publica cifrados en <salida>/data.enc.json.
//
// Uso: node scripts/actualizar-datos.mjs dist
// Secretos: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, PANEL_PASSWORD.
//
// Entre ejecuciones guarda una caché cifrada (CACHE_FILE) con las actividades y el
// detalle ya procesado de cada una, para no volver a pedirlo y respetar los límites
// de Strava (100 peticiones cada 15 minutos, 1.000 al día).
import {writeFileSync, readFileSync, existsSync, mkdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {cifrar, descifrar} from './cifrado.mjs';
import {necesita, pedirToken, leerRefreshToken, guardarRefreshToken, api, uso, quedaTiempo, LimiteStrava} from './strava.mjs';
import {curvaPotencia, tiempoEnZonas, zonasPotencia} from './analisis.mjs';
import {notas, leerPuesto} from './carreras.mjs';

const salida = process.argv[2] || 'dist';
const CACHE_FILE = process.env.CACHE_FILE || '.cache/strava.enc.json';
const DIAS_SEGMENTOS = 60;     // logros de segmentos de los últimos 60 días
const DIAS_EXTRA_STREAMS = 120; // además de la temporada en curso
const MAX_DETALLES = Number(process.env.MAX_DETALLES || 450); // por ejecución
// Súbelo cuando cambien los campos que se guardan de cada actividad: fuerza una descarga completa.
const ESQUEMA = 3;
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
const secreto = necesita('STRAVA_CLIENT_SECRET');

// --- Caché ------------------------------------------------------------------
let cache = {v: 2, actividades: {}, completa: null, detalles: {}, segmentos: {}, revisadas: {}, carreras: {}};
if (existsSync(CACHE_FILE)) {
  try {
    const c = descifrar(JSON.parse(readFileSync(CACHE_FILE, 'utf8')), secreto);
    if (c.v === 2) cache = c;
    cache.carreras ||= {};
  } catch (e) { console.log(`Caché ilegible, se empieza de cero: ${e.message}`); }
}
const guardarCache = () => {
  mkdirSync(dirname(CACHE_FILE), {recursive: true});
  writeFileSync(CACHE_FILE, JSON.stringify(cifrar(cache, secreto)));
};

// --- Token ------------------------------------------------------------------
const tok = await pedirToken({grant_type: 'refresh_token', refresh_token: refresh});
if (tok.refresh_token && tok.refresh_token !== refresh) {
  guardarRefreshToken(tok.refresh_token);
  console.log('Strava ha renovado el refresh token; se guarda el nuevo.');
}
const token = tok.access_token;

// --- Perfil y zonas -----------------------------------------------------------
const atleta = await api(token, '/athlete', {}, {reserva: -20});
let zonasApi = null;
try { zonasApi = await api(token, '/athlete/zones', {}, {reserva: -20}); } catch (e) { console.log(`Sin zonas: ${e.message}`); }
const zonasFc = (zonasApi?.heart_rate?.zones || []).map((z) => Number(z.min) || 0);
const ftp = Number(atleta.ftp) || null;
const zonasWApi = (zonasApi?.power?.zones || []).map((z) => Number(z.min) || 0);
const zonasW = zonasWApi.length ? zonasWApi : ftp ? zonasPotencia(ftp) : [];

// --- Actividades (completas una vez por semana; si no, solo las recientes) -----
const r1 = (x) => Math.round(x * 10) / 10;
const fila = (a) => ({
  id: String(a.id),
  ts: Math.round(Date.parse(a.start_date || a.start_date_local) / 1000) || 0,
  fecha: String(a.start_date_local || '').slice(0, 19),
  nombre: a.name || '',
  deporte: a.sport_type || a.type || '',
  km: Math.round((a.distance || 0) / 10) / 100,
  desnivel_m: Math.round(a.total_elevation_gain || 0),
  horas: Math.round((a.moving_time || 0) / 36) / 100,
  vel_kmh: a.average_speed ? r1(a.average_speed * 3.6) : null,
  esfuerzo: a.suffer_score ?? null,
  np: a.device_watts && a.weighted_average_watts ? Math.round(a.weighted_average_watts) : null,
  w: a.device_watts && a.average_watts ? Math.round(a.average_watts) : null,
  fc: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
  material: a.gear_id || null,
  kudos: a.kudos_count ?? 0,
  prs: a.pr_count ?? 0,
  manual: !!a.manual,
  // workout_type 11 = carrera en bici, 1 = carrera a pie
  carrera: a.workout_type === 11 || a.workout_type === 1,
  tiempo_s: a.elapsed_time || 0
});

const semana = 7 * 864e5;
const completa = cache.esquema !== ESQUEMA || process.env.DESCARGA_COMPLETA === '1' || !cache.completa || Date.now() - Date.parse(cache.completa) > semana || !Object.keys(cache.actividades).length;
const tsMax = Math.max(0, ...Object.values(cache.actividades).map((a) => a.ts));
const desde = completa ? 0 : tsMax - 45 * 86400;
const nuevas = [];
for (let page = 1; page <= 80; page++) {
  const q = {per_page: 200, page};
  if (desde) q.after = desde;
  const lote = await api(token, '/athlete/activities', q, {reserva: -20});
  nuevas.push(...lote);
  if (lote.length < 200) break;
}
if (completa) {
  cache.actividades = {};
  cache.completa = new Date().toISOString();
  cache.esquema = ESQUEMA;
} else {
  for (const [id, a] of Object.entries(cache.actividades)) if (a.ts >= desde) delete cache.actividades[id];
}
for (const a of nuevas) { const f = fila(a); cache.actividades[f.id] = f; }
console.log(`${completa ? 'Descarga completa' : 'Descarga incremental'}: ${nuevas.length} actividades leídas, ${Object.keys(cache.actividades).length} en total.`);

// Quita de la caché el detalle de actividades borradas.
for (const k of ['detalles', 'segmentos', 'revisadas', 'carreras']) {
  for (const id of Object.keys(cache[k])) if (!cache.actividades[id]) delete cache[k][id];
}

// --- Detalle por actividad (streams y segmentos), de la más reciente a la más antigua.
const actividades = Object.values(cache.actividades).sort((a, b) => b.ts - a.ts);
const ahora = Date.now() / 1000;
const inicioTemporada = Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000;
const ventanaStreams = Math.min(inicioTemporada, ahora - DIAS_EXTRA_STREAMS * 86400);
const tareas = [];
// Carreras primero: son pocas. Las de los últimos 30 días se releen cada 12 h por si
// añades el puesto en la descripción días después.
for (const a of actividades) {
  if (!a.carrera) continue;
  const c = cache.carreras[a.id];
  if (!c || (a.ts >= ahora - 30 * 86400 && Date.now() - (c.leida || 0) > 12 * 3600e3)) tareas.push({tipo: 'carrera', a});
}
for (const a of actividades) {
  if (a.manual) continue;
  if (a.ts >= ventanaStreams && (a.np != null || a.fc != null) && !cache.detalles[a.id]) tareas.push({tipo: 'streams', a});
  if (a.ts >= ahora - DIAS_SEGMENTOS * 86400 && a.prs > 0 && !cache.revisadas[a.id]) tareas.push({tipo: 'segmentos', a});
}
const pendientesAntes = tareas.length;
let hechas = 0;
try {
  for (const t of tareas) {
    if (hechas >= MAX_DETALLES || !quedaTiempo(60000)) break;
    if (t.tipo === 'carrera') {
      const d = await api(token, `/activities/${t.a.id}`);
      cache.carreras[t.a.id] = {desc: notas(d.description || ''), leida: Date.now()};
    } else if (t.tipo === 'streams') {
      let s = {};
      try {
        s = await api(token, `/activities/${t.a.id}/streams`, {keys: 'time,watts,heartrate', key_by_type: true});
      } catch (e) {
        if (e instanceof LimiteStrava) throw e;
        if (e.status !== 404) console.log(`Streams de ${t.a.id}: ${e.message}`);
      }
      const tiempo = s.time?.data || [];
      const det = {};
      if (s.watts?.data?.length) {
        det.curva = curvaPotencia(tiempo, s.watts.data);
        if (zonasW.length) det.zw = tiempoEnZonas(tiempo, s.watts.data, zonasW);
      }
      if (s.heartrate?.data?.length && zonasFc.length) det.zfc = tiempoEnZonas(tiempo, s.heartrate.data, zonasFc);
      cache.detalles[t.a.id] = det;
    } else {
      const d = await api(token, `/activities/${t.a.id}`, {include_all_efforts: true});
      cache.segmentos[t.a.id] = (d.segment_efforts || [])
        .filter((e) => e.pr_rank === 1 || (e.kom_rank && e.kom_rank <= 10))
        .map((e) => ({segmento: e.name || e.segment?.name || '', segmento_id: String(e.segment?.id || ''), tiempo_s: e.elapsed_time,
          distancia_m: Math.round(e.segment?.distance || e.distance || 0), pendiente: e.segment?.average_grade ?? null,
          pr_rank: e.pr_rank ?? null, kom_rank: e.kom_rank ?? null}));
      cache.revisadas[t.a.id] = true;
    }
    hechas++;
    if (hechas % 25 === 0) { guardarCache(); console.log(`… ${hechas} detalles procesados (uso Strava ${uso.u15}/${uso.l15} en 15 min, ${uso.ud}/${uso.ld} hoy)`); }
  }
} catch (e) {
  if (!(e instanceof LimiteStrava)) throw e;
  console.log(e.message);
}
guardarCache();
console.log(`Detalle de actividades: ${hechas} procesadas en esta ejecución, ${pendientesAntes - hechas} pendientes para las siguientes.`);

// --- Racha: semanas seguidas (lunes a domingo) con al menos una actividad ------
const lunes = (s) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const atras = (s) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7); return d.toISOString().slice(0, 10); };
const semanas = new Set(actividades.map((a) => lunes(a.fecha)));
const hoyLocal = new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}).slice(0, 10);
let sem = lunes(hoyLocal);
const estado = semanas.has(sem) ? 'En curso' : 'Pendiente esta semana';
if (!semanas.has(sem)) sem = atras(sem);
let n = 0, inicio = null;
while (semanas.has(sem)) { n++; inicio = sem; sem = atras(sem); }
const racha = [{semanas: n, desde: inicio || hoyLocal, actividades: inicio ? actividades.filter((a) => a.fecha.slice(0, 10) >= inicio).length : 0, estado}];

const material = [...(atleta.bikes || []).map((g) => ({...g, tipo: 'Bici'})), ...(atleta.shoes || []).map((g) => ({...g, tipo: 'Calzado'}))]
  .map((g) => ({id: String(g.id), tipo: g.tipo, nombre: (g.name || g.nickname || '').trim(), km: Math.round((g.distance || 0) / 1000), retirado: !!g.retired}));

const porId = cache.actividades;
const detalles = Object.entries(cache.detalles).filter(([id, d]) => porId[id] && (d.curva || d.zfc || d.zw))
  .map(([id, d]) => ({id, fecha: porId[id].fecha, deporte: porId[id].deporte, curva: d.curva || null, zfc: d.zfc || null, zw: d.zw || null}));
const segmentos = Object.entries(cache.segmentos).filter(([id]) => porId[id])
  .flatMap(([id, lista]) => lista.map((s) => ({...s, actividad: id, actividad_nombre: porId[id].nombre, fecha: porId[id].fecha})));

const carreras = actividades.filter((a) => a.carrera).map((a) => {
  const desc = cache.carreras[a.id]?.desc ?? null;
  return {id: a.id, fecha: a.fecha, nombre: a.nombre, deporte: a.deporte, km: a.km, desnivel_m: a.desnivel_m, tiempo_s: a.tiempo_s,
    ...leerPuesto(desc || '', a.nombre), notas: desc ? desc.split(/\r?\n/).filter(Boolean).slice(0, 3).join(' · ').slice(0, 160) : null, leida: desc != null};
});

const datos = {
  generado: new Date().toISOString(),
  pendientes: pendientesAntes - hechas,
  datasets: {
    actividades: actividades.map(({ts, manual, ...a}) => a),
    racha,
    zonas: [{ftp, fc_zonas: zonasFc, w_zonas: zonasW}],
    perfil: [{nombre: atleta.firstname || '', nombre_completo: (process.env.PANEL_NOMBRE || [atleta.firstname, atleta.lastname].filter(Boolean).join(' ')).trim(), peso_kg: atleta.weight ?? null}],
    material,
    detalles,
    segmentos,
    carreras
  }
};

writeFileSync(join(salida, 'data.enc.json'), JSON.stringify(cifrar(datos, clave)) + '\n');
console.log(`Datos cifrados en ${join(salida, 'data.enc.json')} · racha ${n} semanas · ${detalles.length} actividades con detalle · ${segmentos.length} logros en segmentos · ${carreras.length} carreras (${carreras.filter((c) => c.general || c.categoria).length} con puesto) · ${uso.llamadas} peticiones a Strava.`);
