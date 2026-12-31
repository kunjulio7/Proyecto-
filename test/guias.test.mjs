// «Para hoy»: qué parte de las guías sale cada día. Las guías de verdad van cifradas
// (plan/guias.cifrado); aquí se usan unas inventadas con la misma forma.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {cifrarLinea, clavePublica, leerGuiasChat} from '../scripts/sensaciones-chat.mjs';

const ctx = vm.createContext({window: {}, Date, Math, JSON, Map, Set});
ctx.window.pe = {};
const P = ctx.window.pe;
P.addDias = (f, n) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
P.difDias = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
vm.runInContext(readFileSync(new URL('../site/panel-guias.js', import.meta.url), 'utf8'), ctx);

const G = {
  comida: {meses: [{desde: '2026-12-01', horas: 5, bidones: 'B1', solido: 'S1', total: 340, mezcla: 'M1'}, {desde: '2027-03-01', horas: 6, bidones: 'B3', solido: 'S3', total: 510, mezcla: 'M3'}],
    reglas: ['R1'], desayuno: 'D1', medio: 'Medio'},
  pesas: {periodos: [{desde: '2027-01-04', hasta: '2027-03-21', dias: {3: 'principal', 0: 'corta'}, descargaMitad: true}],
    pesos: [{desde: '2027-01-04', texto: 'P8'}, {desde: '2027-01-11', texto: 'P12'}],
    sesiones: {principal: {titulo: 'Principal', pasos: ['e1']}, corta: {titulo: 'Corta', pasos: ['c1']}}, reglas: ['W1'], descarga: 'Mitad', antes: 'Sin pierna'},
  carrera: {semana: {titulo: 'Semana', pasos: ['s']}, vispera: {titulo: 'Víspera', pasos: ['v']}, dia: {titulo: 'Día', pasos: ['d']}},
  gigante: {carga: {titulo: 'Carga', pasos: ['k']}, desayuno: 'GD', comida: 'GC', umbralFtp: 335, ritmo: {A: ['ra'], B: ['rb']}, reglas: ['gr']},
  simulacro: ['sim']
};
const cal = [{fecha: '2027-02-21', nombre: 'Castellón', prioridad: 'B'}, {fecha: '2027-06-05', nombre: 'Gigante', prioridad: 'A'}];
const dia = (fecha, o = {}) => [...P.guiasDia(G, {fecha, tipo: 'z2', h: 1.5, sem: 'carga', ftp: 325, proximos: new Map(), calendario: cal, ...o})].map((b) => ({titulo: b.titulo, pasos: [...b.pasos]}));

test('guías: comida del fondo según el mes y las horas del día', () => {
  const [c] = dia('2027-01-09', {tipo: 'fondo', h: 5.5});
  assert.equal(c.titulo, 'Comida: 374 g de hidratos en 5,5 h (68 g/h)');
  assert.deepEqual(c.pasos, ['Bidones: B1 (para 5 h). Mezcla: M1.', 'Sólido: S1.', 'D1', 'R1']);
  assert.match(dia('2027-03-13', {tipo: 'simulacro', h: 6})[0].titulo, /85 g\/h/);
  assert.deepEqual(dia('2027-03-13', {tipo: 'simulacro', h: 6})[1].pasos, ['sim']);
  assert.match(dia('2027-01-10', {tipo: 'medio', h: 2.5})[0].titulo, /68 g de hidratos por hora/);
  assert.deepEqual(dia('2027-01-12'), [{titulo: 'Pesas: hoy no tocan', pasos: ['Mañana: principal.']}]); // martes de Z2: sin pesas, y cuándo tocan
});

test('guías: pesas por día de la semana, peso por fecha, descarga y 72 h antes', () => {
  const mie = dia('2027-01-13');
  assert.equal(mie[0].titulo, 'Principal');
  assert.deepEqual(mie[0].pasos, ['P12.', 'e1', 'W1']);
  assert.equal(dia('2027-01-10')[0].titulo, 'Corta');
  // Semana de descarga: solo la principal, con la mitad.
  assert.deepEqual(dia('2027-01-27', {sem: 'descarga'})[0].pasos, ['P12.', 'Mitad', 'e1', 'W1']);
  assert.deepEqual(dia('2027-01-31', {sem: 'descarga'}), [{titulo: 'Pesas: hoy no tocan', pasos: ['El miércoles 3: principal.']}]);
  // Test el sábado: el miércoles va sin pierna.
  assert.deepEqual(dia('2027-01-27', {proximos: new Map([['2027-01-30', 'test']])})[0], {titulo: 'Pesas: hoy sin pierna', pasos: ['Sin pierna']});
  assert.deepEqual(dia('2027-03-24'), []); // fuera de periodo
});

