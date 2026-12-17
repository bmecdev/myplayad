'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Monitor, Plus, Trash2, Settings, Lightbulb, UserCheck, UserX, Edit3, RefreshCw, Power, Users, Film, Cpu, Copy, Check, Clock, Smartphone, Tv, Award, Calculator, HardDrive } from 'lucide-react';
import mqtt from 'mqtt';
import UpdateModal from '@/components/UpdateModal';
import ScreenGroupsSection from '@/components/ScreenGroupsSection';
import { calculateProratedPrice, getEffectiveAnnualPrice, formatCurrency, getHardwareLabel, getHardwareShortPrefix, getHardwarePrefixClasses } from '@/lib/billing';
import { LATEST_HUB_VERSION, isHubUpdateAvailable } from '@/lib/hubVersion';

type PlanSummary = {
  id: string;
  name: string;
  slug?: string;
  monthlyPrice?: number;
  annualPrice?: number;
  annualDiscountPercent?: number;
  maxVideosPerScreen?: number;
  maxGames?: number | null;
  allowRewards?: boolean;
};

type UserSummary = {
  id: string;
  name: string;
  username: string;
  role?: string;
  planStartsAt?: string | null;
  planEndsAt?: string | null;
  plan?: {
    id: string;
    name: string;
    maxVideosPerScreen?: number;
  } | null;
};

type Screen = {
  id: string;
  name: string;
  location: string;
  description: string;
  consoleId?: string | null;
  hubVersion?: string | null;
  orientation?: 'PORTRAIT' | 'LANDSCAPE' | string;
  userId?: string | null;
  user?: UserSummary | null;
  planId?: string | null;
  plan?: PlanSummary | null;
  planBillingCycle?: 'MONTHLY' | 'ANNUAL' | string;
  pendingPlanId?: string | null;
  pendingPlan?: PlanSummary | null;
  hardwareType?: 'OWN' | 'HUB' | 'KIOSK_MEDIUM' | 'KIOSK_LARGE' | string;
  hardwareMonthlyPrice?: number;
  displayState?: 'ON' | 'OFF' | string;
  autoPowerEnabled?: boolean;
  powerOnTime?: string | null;
  powerOffTime?: string | null;
  lastSeen?: string;
  createdAt: string;
  schedules?: Array<{
    id: string;
    videoId?: string | null;
    gameId?: string | null;
  }>;
};

