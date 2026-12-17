import hubLatest from './hubLatestVersion.json' with { type: 'json' };

export const LATEST_HUB_VERSION: string = (hubLatest?.version || '1.0.0').replace(/^v/i, '');

const SEMVER_PARTS_RE = /^v?(\d+)\.(\d+)\.(\d+)/i;

export function parseSemver(version?: string | null): [number, number, number] | null {
  if (!version || typeof version !== 'string') return null;
  const match = version.trim().match(SEMVER_PARTS_RE);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Compara dos versiones SemVer.
 * Retorna -1 si a < b, 0 si a === b, 1 si a > b, o null si alguna es inválida.
 */
export function compareSemver(a?: string | null, b?: string | null): -1 | 0 | 1 | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;

  for (let i = 0; i < 3; i++) {
    if (pa[i] < pb[i]) return -1;
    if (pa[i] > pb[i]) return 1;
  }
  return 0;
}

/**
 * Determina si un Hub tiene una actualización disponible respecto a la última versión publicada.
 * - Si el Hub reportó versión y es estrictamente menor a `latestVersion` -> true.
 * - Si el Hub está online pero no ha reportado versión (`null`) -> true (corre versión anterior a v1.4.1).
 * - Si está offline sin versión conocida o ya está igual/superior -> false.
 */
export function isHubUpdateAvailable(
  installedVersion?: string | null,
  latestVersion: string = LATEST_HUB_VERSION,
  isOnline: boolean = false
): boolean {
  const cmp = compareSemver(installedVersion, latestVersion);
  if (cmp === null) {
    return isOnline;
  }
  return cmp < 0;
}