test('guías: material antes de la carrera y ritmo de la A según el FTP', () => {
  assert.equal(dia('2027-02-14')[0].titulo, 'Semana · Castellón');
  assert.equal(dia('2027-02-20')[0].titulo, 'Víspera · Castellón');
  assert.equal(dia('2027-02-21', {tipo: 'carrera'})[0].titulo, 'Día · Castellón');
  // La pesas del domingo no salen el día de carrera ni la comida del fondo.
  assert.equal(dia('2027-02-21', {tipo: 'carrera'}).length, 1);
  assert.deepEqual(dia('2027-06-03').map((b) => b.titulo), ['Carga']);
  assert.deepEqual(dia('2027-06-04').map((b) => b.titulo), ['Víspera · Gigante', 'Carga']);
  const g = dia('2027-06-05', {tipo: 'carrera'});
  assert.deepEqual(g.map((b) => b.titulo), ['Día · Gigante', 'Ritmo: plan B (FTP 325 W)', 'Comida en carrera']);
  assert.deepEqual(g[1].pasos, ['rb', 'gr']);
  assert.equal(dia('2027-06-05', {tipo: 'carrera', ftp: 340})[1].titulo, 'Ritmo: plan A (FTP 340 W)');
});

test('guías: cifradas, solo las lee la contraseña y gana la última línea', () => {
  const pub = clavePublica('clave-de-prueba');
  const t = [cifrarLinea(pub, `guias | ${JSON.stringify({v: 1})}`), cifrarLinea(pub, `guias | ${JSON.stringify({v: 2})}`), cifrarLinea(pub, 'guias | {roto')].join('\n');
  assert.deepEqual(leerGuiasChat('clave-de-prueba', t), {v: 2});
  assert.equal(leerGuiasChat('otra', t), null);
  assert.doesNotMatch(t, /guias|v":/);
});

test('guías: cada ejercicio de pierna dice su peso ({pierna})', () => {
  const G2 = {pesas: {periodos: [{desde: '2026-12-28', hasta: '2027-01-03', dias: {0: 'vuelta'}}],
    pesos: [{desde: '2026-12-28', texto: 'sin peso, 2 × 10'}],
    sesiones: {vuelta: {titulo: 'Pesas: vuelta', pasos: ['Sentadilla: {pierna}', 'Rumano: {pierna}']}}, reglas: ['W1']}};
  const d = (fecha) => [...P.guiasDia(G2, {fecha, tipo: 'z2', h: 1, sem: 'descarga', proximos: new Map(), calendario: []})].map((b) => ({titulo: b.titulo, pasos: [...b.pasos]}));
  assert.deepEqual(d('2027-01-03'), [{titulo: 'Pesas: vuelta', pasos: ['Sentadilla: sin peso, 2 × 10', 'Rumano: sin peso, 2 × 10', 'W1']}]);
  assert.deepEqual(d('2026-12-31'), [{titulo: 'Pesas: hoy no tocan', pasos: ['El domingo 3: vuelta (sin peso, 2 × 10).']}]);
  assert.deepEqual(d('2027-01-06'), []);
});

test('guías: pesas de pierna en pausa, sin fecha de vuelta', () => {
  const G3 = {pesas: {pausa: 'Vuelven cuando lo hablemos en el chat.', periodos: [{desde: '2026-12-28', hasta: '2027-03-21', dias: {0: 'vuelta', 3: 'principal'}}],
    pesos: [{desde: '2026-12-28', texto: 'sin peso, 2 × 10'}], sesiones: {vuelta: {titulo: 'V', pasos: ['{pierna}']}, principal: {titulo: 'Pr', pasos: ['{pierna}']}}}};
  const x = (fecha) => ({fecha, tipo: 'z2', h: 1, sem: 'carga', proximos: new Map(), calendario: []});
  for (const f of ['2027-01-03', '2027-01-05', '2027-01-06']) assert.deepEqual([...P.guiasDia(G3, x(f))].map((b) => ({titulo: b.titulo, pasos: [...b.pasos]})), [{titulo: 'Pesas de pierna: en pausa', pasos: ['Vuelven cuando lo hablemos en el chat.']}]);
  assert.equal(P.pesasCorto(G3, x('2027-01-03')), null);
});
