'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Receipt,
  Monitor,
  Award,
  Calendar,
  Clock,
  Film,
  Gamepad2,
  Gift,
  Calculator,
  Users,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  HardDrive,
} from 'lucide-react';
import { calculateProratedPrice, getCurrentMonthlyWindow, getEffectiveAnnualPrice, formatCurrency, getHardwareLabel, getHardwareShortPrefix, getHardwarePrefixClasses } from '@/lib/billing';

type ScreenBillingItem = {
  id: string;
  name: string;
  location?: string | null;
  createdAt?: string;
  planId?: string | null;
  planBillingCycle?: 'MONTHLY' | 'ANNUAL' | string;
  pendingPlanId?: string | null;
  pendingPlanBillingCycle?: 'MONTHLY' | 'ANNUAL' | string | null;
  hardwareType?: 'OWN' | 'HUB' | 'KIOSK_MEDIUM' | 'KIOSK_LARGE' | string;
  hardwareMonthlyPrice?: number;
  plan?: {
    id: string;
    name: string;
    slug?: string;
    monthlyPrice?: number;
    annualPrice?: number;
    annualDiscountPercent?: number;
    maxVideosPerScreen?: number;
    maxGames?: number | null;
    allowRewards?: boolean;
  } | null;
  pendingPlan?: {
    id: string;
    name: string;
    slug?: string;
    monthlyPrice?: number;
    annualPrice?: number;
  } | null;
};

