import crypto from 'crypto';

const WIFI_KEY_SECRET =
  process.env.MYPLAYAD_WIFI_KEY_SECRET || 'myplayad-hub-wifi-key-secret-2026-v1';

export const WIFI_KEY_FILENAME = 'myplayad-wifi.key';

export interface WifiKeyFileEnvelope {
  format: 'MYPLAYAD-WIFI-KEY-V1';
  screenId: string;
  keyId: string;
  createdAt: string;
  iv: string;
  tag: string;
  data: string;
}

function deriveKeyForScreen(screenId: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`${WIFI_KEY_SECRET}:${screenId}`)
    .digest();
}

/**
 * Genera el contenido cifrado (AES-256-GCM) del archivo `myplayad-wifi.key`
 * vinculado criptográficamente al `screenId` de la pantalla.
 * La contraseña y el SSID nunca viajan ni se almacenan en texto plano en la USB.
 */
export function createWifiKeyPayload(
  screenId: string,
  ssid: string,
  password: string
): { content: string; keyId: string; createdAt: string } {
  const key = deriveKeyForScreen(screenId);
  const iv = crypto.randomBytes(12);
  const keyId = crypto.randomBytes(8).toString('hex');
  const createdAt = new Date().toISOString();

  const plaintext = JSON.stringify({
    v: 1,
    screenId,
    keyId,
    ssid,
    password,
    createdAt,
  });

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(screenId, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const envelope: WifiKeyFileEnvelope = {
    format: 'MYPLAYAD-WIFI-KEY-V1',
    screenId,
    keyId,
    createdAt,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };

  return {
    content: JSON.stringify(envelope, null, 2) + '\n',
    keyId,
    createdAt,
  };
}
