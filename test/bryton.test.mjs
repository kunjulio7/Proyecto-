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

// Bryton con páginas en trozos (versión 1): 3 páginas en la bici 0 y ninguna bici más.
function conPaginas() {
  const lista = [0, 6, 0, 1, 0, 2, 1, 0, 1, 3, 0, 1];
  const campos = {'0,0': [10, 11, 12, 13, 14, 15], '0,1': [200, 21], '1,0': [30, 31, 32]};
  const enviados = []; let oir;
  const emitir = (b) => oir({target: {value: new DataView(B.conSuma(b).buffer)}});
  return {enviados, addEventListener: (_, f) => { oir = f; }, startNotifications: async () => {},
    writeValueWithResponse: async (b) => {
      enviados.push([...b]);
      if (b.length === 2 || b[1] !== 2) return;
      const [orden, , n, bici, tipo, numero, casillas, modo] = b;
      if (bici !== 0) return;
      if (orden === 21) emitir(n === 0 ? [21, 1, 0, 0, 3, 3] : [21, 1, n, ...lista.slice((n - 1) * 8, n * 8)]);
      if (orden === 22) emitir(n === 0 ? [22, 1, 0, 0, tipo, numero, casillas, modo, 2, 2, 12] : [22, 1, n, ...campos[`${tipo},${numero}`], 0, 0]);
    }};
}

test('páginas de datos: junta los trozos, numera y lee los campos sin cambiar nada', async () => {
  const f = conPaginas();
  const c = B.crearCanal(f, undefined, 20);
  await c.abrir();
  const p = await c.paginas(1, 0);
  assert.deepEqual(p.map((x) => [x.nombre, x.casillas, x.modo, x.visible]), [['Página 1', 6, 0, 1], ['Página 2', 2, 1, 0], ['Vuelta 1', 3, 0, 1]]);
  assert.deepEqual(await c.campos(1, p[0], 0), [10, 11, 12, 13, 14, 15]);
  assert.deepEqual(await c.campos(1, p[1], 0), [200, 21]);
  assert.deepEqual(await c.campos(1, p[2], 0), [30, 31, 32]);
  await assert.rejects(c.paginas(1, 1), /sin respuesta/);
  for (const b of f.enviados) if (b.length > 2) assert.equal(b[1], 2);
});

test('páginas de datos en el formato antiguo', async () => {
  const f = falso({'21,2': [21, 1, (6 << 2) | 1, (1 << 6) | (3 << 2)], '22,2': [22, 1, 0, 0, 6, 2, 8, 1, 2, 3, 4, 5, 6]});
  const c = B.crearCanal(f, undefined, 20);
  await c.abrir();
  const p = await c.paginas(0);
  assert.deepEqual(p.map((x) => [x.nombre, x.casillas, x.visible]), [['Página 1', 6, 1], ['Vuelta 1', 3, 0]]);
  assert.deepEqual(await c.campos(0, p[0]), [1, 2, 3, 4, 5, 6]);
});
