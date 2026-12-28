// Descarga tus datos de Strava, los convierte en las tablas que dibuja el panel
// y los publica cifrados en <salida>/data.enc.json.
//
// Uso: node scripts/actualizar-datos.mjs dist
// Secretos: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, PANEL_PASSWORD.
// Opcionales: PANEL_NOMBRE (nombre en la cabecera), PANEL_CARRERAS (calendario de
// próximas carreras), PANEL_FTP (historial de FTP) y PANEL_SEMANA (horas por día
// para el plan de entrenamiento). Ver README.
//
// Entre ejecuciones guarda una caché cifrada (CACHE_FILE) con las actividades y el
// detalle ya procesado de cada una, para no volver a pedirlo y respetar los límites
// de Strava (100 peticiones cada 15 minutos, 1.000 al día). Si la caché se pierde,
// se reconstruye con los datos ya publicados en la web (PAGES_URL).
//
// Los logs de GitHub Actions son públicos: aquí solo se escriben recuentos, nunca
// nombres, identificadores ni datos de actividades.
import {writeFileSync, readFileSync, existsSync, mkdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {cifrar, cifrarPanel, descifrar, aColumnas, deColumnas} from './cifrado.mjs';
import {necesita, pedirToken, leerRefreshToken, guardarRefreshToken, api, uso, quedaTiempo, LimiteStrava} from './strava.mjs';
import {curvaPotencia, potenciaNormalizada, tiempoEnZonas, zonasPotencia, desacoplamiento, durabilidad, ritmoSubidas, SIM_V} from './analisis.mjs';
import {notas, leerPuesto} from './carreras.mjs';
import {sensaciones} from './sensaciones.mjs';
import {clavePublica, leerLugarChat, leerSensacionesChat, leerTokenChat, leerGuiasChat, leerEntrenadorChat} from './sensaciones-chat.mjs';
import {leerCalendario, leerFtp, conFtpStrava, leerSemana, leerAjustes, leerRevision} from './config.mjs';
import {marcarDuplicadas} from './duplicadas.mjs';
import {climaCarrera} from './clima.mjs';
import {leerIntervals} from './intervals.mjs';
import {sesionesWidget, semanaWidget} from './plan-widget.mjs';

const salida = process.argv[2] || 'dist';
const CACHE_FILE = process.env.CACHE_FILE || '.cache/strava.enc.json';
const REPO = process.env.GITHUB_REPOSITORY || 'local';
const DIAS_SEGMENTOS = 60;      // logros de segmentos de los últimos 60 días
const SIM_H = 3.5;              // salidas de 3,5 h o más: fondos (ritmo por mitades y comida), como el control semanal
const DIAS_NOTAS = 42;          // sensaciones de la descripción: últimas 6 semanas
const MAX_DETALLES = Number(process.env.MAX_DETALLES || 400); // peticiones de detalle por ejecución
const MAX_CLIMA = 150;          // consultas de clima por ejecución (Open-Meteo, no Strava)
// Súbelos cuando cambien los campos guardados: fuerzan una descarga completa (ESQUEMA)
// o volver a pedir los streams (DETALLE).
const ESQUEMA = 4;
const DETALLE = 2;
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
const vacia = () => ({v: 2, actividades: {}, completa: null, detalles: {}, segmentos: {}, revisadas: {}, carreras: {}, clima: {}, notas: {}});
let cache = vacia();
if (existsSync(CACHE_FILE)) {
  try {
    const c = descifrar(JSON.parse(readFileSync(CACHE_FILE, 'utf8')), secreto);
    if (c.v === 2) cache = {...vacia(), ...c};
  } catch (e) { console.log(`Caché ilegible, se empieza de cero: ${e.message}`); }
} else if (process.env.PAGES_URL) {
  // Sin caché (caducada o borrada): se recupera el detalle desde los datos publicados.
  try {
    const r = await fetch(`${process.env.PAGES_URL.replace(/\/$/, '')}/data.enc.json`, {cache: 'no-store'});
    if (r.ok) {
      const pub = descifrar(await r.json(), clave).datasets || {};
      const acts = deColumnas(pub.actividades) || [];
      const zzPub = (pub.zonas?.[0]?.w_zonas || []).join(',');
      for (const d of pub.detalles || []) cache.detalles[d.id] = {curva: d.curva, zfc: d.zfc, zw: d.zw, dec: d.dec ?? null, v: d.v || 1, ...(d.zw ? {zz: zzPub} : {})};
      for (const s of pub.segmentos || []) { const {actividad, actividad_nombre, fecha, ...resto} = s; (cache.segmentos[actividad] ||= []).push(resto); cache.revisadas[actividad] = true; }
      for (const a of acts) if (a.prs > 0 && !cache.revisadas[a.id]) cache.revisadas[a.id] = true;
      for (const s of pub.sensaciones || []) { const {id, fecha, ...valores} = s; cache.notas[id] = {s: valores, leida: Date.parse(pub.generado || 0) || 0}; }
      const autos = (pub.ftp_hist || []).filter((f) => f.auto).map((f) => ({ftp: f.ftp, desde: f.desde}));
      if (autos.length) { cache.ftpStrava = autos.pop(); cache.ftpVistos = autos; }
      for (const c of pub.carreras || []) {
        if (c.desc != null) cache.carreras[c.id] = {desc: c.desc, leida: Date.parse(pub.generado || 0) || 0};
        if (c.clima !== undefined) cache.clima[c.id] = c.clima;
      }
      console.log('Caché recuperada desde los datos publicados.');
    }
  } catch (e) { console.log(`No se pudo recuperar la caché publicada: ${e.message}`); }
}
const guardarCache = () => {
  mkdirSync(dirname(CACHE_FILE), {recursive: true});
  writeFileSync(CACHE_FILE, JSON.stringify(cifrar(cache, secreto)));
};

// --- Token ------------------------------------------------------------------
const tok = await pedirToken({grant_type: 'refresh_token', refresh_token: refresh});
if (tok.refresh_token && tok.refresh_token !== refresh) {
  guardarRefreshToken(tok.refresh_token);
  console.log('Strava ha renovado el token; se guarda el nuevo.');
}
const token = tok.access_token;

// --- Perfil y zonas -----------------------------------------------------------
const atleta = await api(token, '/athlete', {}, {reserva: -20});
let zonasApi = null;
try { zonasApi = await api(token, '/athlete/zones', {}, {reserva: -20}); } catch (e) { console.log(`Sin zonas (${e.status || 'error'}).`); }
const zonasFc = (zonasApi?.heart_rate?.zones || []).map((z) => Number(z.min) || 0);
const ftp = Number(atleta.ftp) || null;
const zonasWApi = (zonasApi?.power?.zones || []).map((z) => Number(z.min) || 0);
const zonasW = zonasWApi.length ? zonasWApi : ftp ? zonasPotencia(ftp) : [];
const zonasKey = zonasW.join(',');
// Día (hora de Madrid) en que se vio por primera vez el FTP actual de Strava.
const hoyLocal = new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}).slice(0, 10);
if (ftp && cache.ftpStrava?.ftp !== ftp) {
  if (cache.ftpStrava) console.log('El FTP de Strava ha cambiado: se añade al historial de FTP.');
  // El anterior no se pierde: cada FTP visto en Strava queda en el historial desde su día.
  if (cache.ftpStrava) cache.ftpVistos = [...(cache.ftpVistos || []), cache.ftpStrava];
  cache.ftpStrava = {ftp, desde: hoyLocal};
}

