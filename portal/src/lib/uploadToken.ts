import crypto from 'node:crypto';

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutos

/**
 * Genera un token HMAC-SHA256 efímero (5 min) ligado al screenId para subir un video
 * directamente al servidor de videos sin exponer nunca el secreto maestro al navegador.
 * Formato: "<screenId>.<expMs>.<hmacHex>"
 */
export function createVideoUploadToken(
  screenId: string,
  secret: string,
  ttlMs: number = DEFAULT_TTL_MS,
  nowMs: number = Date.now()
): { token: string; expiresAt: number } {
  const cleanScreenId = String(screenId || 'pool').trim() || 'pool';
  const expiresAt = nowMs + ttlMs;
  const payload = `${cleanScreenId}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return {
    token: `${payload}.${sig}`,
    expiresAt,
  };
}

/**
 * Verifica un token HMAC-SHA256 de carga de video con comparación en tiempo constante.
 */
export function verifyVideoUploadToken(
  token: string | null | undefined,
  expectedScreenId: string,
  secret: string,
  nowMs: number = Date.now()
): boolean {
  if (!token || typeof token !== 'string' || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [tokenScreenId, expStr, sigHex] = parts;
  if (!tokenScreenId || tokenScreenId !== expectedScreenId) return false;

  const expMs = Number(expStr);
  if (!Number.isFinite(expMs) || nowMs > expMs) return false;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${tokenScreenId}.${expStr}`)
    .digest('hex');

  const sigBuf = Buffer.from(sigHex, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expBuf);
}
