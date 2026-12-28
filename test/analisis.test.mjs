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

test('ritmo en las subidas: primera y segunda mitad', async () => {
  const {ritmoSubidas} = await import('../scripts/analisis.mjs');
  // 2 h: llano a 150 W y subidas al 6 % a 240 W (1ª mitad) y 200 W (2ª mitad), 25 min cada una.
  const t = [], w = [], alt = [], dist = [];
  let a = 0, d = 0;
  for (let i = 0; i < 7200; i++) {
    const sube = (i >= 1200 && i < 2700) || (i >= 4800 && i < 6300);
    const v = sube ? 4 : 9;
    t.push(i); w.push(sube ? (i < 3600 ? 240 : 200) : 150); dist.push(d); alt.push(a);
    d += v; if (sube) a += v * 0.06;
  }
  const fc = w.map((x) => (x >= 240 ? 150 : x >= 200 ? 148 : 120));
  const r = ritmoSubidas(t, w, alt, dist, fc);
  assert.ok(Math.abs(r.s1 - 240) <= 8, String(r.s1)); assert.ok(Math.abs(r.s2 - 200) <= 8, String(r.s2));
  assert.ok(r.h1 >= 145 && r.h2 >= 143, `${r.h1} ${r.h2}`);
  assert.ok(r.t1 >= 1200 && r.t2 >= 1200);
  // Menos de 20 min subiendo en una mitad: no comparable.
  const corto = ritmoSubidas(t.slice(0, 5000), w.slice(0, 5000), alt.slice(0, 5000), dist.slice(0, 5000));
  assert.equal(corto.s2, null);
  assert.equal(ritmoSubidas([0, 1], [100, 100], [0, 0], [0, 5]), null);
});

test('potencia normalizada del stream: constante = media; series suben la NP', async () => {
  const {potenciaNormalizada} = await import('../scripts/analisis.mjs');
  const t = Array.from({length: 3600}, (_, i) => i);
  assert.deepEqual(potenciaNormalizada(t, t.map(() => 200)), {np: 200, w: 200});
  // 3 × 15' a 275 W y el resto a 30 W (como una salida de MTB con subidas y bajadas).
  const w = t.map((i) => (Math.floor(i / 600) % 2 === 0 ? 275 : 30));
  const r = potenciaNormalizada(t, w);
  assert.ok(r.np > r.w * 1.2 && r.np < 250, JSON.stringify(r));
  assert.equal(potenciaNormalizada([0, 1], [100, 100]), null);
});