// --- Actividades (completas una vez por semana; si no, solo las recientes) -----
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const fila = (a) => ({
  id: String(a.id),
  ts: Math.round(Date.parse(a.start_date || a.start_date_local) / 1000) || 0,
  fecha: String(a.start_date_local || '').slice(0, 19),
  nombre: a.name || '',
  deporte: a.sport_type || a.type || '',
  km: Math.round((a.distance || 0) / 10) / 100,
  desnivel_m: Math.round(a.total_elevation_gain || 0),
  horas: Math.round((a.moving_time || 0) / 36) / 100,
  // Las entradas manuales de 1 s (km de rodillo apuntados a mano) dan velocidades absurdas.
  vel_kmh: a.average_speed && (a.moving_time || 0) >= 60 ? r1(a.average_speed * 3.6) : null,
  esfuerzo: a.suffer_score ?? null,
  np: a.device_watts && a.weighted_average_watts ? Math.round(a.weighted_average_watts) : null,
  w: a.device_watts && a.average_watts ? Math.round(a.average_watts) : null,
  fc: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
  material: a.gear_id || null,
  kudos: a.kudos_count ?? 0,
  prs: a.pr_count ?? 0,
  manual: !!a.manual,
  rodillo: !!a.trainer,
  // workout_type 11 = carrera en bici, 1 = carrera a pie
  carrera: a.workout_type === 11 || a.workout_type === 1,
  tiempo_s: a.elapsed_time || 0,
  latlng: Array.isArray(a.start_latlng) && a.start_latlng.length === 2 ? [r2(a.start_latlng[0]), r2(a.start_latlng[1])] : null
});

