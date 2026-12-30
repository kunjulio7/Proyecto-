// Informe del plan con los datos reales, cifrado para Claude. Rama temporal: no va a main.
import {readFileSync, writeFileSync} from 'node:fs';
import vm from 'node:vm';
import {descifrar} from '../scripts/cifrado.mjs';
import {cifrarLinea} from '../scripts/sensaciones-chat.mjs';

const sobre = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const datos = descifrar(sobre, process.env.PANEL_PASSWORD);
const ds = datos.datasets || {};
const cols = (t) => (t && Array.isArray(t.cols) ? t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]]))) : t);
const todas = cols(ds.actividades) || [];
const D = {...ds, actividades: todas.filter((a) => !a.dup)};
const ahora = new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}).replace(' ', 'T');

function panel(holgura) {
  const leer = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [ahora])); }
    static now() { return new RealDate(ahora).getTime(); }
  }
  const calcs = {};
  const params = {inicio: `${ahora.slice(0, 4)}-01-01T00:00:00`};
  const ctx = {console, Date: FakeDate, Math, JSON, Map, Set, Number, String, Array, Object, Promise};
  ctx.window = ctx; ctx.self = ctx;
  ctx.document = {querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, getElementById: () => null};
  ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(leer('vendor/d3.min.js'), ctx);
  const hoyLocal = (d = new FakeDate()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const cache = {};
  ctx.dash = {
    params: () => ({...params}), setParams() {}, calc(id, o) { calcs[id] = o; }, onData() {}, draw() {}, hoyLocal,
    data(id) {
      if (id in cache) return cache[id];
      let out;
      if (id === 'todas') out = {status: 'ok', data: D.actividades};
      else if (id === 'actividades') out = {status: 'ok', data: D.actividades.filter((a) => String(a.fecha).startsWith(params.inicio.slice(0, 4)))};
      else if (calcs[id]) out = {status: 'ok', data: calcs[id].fn(...calcs[id].inputs.map((i) => ctx.dash.data(i).data))};
      else out = {status: 'ok', data: D[id] || []};
      return (cache[id] = out);
    }
  };
  vm.runInContext(leer('panel-setup.js'), ctx);
  vm.runInContext(leer('panel-entreno.js'), ctx);
  let plan = leer('panel-plan.js');
  if (holgura) plan = plan.replace('const HOLGURA = 1.5;', `const HOLGURA = ${holgura};`);
  vm.runInContext(plan, ctx);
  return ctx.dash;
}

const resumen = (d) => {
  const p = d.data('plan').data, c = d.data('camino').data;
  return {
    hoy: c?.hoy && {forma: Math.round(c.hoy.ctl ?? c.hoy.forma), frescura: Math.round(c.hoy.tsb ?? c.hoy.frescura)},
    objetivo: c?.objetivo, ediciones: (c?.eds || c?.ediciones || []).map((e) => ({fecha: String(e.fecha).slice(0, 10), ctl: e.ctl, tsb: e.tsb})),
    limitado: p?.limitado, horasTope: p?.horasTope, horasDispo: p?.horasDispo, llegada: p?.llegada, escenarios: p?.escenarios,
    semanas: (p?.semanas || []).map((s) => ({lunes: s.lunes, fase: s.fase, tipo: s.tipo, h: Math.round(s.h * 4) / 4, tss: s.tss, largo: s.largo, ctl: s.ctl, tsb: s.tsb, capacidad: s.capacidad, claves: s.claves}))
  };
};
const informe = {generado: datos.generado, ahora, normal: resumen(panel()), holgura3: resumen(panel(3)), holgura5: resumen(panel(5))};
writeFileSync(process.argv[3], cifrarLinea(readFileSync(new URL('../plan/clave-claude.pub', import.meta.url), 'utf8').trim(), JSON.stringify(informe)) + '\n');
console.log('Informe cifrado: sí');
