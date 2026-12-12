import crypto from 'crypto';

const SECRET_KEY = process.env.SESSION_SECRET || 'myplayad-session-secret-key-2026';
export const PBKDF2_V2_ITERATIONS = 210_000;
const LEGACY_PBKDF2_ITERATIONS = 1000;

export type UserRole = 'SUPER_ADMIN' | 'CLIENT';

export interface SessionPayload {
  userId: string;
  username: string;
  name: string;
  role: UserRole;
  planId?: string | null;
  planName?: string | null;
  exp: number;
}

// Genera un hash seguro con sal PBKDF2-SHA512 (OWASP 210,000 iteraciones)
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_V2_ITERATIONS, 64, 'sha512').toString('hex');
  return `pbkdf2_v2:${PBKDF2_V2_ITERATIONS}:${salt}:${hash}`;
}

// Indica si el hash almacenado usa formato legacy y conviene re-hashearlo al iniciar sesión
export function needsPasswordRehash(storedHash: string): boolean {
  if (!storedHash) return true;
  if (!storedHash.startsWith('pbkdf2_v2:')) return true;
  const parts = storedHash.split(':');
  const iter = Number(parts[1]);
  return !Number.isFinite(iter) || iter < PBKDF2_V2_ITERATIONS;
}

// Verifica si la contraseña coincide con el hash almacenado (v2, legacy v1 o texto plano legacy)
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;

  // Formato moderno v2: pbkdf2_v2:<iterations>:<salt>:<hash>
  if (storedHash.startsWith('pbkdf2_v2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const originalHash = parts[3];
    if (!Number.isFinite(iterations) || iterations < 1000 || !salt || !originalHash) return false;
    const hash = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');
    const a = Buffer.from(hash, 'utf8');
    const b = Buffer.from(originalHash, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // Soporte para contraseñas legacy en texto plano
  if (!storedHash.includes(':')) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // Formato legacy v1: <salt>:<hash> (1000 iteraciones)
  const [salt, originalHash] = storedHash.split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.pbkdf2Sync(password, salt, LEGACY_PBKDF2_ITERATIONS, 64, 'sha512').toString('hex');
  const a = Buffer.from(hash, 'utf8');
  const b = Buffer.from(originalHash, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Crea un token de sesión firmado con HMAC-SHA256
export function createSessionToken(payload: Omit<SessionPayload, 'exp'>, expiresInDays = 7): string {
  const exp = Date.now() + expiresInDays * 24 * 60 * 60 * 1000;
  const data: SessionPayload = { ...payload, exp };

  const payloadBase64 = Buffer.from(JSON.stringify(data)).toString('base64url');
  const signature = crypto.createHmac('sha256', SECRET_KEY).update(payloadBase64).digest('base64url');

  return `${payloadBase64}.${signature}`;
}

// Verifica la firma y la fecha de expiración del token de sesión
export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;

  const [payloadBase64, signature] = token.split('.');
  if (!payloadBase64 || !signature) return null;

  const expectedSignature = crypto.createHmac('sha256', SECRET_KEY).update(payloadBase64).digest('base64url');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expectedSignature, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const payload: SessionPayload = JSON.parse(Buffer.from(payloadBase64, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) {
      return null; // Expirado
    }
    return payload;
  } catch {
    return null;
  }
}