const semana = 7 * 864e5;
const completa = cache.esquema !== ESQUEMA || process.env.DESCARGA_COMPLETA === '1' || !cache.completa ||
  Date.now() - Date.parse(cache.completa) > semana || !Object.keys(cache.actividades).length;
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
console.log(`${completa ? 'Descarga completa' : 'Descarga incremental'}: ${nuevas.length} actividades leídas.`);

// Quita de la caché el detalle de actividades borradas.
for (const k of ['detalles', 'segmentos', 'revisadas', 'carreras', 'clima', 'notas']) {
  for (const id of Object.keys(cache[k])) if (!cache.actividades[id]) delete cache[k][id];
}

// --- Detalle por actividad (streams y segmentos), de la más reciente a la más antigua.
const actividades = Object.values(cache.actividades).sort((a, b) => b.ts - a.ts);
marcarDuplicadas(actividades);
const ahora = Date.now() / 1000;
// Streams desde el 1 de enero de la temporada anterior: curva y zonas de este año y del pasado.
const ventanaStreams = Math.min(Date.UTC(new Date().getUTCFullYear() - 1, 0, 1) / 1000, ahora - 120 * 86400);
const sinPuesto = (c) => { const p = leerPuesto(c?.desc || ''); return p.general == null && p.categoria == null && !p.dnf; };
const releerTodas = process.env.RELEER_CARRERAS === '1';
const tareas = [];
// Carreras primero: son pocas. Las de los últimos 30 días se releen cada 12 h, y en la
// descarga completa semanal se releen las que aún no tienen puesto, por si lo añades después.
for (const a of actividades) {
  if (!a.carrera || a.dup) continue;
  const c = cache.carreras[a.id];
  if (!c || releerTodas || (a.ts >= ahora - 30 * 86400 && Date.now() - (c.leida || 0) > 12 * 3600e3) ||
      (completa && sinPuesto(c) && Date.now() - (c.leida || 0) > 3 * 864e5)) tareas.push({tipo: 'carrera', a});
}
// Sensaciones: la descripción de cada actividad de las últimas 6 semanas se lee una vez, y
// las de los últimos 4 días se releen cada 8 h, por si las escribes al rato de subirla.
for (const a of actividades) {
  if (a.dup || a.ts < ahora - DIAS_NOTAS * 86400) continue;
  if (a.carrera && tareas.some((t) => t.a === a)) continue;   // ya se lee como carrera
  const n = cache.notas[a.id];
  if (!n || (a.ts >= ahora - 4 * 86400 && Date.now() - (n.leida || 0) > 8 * 3600e3)) tareas.push({tipo: 'notas', a});
}
for (const a of actividades) {
  if (a.manual || a.dup) continue;
  // También se vuelven a pedir las salidas con potencia si cambian tus zonas (al cambiar el
  // FTP), para que el tiempo en cada zona se calcule con las zonas nuevas.
  const det = cache.detalles[a.id];
  // Las salidas largas con potencia leídas antes de medir la durabilidad se vuelven a pedir una vez.
  const sinDur = det && ((det.dur === undefined && a.w && a.w * a.horas * 3.6 >= 1800) || (det.simv !== SIM_V && a.w && a.horas >= SIM_H));
  // Con potenciómetro pero sin normalizada de Strava (pasa en algunas salidas de MTB): se
  // vuelve a pedir una vez para calcularla del stream; si no, la carga saldría del pulso.
  const sinNp = det && a.np == null && det.curva && det.np === undefined;
  const conW = a.np != null || det?.np;
  if (a.ts >= ventanaStreams && (a.np != null || a.fc != null) && (det?.v !== DETALLE || sinDur || sinNp || (conW && zonasKey && det.zz !== zonasKey))) tareas.push({tipo: 'streams', a});
  if (a.ts >= ahora - DIAS_SEGMENTOS * 86400 && a.prs > 0 && !cache.revisadas[a.id]) tareas.push({tipo: 'segmentos', a});
}
const pendientesAntes = tareas.length;
// Solo se guardan los valores leídos (rpe, piernas, sueño, ánimo), no el texto.
const leerNotas = (a, d) => { cache.notas[a.id] = {s: sensaciones(d.description || '', d.perceived_exertion), leida: Date.now()}; };
let hechas = 0, errores = 0;
try {
  for (const t of tareas) {
    if (hechas >= MAX_DETALLES || !quedaTiempo(60000)) break;
    if (t.tipo === 'carrera') {
      const d = await api(token, `/activities/${t.a.id}`);
      cache.carreras[t.a.id] = {desc: notas(d.description || ''), leida: Date.now()};
      leerNotas(t.a, d);
    } else if (t.tipo === 'notas') {
      leerNotas(t.a, await api(token, `/activities/${t.a.id}`));
    } else if (t.tipo === 'streams') {
      let s = {};
      try {
        s = await api(token, `/activities/${t.a.id}/streams`, {keys: t.a.horas >= SIM_H ? 'time,watts,heartrate,altitude,distance' : 'time,watts,heartrate', key_by_type: true});
      } catch (e) {
        if (e instanceof LimiteStrava) throw e;
        if (e.status !== 404) errores++;
      }
      const tiempo = s.time?.data || [];
      const det = {v: DETALLE, dur: null, sim: null, ...(t.a.horas >= SIM_H ? {simv: SIM_V} : {}), ...(zonasKey ? {zz: zonasKey} : {})};
      if (s.watts?.data?.length) {
        det.curva = curvaPotencia(tiempo, s.watts.data);
        if (t.a.np == null) { const p = potenciaNormalizada(tiempo, s.watts.data); det.np = p?.np ?? null; det.w = p?.w ?? null; }
        det.dur = durabilidad(tiempo, s.watts.data);
        if (t.a.horas >= SIM_H && s.altitude?.data?.length) det.sim = ritmoSubidas(tiempo, s.watts.data, s.altitude.data, s.distance?.data, s.heartrate?.data);
        if (zonasW.length) det.zw = tiempoEnZonas(tiempo, s.watts.data, zonasW);
        if (s.heartrate?.data?.length) det.dec = desacoplamiento(tiempo, s.watts.data, s.heartrate.data);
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
      // Si es carrera, aprovecha la misma petición para leer su descripción.
      if (t.a.carrera) cache.carreras[t.a.id] = {desc: notas(d.description || ''), leida: Date.now()};
      leerNotas(t.a, d);
    }
    hechas++;
    if (hechas % 25 === 0) { guardarCache(); console.log(`… ${hechas} detalles procesados (uso de Strava: ${uso.u15}/${uso.l15} en 15 min, ${uso.ud}/${uso.ld} hoy)`); }
  }
} catch (e) {
  if (!(e instanceof LimiteStrava)) throw e;
  console.log(e.message);
}
guardarCache();
// Salidas con potencia del stream y sin normalizada de Strava: se usa la calculada aquí.
let npStream = 0;
for (const a of actividades) {
  const d = cache.detalles[a.id];
  if (a.np == null && d?.np) { a.np = d.np; a.w = a.w ?? d.w ?? null; npStream++; }
}
if (npStream) console.log(`Potencia normalizada calculada del stream en ${npStream} salidas.`);
console.log(`Detalle: ${hechas} procesados, ${pendientesAntes - hechas} pendientes para las siguientes ejecuciones${errores ? `, ${errores} con error de Strava` : ''}.`);

// --- Clima de las carreras (Open-Meteo, coordenadas redondeadas a ~10 km) ------
let climas = 0;
for (const a of actividades) {
  if (climas >= MAX_CLIMA || !quedaTiempo(30000)) break;
  if (!a.carrera || a.dup || !a.latlng || !a.ts || !a.tiempo_s) continue;
  const prev = cache.clima[a.id];
  if (prev && (prev.temp != null || Date.now() - (prev.intento || 0) < 7 * 864e5)) continue;
  if (ahora - a.ts < 3 * 86400) continue; // el archivo histórico tarda unos días en tener el dato
  climas++;
  try { cache.clima[a.id] = await climaCarrera(a.latlng, a.ts, a.tiempo_s); }
  catch { cache.clima[a.id] = {temp: null, intento: Date.now()}; }
}
if (climas) { guardarCache(); console.log(`Clima: ${climas} carreras consultadas.`); }

// --- Racha: semanas seguidas (lunes a domingo) con al menos una actividad ------
const lunes = (s) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const atras = (s) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7); return d.toISOString().slice(0, 10); };
const validas = actividades.filter((a) => !a.dup);
const semanas = new Set(validas.map((a) => lunes(a.fecha)));
let sem = lunes(hoyLocal);
const estado = semanas.has(sem) ? 'En curso' : 'Pendiente esta semana';
if (!semanas.has(sem)) sem = atras(sem);
let n = 0, inicio = null;
while (semanas.has(sem)) { n++; inicio = sem; sem = atras(sem); }
const racha = [{semanas: n, desde: inicio || hoyLocal, actividades: inicio ? validas.filter((a) => a.fecha.slice(0, 10) >= inicio).length : 0, estado}];

