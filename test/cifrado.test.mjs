import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cifrar, cifrarPanel, descifrar, aColumnas, deColumnas, salPanel} from '../scripts/cifrado.mjs';

const datos = {hola: 'mundo', n: [1, 2, 3], acento: 'Gigante de Piedra · 6º M30'};

test('v1 y v2 se descifran con la misma contraseña', () => {
  assert.deepEqual(descifrar(cifrar(datos, 'clave'), 'clave'), datos);
  const s = cifrarPanel(datos, 'clave', 'usuario/repo');
  assert.equal(s.v, 2); assert.equal(s.gz, true); assert.ok(s.iter >= 600000);
  assert.deepEqual(descifrar(s, 'clave'), datos);
  assert.throws(() => descifrar(s, 'otra'));
});

test('la sal del panel es fija por repositorio y el IV cambia', () => {
  const a = cifrarPanel(datos, 'clave', 'usuario/repo'), b = cifrarPanel(datos, 'clave', 'usuario/repo');
  assert.equal(a.salt, b.salt); assert.notEqual(a.iv, b.iv);
  assert.notEqual(salPanel('a/b').toString('hex'), salPanel('a/c').toString('hex'));
});

test('lo que cifra Node lo descifra el navegador (WebCrypto + DecompressionStream)', async () => {
  const s = cifrarPanel(datos, 'clave', 'usuario/repo');
  const b64 = (x) => Uint8Array.from(Buffer.from(x, 'base64'));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('clave'), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: b64(s.salt), iterations: s.iter}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  const plano = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(s.iv)}, key, b64(s.data));
  const txt = await new Response(new Blob([plano]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  assert.deepEqual(JSON.parse(txt), datos);
});

test('formato por columnas', () => {
  const filas = [{a: 1, b: 'x'}, {a: 2, c: true}];
  assert.deepEqual(deColumnas(aColumnas(filas)), [{a: 1, b: 'x', c: null}, {a: 2, b: null, c: true}]);
});
