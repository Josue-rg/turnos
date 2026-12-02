import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeDateTime,
  isValidDate,
  buildSlots,
  toMinutes,
  toHHmm,
} from '../src/lib/time.js';

test('normalizeDateTime acepta los formatos que manda el navegador', () => {
  assert.equal(normalizeDateTime('2026-12-01T10:30'), '2026-12-01 10:30:00');
  assert.equal(normalizeDateTime('2026-12-01 10:30'), '2026-12-01 10:30:00');
  assert.equal(normalizeDateTime('2026-12-01 10:30:00'), '2026-12-01 10:30:00');
});

test('normalizeDateTime rechaza basura sin lanzar excepción', () => {
  assert.equal(normalizeDateTime('mañana'), null);
  assert.equal(normalizeDateTime('2026-13-40 99:99'), null);
  assert.equal(normalizeDateTime(null), null);
  assert.equal(normalizeDateTime(undefined), null);
});

test('isValidDate distingue fechas reales de imposibles', () => {
  assert.equal(isValidDate('2026-02-28'), true);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('2026-2-3'), false);
});

test('buildSlots respeta la duración del servicio', () => {
  const slots = buildSlots({ date: '2026-12-01', durationMin: 60 });
  assert.equal(slots[0], '2026-12-01 09:00:00');
  assert.equal(slots.at(-1), '2026-12-01 18:00:00');
  assert.equal(slots.length, 19);
});

test('conversión de minutos es simétrica', () => {
  assert.equal(toHHmm(toMinutes('14:45')), '14:45');
});