const material = [...(atleta.bikes || []).map((g) => ({...g, tipo: 'Bici'})), ...(atleta.shoes || []).map((g) => ({...g, tipo: 'Calzado'}))]
  .map((g) => ({id: String(g.id), tipo: g.tipo, nombre: (g.name || g.nickname || '').trim(), km: Math.round((g.distance || 0) / 1000), retirado: !!g.retired}));

const porId = cache.actividades;
const detalles = Object.entries(cache.detalles).filter(([id, d]) => porId[id] && !porId[id].dup && (d.curva || d.zfc || d.zw))
  .map(([id, d]) => ({id, fecha: porId[id].fecha, deporte: porId[id].deporte, curva: d.curva || null, zfc: d.zfc || null, zw: d.zw || null, dec: d.dec ?? null, dur: d.dur?.k2000 ? d.dur : null, sim: d.sim || null, v: d.v || 1}));
const segmentos = Object.entries(cache.segmentos).filter(([id]) => porId[id])
  .flatMap(([id, lista]) => lista.map((s) => ({...s, actividad: id, actividad_nombre: porId[id].nombre, fecha: porId[id].fecha})));

const carreras = actividades.filter((a) => a.carrera && !a.dup).map((a) => {
  const desc = cache.carreras[a.id]?.desc ?? null;
  const cl = cache.clima[a.id];
  return {id: a.id, fecha: a.fecha, nombre: a.nombre, deporte: a.deporte, km: a.km, desnivel_m: a.desnivel_m, tiempo_s: a.tiempo_s,
    horas: a.horas, np: a.np, w: a.w, fc: a.fc, esfuerzo: a.esfuerzo, vel_kmh: a.vel_kmh,
    ...leerPuesto(desc || '', a.nombre), desc, leida: desc != null, clima: cl && cl.temp != null ? cl : null};
});

