// Carga los cálculos reales de la web (panel-setup.js, panel-entreno.js y panel-plan.js) en un
// contexto aislado con d3 y una fecha fija, sin navegador.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const leer = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');

function panel(ahora, D) {
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [ahora])); }
    static now() { return new RealDate(ahora).getTime(); }
  }
  const calcs = {};
  let params = {inicio: `${new RealDate(ahora).getFullYear()}-01-01T00:00:00`};
  const ctx = {console, Date: FakeDate, Math, JSON, Map, Set, Number, String, Array, Object, Promise};
  ctx.window = ctx; ctx.self = ctx;
  ctx.document = {querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, getElementById: () => null};
  ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(leer('vendor/d3.min.js'), ctx);
  const hoyLocal = (d = new FakeDate()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const cache = {};
  ctx.dash = {
    params: () => ({...params}), setParams(p) { params = {...params, ...p}; for (const k in cache) delete cache[k]; },
    calc(id, o) { calcs[id] = o; }, onData() {}, draw() {}, hoyLocal,
    data(id) {
      if (id in cache) return cache[id];
      let out;
      if (id === 'todas') out = {status: 'ok', data: D.actividades};
      else if (id === 'actividades') out = {status: 'ok', data: D.actividades.filter((a) => a.fecha.startsWith(params.inicio.slice(0, 4)))};
      else if (id === 'objetivos') out = {status: 'ok', data: []};
      else if (calcs[id]) out = {status: 'ok', data: calcs[id].fn(...calcs[id].inputs.map((i) => ctx.dash.data(i).data))};
      else out = {status: 'ok', data: D[id] || []};
      return (cache[id] = out);
    }
  };
  vm.runInContext(leer('panel-setup.js'), ctx);
  vm.runInContext(leer('panel-entreno.js'), ctx);
  vm.runInContext(leer('panel-plan.js'), ctx);
  ctx.dash.__ctx = ctx;
  return ctx.dash;
}

const act = (id, fecha, extra = {}) => ({id, fecha, nombre: `Salida ${id}`, deporte: 'Ride', km: 50, desnivel_m: 500, horas: 2, np: 220, esfuerzo: 100, ...extra});
const base = {zonas: [{ftp: 300}], ftp_hist: [], perfil: [{peso_kg: 70}], detalles: [], carreras: [], calendario: []};

test('1 de enero: sin proyección disparatada (F1)', () => {
  const d = panel('2027-01-01T12:00:00', {...base, actividades: [act('1', '2026-12-20T10:00:00', {km: 80}), act('2', '2027-01-01T10:00:00', {km: 62})]});
  const km = d.data('progreso').data.find((r) => r.metrica === 'km');
  assert.equal(km.actual, 62);
  assert.equal(km.proyeccion, null);
  assert.equal(d.data('por_anio').data.find((r) => r.anio === 2027).km_proy, undefined);
});

test('últimas 4 semanas cruzan el cambio de año (F2)', () => {
  const d = panel('2027-01-01T12:00:00', {...base, actividades: [act('1', '2026-12-20T10:00:00', {km: 80}), act('2', '2027-01-01T10:00:00', {km: 62})]});
  assert.equal(d.data('resumen').data[0].km_28d, 142);
  d.setParams({inicio: '2025-01-01T00:00:00'});
  assert.equal(d.data('resumen').data[0].km_28d, 142, 'no depende de la temporada elegida');
});

test('historial con años sin actividad (F10)', () => {
  const d = panel('2026-06-01T12:00:00', {...base, actividades: [act('1', '2021-05-01T10:00:00'), act('2', '2024-05-01T10:00:00')]});
  assert.deepEqual(JSON.parse(JSON.stringify(d.data('por_anio').data.map((r) => r.anio))), [2021, 2022, 2023, 2024]);
});

test('TSS por potencia y respaldo por esfuerzo relativo', () => {
  const acts = [...Array(12)].map((_, i) => act(String(i), `2026-05-${String(i + 1).padStart(2, '0')}T10:00:00`, {np: 240, horas: 2, esfuerzo: 100}));
  acts.push(act('sin', '2026-05-20T10:00:00', {np: null, esfuerzo: 100}));
  const T = panel('2026-06-01T12:00:00', {...base, actividades: acts}).data('tss').data;
  assert.equal(T.porId.get('0').tss, 128);          // 2 h · (240/300)² · 100
  assert.equal(T.porId.get('0').if, 0.8);
  assert.equal(T.porId.get('sin').fuente, 'pulso');
  assert.equal(T.porId.get('sin').tss, 128);         // calibrado con las salidas que tienen ambos
});

test('caminatas: hrTSS con pulso, 15 por hora sin pulso', () => {
  const acts = [act('a', '2026-05-01T10:00:00', {deporte: 'Walk', np: null, horas: 2, fc: null, esfuerzo: null}),
    act('b', '2026-05-02T10:00:00', {deporte: 'Walk', np: null, horas: 1, fc: 109, esfuerzo: 20})];
  const T = panel('2026-06-01T12:00:00', {...base, zonas: [{ftp: 300, fc_zonas: [0, 115, 144, 158, 172]}], actividades: acts}).data('tss').data;
  assert.equal(T.porId.get('a').tss, 30);
  assert.equal(T.porId.get('b').tss, 25);   // 1 h · ((109−60)/(158−60))² · 100
});

test('TSS antes del primer FTP apuntado usa el más antiguo, no el actual', () => {
  const acts = [act('v', '2023-05-01T10:00:00', {np: 240, horas: 2}), act('n', '2026-05-01T10:00:00', {np: 240, horas: 2})];
  const T = panel('2026-06-01T12:00:00', {...base, actividades: acts, ftp_hist: [{desde: '2024-01-01', ftp: 240}, {desde: '2026-01-01', ftp: 300}]}).data('tss').data;
  assert.equal(T.porId.get('v').ftp, 240);
  assert.equal(T.porId.get('n').tss, 128);
});