type ClientSummary = {
  id: string;
  name: string;
  username: string;
  role: 'SUPER_ADMIN' | 'CLIENT';
  isActive?: boolean;
  billingCycle?: 'MONTHLY' | 'ANNUAL' | string;
  planStartsAt?: string | null;
  planEndsAt?: string | null;
  screens?: ScreenBillingItem[];
};

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return 'Sin definir';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'Sin definir';
  return d.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function BillingPage() {
  const [currentUser, setCurrentUser] = useState<ClientSummary | null>(null);
  const [allClients, setAllClients] = useState<ClientSummary[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [screens, setScreens] = useState<ScreenBillingItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const fetchData = async () => {
    try {
      const meRes = await fetch('/api/auth/me');
      if (!meRes.ok) return;
      const meData = await meRes.json();
      const user: ClientSummary = meData.user;
      setCurrentUser(user);

      if (user.role === 'SUPER_ADMIN') {
        const [usersRes, screensRes] = await Promise.all([
          fetch('/api/users'),
          fetch('/api/screens'),
        ]);
        if (usersRes.ok) {
          const usersData: ClientSummary[] = await usersRes.json();
          const clientsOnly = usersData.filter((u) => u.role === 'CLIENT');
          setAllClients(clientsOnly);
          if (clientsOnly.length > 0 && !selectedClientId) {
            setSelectedClientId(clientsOnly[0].id);
          }
        }
        if (screensRes.ok) {
          const screensData = await screensRes.json();
          setScreens(screensData);
        }
      } else {
        const screensRes = await fetch('/api/screens');
        if (screensRes.ok) {
          const screensData = await screensRes.json();
          setScreens(screensData);
        } else {
          setScreens(user.screens || []);
        }
      }
    } catch (err) {
      console.error('Error cargando facturación:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const targetClient: ClientSummary | null = useMemo(() => {
    if (!currentUser) return null;
    if (!isSuperAdmin) return currentUser;
    return allClients.find((c) => c.id === selectedClientId) || allClients[0] || null;
  }, [currentUser, isSuperAdmin, allClients, selectedClientId]);

  const targetScreens: ScreenBillingItem[] = useMemo(() => {
    if (!targetClient) return [];
    if (!isSuperAdmin) return screens;
    return screens.filter((s: any) => s.userId === targetClient.id);
  }, [targetClient, isSuperAdmin, screens]);

  const isAnnualCloud = targetClient?.billingCycle === 'ANNUAL';

  // Calcular desglose por Hub:
  // - Servicio de Nube (Plan): Mensual o Anual según billingCycle del cliente
  // - Renta de Equipos (Hub / Kiosco Mediano / Kiosco Grande): SIEMPRE Mensual
  const billingRows = useMemo(() => {
    const monthlyWindow = getCurrentMonthlyWindow(
      targetClient?.planStartsAt,
      targetClient?.planEndsAt,
      new Date()
    );

    return targetScreens.map((screen) => {
      const hubIsAnnual = (screen.planBillingCycle || targetClient?.billingCycle) === 'ANNUAL';
      const planMonthlyPrice = screen.plan?.monthlyPrice ?? 0;
      const annualCalc = getEffectiveAnnualPrice(screen.plan);
      const planAnnualPrice = annualCalc.finalAnnual;
      const planPrice = hubIsAnnual ? planAnnualPrice : planMonthlyPrice;

      const hardwarePrice =
        screen.hardwareType && screen.hardwareType !== 'OWN'
          ? screen.hardwareMonthlyPrice ?? 0
          : 0;
      const monthlyPrice = (hubIsAnnual ? 0 : planMonthlyPrice) + hardwarePrice;
      const createdMs = screen.createdAt ? new Date(screen.createdAt).getTime() : null;

      // Un Hub se prorratea solo si fue agregado en medio del mes vigente (ventana de ~30 días)
      const addedMidCycle =
        Boolean(monthlyWindow?.hasActiveCycle && createdMs) &&
        (createdMs as number) > monthlyWindow!.cycleStart.getTime() + 1000 * 60 * 60 * 24 &&
        (createdMs as number) < monthlyWindow!.cycleEnd.getTime();

      const proration = addedMidCycle
        ? calculateProratedPrice(
            monthlyPrice,
            targetClient?.planStartsAt,
            targetClient?.planEndsAt,
            new Date(createdMs as number)
          )
        : null;

      return {
        screen,
        hubIsAnnual,
        planPrice,
        planMonthlyPrice,
        planAnnualPrice,
        hardwarePrice,
        monthlyPrice,
        addedMidCycle,
        proration,
        currentCycleCharge: proration ? proration.proratedAmount : Math.round(monthlyPrice),
      };
    });
  }, [targetScreens, targetClient, isAnnualCloud]);

  const totalAnnualPlans = useMemo(
    () => billingRows.reduce((sum, r) => sum + (r.hubIsAnnual ? r.planAnnualPrice : 0), 0),
    [billingRows]
  );

  const totalPlansMonthly = useMemo(
    () => billingRows.reduce((sum, r) => sum + (r.hubIsAnnual ? 0 : r.planMonthlyPrice), 0),
    [billingRows]
  );

  const totalHardwareMonthly = useMemo(
    () => billingRows.reduce((sum, r) => sum + r.hardwarePrice, 0),
    [billingRows]
  );

  const totalMonthly = useMemo(
    () => billingRows.reduce((sum, r) => sum + r.monthlyPrice, 0),
    [billingRows]
  );

  const totalCurrentCycle = useMemo(
    () => billingRows.reduce((sum, r) => sum + r.currentCycleCharge, 0),
    [billingRows]
  );

  const hasAnyProrated = useMemo(
    () => billingRows.some((r) => r.addedMidCycle && r.proration),
    [billingRows]
  );

  const planSummaryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of billingRows) {
      const name = r.screen.plan?.name || 'Sin plan';
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [billingRows]);

  const cycleStatus = useMemo(() => {
    if (!targetClient?.planEndsAt) {
      return { label: 'Sin fecha de corte definida', daysLeft: null, expired: false };
    }
    const end = new Date(targetClient.planEndsAt);
    const diffDays = Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return { label: `Vencido hace ${Math.abs(diffDays)} día(s)`, daysLeft: diffDays, expired: true };
    }
    if (diffDays === 0) {
      return { label: 'Vence hoy', daysLeft: 0, expired: false };
    }
    return { label: `Faltan ${diffDays} día(s) para el corte`, daysLeft: diffDays, expired: false };
  }, [targetClient]);

  if (loading) {
    return (
      <div className="text-center py-16 text-muted-foreground flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        <span>Cargando estado de cuenta...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Receipt className="w-8 h-8 text-emerald-400" />
            {isSuperAdmin ? 'Facturación por Cliente' : 'Mi Facturación'}
          </h1>
          <p className="text-muted-foreground mt-1.5 text-sm">
            {isSuperAdmin
              ? 'Consulta el detalle de cobro mensual, planes y equipos en arriendo por cada Hub de un cliente.'
              : 'Resumen detallado de tus Hubs activos, el plan de cada uno, equipos en arriendo y el total a pagar.'}
          </p>
        </div>

        {/* Selector de Cliente (solo Super Admin) */}
        {isSuperAdmin && allClients.length > 0 && (
          <div className="flex items-center gap-2 bg-black/30 border border-white/10 rounded-xl px-3.5 py-2">
            <Users className="w-4 h-4 text-emerald-400 shrink-0" />
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="bg-transparent text-sm text-white focus:outline-none cursor-pointer"
            >
              {allClients.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#181a20]">
                  {c.name} (@{c.username})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* KPIs de Resumen */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Total a Pagar */}
        <div className="glass-card rounded-2xl p-6 border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-transparent to-transparent">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-emerald-300 font-semibold mb-2">
            <span>
              {isAnnualCloud
                ? 'Servicio Nube (Anual) + Renta (Mensual)'
                : hasAnyProrated
                ? 'Total Este Mes (Prorrateado)'
                : 'Total Mensual a Pagar'}
            </span>
            <Receipt className="w-4 h-4" />
          </div>
          {totalAnnualPlans > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-cyan-300">Planes Nube (Anual):</span>
                <span className="text-2xl font-extrabold text-white font-mono">
                  {formatCurrency(totalAnnualPlans)}
                  <span className="text-xs font-normal text-slate-400"> /año</span>
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-1.5 border-t border-white/10">
                <span className="text-xs text-violet-300">Cobro Mensual (Planes + Arriendo):</span>
                <span className="text-xl font-extrabold text-violet-200 font-mono">
                  {formatCurrency(hasAnyProrated ? totalCurrentCycle : totalMonthly)}
                  <span className="text-xs font-normal text-slate-400"> /mes</span>
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="text-3xl font-extrabold text-white font-mono tracking-tight">
                {formatCurrency(hasAnyProrated ? totalCurrentCycle : totalMonthly)}
              </div>
              <p className="text-xs text-slate-300 mt-2">
                {hasAnyProrated ? (
                  <>
                    Próximo mes completo: <strong className="text-white font-mono">{formatCurrency(totalMonthly)}/mes</strong>
                  </>
                ) : (
                  <>
                    Planes Nube: <strong className="text-white font-mono">{formatCurrency(totalPlansMonthly)}/mes</strong>
                    {totalHardwareMonthly > 0 && (
                      <> · Arriendo equipos: <strong className="text-violet-300 font-mono">{formatCurrency(totalHardwareMonthly)}/mes</strong></>
                    )}
                  </>
                )}
              </p>
            </>
          )}
        </div>

        {/* Hubs y Planes */}
        <div className="glass-card rounded-2xl p-6 border border-white/10">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
            <span>Hubs Facturados</span>
            <Monitor className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-3xl font-extrabold text-white">
            {targetScreens.length}{' '}
            <span className="text-sm font-normal text-slate-400">
              hub{targetScreens.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {planSummaryCounts.length > 0 ? (
              planSummaryCounts.map(([name, count]) => (
                <span
                  key={name}
                  className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                    name === 'Sin plan'
                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                  }`}
                >
                  {count}× {name}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-500">Sin Hubs asignados</span>
            )}
          </div>
        </div>

        {/* Ciclo de Facturación */}
        <div className="glass-card rounded-2xl p-6 border border-white/10">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
            <span>Ciclo de Facturación</span>
            <Calendar className="w-4 h-4 text-amber-400" />
          </div>
          <div className="space-y-1 text-sm text-slate-200 mt-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Inicio:</span>
              <span className="font-medium">{formatDate(targetClient?.planStartsAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Fecha de corte:</span>
              <span className="font-semibold text-white">{formatDate(targetClient?.planEndsAt)}</span>
            </div>
          </div>
          <div className="mt-3">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full font-semibold border ${
                cycleStatus.expired
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : 'bg-sky-500/10 text-sky-300 border-sky-500/25'
              }`}
            >
              {cycleStatus.expired ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              {cycleStatus.label}
            </span>
          </div>
        </div>
      </div>

      {/* Tabla de Desglose por Pantalla */}
      <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Monitor className="w-5 h-5 text-emerald-400" />
              Detalle por Hub
            </h2>
            <p className="text-xs text-muted-foreground">
              Cada Hub tiene su propio plan y opcionalmente un equipo en arriendo; todos comparten la misma fecha de corte mensual.
            </p>
          </div>
        </div>

        {billingRows.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground text-sm">
            No hay Hubs registrados para esta cuenta.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-black/20">
                  <th className="py-3.5 px-6">Hub</th>
                  <th className="py-3.5 px-4">Plan Asignado</th>
                  <th className="py-3.5 px-4">Equipo en Arriendo</th>
                  <th className="py-3.5 px-4">Incluye</th>
                  <th className="py-3.5 px-4 text-right">Tarifa Mensual</th>
                  {hasAnyProrated && (
                    <th className="py-3.5 px-6 text-right">Cobro Este Ciclo</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {billingRows.map(({ screen, hubIsAnnual, planPrice, hardwarePrice, monthlyPrice, addedMidCycle, proration, currentCycleCharge }) => (
                  <tr key={screen.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-4 px-6">
                      <Link
                        href={`/screens/${screen.id}`}
                        className="font-semibold text-white hover:text-emerald-400 transition-colors inline-flex flex-wrap items-center gap-2"
                      >
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md border font-bold uppercase tracking-wider ${getHardwarePrefixClasses(
                            screen.hardwareType
                          )}`}
                        >
                          {getHardwareShortPrefix(screen.hardwareType)}
                        </span>
                        <span>{screen.name}</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                      </Link>
                      {screen.location && (
                        <div className="text-xs text-muted-foreground mt-0.5">{screen.location}</div>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {screen.plan ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 text-xs font-semibold">
                            <Award className="w-3.5 h-3.5" />
                            {screen.plan.name}
                          </span>
                          <div className="text-[11px] text-slate-400 font-mono mt-1 flex items-center gap-1.5">
                            <span>
                              {formatCurrency(planPrice)}/{hubIsAnnual ? 'año' : 'mes'}
                            </span>
                            {hubIsAnnual && (screen.plan.annualDiscountPercent || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-[10px] font-bold">
                                -{screen.plan.annualDiscountPercent}%
                              </span>
                            )}
                          </div>
                          {screen.pendingPlan && (
                            <div className="text-[11px] text-amber-300 mt-1 font-medium">
                              → Próximo corte: {screen.pendingPlan.name} ({formatCurrency(screen.pendingPlan.monthlyPrice || 0)}/mes)
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/25 text-xs">
                          Sin plan
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {screen.hardwareType && screen.hardwareType !== 'OWN' ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/10 text-violet-300 border border-violet-500/25 text-xs font-semibold">
                            <HardDrive className="w-3.5 h-3.5" />
                            {getHardwareLabel(screen.hardwareType)}
                          </span>
                          <div className="text-[11px] text-violet-200/80 font-mono mt-1">
                            {formatCurrency(hardwarePrice)}/mes
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">Equipo propio</span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {screen.plan ? (
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                            <Film className="w-3 h-3" />
                            {screen.plan.maxVideosPerScreen ?? 15} videos
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                            <Gamepad2 className="w-3 h-3" />
                            {screen.plan.maxGames === null
                              ? 'Juegos ilimitados'
                              : `${screen.plan.maxGames ?? 3} juegos`}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                              screen.plan.allowRewards !== false
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                : 'bg-white/5 text-slate-400 border-white/10'
                            }`}
                          >
                            <Gift className="w-3 h-3" />
                            {screen.plan.allowRewards !== false ? 'Premios' : 'Sin premios'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>

                    <td className="py-4 px-4 text-right font-mono font-semibold text-white">
                      {formatCurrency(monthlyPrice)}
                      <span className="text-[11px] font-normal text-slate-400"> /mes</span>
                    </td>

                    {hasAnyProrated && (
                      <td className="py-4 px-6 text-right">
                        <div className="font-mono font-bold text-emerald-300">
                          {formatCurrency(currentCycleCharge)}
                        </div>
                        {addedMidCycle && proration ? (
                          <div className="text-[10px] text-emerald-200/70">
                            Prorrateo: {proration.remainingDays}/{proration.cycleDays} días
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400">Mes completo</div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/15 bg-emerald-500/[0.06]">
                  <td colSpan={4} className="py-4 px-6 font-bold text-white">
                    Total ({billingRows.length} hub{billingRows.length === 1 ? '' : 's'})
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-lg font-extrabold text-white">
                    {formatCurrency(totalMonthly)}
                    <span className="text-xs font-normal text-slate-400"> /mes</span>
                  </td>
                  {hasAnyProrated && (
                    <td className="py-4 px-6 text-right font-mono text-lg font-extrabold text-emerald-300">
                      {formatCurrency(totalCurrentCycle)}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Nota explicativa sobre prorrateo */}
      <div className="glass-card rounded-2xl p-4 border border-sky-500/20 bg-sky-500/[0.04] flex items-start gap-3 text-xs text-slate-300">
        <Calculator className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold text-sky-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            ¿Cómo funciona la facturación (Nube Mensual/Anual y Renta Mensual)?
          </div>
          <p className="text-slate-400 leading-relaxed">
            El <strong>servicio de nube (planes por Hub)</strong> tiene únicamente dos modalidades: <strong>Mensual</strong> o <strong>Anual</strong>. La <strong>renta de equipos físicos (Hub, Kiosco Mediano o Kiosco Grande)</strong> se factura únicamente de forma <strong>mensual</strong>. Si agregas un Hub a mitad del mes, el cobro mensual se ajusta por regla de 3 a los días restantes del mes.
          </p>
        </div>
      </div>
    </div>
  );
}
