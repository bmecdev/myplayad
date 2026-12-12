import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRateLimit,
  peekRateLimit,
  recordRateLimitHit,
  resetRateLimit,
  getClientIp,
} from '../../src/lib/rateLimit.ts';

describe('AppSec — Rate Limiter de Ventana Deslizante (rateLimit.ts)', () => {
  it('[Happy Path] permite solicitudes dentro del límite y bloquea al excederlo', () => {
    const key = 'test_rl_1';
    resetRateLimit(key);
    const t0 = 1_000_000;

    assert.equal(checkRateLimit(key, 3, 60_000, t0).allowed, true);
    assert.equal(checkRateLimit(key, 3, 60_000, t0 + 1000).allowed, true);
    assert.equal(checkRateLimit(key, 3, 60_000, t0 + 2000).allowed, true);

    const blocked = checkRateLimit(key, 3, 60_000, t0 + 3000);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
    assert.ok(blocked.retryAfterSeconds >= 57);
  });

  it('[Edge Case] libera automáticamente la ventana al expirar windowMs', () => {
    const key = 'test_rl_2';
    resetRateLimit(key);
    const t0 = 2_000_000;

    assert.equal(checkRateLimit(key, 1, 10_000, t0).allowed, true);
    assert.equal(checkRateLimit(key, 1, 10_000, t0 + 5_000).allowed, false);
    assert.equal(checkRateLimit(key, 1, 10_000, t0 + 10_001).allowed, true);
  });

  it('[Happy Path] peekRateLimit + recordRateLimitHit + resetRateLimit funcionan para intentos fallidos de login', () => {
    const key = 'test_rl_login';
    resetRateLimit(key);
    const t0 = 3_000_000;

    assert.equal(peekRateLimit(key, 2, 60_000, t0).allowed, true);
    recordRateLimitHit(key, 60_000, t0);
    assert.equal(peekRateLimit(key, 2, 60_000, t0 + 100).allowed, true);
    recordRateLimitHit(key, 60_000, t0 + 200);
    assert.equal(peekRateLimit(key, 2, 60_000, t0 + 300).allowed, false);

    resetRateLimit(key);
    assert.equal(peekRateLimit(key, 2, 60_000, t0 + 400).allowed, true);
  });

  it('[Happy Path] getClientIp extrae primera IP de x-forwarded-for o fallback a x-real-ip', () => {
    const r1 = new Request('https://example.com', { headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' } });
    assert.equal(getClientIp(r1), '203.0.113.10');

    const r2 = new Request('https://example.com', { headers: { 'x-real-ip': '198.51.100.5' } });
    assert.equal(getClientIp(r2), '198.51.100.5');

    const r3 = new Request('https://example.com');
    assert.equal(getClientIp(r3), 'unknown');
  });
});
