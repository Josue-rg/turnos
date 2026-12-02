import test from 'node:test';
import assert from 'node:assert/strict';

import { hashPassword, verifyPassword, signToken, verifyToken } from '../src/lib/auth.js';

process.env.JWT_SECRET = 'secreto-de-prueba-con-mas-de-24-caracteres';

test('hashPassword no guarda la contraseña en claro', async () => {
  const hash = await hashPassword('unaClaveSegura123');
  assert.notEqual(hash, 'unaClaveSegura123');
  assert.ok(hash.length > 40);
});

test('verifyPassword acepta la correcta y rechaza la incorrecta', async () => {
  const hash = await hashPassword('unaClaveSegura123');
  assert.equal(await verifyPassword('unaClaveSegura123', hash), true);
  assert.equal(await verifyPassword('otraClave', hash), false);
  assert.equal(await verifyPassword('unaClaveSegura123', null), false);
});

test('el token firmado conserva identidad y rol', () => {
  const token = signToken({ id: 7, name: 'Ana', role: 'RECEPCIONISTA' });
  const payload = verifyToken(token);
  assert.equal(payload.sub, '7');
  assert.equal(payload.role, 'RECEPCIONISTA');
  assert.equal(payload.iss, 'turnos');
});

test('un token manipulado se rechaza', () => {
  const token = signToken({ id: 1, name: 'X', role: 'CLIENTE' });
  const parts = token.split('.');
  parts[1] = Buffer.from(JSON.stringify({ sub: '1', role: 'SUPERADMIN' })).toString('base64url');
  assert.equal(verifyToken(parts.join('.')), null);
  assert.equal(verifyToken('no-es-un-token'), null);
  assert.equal(verifyToken(undefined), null);
});