const sens = Object.entries(cache.notas).filter(([id, n]) => n.s && porId[id] && !porId[id].dup)
  .map(([id, n]) => ({id, fecha: porId[id].fecha, ...n.s}));
// Sensaciones mandadas por el chat (plan/sensaciones.cifrado). La clave pública no es
// secreta: sirve para añadir líneas nuevas. En el log solo van recuentos.
const rutaSensChat = new URL('../plan/sensaciones.cifrado', import.meta.url);
const sensChat = leerSensacionesChat(clave, existsSync(rutaSensChat) ? readFileSync(rutaSensChat, 'utf8') : '');
console.log(`Sensaciones del chat: ${sensChat.filas.length} días${sensChat.malas ? `, ${sensChat.malas} líneas sin descifrar` : ''}. Clave pública: ${clavePublica(clave)}`);
sens.push(...sensChat.filas.filter((s) => s.fecha.slice(0, 10) >= new Date(Date.now() - 56 * 864e5).toISOString().slice(0, 10)));
// Hidratos de la casilla del formulario: van a la salida más larga de ese día y mandan
// sobre lo escrito en Strava.
let hcPuestos = 0;
for (const {dia, hc_g, estomago} of sensChat.hidratos) {
  let mejor = null;
  for (const [id, a] of Object.entries(porId)) if (!a.dup && !a.manual && a.fecha?.slice(0, 10) === dia && a.horas > 0 && (!mejor || a.horas > porId[mejor].horas)) mejor = id;
  if (!mejor) continue;
  let fila = sens.find((s) => s.id === mejor);
  if (!fila) sens.push(fila = {id: mejor, fecha: porId[mejor].fecha});
  if (hc_g) { delete fila.hc_gh; fila.hc_g = hc_g; }
  if (estomago != null) fila.estomago = estomago;
  hcPuestos++;
}
console.log(`Hidratos del formulario: ${hcPuestos} salidas.`);
// Clave pública de Claude para la copia de los hidratos (no es secreta).
const rutaPubClaude = new URL('../plan/clave-claude.pub', import.meta.url);
const pubClaude = existsSync(rutaPubClaude) ? readFileSync(rutaPubClaude, 'utf8').trim() || null : null;
sens.sort((a, b) => a.fecha.localeCompare(b.fecha));
// Token de GitHub del formulario (plan/token.cifrado): va dentro de los datos cifrados
// con la contraseña, nunca en el log (solo si está o no).
const rutaToken = new URL('../plan/token.cifrado', import.meta.url);
const tokenChat = leerTokenChat(clave, existsSync(rutaToken) ? readFileSync(rutaToken, 'utf8') : '');
console.log(`Token del formulario de sensaciones: ${tokenChat ? 'guardado' : 'no hay'}.`);
const rutaLugar = new URL('../plan/lugar.cifrado', import.meta.url);
const lugar = leerLugarChat(clave, existsSync(rutaLugar) ? readFileSync(rutaLugar, 'utf8') : '');
console.log(`Lugar del parte del tiempo: ${lugar ? 'sí' : 'no'}.`);
// Guías del día (comida en los fondos, pesas, material y ritmo de carrera): cifradas en
// plan/guias.cifrado porque llevan datos de salud y de dieta. En el log, solo si están.
const rutaGuias = new URL('../plan/guias.cifrado', import.meta.url);
const guias = leerGuiasChat(clave, existsSync(rutaGuias) ? readFileSync(rutaGuias, 'utf8') : '');
console.log(`Guías del día: ${guias ? 'sí' : 'no'}.`);
// Píldoras del entrenador (revisión de los lunes), cifradas en plan/entrenador.cifrado.
const rutaEntr = new URL('../plan/entrenador.cifrado', import.meta.url);
const entrenador = leerEntrenadorChat(clave, existsSync(rutaEntr) ? readFileSync(rutaEntr, 'utf8') : '');
console.log(`Píldoras del entrenador: ${entrenador.length ? 'sí' : 'no'}.`);

