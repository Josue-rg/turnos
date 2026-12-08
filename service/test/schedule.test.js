import test from 'node:test';
import assert from 'node:assert/strict';

import {
  weekdayOf,
  minutesOf,
  rangesOverlap,
  generateSlots,
  toHHmm,
} from '../src/lib/time.js';
import { isTime, isWeekday } from '../src/lib/validate.js';

test('weekdayOf devuelve el día correcto (0 = domingo)', () => {
  assert.equal(weekdayOf('2026-12-07'), 1); // lunes
  assert.equal(weekdayOf('2026-12-06'), 0); // domingo
  assert.equal(weekdayOf('2026-12-12'), 6); // sábado
  assert.equal(weekdayOf('2026-02-30'), null); // fecha imposible
});

test('minutesOf entiende HH:MM y DATETIME completo', () => {
  assert.equal(minutesOf('09:30'), 570);
  assert.equal(minutesOf('09:30:00'), 570);
  assert.equal(minutesOf('2026-12-07 16:05:00'), 965);
  assert.equal(minutesOf('basura'), null);
  assert.equal(toHHmm(965), '16:05');
});

test('rangesOverlap detecta cruces reales', () => {
  assert.equal(rangesOverlap(540, 570, 560, 590), true);
  assert.equal(rangesOverlap(540, 570, 570, 600), false); // tocar el borde no se cruza
  assert.equal(rangesOverlap(540, 630, 560, 590), true); // uno contiene al otro
});

test('generateSlots respeta duración, intervalo y cierre', () => {
  assert.deepEqual(
    generateSlots({ openTime: '09:00', closeTime: '12:00', durationMin: 45, stepMin: 30 }),
    ['09:00', '09:30', '10:00', '10:30', '11:00'],
  );
  assert.deepEqual(
    generateSlots({ openTime: '09:00', closeTime: '10:00', durationMin: 60, stepMin: 30 }),
    ['09:00'],
  );
  assert.deepEqual(
    generateSlots({ openTime: '19:00', closeTime: '09:00', durationMin: 30, stepMin: 30 }),
    [],
  );
});

test('isTime valida horarios de 24 horas', () => {
  assert.equal(isTime('09:00'), true);
  assert.equal(isTime('23:59'), true);
  assert.equal(isTime('09:00:00'), true);
  assert.equal(isTime('24:00'), false);
  assert.equal(isTime('9:00'), false);
  assert.equal(isTime('09:60'), false);
  assert.equal(isTime('hola'), false);
});

test('isWeekday acepta 0..6', () => {
  assert.equal(isWeekday(0), true);
  assert.equal(isWeekday(6), true);
  assert.equal(isWeekday('3'), true);
  assert.equal(isWeekday(7), false);
  assert.equal(isWeekday(1.5), false);
});
