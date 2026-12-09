export type ProrationResult = {
  monthlyPrice: number;
  remainingDays: number;
  cycleDays: number;
  proratedAmount: number;
  hasActiveCycle: boolean;
  cycleStartsAt: string | null;
  cycleEndsAt: string | null;
};

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Calcula la ventana del ciclo MENSUAL vigente (siempre ~28-31 días)
 * usando el día de corte de `planEndsAt` (o `planStartsAt`), incluso si el contrato
 * del cliente dura varios meses (ej. 6 meses o 1 año).
 */
export function getCurrentMonthlyWindow(
  planStartsAt?: Date | string | null,
  planEndsAt?: Date | string | null,
  referenceDate: Date = new Date()
): { cycleStart: Date; cycleEnd: Date; cycleDays: number; hasActiveCycle: boolean } | null {
  if (!planEndsAt) return null;
  const contractEnd = new Date(planEndsAt);
  if (isNaN(contractEnd.getTime())) return null;

  const contractStart = planStartsAt ? new Date(planStartsAt) : null;
  const validContractStart =
    contractStart && !isNaN(contractStart.getTime()) ? contractStart : null;

  // Si el contrato ya venció respecto a la fecha de referencia
  if (contractEnd.getTime() <= referenceDate.getTime()) {
    return {
      cycleStart: new Date(contractEnd.getTime() - 30 * MS_PER_DAY),
      cycleEnd: contractEnd,
      cycleDays: 30,
      hasActiveCycle: false,
    };
  }

  // Día de corte mensual basado en planEndsAt (UTC)
  const cutoffDay = contractEnd.getUTCDate();

  // Buscar la próxima fecha de corte mensual >= referenceDate
  let year = referenceDate.getUTCFullYear();
  let month = referenceDate.getUTCMonth();

  const makeCutoff = (y: number, m: number) => {
    const lastDayOfMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(cutoffDay, lastDayOfMonth), 23, 59, 59, 999));
  };

  let cycleEnd = makeCutoff(year, month);
  if (cycleEnd.getTime() <= referenceDate.getTime()) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    cycleEnd = makeCutoff(year, month);
  }

  // No exceder el fin del contrato
  if (cycleEnd.getTime() > contractEnd.getTime()) {
    cycleEnd = contractEnd;
  }

  // Inicio del ciclo mensual = 1 mes antes de cycleEnd
  let prevYear = cycleEnd.getUTCFullYear();
  let prevMonth = cycleEnd.getUTCMonth() - 1;
  if (prevMonth < 0) {
    prevMonth = 11;
    prevYear -= 1;
  }
  let cycleStart = makeCutoff(prevYear, prevMonth);

  if (validContractStart && validContractStart.getTime() > cycleStart.getTime()) {
    cycleStart = validContractStart;
  }

  const rawCycleDays = Math.round((cycleEnd.getTime() - cycleStart.getTime()) / MS_PER_DAY);
  const cycleDays = Math.max(1, Math.min(31, rawCycleDays || 30));

  return {
    cycleStart,
    cycleEnd,
    cycleDays,
    hasActiveCycle: true,
  };
}

/**
 * Calcula el precio proporcional por regla de 3 dentro del ciclo MENSUAL vigente (máx. 30/31 días)
 * cuando se agrega un Hub en medio del mes.
 *
 * Fórmula: precioProrrateado = precioMensual * (díasRestantesDelMes / díasDelMes)
 */
export function calculateProratedPrice(
  monthlyPrice: number,
  planStartsAt?: Date | string | null,
  planEndsAt?: Date | string | null,
  now: Date = new Date()
): ProrationResult {
  const safePrice = Number.isFinite(monthlyPrice) && monthlyPrice > 0 ? monthlyPrice : 0;
  const window = getCurrentMonthlyWindow(planStartsAt, planEndsAt, now);

  if (!window || !window.hasActiveCycle) {
    return {
      monthlyPrice: safePrice,
      remainingDays: 30,
      cycleDays: 30,
      proratedAmount: Math.round(safePrice),
      hasActiveCycle: false,
      cycleStartsAt: null,
      cycleEndsAt: window ? window.cycleEnd.toISOString() : null,
    };
  }

  const rawRemaining = Math.ceil((window.cycleEnd.getTime() - now.getTime()) / MS_PER_DAY);
  const remainingDays = Math.max(0, Math.min(window.cycleDays, rawRemaining));
  const proratedAmount =
    window.cycleDays > 0
      ? Math.round((safePrice * remainingDays) / window.cycleDays)
      : Math.round(safePrice);

  return {
    monthlyPrice: safePrice,
    remainingDays,
    cycleDays: window.cycleDays,
    proratedAmount,
    hasActiveCycle: true,
    cycleStartsAt: window.cycleStart.toISOString(),
    cycleEndsAt: window.cycleEnd.toISOString(),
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

export function getEffectiveAnnualPrice(plan?: {
  monthlyPrice?: number | null;
  annualPrice?: number | null;
  annualDiscountPercent?: number | null;
} | null): {
  baseAnnual: number;
  discountPercent: number;
  finalAnnual: number;
  savings: number;
} {
  const monthly = Number(plan?.monthlyPrice) > 0 ? Number(plan?.monthlyPrice) : 0;
  const rawAnnual = Number(plan?.annualPrice) > 0 ? Number(plan?.annualPrice) : monthly * 12;
  const rawDisc = Number(plan?.annualDiscountPercent);
  const discountPercent = Number.isFinite(rawDisc) ? Math.min(100, Math.max(0, rawDisc)) : 0;
  const finalAnnual = Math.round(rawAnnual * (1 - discountPercent / 100));
  const savings = Math.max(0, Math.round(rawAnnual - finalAnnual));
  return {
    baseAnnual: Math.round(rawAnnual),
    discountPercent,
    finalAnnual,
    savings,
  };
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
