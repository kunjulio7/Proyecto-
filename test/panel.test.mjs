// Carga los cálculos reales de la web (panel-setup.js y panel-entreno.js) en un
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