test('vueltas por etapas agrupadas y ediciones anteriores', () => {
  const c = (id, fecha, nombre, general) => ({id, fecha, nombre, deporte: 'MountainBikeRide', km: 70, desnivel_m: 1500, tiempo_s: 12000, general});
  const carreras = [c('1', '2026-04-03T09:00:00', 'Vuelta Ibiza etapa 1', 27), c('2', '2026-04-04T09:00:00', 'Vuelta Ibiza etapa 2', 24), c('3', '2026-04-05T09:00:00', 'Etapa 3 vuelta Ibiza', 26),
    c('4', '2026-06-06T06:00:00', 'Gigante de piedra 26', 14), c('5', '2025-06-07T06:00:00', 'Gigante de piedra 2025', 32), c('6', '2026-05-02T07:00:00', 'Small 2026', 35)];
  const d = panel('2026-12-01T12:00:00', {...base, actividades: [], carreras});
  const g = d.data('carreras_grp').data;
  const ibiza = g.find((x) => x.etapas);
  assert.equal(ibiza.etapas.length, 3); assert.equal(ibiza.general, 26); assert.equal(ibiza.nombre, 'Vuelta Ibiza');
  assert.equal(g.length, 4);
});

test('camino al objetivo A: llegada con frescura de +10', () => {
  const acts = [];
  for (let i = 0; i < 200; i++) { const f = new Date(Date.UTC(2026, 5, 1) + i * 864e5).toISOString().slice(0, 10); if (i % 7 !== 6) acts.push(act(String(i), `${f}T09:00:00`, {np: 230, horas: 2.5})); }
  const cal = [{fecha: '2027-06-05', nombre: 'Gigante de Piedra', prioridad: 'A'}, {fecha: '2027-05-01', nombre: 'Small', prioridad: 'B'}];
  const c = panel('2026-12-01T12:00:00', {...base, actividades: acts, calendario: cal}).data('camino').data;
  assert.equal(c.sinA, undefined);
  assert.equal(c.dias, 186); assert.equal(c.fase, 'Base');
  assert.ok(Math.abs(c.llegadaPlan.tsb - 10) < 1, `frescura ${c.llegadaPlan.tsb}`);
  assert.equal(c.hitos.length, 1);
});

// Seis meses entrenando ~1,5 h al día seis días por semana, hasta el 29 de noviembre.
const historial = () => {
  const acts = [];
  for (let i = 0; i < 182; i++) { const f = new Date(Date.UTC(2026, 5, 1) + i * 864e5).toISOString().slice(0, 10); if (i % 7 !== 6) acts.push(act(String(i), `${f}T09:00:00`, {np: 220, horas: 1.5})); }
  return acts;
};
const cal2027 = [{fecha: '2027-02-21', nombre: 'Castellón Gravel Race', prioridad: 'B'}, {fecha: '2027-06-05', nombre: 'Gigante de Piedra', prioridad: 'A'}, {fecha: '2027-05-01', nombre: 'Small', prioridad: 'B'}];

test('plan: bloques hasta la carrera A, semanas 3+1 y forma al objetivo', () => {
  const p = panel('2026-12-01T12:00:00', {...base, actividades: historial(), calendario: cal2027}).data('plan').data;
  assert.ok(p, 'hay plan');
  assert.equal(p.semanas.length, 27);                       // del 30-11-2026 a la semana del 5-6-2027
  assert.equal(p.semanas[0].lunes, '2026-11-30');
  assert.equal(p.semanas.at(-1).lunes, '2027-05-31');
  assert.deepEqual([...new Set(p.semanas.map((s) => s.fase))], ['Base', 'Construcción', 'Específico', 'Pico', 'Puesta a punto']);
  assert.equal(p.semanas[3].tipo, 'descarga');
  assert.ok(p.semanas[3].tss < p.semanas[2].tss * 0.75, 'la descarga baja la carga');
  const cas = p.semanas.find((s) => s.carreras.some((c) => c.nombre.startsWith('Castellón')));
  assert.equal(cas.tipo, 'carrera');
  assert.ok(p.llegada.tsb >= 0 && p.llegada.tsb <= 25, `llega fresco (${p.llegada.tsb})`);
  assert.equal(p.limitado, false);
  assert.ok(Math.max(...p.semanas.map((s) => s.ctl)) >= p.objetivo - 3 || p.limitado, 'alcanza la forma objetivo o avisa');
  // Nunca pide más horas del tope (reparto + 50 %) salvo el simulacro de la fase específica.
  for (const s of p.semanas) if (!s.claves.includes('simulacro') && s.tipo !== 'carrera' && s.tipo !== 'puesta') assert.ok(s.h <= p.horasTope + 0.01, `${s.lunes}: ${s.h} h`);
});

test('plan: la semana en curso marca lo hecho y reajusta el resto', () => {
  const acts = historial();
  // Martes 1-12: hecho; el lunes era descanso.
  acts.push(act('hoy', '2026-12-01T08:00:00', {np: 230, horas: 1.5}));
  const p = panel('2026-12-01T19:00:00', {...base, actividades: acts, calendario: cal2027}).data('plan').data;
  const d = p.semana.dias;
  assert.equal(d.length, 7);
  assert.equal(d[0].tipo, 'descanso'); assert.equal(d[0].estado, 'descanso');
  assert.ok(['hecho', 'mas', 'medias'].includes(d[1].estado), d[1].estado);
  assert.equal(d[5].tipo, 'fondo');
  assert.equal(d[2].estado, null);
  assert.ok(p.semana.hecho > 0);
});

