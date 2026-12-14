import test from 'node:test';
import assert from 'node:assert/strict';
import {clavePublica, cifrarLinea, descifrarLinea, leerSensacionesChat} from '../scripts/sensaciones-chat.mjs';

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