const calendario = leerCalendario(process.env.PANEL_CARRERAS || '');
// plan/ftp.txt: cambios de FTP con su fecha (p. ej. el día siguiente a un test), que
// se suman a PANEL_FTP. El FTP ya es público (widget.json), así que puede ir en claro.
const rutaFtp = new URL('../plan/ftp.txt', import.meta.url);
const textoFtp = existsSync(rutaFtp) ? readFileSync(rutaFtp, 'utf8') : '';
const ftpHist = [...(cache.ftpVistos || []), cache.ftpStrava].reduce((l, v) => conFtpStrava(l, v), leerFtp(`${process.env.PANEL_FTP || ''}\n${textoFtp}`, ftp));
const horasSemana = leerSemana(process.env.PANEL_SEMANA || '');
const rutaAjustes = new URL('../plan/ajustes.txt', import.meta.url);
const textoAjustes = existsSync(rutaAjustes) ? readFileSync(rutaAjustes, 'utf8') : '';
const ajustesPlan = leerAjustes(textoAjustes);

const intervals = await leerIntervals();

const datos = {
  generado: new Date().toISOString(),
  pendientes: pendientesAntes - hechas,
  datasets: {
    actividades: aColumnas(actividades.map(({ts, manual, latlng, ...a}) => a)),
    racha,
    zonas: [{ftp, fc_zonas: zonasFc, w_zonas: zonasW}],
    ftp_hist: ftpHist,
    perfil: [{nombre: atleta.firstname || '', nombre_completo: (process.env.PANEL_NOMBRE || [atleta.firstname, atleta.lastname].filter(Boolean).join(' ')).trim(), peso_kg: atleta.weight ?? null}],
    material,
    detalles,
    segmentos,
    carreras,
    sensaciones: sens,
    intervals: intervals || [],
    sens_chat: [{repo: process.env.GITHUB_REPOSITORY || null, pub: clavePublica(clave), token: tokenChat, pub_claude: pubClaude}],
    lugar: lugar ? [lugar] : [],
    guias: guias ? [guias] : [],
    entrenador,
    calendario,
    semana: [{horas: horasSemana}],
    ajustes: ajustesPlan,
    revision: [{fecha: leerRevision(textoAjustes)}]
  }
};