export default function ScreensPage() {
  const [screens, setScreens] = useState<Screen[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    role: string;
    name: string;
    plan?: { allowRewards?: boolean } | null;
    screens?: Array<{ plan?: { allowRewards?: boolean } | null }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('ALL');
  
  // Modal de Crear Pantalla
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    location: '',
    description: '',
    userId: '',
    planId: '',
    planBillingCycle: 'MONTHLY' as 'MONTHLY' | 'ANNUAL',
    hardwareType: 'OWN',
    hardwareMonthlyPrice: 0,
    consoleId: '',
    orientation: 'PORTRAIT',
    autoPowerEnabled: true,
    powerOnTime: '08:00',
    powerOffTime: '22:00',
  });
  
  // Modal de Reasignar Cliente (Super Admin)
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [selectedScreenForReassign, setSelectedScreenForReassign] = useState<Screen | null>(null);
  const [newAssignedUserId, setNewAssignedUserId] = useState('');
  const [reassignLoading, setReassignLoading] = useState(false);

  // Modal de Asociar Consola Hardware (Super Admin)
  const [consoleModalOpen, setConsoleModalOpen] = useState(false);
  const [selectedScreenForConsole, setSelectedScreenForConsole] = useState<Screen | null>(null);
  const [consoleInput, setConsoleInput] = useState('');
  const [consoleLoading, setConsoleLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal de Actualizaciones OTA
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [updateModalScreenId, setUpdateModalScreenId] = useState<string | null>(null);

  const [mqttStatuses, setMqttStatuses] = useState<Record<string, boolean>>({});

  const fetchSessionAndData = async () => {
    try {
      const meRes = await fetch('/api/auth/me');
      if (meRes.ok) {
        const meData = await meRes.json();
        setCurrentUser(meData.user);

        if (meData.user?.role === 'SUPER_ADMIN') {
          // Obtener lista de clientes y planes para asignación
          const [usersRes, plansRes] = await Promise.all([
            fetch('/api/users'),
            fetch('/api/plans'),
          ]);
          if (usersRes.ok) {
            const usersData = await usersRes.json();
            setUsers(usersData);
          }
          if (plansRes.ok) {
            const plansData = await plansRes.json();
            setPlans(plansData);
          }
        }
      }

      await fetchScreens();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchScreens = async () => {
    try {
      const res = await fetch('/api/screens');
      if (res.ok) {
        const data = await res.json();
        setScreens(data);
      }
    } catch (e) {
      console.warn('Error fetching screens:', e);
    }
  };

  useEffect(() => {
    fetchSessionAndData();
    const interval = setInterval(fetchScreens, 15000);

    let client: ReturnType<typeof mqtt.connect> | null = null;
    let cancelled = false;

    (async () => {
      let mqttUrl = 'wss://videos.myplayad.com/mqtt';
      const mqttOpts: Record<string, unknown> = {};
      try {
        const res = await fetch('/api/mqtt/credentials');
        if (res.ok) {
          const creds = await res.json();
          if (creds.url) mqttUrl = creds.url;
          if (creds.username) {
            mqttOpts.username = creds.username;
            mqttOpts.password = creds.password || '';
          }
        }
      } catch {
        // fallback silencioso si falla la consulta de credenciales
      }
      if (cancelled) return;

      client = mqtt.connect(mqttUrl, mqttOpts);
      client.on('connect', () => {
        client?.subscribe('screens/+/status');
        client?.subscribe('screens/+/info');
      });

      client.on('message', (topic, message) => {
        const parts = topic.split('/');
        if (parts.length === 3 && parts[0] === 'screens' && parts[2] === 'status') {
          const screenId = parts[1];
          const status = message.toString();
          setMqttStatuses(prev => ({ ...prev, [screenId]: status === 'online' }));
        } else if (parts.length === 3 && parts[0] === 'screens' && parts[2] === 'info') {
          try {
            const info = JSON.parse(message.toString());
            if (info.consoleId || info.hubVersion) {
              setScreens(prev =>
                prev.map(s => {
                  if (s.id !== parts[1]) return s;
                  return {
                    ...s,
                    consoleId: !s.consoleId && info.consoleId ? info.consoleId : s.consoleId,
                    hubVersion: info.hubVersion ? String(info.hubVersion).replace(/^v/i, '') : s.hubVersion,
                  };
                })
              );
            }
          } catch {
            // payload no json
          }
        }
      });
    })();

    return () => {
      cancelled = true;
      clearInterval(interval);
      client?.end();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/screens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    });
    setFormData({
      name: '',
      location: '',
      description: '',
      userId: '',
      planId: '',
      planBillingCycle: 'MONTHLY',
      hardwareType: 'OWN',
      hardwareMonthlyPrice: 0,
      consoleId: '',
      orientation: 'PORTRAIT',
      autoPowerEnabled: true,
      powerOnTime: '08:00',
      powerOffTime: '22:00',
    });
    setIsModalOpen(false);
    fetchScreens();
  };

  const handleCopyId = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const openConsoleModal = (screen: Screen) => {
    setSelectedScreenForConsole(screen);
    setConsoleInput(screen.consoleId || '');
    setConsoleModalOpen(true);
  };

  const handleSaveConsole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScreenForConsole) return;
    setConsoleLoading(true);
    try {
      const res = await fetch(`/api/screens/${selectedScreenForConsole.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consoleId: consoleInput }),
      });
      if (res.ok) {
        setScreens(prev =>
          prev.map(s =>
            s.id === selectedScreenForConsole.id
              ? { ...s, consoleId: consoleInput.trim() ? consoleInput.trim() : null }
              : s
          )
        );
        setConsoleModalOpen(false);
      } else {
        const data = await res.json();
        alert(data.error || 'Error al actualizar la consola');
      }
    } catch (err) {
      console.error('Error guardando consola:', err);
    } finally {
      setConsoleLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('¿Estás seguro de eliminar este Hub?')) {
      await fetch(`/api/screens/${id}`, { method: 'DELETE' });
      fetchScreens();
    }
  };

  const handleIdentify = async (id: string) => {
    try {
      await fetch(`/api/screens/${id}/identify`, { method: 'POST' });
    } catch (error) {
      console.error('Failed to identify screen', error);
    }
  };

  const handleTogglePower = async (screen: Screen) => {
    const isCurrentlyOff = screen.displayState === 'OFF';
    const action = isCurrentlyOff ? 'POWER_ON' : 'POWER_OFF';

    if (!isCurrentlyOff && screen.autoPowerEnabled) {
      const range =
        screen.powerOnTime && screen.powerOffTime
          ? ` (${screen.powerOnTime} - ${screen.powerOffTime})`
          : '';
      alert(
        `No se puede apagar el Hub "${screen.name}" porque tiene activo el control de horario de encendido automático${range}.\n\nDesactiva primero el Control Automático Diario en la configuración del Hub para poder apagar la pantalla manualmente.`
      );
      return;
    }

    const promptMsg = isCurrentlyOff
      ? `¿Deseas encender el Hub "${screen.name}" (reactivar señal HDMI y encender TV por HDMI-CEC)?`
      : `¿Deseas apagar / poner en reposo el Hub "${screen.name}" (apagar señal HDMI y TV)?`;

    if (!confirm(promptMsg)) return;

    try {
      const res = await fetch(`/api/screens/${screen.id}/power`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al cambiar energía');
        return;
      }
      setScreens(prev => prev.map(s => s.id === screen.id ? { ...s, displayState: data.displayState } : s));
    } catch (err) {
      console.error('Error toggling screen power:', err);
    }
  };

  const handleBulkPower = async (action: 'POWER_ON' | 'POWER_OFF') => {
    const isTurnOn = action === 'POWER_ON';
    const isFilteredClient = isSuperAdmin && selectedClientFilter !== 'ALL' && selectedClientFilter !== 'UNASSIGNED';
    const clientObj = isFilteredClient ? users.find(u => u.id === selectedClientFilter) : null;

    const confirmMsg = isTurnOn
      ? isFilteredClient
        ? `¿Deseas encender todos los Hubs del cliente "${clientObj?.name || 'seleccionado'}"?`
        : isSuperAdmin
        ? '¿Deseas encender todos los Hubs de la plataforma?'
        : '¿Deseas encender todas tus Hubs asignadas?'
      : isFilteredClient
        ? `¿Deseas apagar / poner en reposo todos los Hubs del cliente "${clientObj?.name || 'seleccionado'}"?`
        : isSuperAdmin
        ? '¿Deseas apagar / poner en reposo todos los Hubs de la plataforma?'
        : '¿Deseas apagar / poner en reposo todas tus Hubs asignadas?';

    if (!confirm(confirmMsg)) return;

    try {
      const res = await fetch('/api/screens/power-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          clientId: isFilteredClient ? selectedClientFilter : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error en operación masiva');
        return;
      }
      alert(data.message || 'Comando enviado exitosamente');
      fetchScreens();
    } catch (err) {
      console.error('Error in bulk power:', err);
    }
  };

  const openReassignModal = (screen: Screen) => {
    setSelectedScreenForReassign(screen);
    setNewAssignedUserId(screen.userId || 'none');
    setReassignModalOpen(true);
  };

  const handleSaveReassignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScreenForReassign) return;

    setReassignLoading(true);
    try {
      await fetch(`/api/screens/${selectedScreenForReassign.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: newAssignedUserId === 'none' ? null : newAssignedUserId,
        }),
      });

      setReassignModalOpen(false);
      setSelectedScreenForReassign(null);
      await fetchScreens();
    } catch (err) {
      console.error('Error reasignando pantalla:', err);
    } finally {
      setReassignLoading(false);
    }
  };

  const isOnline = (screenId: string, lastSeen?: string) => {
    if (mqttStatuses[screenId] !== undefined) {
      return mqttStatuses[screenId];
    }
    if (!lastSeen) return false;
    const diff = Date.now() - new Date(lastSeen).getTime();
    return diff < 120000;
  };

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const filteredScreens = screens.filter(screen => {
    if (!isSuperAdmin) return true;
    if (selectedClientFilter === 'ALL') return true;
    if (selectedClientFilter === 'UNASSIGNED') return !screen.userId;
    return screen.userId === selectedClientFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Monitor className="w-8 h-8 text-primary" /> {isSuperAdmin ? 'Hubs' : 'Mis Hubs'}
          </h1>
          <p className="text-muted-foreground mt-2">
            {isSuperAdmin
              ? 'Gestiona todos los Hubs y Kioscos del sistema y asígnalos a tus clientes.'
              : 'Hubs y Kioscos interactivos asignados a tu cuenta.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Botones de Control de Energía Masivo */}
          <div className="flex items-center bg-black/40 border border-white/10 rounded-xl p-1 gap-1">
            <button
              onClick={() => handleBulkPower('POWER_ON')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-400 hover:bg-emerald-500/15 transition-colors flex items-center gap-1.5 cursor-pointer"
              title={isSuperAdmin ? "Encender todos los Hubs de la plataforma" : "Encender todos mis Hubs"}
            >
              <Power className="w-3.5 h-3.5" />
              <span>Encender Todos</span>
            </button>
            <span className="text-white/20">|</span>
            <button
              onClick={() => handleBulkPower('POWER_OFF')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-400 hover:bg-amber-500/15 transition-colors flex items-center gap-1.5 cursor-pointer"
              title={isSuperAdmin ? "Apagar / poner en reposo todos los Hubs de la plataforma" : "Apagar / poner en reposo todos mis Hubs"}
            >
              <Power className="w-3.5 h-3.5 opacity-60" />
              <span>Apagar Todos</span>
            </button>
          </div>

          {(() => {
            const outdatedCount = screens.filter(s =>
              isHubUpdateAvailable(s.hubVersion, LATEST_HUB_VERSION, Boolean(mqttStatuses[s.id]))
            ).length;
            return (
              <button
                onClick={() => {
                  setUpdateModalScreenId(null);
                  setIsUpdateModalOpen(true);
                }}
                className={`glass hover:bg-white/10 text-white px-3.5 py-2 rounded-xl flex items-center gap-2 transition-all font-medium border cursor-pointer text-sm ${
                  outdatedCount > 0
                    ? 'border-amber-500/45 shadow-[0_0_18px_rgba(245,158,11,0.2)]'
                    : 'border-white/10 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                }`}
                title={
                  outdatedCount > 0
                    ? `${outdatedCount} Hub(s) con actualización disponible a v${LATEST_HUB_VERSION}`
                    : `Actualizar o programar software en los Hubs (última versión: v${LATEST_HUB_VERSION})`
                }
              >
                <RefreshCw className={`w-4 h-4 ${outdatedCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`} />
                <span>Actualizaciones OTA</span>
                {outdatedCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded-full animate-pulse">
                    {outdatedCount} · v{LATEST_HUB_VERSION}
                  </span>
                )}
              </button>
            );
          })()}

          {/* Solo el Super Administrador puede crear nuevos Hubs */}
          {isSuperAdmin && (
            <button 
              onClick={() => setIsModalOpen(true)}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 transition-colors font-medium shadow-[0_0_15px_rgba(59,130,246,0.3)] text-sm"
            >
              <Plus className="w-4 h-4" /> Nuevo Hub
            </button>
          )}
        </div>
      </div>

      {/* Barra de Filtro por Cliente (Super Admin) */}
      {isSuperAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-4 bg-black/40 border border-white/10 rounded-2xl px-5 py-3.5 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-semibold text-slate-200">Filtrar por Cliente:</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedClientFilter}
              onChange={(e) => setSelectedClientFilter(e.target.value)}
              className="bg-black/60 border border-white/20 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 cursor-pointer min-w-[260px]"
            >
              <option value="ALL">Todos los clientes ({screens.length} hubs)</option>
              {users.filter(u => u.role !== 'SUPER_ADMIN').map(u => {
                const count = screens.filter(s => s.userId === u.id).length;
                return (
                  <option key={u.id} value={u.id}>
                    {u.name} (@{u.username}) — {count} {count === 1 ? 'hub' : 'hubs'}
                  </option>
                );
              })}
              <option value="UNASSIGNED">
                Sin asignar ({screens.filter(s => !s.userId).length} Hubs)
              </option>
            </select>

            {selectedClientFilter !== 'ALL' && (
              <button
                onClick={() => setSelectedClientFilter('ALL')}
                className="text-xs text-slate-400 hover:text-white px-3 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-colors cursor-pointer"
              >
                Ver todas ({screens.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sección de Grupos de Hubs */}
      {!loading && currentUser && (
        <ScreenGroupsSection
          screens={screens}
          users={users}
          currentUser={currentUser}
          selectedClientFilter={selectedClientFilter}
          onApplied={fetchScreens}
        />
      )}

      {loading ? (
        <div className="text-center py-10">Cargando...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredScreens.map(screen => {
            const online = isOnline(screen.id, screen.lastSeen);
            return (
              <div key={screen.id} className="glass-card rounded-2xl p-6 relative group overflow-hidden flex flex-col justify-between">
                <div className={`absolute top-0 left-0 w-1 h-full ${online ? 'bg-gradient-to-b from-green-500 to-green-300' : 'bg-gradient-to-b from-red-500 to-red-300'}`}></div>
                
                <div>
                  {/* Fila 1: Badge de tipo + versión a la izquierda, acciones compactas a la derecha */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md border font-bold uppercase tracking-wider shrink-0 ${getHardwarePrefixClasses(
                          screen.hardwareType
                        )}`}
                      >
                        {getHardwareShortPrefix(screen.hardwareType)}
                      </span>
                      {screen.hubVersion && (
                        <span
                          className="text-[10px] font-mono bg-sky-500/10 text-sky-300 border border-sky-500/25 px-1.5 py-0.5 rounded font-semibold shrink-0"
                          title={`Versión instalada en el Hub: v${screen.hubVersion}`}
                        >
                          v{screen.hubVersion}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {/* Botón de Control de Energía Individual */}
                      <button
                        onClick={() => handleTogglePower(screen)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          screen.displayState === 'OFF'
                            ? 'text-amber-400 hover:text-amber-300 hover:bg-amber-500/15'
                            : 'text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/15'
                        }`}
                        title={
                          screen.displayState === 'OFF'
                            ? 'Hub en Reposo / Apagada. Clic para Encender TV'
                            : screen.autoPowerEnabled
                            ? `Horario automático activo (${screen.powerOnTime || '08:00'} - ${screen.powerOffTime || '22:00'}). Desactívalo primero para apagar manualmente.`
                            : 'Hub Encendido. Clic para Apagar TV (Standby HDMI-CEC)'
                        }
                      >
                        <Power className="w-4 h-4" />
                      </button>

                      <button 
                        onClick={() => handleIdentify(screen.id)}
                        className="text-green-500/70 hover:text-green-500 transition-colors p-1.5 rounded-lg hover:bg-green-500/10 cursor-pointer"
                        title="Identificar Hub"
                      >
                        <Lightbulb className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => {
                          setUpdateModalScreenId(screen.id);
                          setIsUpdateModalOpen(true);
                        }}
                        className="text-emerald-400/70 hover:text-emerald-400 transition-colors p-1.5 rounded-lg hover:bg-emerald-500/10 cursor-pointer"
                        title="Actualizar Software (OTA)"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                      <Link 
                        href={`/screens/${screen.id}`}
                        className="text-primary/70 hover:text-primary transition-colors p-1.5 rounded-lg hover:bg-primary/10"
                        title="Administrar"
                      >
                        <Settings className="w-4 h-4" />
                      </Link>

                      <Link 
                        href={`/demo?screenId=${screen.id}`}
                        className="text-cyan-400/80 hover:text-cyan-300 transition-colors p-1.5 rounded-lg hover:bg-cyan-500/10"
                        title="Lanzar como Kiosco Virtual en este PC"
                      >
                        <Tv className="w-4 h-4" />
                      </Link>

                      {/* Solo el Super Administrador puede eliminar Hubs */}
                      {isSuperAdmin && (
                        <button 
                          onClick={() => handleDelete(screen.id)}
                          className="text-destructive/70 hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-destructive/10 cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fila 2: Título a ancho completo */}
                  <h3 className="text-lg font-bold leading-snug text-white mb-2 break-words">
                    {screen.name}
                  </h3>

                  {/* Fila 3: Estado online/offline + Display + Alerta de actualización */}
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${online ? 'text-green-500' : 'text-red-500'}`}>
                      <span className={`w-2 h-2 rounded-full ${online ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse' : 'bg-red-500'}`}></span>
                      {online ? 'Online' : 'Offline'}
                    </span>
                    {screen.displayState === 'OFF' ? (
                      <span className="text-[10px] bg-amber-500/15 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0">
                        En Reposo
                      </span>
                    ) : (
                      <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-medium shrink-0">
                        Display Activo
                      </span>
                    )}
                    {isHubUpdateAvailable(screen.hubVersion, LATEST_HUB_VERSION, Boolean(mqttStatuses[screen.id])) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setUpdateModalScreenId(screen.id);
                          setIsUpdateModalOpen(true);
                        }}
                        className="text-[10px] font-mono bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded font-bold cursor-pointer transition-colors shrink-0"
                        title={`Actualización disponible: v${LATEST_HUB_VERSION}. Clic para actualizar este Hub.`}
                      >
                        ↑ v{LATEST_HUB_VERSION} disponible
                      </button>
                    )}
                  </div>

                  {/* Ubicación y descripción a ancho completo */}
                  {screen.location && (
                    <p className="text-xs text-muted-foreground mb-2 truncate" title={screen.location}>
                      {screen.location}
                    </p>
                  )}

                  <p className="text-sm text-gray-400 mb-4 min-h-[2.5rem] overflow-hidden line-clamp-2">{screen.description}</p>
                </div>

                <div className="space-y-2 pt-3 border-t border-white/5">
                  {/* Badge de Cliente Asignado (Visible para Super Admin) */}
                  {isSuperAdmin && (
                    <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-white/5 border border-white/5">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        {screen.user ? (
                          <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                        ) : (
                          <UserX className="w-3.5 h-3.5 text-amber-400" />
                        )}
                        Cliente:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${screen.user ? 'text-blue-300' : 'text-amber-300'}`}>
                          {screen.user ? screen.user.name : 'Sin asignar'}
                        </span>
                        <button
                          onClick={() => openReassignModal(screen)}
                          className="text-slate-400 hover:text-white p-1 hover:bg-white/10 rounded"
                          title="Cambiar cliente asignado"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Badge de Consola / Hardware RPi (Solo visible para Super Admin) */}
                  {isSuperAdmin && (
                    <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-white/5 border border-white/5">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-purple-400" />
                        Consola RPi:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-medium ${screen.consoleId ? 'text-purple-300' : 'text-slate-500 italic'}`}>
                          {screen.consoleId || 'Sin vincular'}
                        </span>
                        <button
                          onClick={() => openConsoleModal(screen)}
                          className="text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 p-1 rounded cursor-pointer transition-colors"
                          title="Asociar o cambiar consola hardware"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Badge de Orientación (Vertical vs Horizontal) */}
                  <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-white/5 border border-white/5">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      {screen.orientation === 'LANDSCAPE' ? (
                        <Tv className="w-3.5 h-3.5 text-cyan-400" />
                      ) : (
                        <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      Orientación:
                    </span>
                    <span className={`font-medium ${screen.orientation === 'LANDSCAPE' ? 'text-cyan-300' : 'text-emerald-300'}`}>
                      {screen.orientation === 'LANDSCAPE' ? 'Horizontal (16:9 TV)' : 'Vertical (9:16 Tótem)'}
                    </span>
                  </div>

                  {/* Badge de Horario de Energía Programado */}
                  <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-white/5 border border-white/5">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      Horario Auto Power:
                    </span>
                    <span className="font-medium text-slate-300">
                      {screen.autoPowerEnabled !== false
                        ? `${screen.powerOnTime || '08:00'} a ${screen.powerOffTime || '22:00'}`
                        : 'Desactivado (24h)'}
                    </span>
                  </div>

                  {/* Badge de Plan de esta Pantalla */}
                  <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-white/5 border border-white/5">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-emerald-400" />
                      Plan:
                    </span>
                    {screen.plan ? (
                      <span className="font-semibold text-emerald-300">
                        {screen.plan.name}
                        {screen.planBillingCycle === 'ANNUAL' ? (
                          <span className="text-cyan-300">
                            {' '}· Anual ({formatCurrency(getEffectiveAnnualPrice(screen.plan).finalAnnual)}/año)
                          </span>
                        ) : screen.plan.monthlyPrice ? (
                          ` · ${formatCurrency(screen.plan.monthlyPrice)}/mes`
                        ) : ''}
                      </span>
                    ) : (
                      <span className="text-amber-400/80 font-medium">Sin plan</span>
                    )}
                  </div>

                  {screen.pendingPlan && (
                    <div className="flex items-center justify-between text-[11px] py-1 px-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300">
                      <span>Cambio programado (próximo corte):</span>
                      <span className="font-semibold">→ {screen.pendingPlan.name}</span>
                    </div>
                  )}

                  {/* Badge de Equipo en Arriendo (Solo lectura para cliente) */}
                  {screen.hardwareType && screen.hardwareType !== 'OWN' && (
                    <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-violet-500/10 border border-violet-500/20">
                      <span className="text-violet-300 flex items-center gap-1.5">
                        <HardDrive className="w-3.5 h-3.5 text-violet-400" />
                        {getHardwareLabel(screen.hardwareType)}
                      </span>
                      <span className="font-semibold text-violet-200 font-mono">
                        {screen.hardwareMonthlyPrice ? `${formatCurrency(screen.hardwareMonthlyPrice)}/mes` : 'Incluido'}
                      </span>
                    </div>
                  )}

                  {/* Badge de Límite de Videos según el Plan de la Pantalla */}
                  {(() => {
                    const videoCount = (screen.schedules || []).filter(s => s.videoId).length;
                    const maxAllowed = screen.plan?.maxVideosPerScreen ?? 15;
                    const isFull = videoCount >= maxAllowed;
                    return (
                      <div className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-white/5 border border-white/5">
                        <span className="text-muted-foreground flex items-center gap-1.5">
                          <Film className="w-3.5 h-3.5 text-blue-400" />
                          Videos en rotación:
                        </span>
                        <span className={`font-semibold ${isFull ? 'text-amber-400' : 'text-slate-200'}`}>
                          {videoCount} / {maxAllowed} {isFull ? '(Máx)' : ''}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="text-xs text-muted-foreground bg-black/20 p-2 rounded-lg flex items-center justify-between gap-2">
                    <span className="truncate font-mono select-all">ID: {screen.id}</span>
                    <button
                      type="button"
                      onClick={(e) => handleCopyId(screen.id, e)}
                      className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
                      title="Copiar ID para config.txt en la consola"
                    >
                      {copiedId === screen.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400 font-medium">¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredScreens.length === 0 && (
            <div className="col-span-full text-center py-12 glass-card rounded-2xl border-dashed">
              <Monitor className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-50" />
              <p className="text-muted-foreground">
                {selectedClientFilter === 'ALL'
                  ? isSuperAdmin
                    ? 'No hay Hubs registrados. Haz clic en "Nuevo Hub" para crear una.'
                    : 'Aún no tienes Hubs asignados a tu cuenta. Contacta al administrador.'
                  : 'No hay Hubs asignados a este cliente.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Modal Crear Pantalla (Super Admin) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10 max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold mb-4">Registrar Hub</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nombre</label>
                <input 
                  required
                  type="text" 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                  placeholder="Ej: Entrada Principal Mall"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Ubicación</label>
                <input 
                  required
                  type="text" 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
                  value={formData.location}
                  onChange={e => setFormData({...formData, location: e.target.value})}
                  placeholder="Ej: Entrada Sur"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Descripción</label>
                <textarea 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all min-h-[80px]"
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                  placeholder="Detalles adicionales..."
                />
              </div>

              {/* Consola / Hardware ID */}
              <div>
                <label className="block text-sm font-medium mb-1">Consola / Hardware RPi (Opcional)</label>
                <input 
                  type="text" 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all font-mono text-sm"
                  value={formData.consoleId}
                  onChange={e => setFormData({...formData, consoleId: e.target.value})}
                  placeholder="Ej: consola1 o rpi5-01"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Usuario o identificador de la Raspberry Pi física asignada.
                </p>
              </div>

              {/* Asignar a un Cliente */}
              <div>
                <label className="block text-sm font-medium mb-1">Asignar a Cliente</label>
                <select
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  value={formData.userId}
                  onChange={e => setFormData({ ...formData, userId: e.target.value })}
                >
                  <option value="" className="bg-[#181a20]">Sin asignar (Pool de Hubs)</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id} className="bg-[#181a20]">
                      {u.name} ({u.username})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground mt-1">
                  El cliente seleccionado tendrá acceso y control sobre este Hub al iniciar sesión.
                </p>
              </div>

              {/* Plan de la Pantalla */}
              <div>
                <label className="block text-sm font-medium mb-1">Plan de este Hub</label>
                <select
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 text-sm"
                  value={formData.planId}
                  onChange={e => setFormData({ ...formData, planId: e.target.value })}
                >
                  <option value="" className="bg-[#181a20]">Sin plan asignado</option>
                  {plans.map(p => (
                    <option key={p.id} value={p.id} className="bg-[#181a20]">
                      {p.name} • {p.maxGames === null ? 'Juegos ilimitados' : `${p.maxGames ?? 3} juegos`} • {p.maxVideosPerScreen ?? 15} videos{p.monthlyPrice ? ` • ${formatCurrency(p.monthlyPrice)}/mes` : ''}
                    </option>
                  ))}
                </select>

                {/* Modalidad del Plan de Nube: Mensual vs Anual */}
                {formData.planId && (() => {
                  const selPlan = plans.find(p => p.id === formData.planId);
                  if (!selPlan) return null;
                  const annual = getEffectiveAnnualPrice(selPlan);
                  return (
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, planBillingCycle: 'MONTHLY' })}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          formData.planBillingCycle !== 'ANNUAL'
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-black/30 border-white/10 text-slate-400 hover:bg-white/5'
                        }`}
                      >
                        <div className="text-[11px] font-bold uppercase">Mensual</div>
                        <div className="text-xs font-mono text-emerald-300 mt-0.5">
                          {formatCurrency(selPlan.monthlyPrice || 0)}/mes
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, planBillingCycle: 'ANNUAL' })}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          formData.planBillingCycle === 'ANNUAL'
                            ? 'bg-cyan-500/20 border-cyan-400 text-white'
                            : 'bg-black/30 border-white/10 text-slate-400 hover:bg-white/5'
                        }`}
                      >
                        <div className="text-[11px] font-bold uppercase flex items-center gap-1.5">
                          <span>Anual</span>
                          {annual.discountPercent > 0 && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/25 text-emerald-300 text-[9px]">
                              -{annual.discountPercent}%
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-cyan-300 mt-0.5">
                          {formatCurrency(annual.finalAnnual)}/año
                        </div>
                      </button>
                    </div>
                  );
                })()}

              {/* Equipo en Arriendo (Solo Super Admin) */}
              <div className="p-3.5 rounded-xl bg-violet-500/[0.06] border border-violet-500/20 space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-1 text-violet-200">
                    Equipo en Arriendo (Solo lectura para el cliente)
                  </label>
                  <select
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-violet-500/50 text-sm"
                    value={formData.hardwareType}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        hardwareType: e.target.value,
                        hardwareMonthlyPrice: e.target.value === 'OWN' ? 0 : formData.hardwareMonthlyPrice,
                      })
                    }
                  >
                    <option value="OWN" className="bg-[#181a20]">Equipo Propio del Cliente ($0)</option>
                    <option value="HUB" className="bg-[#181a20]">Hub MyPlayAd (En Arriendo)</option>
                    <option value="KIOSK_MEDIUM" className="bg-[#181a20]">Kiosco Mediano (En Arriendo)</option>
                    <option value="KIOSK_LARGE" className="bg-[#181a20]">Kiosco Grande (En Arriendo)</option>
                  </select>
                </div>

                {formData.hardwareType !== 'OWN' && (
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-violet-300 mb-1">
                      Canon Mensual de Arriendo (COP)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      placeholder="Ej: 80000"
                      value={formData.hardwareMonthlyPrice === 0 ? '' : formData.hardwareMonthlyPrice}
                      onChange={e => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        setFormData({ ...formData, hardwareMonthlyPrice: isNaN(val) ? 0 : val });
                      }}
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                    />
                  </div>
                )}
              </div>

              {/* Cálculo en vivo de Prorrateo (Regla de 3) según el ciclo de facturación del cliente */}
                {(() => {
                  const selectedClient = users.find(u => u.id === formData.userId);
                  const selectedPlan = plans.find(p => p.id === formData.planId);
                  const planPrice = selectedPlan?.monthlyPrice || 0;
                  const hwPrice = formData.hardwareType !== 'OWN' ? formData.hardwareMonthlyPrice || 0 : 0;
                  const totalBase = planPrice + hwPrice;
                  if (totalBase <= 0) return null;
                  const proration = calculateProratedPrice(
                    totalBase,
                    selectedClient?.planStartsAt,
                    selectedClient?.planEndsAt
                  );
                  return (
                    <div className="mt-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs space-y-1">
                      <div className="flex items-center justify-between font-semibold text-emerald-300">
                        <span className="flex items-center gap-1.5">
                          <Calculator className="w-3.5 h-3.5" />
                          {proration.hasActiveCycle ? 'Cobro Prorrateado (Regla de 3)' : 'Tarifa Mensual Completa'}
                        </span>
                        <span className="font-mono text-sm text-white">
                          {formatCurrency(proration.proratedAmount)}
                        </span>
                      </div>
                      {proration.hasActiveCycle ? (
                        <p className="text-[11px] text-emerald-200/80">
                          Restan <strong>{proration.remainingDays}</strong> de {proration.cycleDays} días del ciclo actual del cliente (hasta {new Date(proration.cycleEndsAt!).toLocaleDateString('es-CO')}). Base: {formatCurrency(planPrice)} plan{hwPrice > 0 ? ` + ${formatCurrency(hwPrice)} arriendo` : ''}.
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-300">
                          {selectedClient
                            ? `Base mensual: ${formatCurrency(planPrice)} plan${hwPrice > 0 ? ` + ${formatCurrency(hwPrice)} arriendo` : ''}.`
                            : 'Selecciona un cliente con fecha de corte activa para calcular los días restantes.'}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Orientación del Hub */}
              <div>
                <label className="block text-sm font-medium mb-1">Orientación del Hub</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, orientation: 'PORTRAIT' })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                      formData.orientation !== 'LANDSCAPE'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-sm shadow-emerald-500/20'
                        : 'bg-black/30 border-white/10 text-muted-foreground hover:bg-white/5'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-emerald-400" />
                    <span>Vertical (9:16 Tótem)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, orientation: 'LANDSCAPE' })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                      formData.orientation === 'LANDSCAPE'
                        ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-sm shadow-cyan-500/20'
                        : 'bg-black/30 border-white/10 text-muted-foreground hover:bg-white/5'
                    }`}
                  >
                    <Tv className="w-4 h-4 text-cyan-400" />
                    <span>Horizontal (16:9 TV)</span>
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Define la orientación física del display en la Raspberry Pi y adapta el diseño dual (juego y video).
                </p>
              </div>

              {/* Horario Programado de Energía */}
              <div className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Horario Programado (Auto Power)
                  </label>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.autoPowerEnabled}
                      onChange={e => setFormData({ ...formData, autoPowerEnabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">Encendido</label>
                    <input
                      type="time"
                      disabled={!formData.autoPowerEnabled}
                      value={formData.powerOnTime}
                      onChange={e => setFormData({ ...formData, powerOnTime: e.target.value })}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-400 disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">Apagado</label>
                    <input
                      type="time"
                      disabled={!formData.autoPowerEnabled}
                      value={formData.powerOffTime}
                      onChange={e => setFormData({ ...formData, powerOffTime: e.target.value })}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-400 disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl transition-colors font-medium"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reasignar Cliente (Super Admin) */}
      {reassignModalOpen && selectedScreenForReassign && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-xl font-bold mb-2">Asignar Hub a Cliente</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Hub: <span className="text-white font-semibold">{selectedScreenForReassign.name}</span>
            </p>

            <form onSubmit={handleSaveReassignment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Cliente Asignado</label>
                <select
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  value={newAssignedUserId}
                  onChange={e => setNewAssignedUserId(e.target.value)}
                >
                  <option value="none" className="bg-[#181a20]">Sin asignar (Desvincular)</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id} className="bg-[#181a20]">
                      {u.name} ({u.username}) {u.plan ? `• ${u.plan.name}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setReassignModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors"
                  disabled={reassignLoading}
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={reassignLoading}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl transition-colors font-medium"
                >
                  {reassignLoading ? 'Guardando...' : 'Actualizar Asignación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Asociar Consola Hardware (Super Admin) */}
      {consoleModalOpen && selectedScreenForConsole && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <Cpu className="w-5 h-5 text-purple-400" />
              <h2 className="text-xl font-bold">Vincular Consola Hardware</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              Hub: <span className="text-white font-semibold">{selectedScreenForConsole.name}</span>
            </p>

            {/* Box con SCREEN_ID para copiar rápidamente a config.txt */}
            <div className="mb-4 p-3 bg-black/40 border border-white/10 rounded-xl">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-400">SCREEN_ID (para config.txt en la Pi):</span>
                <button
                  type="button"
                  onClick={() => handleCopyId(selectedScreenForConsole.id)}
                  className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300 transition-colors cursor-pointer"
                >
                  {copiedId === selectedScreenForConsole.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400 font-medium">¡Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar UUID</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs font-mono text-slate-200 break-all select-all">
                {selectedScreenForConsole.id}
              </p>
            </div>

            <form onSubmit={handleSaveConsole} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Identificador de la Consola (RPi)</label>
                <input
                  type="text"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/50 text-sm font-mono"
                  placeholder="Ej: consola1, consola2, rpi5-01"
                  value={consoleInput}
                  onChange={e => setConsoleInput(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Usuario o nombre del Raspberry Pi 5 que corre este Hub. Deja vacío para desvincular.
                </p>
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setConsoleModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors text-sm"
                  disabled={consoleLoading}
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={consoleLoading}
                  className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm shadow-lg shadow-purple-500/20"
                >
                  {consoleLoading ? 'Guardando...' : 'Guardar Consola'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Actualizaciones OTA (Inmediata y Programada) */}
      <UpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        screens={screens}
        initialScreenId={updateModalScreenId}
        isSuperAdmin={isSuperAdmin}
        currentUserId={currentUser?.id}
        onSuccess={fetchScreens}
      />
    </div>
  );
}
