'use client';

import { useState, useEffect } from 'react';
import { Award, Plus, Trash2, Edit2, Gamepad2, Monitor, Check, Film, Gift, DollarSign, Percent } from 'lucide-react';
import { formatCurrency, getEffectiveAnnualPrice } from '@/lib/billing';

type Game = {
  id: string;
  name: string;
  slug: string;
};

type PlanItem = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  monthlyPrice?: number;
  annualPrice?: number;
  annualDiscountPercent?: number;
  maxVideosPerScreen?: number;
  maxGames?: number | null;
  allowRewards?: boolean;
  games: Game[];
  _count?: {
    users: number;
    screens?: number;
  };
};

export default function PlansPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    monthlyPrice: 0,
    annualPrice: 0,
    annualDiscountPercent: 0,
    maxVideosPerScreen: 15,
    unlimitedGames: false,
    maxGames: 3,
    allowRewards: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const meRes = await fetch('/api/auth/me');
      if (!meRes.ok) {
        window.location.href = '/login';
        return;
      }
      const meData = await meRes.json();
      if (meData?.user?.role !== 'SUPER_ADMIN') {
        window.location.href = '/';
        return;
      }
      setIsAuthorized(true);

      const plansRes = await fetch('/api/plans');

      if (plansRes.ok) {
        const plansData = await plansRes.json();
        setPlans(plansData);
      }
    } catch (err) {
      console.error('Error fetching plans:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openCreateModal = () => {
    setEditingPlan(null);
    setFormData({
      name: '',
      slug: '',
      description: '',
      monthlyPrice: 0,
      annualPrice: 0,
      annualDiscountPercent: 0,
      maxVideosPerScreen: 15,
      unlimitedGames: false,
      maxGames: 3,
      allowRewards: true,
    });
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (plan: PlanItem) => {
    setEditingPlan(plan);
    setFormData({
      name: plan.name,
      slug: plan.slug,
      description: plan.description || '',
      monthlyPrice: plan.monthlyPrice ?? 0,
      annualPrice: plan.annualPrice ?? 0,
      annualDiscountPercent: plan.annualDiscountPercent ?? 0,
      maxVideosPerScreen: plan.maxVideosPerScreen ?? 15,
      unlimitedGames: plan.maxGames === null,
      maxGames: plan.maxGames ?? 3,
      allowRewards: plan.allowRewards ?? true,
    });
    setError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const url = editingPlan ? `/api/plans/${editingPlan.id}` : '/api/plans';
      const method = editingPlan ? 'PUT' : 'POST';

      const payload = {
        name: formData.name,
        slug: formData.slug,
        description: formData.description,
        monthlyPrice: Math.max(0, Number(formData.monthlyPrice) || 0),
        annualPrice: Math.max(0, Number(formData.annualPrice) || 0),
        annualDiscountPercent: Math.min(100, Math.max(0, Number(formData.annualDiscountPercent) || 0)),
        maxVideosPerScreen: Math.max(1, formData.maxVideosPerScreen || 1),
        maxGames: formData.unlimitedGames ? null : Math.max(1, formData.maxGames || 1),
        allowRewards: formData.allowRewards,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Ocurrió un error al guardar el plan.');
        setSubmitting(false);
        return;
      }

      setIsModalOpen(false);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Error de conexión');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (plan: PlanItem) => {
    if (!confirm(`¿Estás seguro de eliminar el plan "${plan.name}"? Los clientes asociados quedarán sin plan asignado.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/plans/${plan.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al eliminar plan');
        return;
      }
      fetchData();
    } catch (err) {
      console.error('Error deleting plan:', err);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-sm text-muted-foreground">
        Verificando permisos de Super Administrador...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Award className="w-8 h-8 text-emerald-400" /> Planes de Suscripción
          </h1>
          <p className="text-muted-foreground mt-2">
            Define la cantidad de juegos que puede elegir cada cliente del catálogo, el límite de videos y el módulo de premios por plan.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl flex items-center gap-2 transition-colors font-medium shadow-[0_0_15px_rgba(16,185,129,0.3)]"
        >
          <Plus className="w-5 h-5" /> Nuevo Plan
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Cargando planes...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div key={plan.id} className="glass-card rounded-2xl p-6 border border-emerald-500/20 flex flex-col justify-between relative group">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="text-2xl font-bold text-emerald-400">{plan.name}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">slug: {plan.slug}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(plan)}
                      className="p-2 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white transition-colors"
                      title="Editar Plan"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(plan)}
                      className="p-2 hover:bg-destructive/10 rounded-lg text-muted-foreground hover:text-destructive transition-colors"
                      title="Eliminar Plan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-300 mb-3 min-h-[40px]">
                  {plan.description || 'Sin descripción.'}
                </p>

                <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                      Nube Mensual / Hub
                    </span>
                    <span className="text-base font-extrabold text-white font-mono">
                      {formatCurrency(plan.monthlyPrice ?? 0)}
                      <span className="text-[11px] font-normal text-slate-400"> /mes</span>
                    </span>
                  </div>
                  {(() => {
                    const annual = getEffectiveAnnualPrice(plan);
                    return (
                      <div className="flex items-baseline justify-between pt-1 border-t border-white/5 gap-2">
                        <span className="text-[11px] uppercase tracking-wider text-cyan-300/80 font-medium flex items-center gap-1.5">
                          Nube Anual / Hub
                          {annual.discountPercent > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                              -{annual.discountPercent}%
                            </span>
                          )}
                        </span>
                        <span className="text-sm font-bold text-cyan-300 font-mono flex items-baseline gap-1.5">
                          {annual.discountPercent > 0 && (
                            <span className="text-[11px] text-slate-500 line-through">
                              {formatCurrency(annual.baseAnnual)}
                            </span>
                          )}
                          <span>
                            {formatCurrency(annual.finalAnnual)}
                            <span className="text-[11px] font-normal text-slate-400"> /año</span>
                          </span>
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-300 border border-blue-500/20 font-medium flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-blue-400" />
                    {plan.maxVideosPerScreen ?? 15} videos por Hub
                  </span>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5 ${
                      plan.allowRewards !== false
                        ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                        : 'bg-slate-800/60 text-slate-400 border-white/5'
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    {plan.allowRewards !== false ? 'Premios & Leads: Sí' : 'Premios & Leads: No'}
                  </span>
                </div>

                <div className="mb-6 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3">
                  <Gamepad2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-emerald-300">
                      {plan.maxGames === null
                        ? 'Juegos Ilimitados (Catálogo completo)'
                        : `Hasta ${plan.maxGames ?? 3} juego${(plan.maxGames ?? 3) === 1 ? '' : 's'} a elección`}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {plan.maxGames === null
                        ? 'El cliente tiene acceso libre a todos los juegos disponibles.'
                        : 'El cliente elige y cambia sus juegos libremente desde el catálogo.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/5 flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-blue-400" />
                  {plan._count?.screens ?? 0} hub(s) activos
                </span>
                <span className="text-emerald-400 font-medium">Por Hub</span>
              </div>
            </div>
          ))}

          {plans.length === 0 && (
            <div className="col-span-full text-center py-12 glass-card rounded-2xl border-dashed">
              <Award className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-50" />
              <p className="text-muted-foreground">No hay planes registrados. Crea uno para comenzar a comercializar juegos.</p>
            </div>
          )}
        </div>
      )}

      {/* Modal Crear / Editar Plan */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-white/10 max-h-[90vh] flex flex-col">
            <h2 className="text-2xl font-bold mb-4">
              {editingPlan ? 'Editar Plan de Suscripción' : 'Nuevo Plan de Suscripción'}
            </h2>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-destructive/15 border border-destructive/30 text-destructive text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto flex-1 pr-1">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                  Nombre del Plan
                </label>
                <input
                  required
                  type="text"
                  placeholder="Ej: Plan Arcade Oro"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-black/40 border border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                  Identificador / Slug (opcional)
                </label>
                <input
                  type="text"
                  placeholder="ej: arcade-oro"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  className="w-full bg-black/40 border border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                    Precio Mensual por Hub (COP)
                  </label>
                  <div className="relative">
                    <input
                      required
                      type="number"
                      min="0"
                      step="1000"
                      placeholder="Ej: 150000"
                      value={formData.monthlyPrice === 0 ? '' : formData.monthlyPrice}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        setFormData({ ...formData, monthlyPrice: isNaN(val) ? 0 : val });
                      }}
                      className="w-full bg-black/40 border border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                    <DollarSign className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-cyan-300 mb-1">
                    Precio Anual Base (COP)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      placeholder="Vacío = 12 meses"
                      value={formData.annualPrice === 0 ? '' : formData.annualPrice}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        setFormData({ ...formData, annualPrice: isNaN(val) ? 0 : val });
                      }}
                      className="w-full bg-black/40 border border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                    />
                    <DollarSign className="w-4 h-4 text-cyan-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Descuento Pago Anual (Solo Super Admin) */}
              <div className="p-3.5 rounded-xl bg-cyan-500/[0.06] border border-cyan-500/20 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <label className="block text-xs font-medium uppercase tracking-wider text-cyan-200">
                    Descuento Pago Anual (%) — Solo Super Admin
                  </label>
                  <div className="relative w-28">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      placeholder="0"
                      value={formData.annualDiscountPercent === 0 ? '' : formData.annualDiscountPercent}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        setFormData({
                          ...formData,
                          annualDiscountPercent: isNaN(val) ? 0 : Math.min(100, Math.max(0, val)),
                        });
                      }}
                      className="w-full bg-black/50 border border-cyan-500/30 rounded-xl pl-3 pr-8 py-1.5 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                    <Percent className="w-3.5 h-3.5 text-cyan-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
                {(() => {
                  const preview = getEffectiveAnnualPrice(formData);
                  return (
                    <div className="text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                      <span>
                        Base anual: <strong className="font-mono">{formatCurrency(preview.baseAnnual)}</strong>
                      </span>
                      <span className="text-emerald-300 font-semibold font-mono">
                        Final anual: {formatCurrency(preview.finalAnnual)}/año
                        {preview.savings > 0 ? ` (ahorro ${formatCurrency(preview.savings)})` : ''}
                      </span>
                    </div>
                  );
                })()}
              </div>
              <p className="text-[11px] text-muted-foreground -mt-2">
                Solo existen pagos <strong>Mensual</strong> o <strong>Anual</strong> para el servicio de nube (si dejas el anual en 0, se calcula automáticamente como 12 meses). La renta de equipos físicos es siempre mensual.
              </p>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                  Máximo de Videos por Hub
                </label>
                <div className="relative">
                  <input
                    required
                    type="number"
                    min="1"
                    max="100"
                    placeholder="15"
                    value={formData.maxVideosPerScreen === 0 ? '' : formData.maxVideosPerScreen}
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                      setFormData({ ...formData, maxVideosPerScreen: isNaN(val) ? 0 : val });
                    }}
                    className="w-full bg-black/40 border border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                  <Film className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Cantidad máxima de videos en rotación que cada Hub de este plan puede tener asignada.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                  Descripción
                </label>
                <textarea
                  placeholder="Detalles de lo que incluye este plan para el cliente..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full bg-black/40 border border-slate-700/80 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 min-h-[70px]"
                />
              </div>

              {/* Permiso de Premios y Leads */}
              <div className="p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-sm font-semibold text-amber-300 flex items-center gap-1.5">
                    <Gift className="w-4 h-4" /> Habilitar Premios &amp; Captación de Leads
                  </span>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Permite a los clientes de este plan configurar premios por puntaje, generar códigos de canje y descargar sus leads.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.allowRewards}
                  onChange={(e) => setFormData({ ...formData, allowRewards: e.target.checked })}
                  className="w-5 h-5 rounded accent-amber-500 cursor-pointer shrink-0"
                />
              </div>

              {/* Cupo de Juegos del Plan */}
              <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
                      <Gamepad2 className="w-4 h-4" /> Juegos Ilimitados (Todo el catálogo)
                    </span>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Activa esto para dar acceso a todos los juegos presentes y futuros sin límite.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.unlimitedGames}
                    onChange={(e) => setFormData({ ...formData, unlimitedGames: e.target.checked })}
                    className="w-5 h-5 rounded accent-emerald-500 cursor-pointer shrink-0"
                  />
                </div>

                {!formData.unlimitedGames && (
                  <div className="pt-2 border-t border-emerald-500/20">
                    <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                      Cantidad Máxima de Juegos a Elección
                    </label>
                    <input
                      required
                      type="number"
                      min="1"
                      max="100"
                      placeholder="3"
                      value={formData.maxGames === 0 ? '' : formData.maxGames}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                        setFormData({ ...formData, maxGames: isNaN(val) ? 0 : val });
                      }}
                      className="w-full bg-black/40 border border-emerald-500/30 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-muted-foreground mt-1">
                      El cliente podrá elegir hasta esta cantidad de juegos desde el catálogo y cambiarlos cuando quiera.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors text-sm"
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2 rounded-xl transition-colors font-medium text-sm disabled:opacity-50"
                >
                  {submitting ? 'Guardando...' : editingPlan ? 'Guardar Cambios' : 'Crear Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
