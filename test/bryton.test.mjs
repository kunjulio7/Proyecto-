import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../site/bryton-canal.js';
const B = globalThis.BrytonCanal;

// Bryton simulado: confirma cada consulta y responde lo que diga `respuestas`.
function falso(respuestas) {
  const enviados = []; let oir;
  const emitir = (b) => oir({target: {value: new DataView(Uint8Array.from(b).buffer)}});
  return {enviados, emitir, addEventListener: (_, f) => { oir = f; }, startNotifications: async () => {},
    writeValueWithResponse: async (b) => {
      enviados.push([...b]);
      if (b.length === 2) return;
      emitir([b[0], 10]);
      const r = respuestas[`${b[0]},${b[1]}`];
      if (r) emitir(B.conSuma(r));
    }};
}

test('mensajes de consulta con su suma', () => {
  assert.deepEqual([...B.consultas.bateria()], [24, 2, 26]);
  assert.deepEqual([...B.consultas.ftp()], [33, 2, 0, 35]);
  assert.deepEqual([...B.consultas.version(70)], [70, 4, 74]);
});

test('batería en porcentaje y en rayas', () => {
  assert.equal(B.leerBateria(B.conSuma([24, 1, 1, 87]), 1), '87 %');
  assert.equal(B.leerBateria(B.conSuma([24, 1, 0, 5, 4]), 1), '3 de 5 rayas');
  assert.equal(B.leerBateria(B.conSuma([24, 1, 5, 0]), 0), 'cargando');
});

test('lee, confirma lo recibido y nunca manda una orden de cambio', async () => {
  const f = falso({'24,4': [24, 5, 1, 0], '24,2': [24, 1, 1, 87], '33,2': [33, 1, 0, 0x45, 0x01]});
  const c = B.crearCanal(f, undefined, 50);
  await c.abrir();
  assert.equal(await c.version(24), 1);
  assert.equal(await c.bateria(1), '87 %');
  assert.equal(await c.ftp(), 325);
  assert.ok(f.enviados.some((b) => b.length === 2 && b[0] === 33 && b[1] === 10));
  for (const b of f.enviados) if (b.length > 2) assert.ok([2, 4].includes(b[1]), `orden de cambio: ${b}`);
});

test('sin respuesta o con la suma mal: avisa y permite seguir', async () => {
  const f = falso({'24,2': [24, 1, 1, 50]});
  const c = B.crearCanal(f, undefined, 20);
  await c.abrir();
  const p = c.ftp();
  f.emitir([33, 1, 0, 69, 1, 0]);
  await assert.rejects(p, /sin respuesta/);
  assert.equal(await c.bateria(1), '50 %');
});

test('función de nutrición: la admite, no la admite o no lo indica', async () => {
  const resp = (version, extra) => B.conSuma([47, 5, version, 0, 0, 255, 255, 255, 255, extra, 0, 0, 0]);
  assert.deepEqual(B.leerFunciones(resp(7, 3)), {version: 7, nutricion: true});
  assert.deepEqual(B.leerFunciones(resp(7, 1)), {version: 7, nutricion: false});
  assert.deepEqual(B.leerFunciones(resp(6, 3)), {version: 6, nutricion: null});
  assert.deepEqual(B.leerFunciones(B.conSuma([47, 5, 7, 0])), {version: 7, nutricion: null});
  const f = falso({'47,4': [47, 5, 7, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0]});
  const c = B.crearCanal(f, undefined, 50);
  await c.abrir();
  assert.equal((await c.funciones()).nutricion, true);
  assert.deepEqual(f.enviados[0], [47, 4, 51]);
});
