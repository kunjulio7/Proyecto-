// Sesiones que se publican para el widget de iPhone: las mismas que da el plan del panel.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sesionesWidget, semanaWidget} from '../scripts/plan-widget.mjs';

const historial = () => {
  const acts = [];
  for (let i = 0; i < 120; i++) {
    const f = new Date(Date.UTC(2026, 7, 24) + i * 864e5).toISOString().slice(0, 10);
    if (i % 7 !== 0) acts.push({id: `h${i}`, fecha: `${f}T09:00:00`, nombre: `Salida ${i}`, deporte: 'Ride', km: 50, desnivel_m: 500, horas: 2, np: 220, esfuerzo: 100});
  }
  return acts;
};
const cal = [{fecha: '2027-02-21', nombre: 'Castellón Gravel Race', prioridad: 'B'}, {fecha: '2027-06-05', nombre: 'Gigante de Piedra', prioridad: 'A'}];
const D = {actividades: historial(), zonas: [{ftp: 325}], ftp_hist: [], perfil: [{peso_kg: 69}], detalles: [], carreras: [], calendario: cal,
  ajustes: [{fecha: '2026-12-22', tipo: 'ss', h: 2}, {fecha: '2026-12-23', tipo: 'z2', h: 2}]};

test('widget: hoy y mañana como en el panel, sin nada privado', () => {
  const s = sesionesWidget(D, Date.parse('2026-12-22T06:00:00Z'));
  assert.equal(s.length, 2);
  assert.deepEqual(s.map((x) => x.fecha), ['2026-12-22', '2026-12-23']);
  assert.equal(s[0].tipo, 'ss');
  assert.match(s[0].que, /^3 × 18 min/);
  assert.equal(s[0].vatios, '286–306 W');
  assert.equal(s[1].tipo, 'z2');
  assert.deepEqual(Object.keys(s[0]).sort(), ['fecha', 'h', 'nombre', 'que', 'tipo', 'tss', 'vatios']);
  // Domingo por la noche en Madrid: hoy es domingo y mañana el lunes de la semana siguiente.
  const d = sesionesWidget(D, Date.parse('2026-12-27T22:30:00Z'));
  assert.deepEqual(d.map((x) => x.fecha), ['2026-12-27', '2026-12-28']);
  // Una carrera solo con su nombre el día que toca (o el anterior).
  const c = sesionesWidget(D, Date.parse('2027-02-20T08:00:00Z'));
  assert.equal(c[1].nombre, 'Castellón Gravel Race');
  assert.ok(!JSON.stringify(sesionesWidget(D, Date.parse('2027-02-10T08:00:00Z'))).includes('Castellón'));
});

test('widget: la semana con lo previsto y lo hecho, sin nada privado', () => {
  const acts = [...D.actividades, {id: 'x1', fecha: '2026-12-22T09:00:00', nombre: 'Salida secreta', deporte: 'Ride', km: 60, desnivel_m: 800, horas: 2, np: 260, esfuerzo: 120}];
  const s = semanaWidget({...D, actividades: acts}, Date.parse('2026-12-23T06:00:00Z'));
  assert.equal(s.length, 7);
  assert.equal(s[0].fecha, '2026-12-21');
  assert.equal(s[6].fecha, '2026-12-27');
  assert.ok(s[1].hecho && s[1].hecho.h === 2 && s[1].hecho.tss > 0);
  assert.equal(s[3].hecho, null);
  assert.ok(s.every((d) => d.tss >= 0 && typeof d.h === 'number'));
  assert.deepEqual(Object.keys(s[1]).sort(), ['estado', 'fecha', 'h', 'hecho', 'tipo', 'tss']);
  assert.ok(!JSON.stringify(s).includes('secreta'));
});