test('disponibilidad: PANEL_SEMANA', async () => {
  const {leerSemana} = await import('../scripts/config.mjs');
  assert.deepEqual(leerSemana(''), [0, 1.5, 1.5, 1.5, 0, 5, 3.5]);
  assert.deepEqual(leerSemana('L=0, M=2, X=1,5, J=1.5, V=1, S=6, D=4'), [0, 2, 1.5, 1.5, 1, 6, 4]);
  assert.equal(leerSemana('15').reduce((a, b) => a + b, 0), 15);
});

test('plan: respeta los ajustes de la revisión y reajusta el resto', () => {
  const D = {...base, actividades: historial(), calendario: cal2027};
  const sin = panel('2026-12-01T07:00:00', D).data('plan').data;
  const con = panel('2026-12-01T07:00:00', {...D, ajustes: [{fecha: '2026-12-05', tipo: 'descanso', h: 0}, {fecha: '2026-12-03', tipo: 'umbral', h: 1.5}]}).data('plan').data;
  const sab = con.semana.dias[5], jue = con.semana.dias[3];
  assert.equal(sab.tipo, 'descanso'); assert.equal(sab.ajustado, true); assert.equal(sab.tss, 0);
  assert.equal(jue.tipo, 'umbral'); assert.equal(jue.h, 1.5);
  assert.notEqual(sin.semana.dias[5].tipo, 'descanso');
  // Sin el sábado, el fondo largo pasa al domingo.
  assert.equal(con.semana.dias[6].tipo, 'fondo');
});

test('ajustes: plan/ajustes.txt', async () => {
  const {leerAjustes} = await import('../scripts/config.mjs');
  const a = leerAjustes('# comentario\n2026-12-05 | Descanso\n2026-12-03 | sweet spot | 1,5 h\n2026-12-04 | inventado | 1\nmal');
  assert.deepEqual(a, [{fecha: '2026-12-03', tipo: 'ss', h: 1.5}, {fecha: '2026-12-05', tipo: 'descanso', h: 0}]);
});

test('fechas sin hora: válidas también en Safari', () => {
  const d = panel('2026-12-01T12:00:00', {...base, actividades: []});
  // Safari da Invalid Date con "2026-11-30Z"; el panel debe añadir la medianoche.
  const P = d.__ctx.window.pe;
  assert.equal(P.parse('2026-11-30').toISOString(), '2026-11-30T00:00:00.000Z');
  assert.equal(P.parse('2026-11-30T09:15:00').toISOString(), '2026-11-30T09:15:00.000Z');
});

test('plan: comparador de escenarios de horas', () => {
  // Pocas horas para que el plan quede corto y más horas sirvan.
  const p = panel('2026-12-01T12:00:00', {...base, actividades: historial(), calendario: cal2027, semana: [{horas: [0, 1, 1, 1, 0, 3, 2]}]}).data('plan').data;
  const [b, m1, m2, fi] = p.escenarios;
  assert.equal(p.escenarios.map((e) => e.id).join(), 'base,mas1,mas2,finde');
  assert.equal(b.extra, 0);
  assert.ok(m1.extra > 0 && m2.extra > m1.extra && fi.extra > 0);
  assert.ok(m2.pico >= m1.pico && m1.pico >= b.pico, `${b.pico} ${m1.pico} ${m2.pico}`);
  assert.ok(m2.pico > b.pico, 'más horas, más forma');
});

test('sensaciones: día a día con la carga, medias y avisos', () => {
  const acts = [act('1', '2026-11-27T10:00:00', {np: 180}), act('2', '2026-11-29T10:00:00', {np: 180}), act('3', '2026-11-30T18:00:00', {np: 200}), act('4', '2026-10-01T10:00:00')];
  const sensaciones = [
    {id: '1', fecha: '2026-11-27T10:00:00', rpe: 7, piernas: 4, sueno: 5},
    {id: '2', fecha: '2026-11-29T10:00:00', rpe: 8, piernas: 3, sueno: 4, sueno_h: 6},
    {id: '3', fecha: '2026-11-30T18:00:00', piernas: 5},
    {id: '4', fecha: '2026-10-01T10:00:00', rpe: 3}
  ];
  const S = panel('2026-12-01T12:00:00', {...base, actividades: acts, sensaciones}).data('sens').data;
  assert.equal(S.dias.length, 56);
  assert.equal(S.dias[S.dias.length - 1].fecha, '2026-12-01');
  const d29 = S.dias.find((d) => d.fecha === '2026-11-29');
  assert.equal(d29.piernas, 3); assert.equal(d29.sueno_h, 6); assert.ok(d29.tss > 0);
  assert.equal(S.res.piernas.d7.v, 4); assert.equal(S.res.rpe.d7.v, 7.5); assert.equal(S.res.rpe.d28.n, 2);
  const txt = S.alertas.map((a) => a[1]).join(' | ');
  assert.match(txt, /Piernas flojas/); assert.match(txt, /Duermes mal/); assert.match(txt, /sesiones suaves/);
  // Sin datos: nada que avisar.
  const V = panel('2026-12-01T12:00:00', {...base, actividades: acts}).data('sens').data;
  assert.equal(V.n, 0); assert.equal(V.alertas.length, 0);
});

