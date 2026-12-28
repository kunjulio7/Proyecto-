import test from 'node:test';
import assert from 'node:assert/strict';
import {clavePublica, cifrarLinea, descifrarLinea, leerLugarChat, leerSensacionesChat, leerTokenChat} from '../scripts/sensaciones-chat.mjs';

test('sensaciones del chat: se cifran con la clave pública y solo las lee la contraseña', () => {
  const pub = clavePublica('contraseña-de-prueba');
  assert.equal(pub, clavePublica('contraseña-de-prueba'));
  const l1 = cifrarLinea(pub, '2026-12-14 | Piernas 2 energía 5 sueño 6');
  const l2 = cifrarLinea(pub, '2026-12-15 | piernas 6/10 · sueño 7');
  assert.doesNotMatch(l1, /Piernas|2026/);
  assert.equal(descifrarLinea('contraseña-de-prueba', l1), '2026-12-14 | Piernas 2 energía 5 sueño 6');
  assert.throws(() => descifrarLinea('otra', l1));
  const {filas, malas} = leerSensacionesChat('contraseña-de-prueba', `# cabecera\n${l1}\n${l2}\nbasura\n`);
  assert.equal(malas, 1);
  assert.deepEqual(filas.map((f) => [f.id, f.piernas, f.animo, f.sueno]), [['chat-2026-12-14', 2, 5, 6], ['chat-2026-12-15', 6, undefined, 7]]);
});

test('sensaciones del panel: lo que cifra el navegador lo descifra el workflow', async () => {
  const {readFileSync} = await import('node:fs');
  const vm = await import('node:vm');
  const ctx = {window: {}, crypto: globalThis.crypto, btoa, atob, TextEncoder, TextDecoder, Uint8Array, String};
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../site/panel-sensform.js', import.meta.url), 'utf8'), ctx);
  const P = ctx.window.pe;
  const texto = P.textoSens({dia: '2026-12-14', piernas: '2', energia: '5', sueno: '6', horas: '7,5'});
  assert.equal(texto, '2026-12-14 | piernas 2 · energía 5 · dormí 7.5 h · sueño 6');
  const linea = await P.cifrarSens(clavePublica('clave-x'), texto);
  assert.equal(descifrarLinea('clave-x', linea), texto);
  const {filas} = leerSensacionesChat('clave-x', linea);
  assert.deepEqual([filas[0].piernas, filas[0].animo, filas[0].sueno, filas[0].sueno_h], [2, 5, 6, 7.5]);
});

test('token del formulario: se sube cifrado y solo lo lee la contraseña', async () => {
  const {readFileSync} = await import('node:fs');
  const vm = await import('node:vm');
  const subidas = [];
  const fetch = async (url, op = {}) => {
    if (!op.method) return {ok: false, status: 404};
    subidas.push({url, cuerpo: JSON.parse(op.body), auth: op.headers.Authorization});
    return {ok: true, status: 201};
  };
  const ctx = {window: {}, crypto: globalThis.crypto, btoa, atob, TextEncoder, TextDecoder, Uint8Array, String, JSON, fetch};
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../site/panel-sensform.js', import.meta.url), 'utf8'), ctx);
  const token = 'github_pat_' + 'A1b2C3d4E5'.repeat(4);
  await ctx.window.pe.guardarTokenGithub('yo/panel', clavePublica('clave-x'), token);
  assert.equal(subidas.length, 1);
  assert.match(subidas[0].url, /contents\/plan\/token\.cifrado$/);
  const archivo = Buffer.from(subidas[0].cuerpo.content, 'base64').toString('utf8');
  assert.ok(!archivo.includes(token) && !archivo.includes('github_pat_'));
  assert.equal(leerTokenChat('clave-x', archivo), token);
  assert.equal(leerTokenChat('otra', archivo), null);
  assert.equal(leerTokenChat('clave-x', cifrarLinea(clavePublica('clave-x'), 'token | no-es-un-token')), null);
  // Las sensaciones no confunden la línea del token con una nota.
  assert.deepEqual(leerSensacionesChat('clave-x', archivo), {filas: [], malas: 0, hidratos: []});
});

test('lugar del tiempo: cifrado, solo lo lee la contraseña y se valida', () => {
  const pub = clavePublica('clave-x');
  const t = [cifrarLinea(pub, 'lugar | Pueblo | 40.06 | -0.13'), cifrarLinea(pub, 'lugar | Malo | 200 | 0')].join('\n');
  assert.deepEqual(leerLugarChat('clave-x', t), {nombre: 'Pueblo', lat: 40.06, lon: -0.13});
  assert.equal(leerLugarChat('otra', t), null);
});

