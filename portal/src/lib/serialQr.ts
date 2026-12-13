const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParsedHubQr = {
  hw: string | null;
  id: string | null;
  raw: string;
};

/**
 * Genera el payload oficial del código QR de etiqueta física para un Hub/Kiosco.
 * Incluye ambos: serial de CPU (ancla física permanente) e ID del Hub (fallback).
 */
export function buildHubQrPayload(
  origin: string,
  screenId: string,
  hardwareSerial?: string | null
): string {
  const cleanOrigin = (origin || 'https://portal.myplayad.com').replace(/\/$/, '');
  const params = new URLSearchParams();
  const hw = hardwareSerial?.trim();
  const id = screenId.trim();
  if (hw) params.set('hw', hw);
  if (id) params.set('id', id);
  return `${cleanOrigin}/serials?${params.toString()}`;
}

/**
 * Parsea cualquier texto escaneado desde un QR o ingresado manualmente:
 * - URL oficial del portal: https://portal.myplayad.com/serials?hw=...&id=...
 * - JSON: {"hw":"...","id":"..."}
 * - UUID directo (screenId)
 * - Serial de CPU directo (ej. 6f0863f6fabdda79)
 */
export function parseHubQrPayload(input: string): ParsedHubQr {
  const raw = (input || '').trim();
  if (!raw) return { hw: null, id: null, raw: '' };

  // 1. Intentar parsear como URL con query params ?hw=&id=
  try {
    const asUrl = raw.startsWith('http://') || raw.startsWith('https://')
      ? new URL(raw)
      : raw.includes('?') && (raw.includes('hw=') || raw.includes('id='))
      ? new URL(`https://portal.myplayad.com/${raw.replace(/^\/+/, '')}`)
      : null;

    if (asUrl) {
      const hw = asUrl.searchParams.get('hw')?.trim() || null;
      const id = asUrl.searchParams.get('id')?.trim() || null;
      if (hw || id) return { hw, id, raw };
    }
  } catch {
    // no es URL válida
  }

  // 2. Intentar parsear como JSON
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const hw = typeof obj.hw === 'string' ? obj.hw.trim() : typeof obj.hardwareSerial === 'string' ? obj.hardwareSerial.trim() : null;
      const id = typeof obj.id === 'string' ? obj.id.trim() : typeof obj.screenId === 'string' ? obj.screenId.trim() : null;
      if (hw || id) return { hw, id, raw };
    } catch {
      // no es JSON válido
    }
  }

  // 3. UUID directo -> screenId
  if (UUID_REGEX.test(raw)) {
    return { hw: null, id: raw, raw };
  }

  // 4. Serial de CPU directo (o consoleId)
  return { hw: raw, id: null, raw };
}