test('plan: cada semana futura trae sus sesiones día a día (vista por meses)', () => {
  const p = panel('2026-12-01T12:00:00', {...base, actividades: historial(), calendario: cal2027}).data('plan').data;
  for (const s of p.semanas) {
    assert.equal(s.sesiones.length, 7);
    assert.equal(s.sesiones[0].fecha, s.lunes);
    assert.ok(Math.abs(s.sesiones.reduce((a, d) => a + d.tss, 0) - s.tss) <= 1);
  }
});

test('plan: horas de la semana = lo hecho + lo que queda (con ajustes)', () => {
  // Martes 8: lunes 3,5 h y martes 3 h hechas; el resto con ajustes de la revisión.
  const acts = [...historial(), act('L', '2026-12-07T10:00:00', {horas: 3.5, np: 200}), act('M', '2026-12-08T10:00:00', {horas: 3, np: 200})];
  const ajustes = [{fecha: '2026-12-09', tipo: 'recup', h: 1}, {fecha: '2026-12-10', tipo: 'ss', h: 1.5}, {fecha: '2026-12-11', tipo: 'descanso', h: 0}, {fecha: '2026-12-12', tipo: 'fondo', h: 4.5}, {fecha: '2026-12-13', tipo: 'z2', h: 2}];
  const d = panel('2026-12-08T21:00:00', {...base, actividades: acts, calendario: cal2027, ajustes});
  const s = d.data('plan').data.semana;
  const H = d.__ctx.window.pe.horasSemana(s);
  assert.equal(H.hecho, 6.5);
  assert.equal(H.queda, 9);
  assert.equal(H.total, 15.5);
});

test('plan: días cumplidos marcados como hechos', () => {
  const acts = [...historial(), act('L', '2026-12-07T10:00:00', {horas: 3.5, np: 200}), act('M', '2026-12-08T10:00:00', {horas: 3, np: 200})];
  const s = panel('2026-12-09T21:00:00', {...base, actividades: acts, calendario: cal2027}).data('plan').data.semana;
  const est = s.dias.slice(0, 2).map((d) => d.estado);
  assert.ok(est.every((e) => ['hecho', 'mas', 'extra'].includes(e)), est.join());
});

test('Intervals: forma comparada, eFTP y avisos de bienestar', () => {
  const intervals = [];
  for (let i = 40; i >= 0; i--) {
    const d = new Date(Date.UTC(2026, 11, 12 - i)).toISOString().slice(0, 10);
    intervals.push({fecha: d, ctl: 50, atl: 55, eftp: i === 3 ? 298 : null, vfc: i < 7 ? 45 : 60, fc_reposo: i < 7 ? 53 : 46, sueno_h: 7, peso: 69});
  }
  const I = panel('2026-12-12T12:00:00', {...base, actividades: historial(), intervals}).data('intervals_cmp').data;
  assert.equal(I.ultimo.ctl_i, 50);
  assert.ok(I.ultimo.ctl_p > 0);
  assert.equal(I.eftp.v, 298);
  const txt = I.alertas.map((a) => a[1]).join(' | ');
  assert.match(txt, /VFC/); assert.match(txt, /reposo/);
  assert.equal(panel('2026-12-12T12:00:00', {...base, actividades: historial()}).data('intervals_cmp').data, null);
});

test('plan: el test de FTP se ve con su nombre y su descripción', () => {
  const D = {...base, actividades: historial(), calendario: cal2027};
  const p = panel('2026-12-01T07:00:00', {...D, ajustes: [{fecha: '2026-12-05', tipo: 'test', h: 2.5}]});
  const sab = p.data('plan').data.semana.dias[5];
  assert.equal(sab.tipo, 'test'); assert.equal(sab.h, 2.5); assert.ok(sab.tss > 0);
  const T = p.__ctx.window.pe.TIPOS_PLAN.test;
  assert.match(T.n, /Test de FTP/); assert.match(T.d, /0,88/);
});

test('durabilidad: % de la potencia fresca de los 90 días previos', () => {
  const acts = [act('a', '2026-11-01T09:00:00', {horas: 2}), act('b', '2026-11-20T08:00:00', {horas: 5})];
  const detalles = [
    {id: 'a', fecha: '2026-11-01T09:00:00', curva: {300: 340, 1200: 300}},
    {id: 'b', fecha: '2026-11-20T08:00:00', curva: {300: 320, 1200: 280}, dur: {kj: 3500, k2000: {300: 300, 1200: 270}, k3000: {300: 280, 1200: 255}}}
  ];
  const D = panel('2026-12-01T12:00:00', {...base, actividades: acts, detalles}).data('durabilidad').data;
  assert.equal(D.filas.length, 1);
  assert.equal(D.filas[0].k2.pct, 90); assert.equal(D.filas[0].k3.pct, 85); assert.equal(D.filas[0].k2.w, 270);
  assert.equal(D.k2.mejor8, 90);
  assert.equal(panel('2026-12-01T12:00:00', {...base, actividades: acts, detalles: [detalles[0]]}).data('durabilidad').data, null);
});

test('simulacros: ritmo frente al techo y comida frente al objetivo del mes', () => {
  const acts = [act('l1', '2026-11-20T08:00:00', {horas: 5}), act('l2', '2026-11-27T08:00:00', {horas: 4})];
  const detalles = [
    {id: 'l1', fecha: '2026-11-20T08:00:00', sim: {s1: 222, s2: 215}},
    {id: 'l2', fecha: '2026-11-27T08:00:00', sim: {s1: 245, s2: 190}}
  ];
  const sensaciones = [{id: 'l1', fecha: '2026-11-20T08:00:00', hc_g: 425}, {id: 'l2', fecha: '2026-11-27T08:00:00', hc_gh: 40}];
  const D = panel('2026-12-01T12:00:00', {...base, actividades: acts, detalles, sensaciones}).data('simulacros').data;
  assert.equal(D.filas[0].id, 'l2');
  const [l2, l1] = D.filas;
  assert.equal(l1.hc, 85); assert.equal(l1.ritmo, 5); assert.equal(l1.comida, 5); assert.equal(l1.nota, 10);
  assert.equal(l2.caida, 22); assert.equal(l2.ritmo, 0); assert.equal(l2.comida, 1); assert.equal(l2.nota, 1);
});

