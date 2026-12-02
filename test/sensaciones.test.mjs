import {test} from 'node:test';
import assert from 'node:assert/strict';
import {leerSensaciones, sensaciones} from '../scripts/sensaciones.mjs';

const casos = [
  ['rpe 7 · piernas 3 · sueño 6', {rpe: 7, piernas: 3, sueno: 6}],
  ['RPE: 8/10, piernas 6/10', {rpe: 8, piernas: 6}],
  ['Piernas 2/5 | dormí 6h', {piernas: 4, sueno_h: 6}],
  ['rpe7 piernas4 sueno 5', {rpe: 7, piernas: 4, sueno: 5}],
  ['Esfuerzo 9. Patas 2. Ánimo 8', {rpe: 9, piernas: 2, animo: 8}],
  ['Sueño 7,5h · sueño 6', {sueno_h: 7.5, sueno: 6}],
  ['RPE 6\n-- Intervals icu --\nrpe 2', {rpe: 6}],
  ['-- Intervals icu --\r\n💨 Viento: ESE 4 - 6 km/h\r\n🌡️ Temperatura: 13.7 a 16.0°C\r\nrpe 6 · piernas 7 · sueño 8', {rpe: 6, piernas: 7, sueno: 8}],
  ['🚵 ColQuest.cc :\n-Collado de Puertomingalvo (1450m)\n-- Intervals icu --\n☁️ Nubes: 78%', null],
  ['Esfuerzo de 2 horas con piernas cargadas', null],
  ['Pos 14 general 3er M30', null],
  ['rpe 15', null],
  ['', null]
];

test('lee las sensaciones escritas en la descripción', () => {
  for (const [txt, esperado] of casos) assert.deepEqual(leerSensaciones(txt), esperado, txt);
});

test('usa el esfuerzo percibido de Strava solo si no lo has escrito', () => {
  assert.deepEqual(sensaciones('', 6), {rpe: 6});
  assert.deepEqual(sensaciones('rpe 8', 6), {rpe: 8});
  assert.deepEqual(sensaciones('piernas 5', null), {piernas: 5});
  assert.equal(sensaciones('', null), null);
});
