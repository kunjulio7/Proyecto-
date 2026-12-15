import test from 'node:test';
import assert from 'node:assert/strict';
import {clavePublica, cifrarLinea, descifrarLinea, leerSensacionesChat, leerTokenChat} from '../scripts/sensaciones-chat.mjs';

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
  assert.deepEqual(leerSensacionesChat('clave-x', archivo), {filas: [], malas: 0});
});
