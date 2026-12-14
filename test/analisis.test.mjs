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

test('durabilidad: potencia tras 2.000 y 3.000 kJ', async () => {
  const {durabilidad} = await import('../scripts/analisis.mjs');
  // 4 h: 3 h a 200 W (2.160 kJ) y luego 1 h a 250 W → tras 2.000 kJ el mejor de 20 min es 250 W.
  const t = [], w = [];
  for (let i = 0; i < 4 * 3600; i++) { t.push(i); w.push(i < 3 * 3600 ? 200 : 250); }
  const d = durabilidad(t, w);
  assert.equal(d.kj, Math.round((3 * 3600 * 200 + 3600 * 250) / 1000));
  assert.equal(d.k2000[1200], 250); assert.equal(d.k2000[300], 250);
  assert.equal(d.k3000, undefined);   // 3.060 kJ al final: no quedan 5 min por delante
  assert.equal(durabilidad([0, 1, 2], [100, 100, 100]), null);
});
