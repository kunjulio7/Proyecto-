import {test} from 'node:test';
import assert from 'node:assert/strict';
import {leerCalendario, leerFtp, conFtpStrava} from '../scripts/config.mjs';
import {marcarDuplicadas} from '../scripts/duplicadas.mjs';

test('calendario de carreras', () => {
  const c = leerCalendario('2027-06-05 | Gigante de Piedra | A\n# comentario\n2027-05-01 | Small | b | fecha estimada\nmal | x\n2027-02-21|Castellón Gravel Race');
  assert.deepEqual(c.map((x) => [x.fecha, x.prioridad]), [['2027-02-21', 'B'], ['2027-05-01', 'B'], ['2027-06-05', 'A']]);
  assert.equal(c[1].nota, 'fecha estimada');
  assert.deepEqual(leerCalendario('2027-05-01 | Teruel | O\n2027-06-12 | Berrea | opcional').map((x) => x.prioridad), ['O', 'O']);
});

test('historial de FTP', () => {
  assert.deepEqual(leerFtp('2026-03-01=321, 2025-01-01=300'), [{desde: '2025-01-01', ftp: 300}, {desde: '2026-03-01', ftp: 321}]);
  assert.deepEqual(leerFtp('', 321), [{desde: '1900-01-01', ftp: 321}]);
});

test('cambio de FTP en Strava sin tocar PANEL_FTP', () => {
  const h = leerFtp('2025-01-01=300, 2026-04-01=321');
  assert.equal(conFtpStrava(h, {ftp: 321, desde: '2026-12-01'}), h, 'mismo valor: no cambia');
  assert.deepEqual(conFtpStrava(h, {ftp: 300, desde: '2026-12-02'}).at(-1), {desde: '2026-12-02', ftp: 300, auto: true});
  assert.equal(conFtpStrava(h, {ftp: 300, desde: '2026-03-01'}), h, 'PANEL_FTP más reciente manda');
  assert.equal(conFtpStrava(h, null), h);
});

test('actividades duplicadas', () => {
  const acts = [
    {id: '1', ts: 1000, tiempo_s: 3600, deporte: 'Ride', np: 200, km: 30},
    {id: '2', ts: 1060, tiempo_s: 3500, deporte: 'VirtualRide', np: null, km: 29},
    {id: '3', ts: 1000, tiempo_s: 3600, deporte: 'Walk', km: 4},
    {id: '4', ts: 9000, tiempo_s: 3600, deporte: 'Ride', km: 20}
  ];
  assert.equal(marcarDuplicadas(acts), 1);
  assert.deepEqual(acts.map((a) => a.dup), [false, true, false, false]);
});

test('fecha de la última revisión semanal en plan/ajustes.txt', async () => {
  const {leerRevision, leerAjustes} = await import('../scripts/config.mjs');
  const txt = '# Ajustes...\n# revisado: 2026-12-07\n2026-12-09 | umbral | 1,5';
  assert.equal(leerRevision(txt), '2026-12-07');
  assert.equal(leerAjustes(txt).length, 1);
  assert.equal(leerRevision('# nada'), null);
});

test('ajustes: acepta el tipo «test» (test de FTP)', async () => {
  const {leerAjustes} = await import('../scripts/config.mjs');
  const a = leerAjustes('2026-12-19 | test | 2,5\n2026-12-20 | Test de FTP | 2');
  assert.deepEqual(a.map((x) => [x.tipo, x.h]), [['test', 2.5], ['test', 2]]);
});

test('FTP con fecha en plan/ftp.txt: cuenta desde el día siguiente al test', () => {
  const h = conFtpStrava(leerFtp('2024-01-01=290\n2026-12-02=300\n# comentario\n2026-12-19=325', 325), {ftp: 325, desde: '2026-12-18'});
  assert.deepEqual(h.at(-1), {desde: '2026-12-19', ftp: 325});
  assert.equal(h.length, 3);
});

test('FTP: los cambios vistos en Strava no se pierden al volver a cambiar', () => {
  const base = leerFtp('2025-01-01=300\n2026-04-01=321');
  const h = [{ftp: 300, desde: '2026-12-02'}, {ftp: 325, desde: '2026-12-18'}].reduce((l, v) => conFtpStrava(l, v), base);
  assert.deepEqual(h.map((x) => [x.desde, x.ftp]), [['2025-01-01', 300], ['2026-04-01', 321], ['2026-12-02', 300], ['2026-12-18', 325]]);
});