test('semáforo: rojo con piernas muy flojas, verde con buenas notas, ámbar con dos señales flojas', () => {
  const acts = historial();   // carga estable: solo cuentan las notas
  const sem = (s) => panel('2026-12-01T12:00:00', {...base, actividades: acts, sensaciones: s}).data('semaforo').data;
  const rojo = sem([{id: 'chat-2026-12-01', fecha: '2026-12-01T09:00:00', piernas: 2, animo: 5, sueno: 6}]);
  assert.equal(rojo.color, 'rojo'); assert.match(rojo.motivos.join(), /piernas a 2/); assert.equal(rojo.sinNotas, false);
  assert.equal(sem([{id: 'chat-2026-12-01', fecha: '2026-12-01T09:00:00', piernas: 8, sueno: 8, animo: 8}]).color, 'verde');
  assert.equal(sem([{id: 'chat-2026-11-30', fecha: '2026-11-30T09:00:00', piernas: 5, sueno: 5}]).color, 'ambar');
  // Notas de hace tres días no cuentan.
  const viejo = sem([{id: 'x', fecha: '2026-11-28T09:00:00', piernas: 2}]);
  assert.equal(viejo.color, 'verde'); assert.equal(viejo.sinNotas, true);
  const P = panel('2026-12-01T12:00:00', {...base, actividades: acts}).__ctx.window.pe;
  assert.match(P.fraseSemaforo('rojo', 'ss'), /Hoy no/); assert.match(P.fraseSemaforo('ambar', 'umbral'), /suavízala/); assert.match(P.fraseSemaforo('verde', 'z2'), /tal cual/);
});

test('potencia por temporada: eFTP, durabilidad y simulacros siguen el año elegido', () => {
  const acts = [act('v', '2025-06-10T08:00:00', {horas: 5}), act('n', '2026-11-20T08:00:00', {horas: 5})];
  const detalles = [
    {id: 'v', fecha: '2025-06-10T08:00:00', curva: {300: 330, 1200: 300}, dur: {kj: 3200, k2000: {300: 300, 1200: 270}}, sim: {s1: 230, s2: 200}},
    {id: 'n', fecha: '2026-11-20T08:00:00', curva: {300: 320, 1200: 290}, dur: {kj: 3200, k2000: {300: 300, 1200: 261}}, sim: {s1: 220, s2: 215}}
  ];
  const D = {...base, actividades: acts, detalles, ftp_hist: [{desde: '2025-01-01', ftp: 280}, {desde: '2026-03-01', ftp: 300}]};
  const d = panel('2026-12-01T12:00:00', D);
  d.setParams({inicio: '2025-01-01T00:00:00', fin: '2025-12-31T23:59:59'});
  assert.equal(d.data('eftp').data.anio, 2025); assert.equal(d.data('eftp').data.p20, 300);
  assert.deepEqual(d.data('durabilidad').data.filas.map((r) => r.id), ['v']);
  assert.deepEqual(d.data('simulacros').data.filas.map((r) => r.id), ['v']);
  assert.equal(d.data('ftp_anio').data, 280);
  d.setParams({inicio: '2024-01-01T00:00:00', fin: '2024-12-31T23:59:59'});
  assert.equal(d.data('durabilidad').data, null); assert.equal(d.data('eftp').data, null);
  d.setParams({inicio: '2026-01-01T00:00:00', fin: '2026-12-31T23:59:59'});
  assert.deepEqual(d.data('durabilidad').data.filas.map((r) => r.id), ['n']);
  assert.equal(d.data('ftp_anio').data, 300);
});

