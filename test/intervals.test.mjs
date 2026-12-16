import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filaWellness, leerIntervals} from '../scripts/intervals.mjs';

test('convierte un día de wellness de Intervals', () => {
  const f = filaWellness({id: '2026-12-11', ctl: 61.234, atl: 70.9, hrv: 58, restingHR: 47, sleepSecs: 25200, weight: 69.4,
    sportInfo: [{type: 'Run', eftp: 4.1}, {type: 'Ride', eftp: 297.6}]});
  assert.deepEqual(f, {fecha: '2026-12-11', ctl: 61.2, atl: 70.9, eftp: 298, vfc: 58, fc_reposo: 47, sueno_h: 7, sueno_nota: null, peso: 69.4});
  assert.equal(filaWellness({id: 'mal'}), null);
});

test('sin secretos no llama a Intervals', async () => {
  assert.equal(await leerIntervals({id: '', clave: ''}), null);
});
