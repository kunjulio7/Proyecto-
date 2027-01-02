// Sesión de hoy y de mañana para el widget de iPhone, sacada del mismo plan que el panel
// (site/panel-plan.js ejecutado aquí, sin navegador), para que los dos digan siempre lo
// mismo. Solo sale lo que el widget muestra: fecha, tipo, nombre, duración, carga, qué
// hacer y vatios. Nada de sensaciones, pulso, lugares ni calendario: una carrera solo
// lleva su nombre si cae hoy o mañana.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const leer = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
const ZONA = 'Europe/Madrid';
const diaEn = (ms, zona = ZONA) => new Intl.DateTimeFormat('en-CA', {timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(ms));

// datasets: los mismos que van cifrados al panel, con las actividades ya en filas.
// Ejecuta el plan del panel tal cual y devuelve sus utilidades (P), el plan (p) y el FTP.
function planDe(datasets, ahora) {
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [ahora])); }
    static now() { return ahora; }
  }
  // Las opcionales (prioridad O) no cuentan para el plan, como en el panel.
  const D = {...datasets, calendario: (datasets.calendario || []).filter((r) => r.prioridad !== 'O')};
  const calcs = {}, cache = {};
  const ctx = {console: {log() {}, warn() {}, error() {}}, Date: FakeDate, Math, JSON, Map, Set, Number, String, Array, Object, Promise, Intl};
  ctx.window = ctx; ctx.self = ctx;
  ctx.document = {querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, getElementById: () => null};
  ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(leer('vendor/d3.min.js'), ctx);
  const params = {inicio: `${diaEn(ahora).slice(0, 4)}-01-01T00:00:00`};
  ctx.dash = {
    params: () => ({...params}), setParams() {}, calc(id, o) { calcs[id] = o; }, onData() {}, draw() {}, redibujar() {},
    hoyLocal: (d) => diaEn(d ? d.getTime() : ahora),
    data(id) {
      if (id in cache) return cache[id];
      let out;
      if (id === 'todas') out = {status: 'ok', data: D.actividades || []};
      else if (id === 'actividades') out = {status: 'ok', data: (D.actividades || []).filter((a) => String(a.fecha).startsWith(params.inicio.slice(0, 4)))};
      else if (id === 'objetivos') out = {status: 'ok', data: []};
      else if (calcs[id]) out = {status: 'ok', data: calcs[id].fn(...calcs[id].inputs.map((i) => ctx.dash.data(i).data))};
      else out = {status: D[id] ? 'ok' : 'error', data: D[id] || []};
      return (cache[id] = out);
    }
  };
  for (const f of ['panel-setup.js', 'panel-entreno.js', 'panel-plan.js']) vm.runInContext(leer(f), ctx);
  return {P: ctx.window.pe, p: ctx.dash.data('plan').data, ftp: Number(D.zonas?.[0]?.ftp) || null};
}

export function sesionesWidget(datasets, ahora = Date.now()) {
  const {P, p, ftp} = planDe(datasets, ahora);
  if (!p) return [];
  const hoy = diaEn(ahora), dias = new Set([hoy, P.addDias(hoy, 1)]);
  const out = [];
  for (const s of p.semanas) {
    const actual = s.lunes === p.semana.lunes;
    for (const d0 of actual ? p.semana.dias : s.sesiones) {
      if (!dias.has(d0.fecha)) continue;
      const tipo = d0.nuevo?.tipo || d0.tipo, h = d0.nuevo ? d0.nuevo.h : d0.h, tss = d0.nuevo ? d0.nuevo.tss : d0.tss;
      const T = P.TIPOS_PLAN[tipo];
      if (!T) continue;
      const z = P.zonaSesion ? P.zonaSesion(tipo, s.tipo) : T.z;
      const vatios = z && ftp && tipo !== 'carrera' ? (z[0] ? `${Math.round(z[0] * ftp / 100)}–${Math.round(z[1] * ftp / 100)} W` : `< ${Math.round(z[1] * ftp / 100)} W`) : null;
      out.push({
        fecha: d0.fecha, tipo, nombre: d0.carrera ? String(d0.carrera.nombre).slice(0, 40) : T.n, h: h || 0, tss: tss || 0,
        que: tipo === 'carrera' ? T.d : P.textoSesion(tipo, h, s.niveles?.[tipo] ?? s.nivel, d0.fecha, s.tipo, ftp, s.bloque), vatios
      });
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 2);
}

// La semana en curso (lunes a domingo) para el gráfico del widget: lo previsto cada día
// (ya reajustado, como en el panel) y lo hecho. Solo horas, TSS y si se cumplió: nada de
// nombres, lugares, pulso ni actividades.
export function semanaWidget(datasets, ahora = Date.now()) {
  const {p} = planDe(datasets, ahora);
  if (!p) return [];
  const r1 = (x) => Math.round(x * 100) / 100;
  return p.semana.dias.map((d) => {
    const nuevo = d.nuevo && !d.real;
    return {
      fecha: d.fecha, tipo: nuevo ? d.nuevo.tipo : d.tipo, h: r1((nuevo ? d.nuevo.h : d.h) || 0), tss: (nuevo ? d.nuevo.tss : d.tss) || 0,
      hecho: d.real ? {h: r1(d.real.h || 0), tss: Math.round(d.real.tss || 0)} : null, estado: d.estado || null
    };
  });
}