test('plan: las sesiones de calidad progresan y la descarga llega cada 4 semanas', () => {
  const d = panel('2026-12-16T12:00:00', {...base, actividades: historial(), calendario: cal2027});
  const P = d.__ctx.window.pe, p = d.data('plan').data;
  // Ciclos fijos desde el 7-12-2026: la descarga es la semana del 28-12, no se aleja.
  assert.equal(p.semanas.find((s) => s.tipo === 'descarga').lunes, '2026-12-28');
  assert.deepEqual(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-18'].map(P.nivelPlan), [1, 2, 3, 3, 3, 5]);
  // Sweet spot: 3×15 → 3×17 → 3×18 → 3×20, y si no cabe en el tiempo baja un escalón.
  assert.match(P.estructuraSesion('ss', 2, 1), /^3 × 15 min/);
  assert.match(P.estructuraSesion('ss', 2, 2), /^3 × 17 min/);
  assert.match(P.estructuraSesion('ss', 2, 3), /^3 × 18 min/);
  assert.match(P.estructuraSesion('ss', 2, 4), /^3 × 20 min/);
  assert.match(P.estructuraSesion('ss', 1.25, 3), /^3 × 12 min/);
  assert.match(P.estructuraSesion('umbral', 1.5, 2), /4 × 10 min.*5 min suaves/);
  assert.equal(P.estructuraSesion('z2', 2, 3), null);
  assert.equal(p.semana.nivel, 2);
});

test('plan: parte de la carga real reciente y las horas no la recortan', () => {
  const acts = historial().filter((a) => a.fecha < '2026-11-23');
  // 23-11 a 13-12: 6 salidas por semana de ~120 TSS (≈ 720 TSS/semana).
  for (let i = 0; i < 21; i++) { const f = new Date(Date.UTC(2026, 10, 23) + i * 864e5).toISOString().slice(0, 10); if (i % 7 !== 0) acts.push(act(`r${i}`, `${f}T09:00:00`, {np: 232, horas: 2})); }
  const p = panel('2026-12-16T12:00:00', {...base, actividades: acts, calendario: cal2027}).data('plan').data;
  assert.ok(Math.abs(p.cargaReciente - 717) < 15, `carga reciente ${p.cargaReciente}`);
  const s1 = p.semanas[1];
  assert.equal(s1.lunes, '2026-12-21');
  assert.ok(s1.tss >= 0.95 * p.cargaReciente, `la semana del 21 no baja: ${s1.tss}`);
  assert.ok(s1.h > p.horasDispo, `pide más horas que el reparto de referencia: ${s1.h} h`);
  assert.ok(p.semanas[2].tipo === 'descarga' && p.semanas[2].tss < 0.75 * s1.tss);
});

test('plan: el sweet spot nunca retrocede en las semanas de carga (le da el tiempo de su escalón)', () => {
  const d = panel('2026-12-16T12:00:00', {...base, actividades: historial(), calendario: cal2027});
  const P = d.__ctx.window.pe, p = d.data('plan').data;
  assert.equal(P.horasNivel('ss', 3), 1.5);
  assert.equal(P.horasNivel('ss', 4), 1.75);
  const enZona = (txt) => { const m = txt?.match(/\((\d+) min en zona\)/); return m ? +m[1] : 0; };
  let ultimo = 0;
  for (const s of p.semanas.filter((x) => x.tipo === 'carga')) {
    for (const ses of s.sesiones.filter((x) => ['ss', 'umbral', 'tempo', 'vo2', 'fuerza'].includes(x.tipo))) {
      assert.ok(ses.h >= P.horasNivel(ses.tipo, s.niveles[ses.tipo]) || ses.h >= ses.dispo, `${s.lunes} ${ses.tipo}: ${ses.h} h`);
      if (ses.tipo === 'ss') { const z = enZona(P.estructuraSesion('ss', ses.h, s.niveles.ss)); assert.ok(z >= ultimo, `${s.lunes}: ${z} < ${ultimo} min`); ultimo = z; }
    }
  }
});

test('plan: fondos hacia la Gigante (comida, duración mínima, trabajo dentro y simulacro)', () => {
  const d = panel('2026-12-16T12:00:00', {...base, actividades: historial(), calendario: cal2027});
  const P = d.__ctx.window.pe, p = d.data('plan').data;
  assert.deepEqual(['2027-01-31', '2027-02-10', '2027-03-01'].map(P.hidratosDe), ['65–70', '70–80', '80–90']);
  assert.deepEqual(['2027-01-09', '2027-02-06', '2027-03-06', '2027-04-03', '2027-05-08'].map(P.fondoMinimo), [5, 5.5, 6, 6.5, 7]);
  assert.match(P.textoSesion('fondo', 5.5, 7, '2027-03-06', 'carga'), /^Subidas al 72–75 % del FTP desde la primera hasta la última, también en la última hora y media\. Llanos y bajadas en Z2\. En la 3ª–4ª hora, 2 × 15 min al 88–94 %.*80–90 g de hidratos/);
  // Todos los fondos: subidas al 72–75 % hasta el final; sin bloques, nada de tempo ni SS en la 1ª mitad; paradas solo con 6 h o más.
  const f5 = P.textoSesion('fondo', 5, 0, '2027-01-09', 'carga', 325);
  assert.match(f5, /^Subidas al 72–75 % del FTP \(≈ 234–244 W\) desde la primera hasta la última, también en la última hora y media, sin tempo ni sweet spot en la primera mitad\. Llanos y bajadas en Z2\. Objetivo 65–70 g/);
  assert.doesNotMatch(f5, /Paradas/);
  assert.match(P.textoSesion('fondo', 6, 0, '2027-05-15', 'carga', 325), /primera mitad\. Llanos y bajadas en Z2\. Paradas cortas: 10 min en total como mucho\./);
  assert.equal(P.iFSesion('fondo', '2027-01-09', 'carga', 0, 5), 0.7);
  assert.match(P.textoSesion('fondo', 6.5, 9, '2027-04-03', 'carga'), /2 × 20 min al 90–95 %/);
  assert.doesNotMatch(P.textoSesion('fondo', 5, 9, '2027-03-20', 'descarga'), /2 × 15/);
  assert.match(P.textoSesion('medio', 3, 7, '2027-03-07', 'carga'), /3 bloques de 6 × 30\/30/);
  assert.match(P.textoSesion('medio', 3, 9, '2027-04-04', 'carga'), /4 bloques/);
  assert.doesNotMatch(P.textoSesion('medio', 3, 9, '2027-05-20', 'carga'), /30\/30/);
  assert.match(P.textoSesion('simulacro', 7.5, 11, '2027-04-24', 'carga', 325), /≈ 234–244 W/);
  assert.equal(P.iFSesion('fondo', '2027-03-06', 'carga'), 0.73);
  assert.equal(P.iFSesion('fondo', '2027-03-06', 'descarga'), 0.7);
  // Fondo largo de las semanas de carga: al menos el mínimo del mes (dentro de la holgura);
  // la semana antes de una carrera B, 5 h.
  for (const s of p.semanas.filter((x) => x.tipo === 'carga'))
    for (const f of s.sesiones.filter((x) => x.tipo === 'fondo')) assert.ok(f.h >= Math.min(f.dispo, s.bProxima ? 5 : P.fondoMinimo(f.fecha)), `${f.fecha}: ${f.h} h`);
});

test('plan hasta junio: descargas fijas, escalera por tipo, carreras por etapas y puesta a punto', () => {
  const cal = [{fecha: '2027-02-21', nombre: 'Castellón Gravel Race', prioridad: 'B'}, {fecha: '2027-03-26', nombre: 'Vuelta Ibiza MTB', prioridad: 'B'},
    {fecha: '2027-05-08', nombre: 'Gigante Small', prioridad: 'B'}, {fecha: '2027-06-05', nombre: 'Gigante de Piedra', prioridad: 'A'}];
  const carreras = [1, 2, 3].map((i) => ({id: `ib${i}`, fecha: `2026-03-2${6 + i}T09:00:00`, nombre: `Vuelta Ibiza MTB Etapa ${i}`, km: 60, desnivel_m: 1500, horas: 3.4, tiempo_s: 12000}));
  const plan = (hoy) => { const d = panel(hoy, {...base, actividades: historial(), calendario: cal, carreras}); return {P: d.__ctx.window.pe, p: d.data('plan').data}; };
  const {P, p} = plan('2026-12-22T12:00:00');
  const desc = (pl) => [...pl.semanas.filter((s) => s.tipo === 'descarga').map((s) => s.lunes)];
  assert.deepEqual(desc(p), ['2026-12-28', '2027-01-25', '2027-03-15', '2027-04-19']);
  // Las descargas no se mueven al pasar la carrera de febrero.
  assert.deepEqual(desc(plan('2027-03-02T12:00:00').p), ['2027-03-15', '2027-04-19']);
  const sem = (l) => p.semanas.find((s) => s.lunes === l);
  const ses = (l, t) => { const s = sem(l), x = s.sesiones.find((d) => d.tipo === t); return x && P.textoSesion(t, x.h, s.niveles[t], x.fecha, s.tipo, 325, s.bloque); };
  assert.match(ses('2027-01-04', 'ss'), /^3 × 18 min/);
  assert.match(ses('2027-01-11', 'ss'), /^3 × 20 min/);
  assert.match(ses('2027-03-01', 'umbral'), /^4 × 8 min/);
  assert.match(ses('2027-04-12', 'vo2'), /^5 × 3 min/);
  // Ibiza: 3 días de carrera, activación el jueves y Z2 antes; después, sin series.
  assert.deepEqual([...sem('2027-03-22').sesiones.map((d) => d.tipo)], ['descanso', 'z2', 'z2', 'activacion', 'carrera', 'carrera', 'carrera']);
  assert.ok(!['ss', 'umbral', 'vo2'].includes(sem('2027-03-29').sesiones[1].tipo));
  // Semana antes de una carrera B: sin simulacro, fondo de 5 h como mucho. Semana de carrera: umbral corto.
  assert.ok(!sem('2027-04-26').sesiones.some((d) => d.tipo === 'simulacro') && sem('2027-04-26').sesiones[5].h <= 5);
  assert.match(ses('2027-05-03', 'umbral'), /^3 × 8 min/);
  assert.equal(sem('2027-05-10').sesiones[1].tipo, 'z2');
  assert.ok(sem('2027-05-10').sesiones.some((d) => d.tipo === 'simulacro'));
  // Tope de minutos en zona (sweet spot + umbral + bloques del fondo): 180 en marzo y abril, 150 el resto.
  // El bloque del fondo, como poco 1 × 20.
  assert.ok(p.semanas.filter((s) => s.tipo === 'carga' && s.fase === 'Construcción' && ['2027-03', '2027-04'].includes(s.lunes.slice(0, 7)) && s.sesiones.some((d) => d.tipo === 'fondo')).every((s) => s.bloque >= 20));
  for (const s of p.semanas) {
    const z = s.sesiones.filter((d) => ['ss', 'umbral'].includes(d.tipo)).reduce((a, d) => a + +(P.estructuraSesion(d.tipo, d.h, s.niveles[d.tipo]).match(/\((\d+) min en zona/)[1]), 0) + (s.bloque || 0);
    assert.ok(z <= (['2027-03', '2027-04'].includes(P.addDias(s.lunes, 5).slice(0, 7)) ? 180 : 150), `${s.lunes}: ${z} min`);
  }
  // Puesta a punto: ~550 TSS con fondos de 4 y 2,5 h y umbral corto; semana de carrera con descanso el viernes.
  const pu = sem('2027-05-24'), ca = sem('2027-05-31');
  assert.ok(pu.tss <= 560, `${pu.tss}`);
  assert.deepEqual([pu.sesiones[5].h, pu.sesiones[6].h], [4.5, 2.5]);
  assert.match(ses('2027-05-24', 'umbral'), /^3 × 8 min/);
  assert.deepEqual([...ca.sesiones.slice(3, 5).map((d) => d.tipo)], ['activacion', 'descanso']);
  assert.match(P.textoSesion('simulacro', 5.5, 0, '2027-04-24', 'carga', 325), /≈ 234–241 W\)\. El pulso es la alarma/);
  // Fondos y simulacros de 6 h o más: subidas al 72–75 % hasta el final.
  assert.match(P.textoSesion('simulacro', 7.5, 0, '2027-05-15', 'carga', 325), /^Subidas al 72–75 % del FTP \(≈ 234–244 W\).*10 min en total como mucho\. Objetivo 80–90 g/);
  assert.match(P.textoSesion('fondo', 6.5, 0, '2027-04-03', 'carga', 325, 40), /como mucho\. En la 3ª–4ª hora, 2 × 20 min/);
  assert.equal(P.iFSesion('simulacro', '2027-05-15', 'carga', 0, 7.5), 0.72);
  // El bajón se ensaya solo en el simulacro, no en los fondos.
  assert.match(P.textoSesion('simulacro', 7.5, 0, '2027-05-15', 'carga', 325), /geles\)\. En la última hora, ensaya el bajón una vez: unos 30 g de hidratos, 10 min a 180–200 W y vuelta al ritmo hasta el siguiente puerto\.$/);
  assert.match(P.textoSesion('simulacro', 5.5, 0, '2027-04-24', 'carga', 325), /ensaya el bajón/);
  assert.doesNotMatch(P.textoSesion('fondo', 6.5, 0, '2027-04-03', 'carga', 325, 40), /bajón/);
});

