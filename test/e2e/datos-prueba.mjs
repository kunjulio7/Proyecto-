// Datos inventados con la misma forma que publica scripts/actualizar-datos.mjs, para probar
// la web en un navegador sin Strava ni la contraseña real. Deterministas (semilla fija).
import {DURACIONES, zonasPotencia} from '../../scripts/analisis.mjs';
import {leerCalendario, leerFtp, SEMANA_DEFECTO} from '../../scripts/config.mjs';
import {leerPuesto} from '../../scripts/carreras.mjs';

let semilla = 42;
const rnd = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const r2 = (x) => Math.round(x * 100) / 100;
const dia = (d) => d.toISOString().slice(0, 10);

// `hoy`: AAAA-MM-DD del último día con datos. `vacio`: sin actividades (usuario nuevo).
// Respuesta inventada de Open-Meteo (dos días desde `dia`, horas locales).
export function tiempoPrueba(dia) {
  const dias = [dia, new Date(Date.parse(`${dia}T12:00:00Z`) + 864e5).toISOString().slice(0, 10)];
  const time = dias.flatMap((d) => Array.from({length: 24}, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`));
  const h = (t) => +t.slice(11, 13);
  return {
    hourly: {time, temperature_2m: time.map((t) => 4 + 10 * Math.sin(Math.PI * Math.max(0, h(t) - 6) / 18)), precipitation_probability: time.map((t) => (h(t) > 16 ? 70 : 10)),
      precipitation: time.map(() => 0), wind_speed_10m: time.map(() => 12), wind_gusts_10m: time.map((t) => (h(t) > 14 ? 55 : 25)), weather_code: time.map(() => 2)},
    daily: {time: dias, weather_code: [2, 61], temperature_2m_max: [14, 11], temperature_2m_min: [2, 5], precipitation_probability_max: [70, 80],
      wind_speed_10m_max: [20, 15], wind_gusts_10m_max: [55, 30], sunrise: dias.map((d) => `${d}T08:10`), sunset: dias.map((d) => `${d}T17:45`)}
  };
}
export const TOKEN_PRUEBA = 'github_pat_' + 'prueba0123'.repeat(4);
export function datosPrueba({hoy = '2026-12-01', anios = 4, vacio = false} = {}) {
  semilla = 42;
  const fin = new Date(hoy + 'T00:00:00Z');
  const ini = new Date(Date.UTC(fin.getUTCFullYear() - anios + 1, 0, 1));
  const ftp = 290;
  const acts = [], detalles = [], sens = [], carreras = [], segmentos = [];
  let n = 1000;
  for (let d = new Date(ini); d <= fin && !vacio; d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = (d.getUTCDay() + 6) % 7;
    if (dow === 0 || dow === 4 || rnd() < 0.12) continue;
    const largo = dow >= 5;
    const horas = r2(largo ? 2.5 + rnd() * 3 : 1 + rnd() * 0.8);
    const iF = largo ? 0.68 + rnd() * 0.08 : 0.7 + rnd() * 0.15;
    const np = Math.round(ftp * iF), km = r2(horas * (largo ? 24 : 28));
    const deporte = rnd() < 0.15 ? 'VirtualRide' : rnd() < 0.5 ? 'MountainBikeRide' : 'GravelRide';
    const id = String(n++), fecha = `${dia(d)}T${largo ? '08' : '18'}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}:00`;
    acts.push({id, fecha, nombre: largo ? 'Ruta larga' : 'Entreno', deporte, km, desnivel_m: Math.round(km * (deporte === 'VirtualRide' ? 5 : 15)),
      horas, vel_kmh: r2(km / horas), esfuerzo: Math.round(horas * 100 * iF * iF), np, w: np - 15, fc: Math.round(130 + iF * 25),
      material: deporte === 'VirtualRide' ? null : 'b1', kudos: Math.floor(rnd() * 20), prs: rnd() < 0.1 ? 1 : 0, rodillo: deporte === 'VirtualRide',
      carrera: false, tiempo_s: Math.round(horas * 3600 * 1.08), dup: false});
    if (d >= new Date(fin - 400 * 864e5)) {
      const curva = {};
      for (const s of DURACIONES) if (s <= horas * 3600) curva[s] = Math.round(ftp * (1 + 2.2 * Math.exp(-s / 40) + 0.35 * Math.exp(-s / 600)) * (s > 3600 ? 0.95 - (s - 3600) / 80000 : 1) * (0.85 + rnd() * 0.15));
      const zw = zonasPotencia(ftp).map((_, i) => Math.round(horas * 3600 * [0.2, 0.45, 0.2, 0.08, 0.04, 0.02, 0.01][i]));
      const kj = Math.round((np - 15) * horas * 3.6);
      const dur = kj >= 2000 ? {kj, k2000: {300: Math.round(curva[300] * (0.82 + rnd() * 0.12)), 1200: Math.round(curva[1200] * (0.85 + rnd() * 0.12))},
        ...(kj >= 3000 ? {k3000: {300: Math.round(curva[300] * (0.78 + rnd() * 0.12)), 1200: Math.round(curva[1200] * (0.8 + rnd() * 0.12))}} : {})} : null;
      detalles.push({id, fecha, deporte, curva, zfc: [0.1, 0.5, 0.3, 0.08, 0.02].map((p) => Math.round(p * horas * 3600)), zw, dec: horas >= 1 ? r2(1 + rnd() * 8) : null, dur, sim: horas >= 4 ? {s1: Math.round(205 + rnd() * 40), s2: Math.round(180 + rnd() * 35), h1: 150, h2: Math.round(140 + rnd() * 15), t1: 2400, t2: 2000} : null, v: 2});
      if (horas >= 4 && rnd() < 0.6) sens.push({id, fecha, hc_gh: Math.round(50 + rnd() * 40), ...(rnd() < 0.7 ? {estomago: Math.round(3 + rnd() * 7)} : {})});
    }
    if (d >= new Date(fin - 90 * 864e5) && rnd() < 0.6) sens.push({id, fecha, rpe: 3 + Math.floor(rnd() * 6), piernas: 3 + Math.floor(rnd() * 6), ...(rnd() < 0.5 ? {sueno: 5 + Math.floor(rnd() * 4)} : {sueno_h: 6 + Math.floor(rnd() * 3)})});
    if (acts.at(-1).prs) segmentos.push({segmento: 'Puerto de prueba', segmento_id: '77', tiempo_s: 600 + Math.floor(rnd() * 200), distancia_m: 3200, pendiente: 6.1, pr_rank: 1, kom_rank: null, actividad: id, actividad_nombre: acts.at(-1).nombre, fecha});
  }
  // Carreras (Gigante cada junio, una vuelta por etapas, una B).
  const carrera = (fecha, nombre, horas, desc, extra = {}) => {
    if (vacio || fecha.slice(0, 10) > hoy) return;
    const id = String(n++), km = r2(horas * 19), np = Math.round(ftp * 0.72);
    const a = {id, fecha, nombre, deporte: 'MountainBikeRide', km, desnivel_m: Math.round(km * 28), horas, vel_kmh: r2(km / horas), esfuerzo: Math.round(horas * 70), np, w: np - 20, fc: 150,
      material: 'b1', kudos: 40, prs: 0, rodillo: false, carrera: true, tiempo_s: Math.round(horas * 3600 * 1.05), dup: false, ...extra};
    acts.push(a);
    carreras.push({id, fecha, nombre, deporte: a.deporte, km, desnivel_m: a.desnivel_m, tiempo_s: a.tiempo_s, horas, np, w: a.w, fc: a.fc, esfuerzo: a.esfuerzo, vel_kmh: a.vel_kmh,
      ...leerPuesto(desc || '', nombre), desc, leida: desc != null, clima: {temp: 24, max: 31, viento: 12, lluvia: 0}});
  };
  for (let y = ini.getUTCFullYear(); y <= fin.getUTCFullYear(); y++) {
    carrera(`${y}-06-0${(y % 3) + 4}T06:00:00`, `Gigante de Piedra ${y}`, 10.5 + (y % 2), `General ${30 - (y % 5)} de 400 · categoría ${8 + (y % 3)}`);
    for (let e = 1; e <= 3; e++) carrera(`${y}-04-0${e + 2}T09:00:00`, `Vuelta Ibiza etapa ${e}`, 3.4, `general ${20 + e}`);
    carrera(`${y}-05-02T07:00:00`, `Small ${y}`, 6, null);
  }
  // Una actividad duplicada (no debe sumar).
  if (!vacio) acts.push({...acts.at(-5), id: String(n++), dup: true});
  acts.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const cols = acts.length ? Object.keys(acts[0]) : ['id', 'fecha'];
  const yH = fin.getUTCFullYear();
  const yC = hoy.slice(5) <= '06-05' ? yH : yH + 1;   // temporada del calendario: la próxima Gigante
  return {
    generado: `${hoy}T19:30:00.000Z`,
    pendientes: 0,
    datasets: {
      actividades: {cols, rows: acts.map((a) => cols.map((c) => a[c]))},
      racha: [{semanas: vacio ? 0 : 12, desde: hoy, actividades: vacio ? 0 : 40, estado: 'En curso'}],
      zonas: [{ftp, fc_zonas: [0, 120, 140, 155, 170], w_zonas: zonasPotencia(ftp)}],
      ftp_hist: leerFtp(`${yH - 2}-01-01=260; ${yH - 1}-03-01=275; ${yH}-02-01=290`, ftp),
      perfil: [{nombre: 'Prueba', nombre_completo: 'Ciclista de Prueba', peso_kg: 72}],
      material: [{id: 'b1', tipo: 'Bici', nombre: 'MTB de prueba', km: 12000, retirado: false}, {id: 'b2', tipo: 'Bici', nombre: 'Gravel vieja', km: 8000, retirado: true}],
      intervals: vacio ? [] : Array.from({length: 200}, (_, i) => {
        const d = new Date(Date.parse(hoy + 'T00:00:00Z') - (199 - i) * 864e5).toISOString().slice(0, 10);
        return {fecha: d, ctl: 40 + i / 10, atl: 45 + (i % 9), eftp: i === 190 ? 288 : null, vfc: 55 + (i % 5), fc_reposo: 48, sueno_h: 7, sueno_nota: null, peso: 71.5};
      }),
      detalles, segmentos, carreras, sensaciones: sens, sens_chat: [{repo: 'prueba/panel', pub: 'JQ2Xn9uvc8C4dYqVK7F//lwLDhR2Xq63qGwmpgHc32c=', token: TOKEN_PRUEBA}],
      lugar: [{nombre: 'Pueblo de Prueba', lat: 40, lon: -0.1}],
      entrenador: vacio ? [] : [
        {fecha: '2026-11-30', pildoras: [{tipo: 'mejora', titulo: 'Sube los puertos más suave', texto: 'Texto de prueba de una píldora larga para ver cómo se parte en varias líneas en el móvil.'}, {tipo: 'bien', titulo: 'Sweet spot en zona', texto: 'Prueba.'}, {tipo: 'ojo', texto: 'Píldora sin título.'}]},
        {fecha: '2026-11-23', pildoras: [{tipo: 'mejora', titulo: 'Anterior', texto: 'Prueba anterior.'}]}
      ],
      // Guías inventadas con la forma de plan/guias.cifrado: algo sale cada día.
      guias: [{
        comida: {meses: [{desde: '1900-01-01', horas: 5, bidones: '3 de 50 g y 1 de agua', solido: '3 rebanadas y 150 g de membrillo', total: 340, mezcla: '35 g de maltodextrina, 15 g de fructosa y 1 g de sal'}],
          reglas: ['Empieza a los 20 min y come cada 20 min.', 'Come en llano o al empezar una bajada fácil.'], desayuno: 'Desayuno 1-2 h antes.', medio: 'Los mismos g/h que en el fondo largo.'},
        pesas: {periodos: [{desde: '1900-01-01', hasta: '2999-12-31', dias: {0: 'corta', 1: 'principal', 2: 'principal', 3: 'principal', 4: 'principal', 5: 'principal', 6: 'corta'}, descargaMitad: true}],
          pesos: [{desde: '1900-01-01', texto: 'Sentadilla y peso muerto con 12 kg, 2 × 12'}],
          sesiones: {principal: {titulo: 'Pesas: sesión principal', pasos: ['Calienta 5 min', 'Sentadilla con la kettlebell al pecho', 'Peso muerto rumano, bajando en 3 s']}, corta: {titulo: 'Pesas: sesión corta', pasos: ['Subida a cajón, gemelo, plancha y dead bug, 2 series de cada']}},
          reglas: ['Al menos 3 h después de la bici.'], descarga: 'Semana suave: una sola sesión, con la mitad de series.', antes: 'Nada de pierna: hay test, simulacro o carrera en menos de 72 h.'},
        carrera: {semana: {titulo: 'Una semana antes de la carrera', pasos: ['Sellante: abrir y mirar']}, vispera: {titulo: 'Víspera: material', pasos: ['Presión con manómetro y apuntada']}, dia: {titulo: 'En carrera', pasos: ['GPS grabando 5 min antes de salir']}},
        gigante: {carga: {titulo: 'Llenar depósitos', pasos: ['Muchos hidratos hoy, en 5 comidas']}, desayuno: 'Desayuno 2 h antes.', comida: '8 bidones de 80 g.', umbralFtp: 335, ritmo: {A: ['Puertos a 245-250 W'], B: ['Puertos a 233-238 W']}, reglas: ['Pulso de alarma: 160']},
        simulacro: ['Subir a 220-225 W después de la 6ª hora']
      }],
      calendario: leerCalendario(`${yC}-02-21 | Castellón Gravel Race | B\n${yC}-04-03 | Vuelta Ibiza | B\n${yC}-05-01 | Gigante Small | B\n${yC}-05-02 | Festival opcional | O\n${yC}-06-05 | Gigante de Piedra | A\n${yC}-09-18 | Pedals de Foc | C`),
      semana: [{horas: [...SEMANA_DEFECTO]}],
      ajustes: [{fecha: hoy, tipo: 'z2', h: 1.5}]
    }
  };
}
