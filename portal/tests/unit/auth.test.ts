import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
  PBKDF2_V2_ITERATIONS,
  createSessionToken,
  verifySessionToken,
} from '../../src/lib/authCrypto.ts';

describe('HU-01 / SCRUM-2 — Criptografía de Contraseñas y Tokens de Sesión (auth.ts)', () => {
  describe('hashPassword & verifyPassword', () => {
    it('[Happy Path] genera hash PBKDF2 v2 (210k iter) con sal única y valida la contraseña correcta', () => {
      const h1 = hashPassword('MiClaveSegura2026!');
      const h2 = hashPassword('MiClaveSegura2026!');
      assert.ok(h1.startsWith(`pbkdf2_v2:${PBKDF2_V2_ITERATIONS}:`));
      assert.notEqual(h1, h2, 'Cada hash debe usar una sal aleatoria distinta');
      assert.equal(verifyPassword('MiClaveSegura2026!', h1), true);
      assert.equal(verifyPassword('MiClaveSegura2026!', h2), true);
      assert.equal(needsPasswordRehash(h1), false);
    });

    it('[Edge Case] soporta contraseñas legacy en texto plano y marca needsPasswordRehash=true', () => {
      assert.equal(verifyPassword('legacyPass', 'legacyPass'), true);
      assert.equal(verifyPassword('otraPass', 'legacyPass'), false);
      assert.equal(needsPasswordRehash('legacyPass'), true);
      assert.equal(needsPasswordRehash('salt:oldhash'), true);
    });

    it('[Negative Path] rechaza contraseña incorrecta o hash vacío', () => {
      const h = hashPassword('Correcta123');
      assert.equal(verifyPassword('Incorrecta123', h), false);
      assert.equal(verifyPassword('Correcta123', ''), false);
    });
  });

  describe('createSessionToken & verifySessionToken', () => {
    it('[Happy Path TC-01.1] firma y verifica un token HMAC-SHA256 válido', () => {
      const token = createSessionToken(
        {
          userId: 'user-1',
          username: 'cliente_cafe',
          name: 'Café Retro',
          role: 'CLIENT',
        },
        7
      );
      const payload = verifySessionToken(token);
      assert.ok(payload);
      assert.equal(payload.userId, 'user-1');
      assert.equal(payload.username, 'cliente_cafe');
      assert.equal(payload.role, 'CLIENT');
      assert.ok(payload.exp > Date.now());
    });

    it('[Edge Case TC-01.6] rechaza token expirado (expiresInDays negativo)', () => {
      const expired = createSessionToken(
        {
          userId: 'user-1',
          username: 'cliente_cafe',
          name: 'Café Retro',
          role: 'CLIENT',
        },
        -1
      );
      assert.equal(verifySessionToken(expired), null);
    });

    it('[Negative Path TC-01.6] rechaza token con payload o firma alterada o formato inválido', () => {
      const token = createSessionToken({
        userId: 'user-1',
        username: 'cliente_cafe',
        name: 'Café Retro',
        role: 'CLIENT',
      });
      const [body, sig] = token.split('.');
      const tamperedBody = Buffer.from(
        JSON.stringify({ userId: 'user-1', username: 'admin', name: 'Admin', role: 'SUPER_ADMIN', exp: Date.now() + 999999 })
      ).toString('base64url');

      assert.equal(verifySessionToken(`${tamperedBody}.${sig}`), null);
      assert.equal(verifySessionToken(`${body}.firma-falsa`), null);
      assert.equal(verifySessionToken(''), null);
      assert.equal(verifySessionToken('sin-punto'), null);
    });
  });
});
