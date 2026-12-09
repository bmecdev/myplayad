export type ProrationResult = {
  monthlyPrice: number;
  remainingDays: number;
  cycleDays: number;
  proratedAmount: number;
  hasActiveCycle: boolean;
  cycleEndsAt: string | null;
};

/**
 * Calcula el precio proporcional por regla de 3 cuando se agrega un Hub
 * en medio del ciclo de facturación mensual de un cliente.
 *
 * Fórmula: precioProrrateado = precioMensual * (díasRestantes / díasTotalesDelCiclo)
 */
export function calculateProratedPrice(
  monthlyPrice: number,
  planStartsAt?: Date | string | null,
  planEndsAt?: Date | string | null,
  now: Date = new Date()
): ProrationResult {
  const safePrice = Number.isFinite(monthlyPrice) && monthlyPrice > 0 ? monthlyPrice : 0;

  if (!planEndsAt) {
    return {
      monthlyPrice: safePrice,
      remainingDays: 30,
      cycleDays: 30,
      proratedAmount: Math.round(safePrice),
      hasActiveCycle: false,
      cycleEndsAt: null,
    };
  }

  const end = new Date(planEndsAt);
  if (isNaN(end.getTime())) {
    return {
      monthlyPrice: safePrice,
      remainingDays: 30,
      cycleDays: 30,
      proratedAmount: Math.round(safePrice),
      hasActiveCycle: false,
      cycleEndsAt: null,
    };
  }

  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  let cycleDays = 30;
  if (planStartsAt) {
    const start = new Date(planStartsAt);
    if (!isNaN(start.getTime()) && end.getTime() > start.getTime()) {
      const diff = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
      if (diff >= 1 && diff <= 366) {
        cycleDays = diff;
      }
    }
  }

  const rawRemaining = Math.ceil((end.getTime() - now.getTime()) / MS_PER_DAY);
  const remainingDays = Math.max(0, Math.min(cycleDays, rawRemaining));
  const proratedAmount =
    cycleDays > 0 ? Math.round((safePrice * remainingDays) / cycleDays) : Math.round(safePrice);

  return {
    monthlyPrice: safePrice,
    remainingDays,
    cycleDays,
    proratedAmount,
    hasActiveCycle: rawRemaining > 0,
    cycleEndsAt: end.toISOString(),
  };
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(safe);
}

export type HardwareType = 'OWN' | 'HUB' | 'KIOSK_MEDIUM' | 'KIOSK_LARGE';

export function normalizeHardwareType(value?: string | null): HardwareType {
  if (value === 'HUB') return 'HUB';
  if (value === 'KIOSK_MEDIUM') return 'KIOSK_MEDIUM';
  if (value === 'KIOSK_LARGE') return 'KIOSK_LARGE';
  return 'OWN';
}

export function getHardwareLabel(value?: string | null): string {
  if (value === 'HUB') return 'Hub en Arriendo';
  if (value === 'KIOSK_MEDIUM') return 'Kiosco Mediano en Arriendo';
  if (value === 'KIOSK_LARGE') return 'Kiosco Grande en Arriendo';
  return 'Equipo Propio';
}

export function getHardwareShortPrefix(value?: string | null): string {
  if (value === 'KIOSK_LARGE') return 'Kiosco Grande';
  if (value === 'KIOSK_MEDIUM') return 'Kiosco Mediano';
  return 'Hub';
}

export function getHardwarePrefixClasses(value?: string | null): string {
  if (value === 'KIOSK_LARGE') {
    return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
  }
  if (value === 'KIOSK_MEDIUM') {
    return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
  }
  return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
}
