import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isEmail,
  isPhone,
  isName,
  isPassword,
  isRole,
  isStatus,
  isDuration,
  isPrice,
  isPositiveId,
} from '../src/lib/validate.js';

test('isEmail acepta correos válidos y rechaza basura', () => {
  assert.equal(isEmail('recepcion@turnos.mx'), true);
  assert.equal(isEmail('  ana.ruiz@clinica.com  '), true);
  assert.equal(isEmail('sin-arroba.mx'), false);
  assert.equal(isEmail('a@b'), false);
  assert.equal(isEmail(''), false);
  assert.equal(isEmail(null), false);
});

test('isPhone exige al menos 7 dígitos', () => {
  assert.equal(isPhone('7711234567'), true);
  assert.equal(isPhone('(771) 123-4567'), true);
  assert.equal(isPhone('12345'), false);
  assert.equal(isPhone('abcdefgh'), false);
});

test('isName respeta longitudes mínima y máxima', () => {
  assert.equal(isName('Ana Ruiz'), true);
  assert.equal(isName('Al'), false);
  assert.equal(isName('x'.repeat(121)), false);
});

test('isPassword exige 8 caracteres', () => {
  assert.equal(isPassword('12345678'), true);
  assert.equal(isPassword('1234567'), false);
  assert.equal(isPassword(12345678), false);
});

test('catálogos cerrados: rol, estado', () => {
  assert.equal(isRole('SUPERADMIN'), true);
  assert.equal(isRole('ADMIN'), false);
  assert.equal(isStatus('CANCELADA'), true);
  assert.equal(isStatus('cancelada'), false);
});

test('rangos numéricos del catálogo', () => {
  assert.equal(isDuration(30), true);
  assert.equal(isDuration(4), false);
  assert.equal(isDuration(241), false);
  assert.equal(isDuration('30'), true);

  assert.equal(isPrice(0), true);
  assert.equal(isPrice(350.5), true);
  assert.equal(isPrice(-1), false);
  assert.equal(isPrice('abc'), false);

  assert.equal(isPositiveId('12'), true);
  assert.equal(isPositiveId('0'), false);
  assert.equal(isPositiveId('1.5'), false);
});