const sobre = cifrarPanel(datos, clave, REPO);
writeFileSync(join(salida, 'data.enc.json'), JSON.stringify(sobre) + '\n');
// Widget de iPhone «Entreno de hoy»: el widget no puede descifrar, así que se publica
// sin cifrar el FTP actual y la sesión de hoy y de mañana tal como la da el plan del
// panel (fecha, tipo, nombre, duración, carga, qué hacer y vatios), para que el widget
// diga lo mismo que el panel.
let sesiones = [];
try { sesiones = sesionesWidget({...datos.datasets, actividades: actividades.filter((a) => !a.dup)}); } catch (e) { console.log(`Sesiones del widget: no se pudieron calcular (${e.message}).`); }
// La semana en curso para el gráfico del widget: por día, horas y TSS previstos y hechos
// (decidido por Julio el 2026-12-23). Sin nombres, lugares ni pulso.
let semanaW = [];
try { semanaW = semanaWidget({...datos.datasets, actividades: actividades.filter((a) => !a.dup)}); } catch (e) { console.log(`Semana del widget: no se pudo calcular (${e.message}).`); }
writeFileSync(join(salida, 'widget.json'), JSON.stringify({ftp, sesiones, semana: semanaW}) + '\n');
console.log(`Sesiones del widget: ${sesiones.length}. Días de la semana: ${semanaW.length}.`);
console.log(`Datos publicados y cifrados (${Math.round(Buffer.byteLength(sobre.data) / 1024)} KB). Peticiones a Strava: ${uso.llamadas}.`);
