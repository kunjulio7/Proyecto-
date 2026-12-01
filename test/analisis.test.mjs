import {test} from 'node:test';
import assert from 'node:assert/strict';
import {curvaPotencia, tiempoEnZonas, porSegundo, desacoplamiento, zonasPotencia} from '../scripts/analisis.mjs';

const seg = (n) => [...Array(n).keys()];

test('curva de potencia con una serie conocida', () => {
  const t = seg(3600), w = t.map((i) => (i < 1200 ? 300 : 150));
  const c = curvaPotencia(t, w);
  assert.equal(c[5], 300); assert.equal(c[1200], 300); assert.equal(c[1800], 250); assert.equal(c[3600], 200);
  assert.equal(c[5400], undefined);
});

test('las pausas de más de 10 s cuentan como 0 W', () => {
  assert.deepEqual([...porSegundo([0, 1, 2, 30, 31], [100, 100, 100, 200, 200]).slice(0, 5)], [100, 100, 100, 0, 0]);
});

test('tiempo en zonas', () => {
  const t = seg(3600), w = t.map((i) => (i < 1200 ? 300 : 150));
  const z = tiempoEnZonas(t, w, zonasPotencia(321));
  assert.equal(z[0], 2400); assert.equal(z[3], 1200);
  assert.equal(z.reduce((a, b) => a + b, 0), 3600);
});

test('desacoplamiento aeróbico', () => {
  const t = seg(7200);
  assert.equal(desacoplamiento(t, t.map(() => 200), t.map(() => 135)), 0);
  assert.equal(desacoplamiento(t, t.map(() => 200), t.map((i) => (i < 3600 ? 130 : 140))), 7.1);
  assert.equal(desacoplamiento(seg(1000), seg(1000).map(() => 200), seg(1000).map(() => 130)), null, 'menos de 1 h');
});
