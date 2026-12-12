import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getCurrentMonthlyWindow,
  calculateProratedPrice,
  getEffectiveAnnualPrice,
  formatCurrency,
  normalizeHardwareType,
  getHardwareLabel,
  getHardwareShortPrefix,
  getHardwarePrefixClasses,
} from '../../src/lib/billing.ts';

describe('HU-04 / SCRUM-5 — Facturación y Prorrateo Mensual (billing.ts)', () => {
  describe('getCurrentMonthlyWindow', () => {
    it('[Happy Path TC-04.1] calcula ventana mensual (28-31 días) incluso en contrato de 6 meses', () => {
      const ref = new Date('2026-04-01T12:00:00.000Z');
      const win = getCurrentMonthlyWindow('2026-01-15T00:00:00.000Z', '2026-07-15T23:59:59.000Z', ref);
      assert.ok(win);
      assert.equal(win.hasActiveCycle, true);
      assert.ok(win.cycleDays >= 28 && win.cycleDays <= 31, `cycleDays debe estar en [28,31], fue ${win.cycleDays}`);
      assert.equal(win.cycleEnd.getUTCDate(), 15);
      assert.equal(win.cycleEnd.getUTCMonth(), 3); // Abril (0-indexed)
    });

    it('[Edge Case TC-04.4] ajusta corte día 31 en febrero no bisiesto (28) y bisiesto (29)', () => {
      const refNonLeap = new Date('2026-02-10T12:00:00.000Z');
      const winNonLeap = getCurrentMonthlyWindow('2026-01-31T00:00:00.000Z', '2026-12-31T23:59:59.000Z', refNonLeap);
      assert.ok(winNonLeap);
      assert.equal(winNonLeap.cycleEnd.getUTCMonth(), 1); // Febrero
      assert.equal(winNonLeap.cycleEnd.getUTCDate(), 28);

      const refLeap = new Date('2028-02-10T12:00:00.000Z');
      const winLeap = getCurrentMonthlyWindow('2028-01-31T00:00:00.000Z', '2028-12-31T23:59:59.000Z', refLeap);
      assert.ok(winLeap);
      assert.equal(winLeap.cycleEnd.getUTCMonth(), 1); // Febrero
      assert.equal(winLeap.cycleEnd.getUTCDate(), 29);
    });

    it('[Edge Case TC-04.7] retorna hasActiveCycle=false cuando el contrato ya venció', () => {
      const ref = new Date('2026-08-01T00:00:00.000Z');
      const win = getCurrentMonthlyWindow('2026-01-01T00:00:00.000Z', '2026-07-01T00:00:00.000Z', ref);
      assert.ok(win);
      assert.equal(win.hasActiveCycle, false);
    });

    it('[Negative Path] retorna null cuando planEndsAt es nulo o fecha inválida', () => {
      assert.equal(getCurrentMonthlyWindow(null, null), null);
      assert.equal(getCurrentMonthlyWindow('2026-01-01', 'fecha-invalida'), null);
    });
  });

  describe('calculateProratedPrice', () => {
    it('[Happy Path TC-04.1] aplica Regla de 3 exacta sobre el mes vigente', () => {
      const now = new Date('2026-04-16T00:00:00.000Z'); // ~15 días restantes hasta 30 de abril
      const res = calculateProratedPrice(300000, '2026-04-01T00:00:00.000Z', '2026-04-30T23:59:59.999Z', now);
      assert.equal(res.hasActiveCycle, true);
      assert.ok(res.cycleDays >= 29 && res.cycleDays <= 30);
      assert.equal(res.remainingDays, 15);
      assert.equal(res.proratedAmount, Math.round((300000 * res.remainingDays) / res.cycleDays));
    });

    it('[Edge Case TC-04.7] sin ciclo activo cobra mensual completo sin NaN', () => {
      const res = calculateProratedPrice(120000, null, null);
      assert.equal(res.hasActiveCycle, false);
      assert.equal(res.proratedAmount, 120000);
      assert.equal(res.remainingDays, 30);
      assert.equal(res.cycleDays, 30);
    });

    it('[Edge Case TC-04.8] precios negativos, cero o NaN se normalizan a 0', () => {
      assert.equal(calculateProratedPrice(-50000, null, null).proratedAmount, 0);
      assert.equal(calculateProratedPrice(0, null, null).proratedAmount, 0);
      assert.equal(calculateProratedPrice(Number.NaN, null, null).proratedAmount, 0);
    });
  });

  describe('getEffectiveAnnualPrice', () => {
    it('[Happy Path TC-04.2] calcula precio anual y ahorro con descuento del 20%', () => {
      const res = getEffectiveAnnualPrice({
        monthlyPrice: 100000,
        annualPrice: 1200000,
        annualDiscountPercent: 20,
      });
      assert.deepEqual(res, {
        baseAnnual: 1200000,
        discountPercent: 20,
        finalAnnual: 960000,
        savings: 240000,
      });
    });

    it('[Edge Case TC-04.6] usa monthlyPrice * 12 cuando annualPrice es null o 0', () => {
      const res = getEffectiveAnnualPrice({
        monthlyPrice: 50000,
        annualPrice: null,
        annualDiscountPercent: 10,
      });
      assert.equal(res.baseAnnual, 600000);
      assert.equal(res.finalAnnual, 540000);
      assert.equal(res.savings, 60000);
    });

    it('[Edge Case TC-04.5] acota descuentos fuera de rango (<0 a 0, >100 a 100)', () => {
      const neg = getEffectiveAnnualPrice({ monthlyPrice: 100000, annualPrice: 1000000, annualDiscountPercent: -25 });
      assert.equal(neg.discountPercent, 0);
      assert.equal(neg.finalAnnual, 1000000);

      const over = getEffectiveAnnualPrice({ monthlyPrice: 100000, annualPrice: 1000000, annualDiscountPercent: 150 });
      assert.equal(over.discountPercent, 100);
      assert.equal(over.finalAnnual, 0);
      assert.equal(over.savings, 1000000);
    });

    it('[Negative Path] soporta plan null o undefined devolviendo ceros', () => {
      assert.deepEqual(getEffectiveAnnualPrice(null), {
        baseAnnual: 0,
        discountPercent: 0,
        finalAnnual: 0,
        savings: 0,
      });
    });
  });

  describe('Terminología y helpers de Hardware (HU-06 / SCRUM-7)', () => {
    it('[Happy Path] retorna prefijos y etiquetas oficiales con ortografía Kiosco (con c)', () => {
      assert.equal(normalizeHardwareType('HUB'), 'HUB');
      assert.equal(normalizeHardwareType('KIOSK_MEDIUM'), 'KIOSK_MEDIUM');
      assert.equal(normalizeHardwareType('KIOSK_LARGE'), 'KIOSK_LARGE');
      assert.equal(getHardwareShortPrefix('HUB'), 'Hub');
      assert.equal(getHardwareShortPrefix('KIOSK_MEDIUM'), 'Kiosco Mediano');
      assert.equal(getHardwareShortPrefix('KIOSK_LARGE'), 'Kiosco Grande');
      assert.equal(getHardwareLabel('KIOSK_MEDIUM'), 'Kiosco Mediano en Arriendo');
      assert.equal(getHardwareLabel('KIOSK_LARGE'), 'Kiosco Grande en Arriendo');
      assert.match(getHardwarePrefixClasses('KIOSK_LARGE'), /blue/);
      assert.match(getHardwarePrefixClasses('KIOSK_MEDIUM'), /purple/);
      assert.match(getHardwarePrefixClasses('HUB'), /emerald/);
    });

    it('[Edge Case TC-06.4] normaliza valores desconocidos o nulos a OWN / Hub', () => {
      assert.equal(normalizeHardwareType('UNKNOWN'), 'OWN');
      assert.equal(normalizeHardwareType(null), 'OWN');
      assert.equal(getHardwareShortPrefix(null), 'Hub');
      assert.equal(getHardwareLabel('INVALID'), 'Equipo Propio');
    });

    it('[Happy Path] formatea moneda COP y maneja NaN de forma segura', () => {
      assert.match(formatCurrency(150000), /150[.,]000/);
      assert.match(formatCurrency(Number.NaN), /0/);
    });
  });
});
