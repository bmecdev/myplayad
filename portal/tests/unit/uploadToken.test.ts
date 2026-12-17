import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createVideoUploadToken, verifyVideoUploadToken } from '../../src/lib/uploadToken.ts';

describe('uploadToken — tokens efímeros HMAC-SHA256 para subida de videos', () => {
  const secret = 'test-video-upload-secret-1234567890';
  const screenId = '8c42945d-029d-486c-b267-9a3e2e18fd1b';

  it('[Happy Path] genera y verifica un token válido para el screenId y dentro del TTL', () => {
    const now = 1_700_000_000_000;
    const { token, expiresAt } = createVideoUploadToken(screenId, secret, 300_000, now);
    assert.equal(expiresAt, now + 300_000);
    assert.equal(verifyVideoUploadToken(token, screenId, secret, now + 10_000), true);
  });

  it('[Edge Case] soporta el destino compartido "pool"', () => {
    const now = 1_700_000_000_000;
    const { token } = createVideoUploadToken('pool', secret, 300_000, now);
    assert.equal(verifyVideoUploadToken(token, 'pool', secret, now + 1_000), true);
  });

  it('[Negative Path] rechaza un token expirado', () => {
    const now = 1_700_000_000_000;
    const { token } = createVideoUploadToken(screenId, secret, 5_000, now);
    assert.equal(verifyVideoUploadToken(token, screenId, secret, now + 10_000), false);
  });

  it('[Negative Path] rechaza un token emitido para otro screenId', () => {
    const now = 1_700_000_000_000;
    const { token } = createVideoUploadToken(screenId, secret, 300_000, now);
    assert.equal(verifyVideoUploadToken(token, 'pool', secret, now + 1_000), false);
  });

  it('[Negative Path] rechaza un token alterado o con secreto incorrecto', () => {
    const now = 1_700_000_000_000;
    const { token } = createVideoUploadToken(screenId, secret, 300_000, now);
    const tampered = `${token.slice(0, -2)}ff`;
    assert.equal(verifyVideoUploadToken(tampered, screenId, secret, now + 1_000), false);
    assert.equal(verifyVideoUploadToken(token, screenId, 'wrong-secret', now + 1_000), false);
    assert.equal(verifyVideoUploadToken('invalid', screenId, secret, now + 1_000), false);
  });
});