test('plan: una Z2 cumplida en duración y dentro del rango cuenta como hecha aunque dé menos TSS', () => {
  const d = panel('2026-12-16T12:00:00', {...base, actividades: historial(), calendario: cal2027});
  const P = d.__ctx.window.pe;
  const z2 = {tipo: 'z2', h: 2, tss: 92};
  const bici = (h, np) => ({deporte: 'Ride', horas: h, np});
  // 23-dic: 1 h 58 a 192 W de normalizada (FTP 325) más pesas: hecha.
  assert.equal(P.suaveCumplida(z2, [bici(1.97, 192), {deporte: 'WeightTraining', horas: 0.5}], 325), true);
  assert.equal(P.suaveCumplida(z2, [bici(1.5, 200)], 325), false); // corta
  assert.equal(P.suaveCumplida(z2, [bici(2, 150)], 325), false); // por debajo del rango
  assert.equal(P.suaveCumplida({tipo: 'ss', h: 2, tss: 128}, [bici(2, 200)], 325), false); // calidad: manda el TSS
  assert.equal(P.npPrevista(2, 92, 325), 220);
});

test('hidratos: g/h de cada salida frente al objetivo de su época', () => {
  const acts = [act('h1', '2026-12-20T08:00:00', {horas: 4}), act('h2', '2026-12-26T08:00:00', {horas: 5}), act('h3', '2026-12-27T08:00:00', {horas: 2})];
  const sensaciones = [{id: 'h1', fecha: '2026-12-20T08:00:00', hc_g: 240}, {id: 'h2', fecha: '2026-12-26T08:00:00', hc_gh: 70}];
  const D = panel('2026-12-28T12:00:00', {...base, actividades: acts, sensaciones}).data('hidratos').data;
  assert.deepEqual(D.map((r) => [r.id, r.gh, r.g]), [['h1', 60, 240], ['h2', 70, 350]]);
  assert.deepEqual([...D[0].obj], [65, 70]);
  assert.equal(panel('2026-12-28T12:00:00', {...base, actividades: acts}).data('hidratos').data, null);
});

