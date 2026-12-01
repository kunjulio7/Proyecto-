import {test} from 'node:test';
import assert from 'node:assert/strict';
import {leerPuesto, nombreBase, parecido} from '../scripts/carreras.mjs';

const casos = [
  ['Pos 14\n3er M30', 14, 3], ['Pos.35 general', 35, null], ['11h40\nPos14 general\n6M30', 14, 6],
  ['Pos 10 general 3er M30\n\n-- Intervals icu --\nViento: N 3 km/h', 10, 3], ['Pos. 35 UCI', 35, null],
  ['Sin buenas sensaciones', null, null], ['Un pinchazo me hizo perder 5 minutos.\nCreo que posición 27 de la general.', 27, null],
  ['Posición 24 general.\n40 minutos menos que el año pasado.', 24, null], ['Pos.16 M30', null, 16],
  ['5° General\n3er M30\nCierro el año 3er clasificado en el circuito', 5, 3], ['Posición 13 General 6°M30', 13, 6],
  ['Pinchazo y 10’ perdidos\nP24 6m30', 24, 6], ['Pos 32 general 7m30 \r\n194kms.. apagón de GPS', 32, 7], ['Pos80 general UCI', 80, null],
  ['Pos 61 General 19 M30', 61, 19], ['Pos24 7M30', 24, 7], ['Pos 17 general\r\nPos 5 M30\r\nacabo 3er M30 del circuito', 17, 5],
  ['Pos 17 7M30', 17, 7], ['Pos16', 16, null], ['3ero General 2° Senior', 3, 2], ['21 General 5ºM30', 21, 5],
  ['16 general 3ero M30', 16, 3], ['75 general\n23 M30', 75, 23], ['Pos 20 general \n7º M30', 20, 7],
  ['Posición 98  General \nPosición 124 etapa 3', 98, null], ['Posición 107 individual etapa 2', 107, null],
  ['Pos 14 / 3er M30', 14, 3], ['Puesto 12 de la general, 4º M30', 12, 4], ['Clasificación: 45/320. 7/60 en M30', 45, 7],
  ['2º M-30 y 18º general', 18, 2], ['M30: 5º · General: 33º', 33, 5], ['Pos 30 tras pinchar en el km 40. 4h12min', 30, null],
  ['Top 10 en la subida. 1h 23min. Pos 61 General 19 M30', 61, 19], ['Etapa 2: posición 50. General 31, 9 M30', 31, 9],
  ['6º General\n4º M30', 6, 4], ['Posición 18', 18, null], ['Buen petardazo en el 60', null, null]
];

test('lee el puesto en la general y en la categoría', () => {
  for (const [txt, g, c] of casos) {
    const r = leerPuesto(txt, 'Carrera');
    assert.equal(r.general, g, `general de ${JSON.stringify(txt)}`);
    assert.equal(r.categoria, c, `categoría de ${JSON.stringify(txt)}`);
  }
});

test('totales y nombre de categoría', () => {
  const r = leerPuesto('Clasificación: 45/320. 7/60 en M30');
  assert.deepEqual([r.general_total, r.categoria_total, r.cat_nombre], [320, 60, 'M30']);
  assert.equal(leerPuesto('2º M-30').cat_nombre, 'M30');
});

test('abandonos', () => {
  assert.equal(leerPuesto('¡Habrá días mejores!', 'Gravel race DNF').dnf, true);
  assert.equal(leerPuesto('Abandono en el km 40 por avería').dnf, true);
  assert.equal(leerPuesto('Casi abandono por calambres. Pos 45 general, 6º M30').dnf, false);
});

test('emparejar ediciones por nombre', () => {
  assert.equal(nombreBase('Gigante de piedra 26'), nombreBase('Gigante de Piedra 2025'));
  assert.equal(nombreBase('Etapa 3 vuelta Ibiza'), nombreBase('1era etapa vuelta Ibiza'));
  assert.ok(parecido('Gigante de piedra 26', 'Gigante de piedra 2025') === 1);
  assert.ok(parecido('Gigante de piedra 26', 'Gigante de piedra SMALL 2022') < 0.75);
});
