import crypto from 'crypto';

const SECRET_KEY = process.env.SESSION_SECRET || 'myplayad-session-secret-key-2026';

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

// Genera un hash seguro con sal para contraseñas
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

// Verifica si la contraseña coincide con el hash almacenado
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;

  // Soporte para contraseñas legacy en texto plano
  if (!storedHash.includes(':')) {
    return password === storedHash;
  }

  const [salt, originalHash] = storedHash.split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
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