test('simulacros: techo de ritmo al 72–75 % del FTP y control por mitades', () => {
  const acts = [act('f1', '2026-12-26T08:00:00', {horas: 4.7})];
  const detalles = [{id: 'f1', fecha: '2026-12-26T08:00:00', sim: {s1: 295, s2: 211, h1: 150, h2: 148}}];
  const D = panel('2026-12-28T12:00:00', {...base, zonas: [{ftp: 325}], actividades: acts, detalles}).data('simulacros').data;
  const r = D.filas[0];
  assert.deepEqual([...r.techo], [234, 244]);
  assert.equal(r.caida, 28); assert.equal(r.caidaLat, 28); assert.equal(r.control, 'rojo');
  const ok = panel('2026-12-28T12:00:00', {...base, zonas: [{ftp: 325}], actividades: acts, detalles: [{...detalles[0], sim: {s1: 240, s2: 236, h1: 150, h2: 151}}]}).data('simulacros').data.filas[0];
  assert.equal(ok.ritmo, 5); assert.equal(ok.control, 'verde');
});

test('sensaciones: medias móviles de 7 y 28 días con cuántas notas salen', () => {
  const acts = [], sensaciones = [];
  const dias = ['2026-11-05', '2026-11-12', '2026-11-20', '2026-11-27', '2026-11-29'];
  const piernas = [8, 8, 7, 5, 5];
  dias.forEach((f, i) => { acts.push(act(`s${i}`, `${f}T08:00:00`)); sensaciones.push({id: `s${i}`, fecha: `${f}T08:00:00`, piernas: piernas[i]}); });
  const S = panel('2026-12-01T12:00:00', {...base, actividades: acts, sensaciones}).data('sens').data;
  const d = S.dias.find((x) => x.fecha === '2026-11-29');
  assert.equal(d.piernas_7, 5); assert.equal(d.piernas_7n, 2);
  assert.equal(d.piernas_28, 6.6); assert.equal(d.piernas_28n, 5);
  assert.equal(S.res.piernas.d7.n, 2);
});

test('TSS previsto: centro del rango, parte baja en descarga, fondos como salen de verdad', () => {
  const P = panel('2026-12-30T12:00:00', base).__ctx.pe;
  assert.equal(P.iFPrevisto('z2', '2027-01-12', 'carga'), 0.65);
  assert.equal(P.iFPrevisto('z2', '2026-12-30', 'descarga'), 0.61);
  assert.deepEqual([...P.zonaSesion('z2', 'descarga')], [57, 65]);
  assert.equal(P.iFPrevisto('recup', '2027-01-12', 'carga'), 0.5);
  assert.equal(P.iFPrevisto('fondo', '2027-01-17', 'descarga', 0, 4), 0.65);
  assert.equal(P.iFPrevisto('ss', '2027-01-12', 'carga'), P.iFSesion('ss', '2027-01-12', 'carga'));
});