test('parte del tiempo: resumen del día, mejor franja y avisos', async () => {
  const {readFileSync} = await import('node:fs');
  const vm = await import('node:vm');
  const {tiempoPrueba} = await import('./e2e/datos-prueba.mjs');
  const ctx = {window: {}};
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../site/panel-tiempo.js', import.meta.url), 'utf8'), ctx);
  const R = ctx.window.pe.resumenTiempo(tiempoPrueba('2026-12-15'), '2026-12-15');
  assert.equal(R.cielo, 'Nubes y claros');
  assert.deepEqual([R.min, R.max, R.lluvia, R.luz[0], R.luz[1]], [2, 14, 70, '08:10', '17:45']);
  assert.deepEqual(R.franjas.map((f) => f.h), [8, 10, 12, 14, 16, 18]);
  // Seca hasta las 16 h y rachas desde las 15 h: la mejor franja acaba antes.
  assert.ok(R.mejor.hasta <= 15 && R.mejor.desde >= 9, JSON.stringify(R.mejor));
  assert.equal(R.avisos.length, 3);   // rachas, lluvia y frío
  assert.equal(ctx.window.pe.resumenTiempo(tiempoPrueba('2026-12-15'), '2027-01-01'), null);
});

test('hidratos del formulario: aparte de las sensaciones, la última del día manda', () => {
  const pub = clavePublica('clave-x');
  const ls = ['2026-12-26 | piernas 6 · energía 7', '2026-12-26 | hc 250 g', '2026-12-26 | hc 300 g', '2026-12-27 | sueño 8'].map((t) => cifrarLinea(pub, t)).join('\n');
  const {filas, hidratos} = leerSensacionesChat('clave-x', ls);
  assert.deepEqual(hidratos, [{dia: '2026-12-26', hc_g: 300}]);
  assert.equal(filas.find((f) => f.fecha.startsWith('2026-12-26')).piernas, 6);
});

test('copia de hidratos para Claude: se lee con su clave, no con la del panel', async () => {
  const {leerHidratosClaude} = await import('../scripts/sensaciones-chat.mjs');
  const pub = clavePublica('secreto-claude');
  const ls = ['2026-12-26 | hc 250 g', '2026-12-26 | hc 300 g', '2026-12-27 | hc 120 g'].map((t) => cifrarLinea(pub, t)).join('\n');
  assert.deepEqual(leerHidratosClaude('secreto-claude', ls), [{dia: '2026-12-26', hc_g: 300}, {dia: '2026-12-27', hc_g: 120}]);
  assert.deepEqual(leerHidratosClaude('otra', ls), []);
});

test('píldoras del entrenador: las dos últimas tandas, la más nueva primero', async () => {
  const {leerEntrenadorChat} = await import('../scripts/sensaciones-chat.mjs');
  const pub = clavePublica('clave-x');
  const t = (f, n) => cifrarLinea(pub, `entrenador | ${JSON.stringify({fecha: f, pildoras: Array.from({length: n}, (_, i) => ({tipo: 'mejora', texto: `p${i}`}))})}`);
  const archivo = ['# cabecera', t('2026-12-21', 2), t('2026-12-28', 3), t('2026-12-14', 1), cifrarLinea(pub, 'entrenador | {roto'), 'basura'].join('\n');
  const T = leerEntrenadorChat('clave-x', archivo);
  assert.deepEqual(T.map((x) => [x.fecha, x.pildoras.length]), [['2026-12-28', 3], ['2026-12-21', 2]]);
  assert.deepEqual(leerEntrenadorChat('otra', archivo), []);
});

test('estómago: se junta con los hidratos del día y no borra las sensaciones', async () => {
  const {leerHidratosClaude} = await import('../scripts/sensaciones-chat.mjs');
  const pub = clavePublica('clave-x');
  const ls = ['2026-12-26 | piernas 6 · energía 7', '2026-12-26 | hc 300 g', '2026-12-26 | estómago 4'].map((t) => cifrarLinea(pub, t)).join('\n');
  const {filas, hidratos} = leerSensacionesChat('clave-x', ls);
  assert.deepEqual(hidratos, [{dia: '2026-12-26', hc_g: 300, estomago: 4}]);
  const f = filas.find((x) => x.fecha.startsWith('2026-12-26'));
  assert.equal(f.piernas, 6); assert.equal(f.animo, 7); assert.equal(f.estomago, 4);
  assert.deepEqual(leerHidratosClaude('clave-x', ls), [{dia: '2026-12-26', hc_g: 300, estomago: 4}]);
});
