'use client';

import { useState, useEffect } from 'react';
import {
  FolderKanban,
  Plus,
  Edit2,
  Trash2,
  Gamepad2,
  Gift,
  Film,
  Monitor,
  Check,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { getSuggestedScoresForSlug } from '@/lib/gamesCatalog';

type ScreenSummary = {
  id: string;
  name: string;
  location?: string | null;
  userId?: string | null;
  orientation?: string;
};

type UserSummary = {
  id: string;
  name: string;
  username: string;
  role?: string;
  plan?: {
    id: string;
    name: string;
    maxVideosPerScreen?: number;
    maxGames?: number | null;
    allowRewards?: boolean;
  } | null;
};

type ScreenGroupItem = {
  id: string;
  name: string;
  description?: string | null;
  userId: string;
  user?: UserSummary | null;
  screens: ScreenSummary[];
};

type GameItem = {
  id: string;
  name: string;
  slug: string;
};

type VideoItem = {
  id: string;
  title: string;
  filename: string;
  userId?: string | null;
};

type Props = {
  screens: ScreenSummary[];
  users: UserSummary[];
  currentUser: {
    id: string;
    role: string;
    name: string;
    plan?: { allowRewards?: boolean } | null;
  } | null;
  selectedClientFilter: string;
  onApplied: () => void;
};

export default function ScreenGroupsSection({
  screens,
  users,
  currentUser,
  selectedClientFilter,
  onApplied,
}: Props) {
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const canUseRewards =
    isSuperAdmin || (currentUser?.plan ? currentUser.plan.allowRewards !== false : true);

  const [groups, setGroups] = useState<ScreenGroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [games, setGames] = useState<GameItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal Crear / Editar Grupo
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ScreenGroupItem | null>(null);
  const [groupForm, setGroupForm] = useState({
    name: '',
    description: '',
    userId: '',
    screenIds: [] as string[],
  });
  const [savingGroup, setSavingGroup] = useState(false);

  // Modal Acción Masiva (GAME | REWARD | VIDEOS)
  const [actionGroup, setActionGroup] = useState<ScreenGroupItem | null>(null);
  const [actionType, setActionType] = useState<'GAME' | 'REWARD' | 'VIDEOS' | null>(null);
  const [applying, setApplying] = useState(false);

  // Estados del modal de Juego / Premio
  const [selectedGameId, setSelectedGameId] = useState<string>('');
  const [rewardEnabled, setRewardEnabled] = useState(false);
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardMinScore, setRewardMinScore] = useState(100);
  const [rewardExpireMinutes, setRewardExpireMinutes] = useState(15);

  // Estados del modal de Videos
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [videoMode, setVideoMode] = useState<'ADD' | 'REPLACE'>('ADD');

  const fetchGroups = async () => {
    try {
      const qs =
        isSuperAdmin && selectedClientFilter && selectedClientFilter !== 'ALL' && selectedClientFilter !== 'UNASSIGNED'
          ? `?userId=${selectedClientFilter}`
          : '';
      const res = await fetch(`/api/screen-groups${qs}`);
      if (res.ok) {
        const data = await res.json();
        setGroups(data);
      }
    } catch (err) {
      console.error('Error fetching screen groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    fetchGroups();
  }, [currentUser, selectedClientFilter]);

  const fetchGamesAndVideos = async () => {
    try {
      const [gRes, vRes] = await Promise.all([fetch('/api/games'), fetch('/api/videos')]);
      if (gRes.ok) {
        const gData = await gRes.json();
        setGames(gData);
        if (gData.length > 0 && !selectedGameId) setSelectedGameId(gData[0].id);
      }
      if (vRes.ok) {
        const vData = await vRes.json();
        setVideos(vData);
      }
    } catch (err) {
      console.error('Error fetching games/videos for groups:', err);
    }
  };

  const clientOptions = users.filter((u) => u.role === 'CLIENT');

  const openCreateGroup = () => {
    setEditingGroup(null);
    const defaultUserId = isSuperAdmin
      ? selectedClientFilter !== 'ALL' && selectedClientFilter !== 'UNASSIGNED'
        ? selectedClientFilter
        : clientOptions[0]?.id || ''
      : currentUser?.id || '';
    setGroupForm({
      name: '',
      description: '',
      userId: defaultUserId,
      screenIds: [],
    });
    setFeedback(null);
    setIsGroupModalOpen(true);
  };

  const openEditGroup = (group: ScreenGroupItem) => {
    setEditingGroup(group);
    setGroupForm({
      name: group.name,
      description: group.description || '',
      userId: group.userId,
      screenIds: group.screens.map((s) => s.id),
    });
    setFeedback(null);
    setIsGroupModalOpen(true);
  };

  const toggleGroupScreen = (screenId: string) => {
    setGroupForm((prev) => ({
      ...prev,
      screenIds: prev.screenIds.includes(screenId)
        ? prev.screenIds.filter((id) => id !== screenId)
        : [...prev.screenIds, screenId],
    }));
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGroup(true);
    setFeedback(null);
    try {
      const url = editingGroup ? `/api/screen-groups/${editingGroup.id}` : '/api/screen-groups';
      const method = editingGroup ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(groupForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Error al guardar el grupo.' });
        return;
      }
      setIsGroupModalOpen(false);
      await fetchGroups();
      setFeedback({
        type: 'success',
        message: editingGroup
          ? `Grupo "${data.name}" actualizado.`
          : `Grupo "${data.name}" creado con ${data.screens?.length || 0} pantalla(s).`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error de conexión' });
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (group: ScreenGroupItem) => {
    if (!confirm(`¿Eliminar el grupo "${group.name}"?\n\nLas pantallas NO se eliminarán, solo la agrupación.`)) return;
    try {
      const res = await fetch(`/api/screen-groups/${group.id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchGroups();
        setFeedback({ type: 'success', message: `Grupo "${group.name}" eliminado.` });
      }
    } catch (err) {
      console.error('Error deleting group:', err);
    }
  };

  const openActionModal = async (group: ScreenGroupItem, type: 'GAME' | 'REWARD' | 'VIDEOS') => {
    setActionGroup(group);
    setActionType(type);
    setFeedback(null);
    setRewardEnabled(type === 'REWARD');
    setRewardTitle('');
    setRewardMinScore(100);
    setRewardExpireMinutes(15);
    setSelectedVideoIds([]);
    setVideoMode('ADD');
    await fetchGamesAndVideos();
  };

  const handleApplyAction = async (e: React.FormEvent, removeGame = false) => {
    e.preventDefault();
    if (!actionGroup || !actionType) return;
    setApplying(true);
    setFeedback(null);

    try {
      let payload: any = { type: actionType };
      if (actionType === 'GAME') {
        payload = {
          type: 'GAME',
          gameId: removeGame ? null : selectedGameId,
          rewardEnabled: !removeGame && canUseRewards ? rewardEnabled : false,
          rewardTitle,
          rewardMinScore,
          rewardExpireMinutes,
        };
      } else if (actionType === 'REWARD') {
        payload = {
          type: 'REWARD',
          rewardEnabled,
          rewardTitle,
          rewardMinScore,
          rewardExpireMinutes,
        };
      } else if (actionType === 'VIDEOS') {
        payload = {
          type: 'VIDEOS',
          videoIds: selectedVideoIds,
          mode: videoMode,
        };
      }

      const res = await fetch(`/api/screen-groups/${actionGroup.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Error al aplicar acción al grupo.' });
        return;
      }

      setActionGroup(null);
      setActionType(null);
      setFeedback({ type: 'success', message: data.message || 'Acción aplicada al grupo.' });
      onApplied();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error de conexión' });
    } finally {
      setApplying(false);
    }
  };

  const screensForGroupForm = screens.filter((s) =>
    groupForm.userId ? s.userId === groupForm.userId : true
  );

  const videosForActionGroup = actionGroup
    ? videos.filter((v) => v.userId === actionGroup.userId)
    : [];

  const selectedGameObj = games.find((g) => g.id === selectedGameId);
  const suggestedForGame = getSuggestedScoresForSlug(selectedGameObj?.slug);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-cyan-400" />
            Grupos de Pantallas ({groups.length})
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Agrupa tus pantallas (ej. por sede o zona) para asignarles el mismo juego, videos o premio en un solo paso.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateGroup}
          className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Nuevo Grupo
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline hover:text-white cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-muted-foreground py-4">Cargando grupos...</div>
      ) : groups.length === 0 ? (
        <div className="glass-card rounded-2xl p-5 border border-dashed border-white/10 text-center text-sm text-muted-foreground">
          Aún no tienes grupos creados. Crea un grupo para asignar juegos, videos o premios a varias pantallas a la vez.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {groups.map((group) => {
            const groupAllowsRewards =
              isSuperAdmin || (group.user?.plan ? group.user.plan.allowRewards !== false : canUseRewards);

            return (
              <div
                key={group.id}
                className="glass-card rounded-2xl p-5 border border-cyan-500/20 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <FolderKanban className="w-4 h-4 text-cyan-400 shrink-0" />
                        {group.name}
                      </h3>
                      {isSuperAdmin && group.user && (
                        <span className="text-[11px] text-cyan-300/80 block mt-0.5">
                          Cliente: {group.user.name}
                        </span>
                      )}
                      {group.description && (
                        <p className="text-xs text-slate-400 mt-1">{group.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditGroup(group)}
                        className="p-1.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
                        title="Editar grupo"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(group)}
                        className="p-1.5 hover:bg-rose-500/15 rounded-lg text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Eliminar grupo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Pantallas del grupo */}
                  <div className="flex flex-wrap gap-1.5">
                    {group.screens.length === 0 ? (
                      <span className="text-xs text-amber-400/80 italic">Sin pantallas asignadas</span>
                    ) : (
                      group.screens.map((s) => (
                        <span
                          key={s.id}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300 inline-flex items-center gap-1"
                        >
                          <Monitor className="w-3 h-3 text-cyan-400" />
                          {s.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Acciones masivas del grupo */}
                <div className="pt-3 border-t border-white/5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={group.screens.length === 0}
                    onClick={() => openActionModal(group, 'GAME')}
                    className="flex-1 min-w-[90px] px-2.5 py-2 rounded-xl bg-green-500/15 hover:bg-green-500/25 text-green-300 border border-green-500/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" /> Juego
                  </button>
                  {groupAllowsRewards && (
                    <button
                      type="button"
                      disabled={group.screens.length === 0}
                      onClick={() => openActionModal(group, 'REWARD')}
                      className="flex-1 min-w-[90px] px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <Gift className="w-3.5 h-3.5" /> Premio
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={group.screens.length === 0}
                    onClick={() => openActionModal(group, 'VIDEOS')}
                    className="flex-1 min-w-[90px] px-2.5 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Film className="w-3.5 h-3.5" /> Videos
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Grupo */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-white/10 max-h-[90vh] flex flex-col">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-cyan-400">
              <FolderKanban className="w-5 h-5" />
              {editingGroup ? 'Editar Grupo de Pantallas' : 'Nuevo Grupo de Pantallas'}
            </h3>

            <form onSubmit={handleSaveGroup} className="space-y-4 overflow-y-auto flex-1 pr-1">
              {isSuperAdmin && !editingGroup && (
                <div>
                  <label className="block text-xs font-medium uppercase text-slate-300 mb-1">
                    Cliente Propietario
                  </label>
                  <select
                    required
                    value={groupForm.userId}
                    onChange={(e) => setGroupForm({ ...groupForm, userId: e.target.value, screenIds: [] })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="">Selecciona un cliente...</option>
                    {clientOptions.map((c) => (
                      <option key={c.id} value={c.id} className="bg-slate-900">
                        {c.name} ({c.username})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium uppercase text-slate-300 mb-1">
                  Nombre del Grupo
                </label>
                <input
                  required
                  type="text"
                  placeholder="Ej: Sede Norte, Barra Principal, Piso 2"
                  value={groupForm.name}
                  onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase text-slate-300 mb-1">
                  Descripción (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Pantallas ubicadas en zona de comidas"
                  value={groupForm.description}
                  onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase text-slate-300 mb-2">
                  Pantallas en este Grupo ({groupForm.screenIds.length}/{screensForGroupForm.length})
                </label>
                {screensForGroupForm.length === 0 ? (
                  <p className="text-xs text-amber-400/80 italic">
                    No hay pantallas disponibles para este cliente.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto p-2 bg-black/30 rounded-xl border border-white/5">
                    {screensForGroupForm.map((scr) => {
                      const selected = groupForm.screenIds.includes(scr.id);
                      return (
                        <div
                          key={scr.id}
                          onClick={() => toggleGroupScreen(scr.id)}
                          className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between text-xs transition-all ${
                            selected
                              ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                              : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <div>
                            <span className="font-semibold block">{scr.name}</span>
                            {scr.location && <span className="text-[11px] text-slate-400">{scr.location}</span>}
                          </div>
                          {selected && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsGroupModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingGroup ? 'Guardando...' : 'Guardar Grupo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Acción Masiva al Grupo */}
      {actionGroup && actionType && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10 max-h-[90vh] flex flex-col">
            <h3 className="text-xl font-bold mb-1 flex items-center gap-2 text-white">
              {actionType === 'GAME' && <><Gamepad2 className="w-5 h-5 text-green-400" /> Asignar Juego al Grupo</>}
              {actionType === 'REWARD' && <><Gift className="w-5 h-5 text-amber-400" /> Configurar Premio al Grupo</>}
              {actionType === 'VIDEOS' && <><Film className="w-5 h-5 text-purple-400" /> Asignar Videos al Grupo</>}
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Grupo: <strong className="text-cyan-300">{actionGroup.name}</strong> ({actionGroup.screens.length} pantalla(s))
            </p>

            <form onSubmit={(e) => handleApplyAction(e, false)} className="space-y-4 overflow-y-auto flex-1 pr-1">
              {/* FORMULARIO: JUEGO */}
              {actionType === 'GAME' && (
                <>
                  <div>
                    <label className="block text-xs font-medium uppercase text-slate-300 mb-1">
                      Seleccionar Juego
                    </label>
                    {games.length === 0 ? (
                      <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300 text-xs">
                        No tienes juegos activados. Activa juegos primero en &quot;Juegos de mi Plan&quot;.
                      </div>
                    ) : (
                      <select
                        required
                        value={selectedGameId}
                        onChange={(e) => setSelectedGameId(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-green-400"
                      >
                        {games.map((g) => (
                          <option key={g.id} value={g.id} className="bg-slate-900">
                            {g.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {canUseRewards && (
                    <div className="p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-amber-400">🎁 Incluir Premio por Puntaje</span>
                        <input
                          type="checkbox"
                          checked={rewardEnabled}
                          onChange={(e) => setRewardEnabled(e.target.checked)}
                          className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                        />
                      </div>

                      {rewardEnabled && (
                        <div className="space-y-3 pt-2 border-t border-amber-500/20 text-xs">
                          <div>
                            <label className="block text-slate-300 font-medium mb-1">Título del Premio</label>
                            <input
                              type="text"
                              required={rewardEnabled}
                              placeholder="Ej: 1 Café Gratis"
                              value={rewardTitle}
                              onChange={(e) => setRewardTitle(e.target.value)}
                              className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-slate-300 font-medium mb-1">Puntaje Mínimo</label>
                              <input
                                type="number"
                                min={1}
                                value={rewardMinScore}
                                onChange={(e) => setRewardMinScore(parseInt(e.target.value, 10) || 1)}
                                className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-slate-300 font-medium mb-1">Minutos Canje</label>
                              <input
                                type="number"
                                min={1}
                                max={120}
                                value={rewardExpireMinutes}
                                onChange={(e) => setRewardExpireMinutes(parseInt(e.target.value, 10) || 15)}
                                className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => setRewardMinScore(suggestedForGame.easy)}
                              className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20 text-[11px] font-semibold cursor-pointer"
                            >
                              Fácil · {suggestedForGame.easy.toLocaleString()}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRewardMinScore(suggestedForGame.medium)}
                              className="px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300 hover:bg-amber-500/20 text-[11px] font-semibold cursor-pointer"
                            >
                              Medio · {suggestedForGame.medium.toLocaleString()}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRewardMinScore(suggestedForGame.hard)}
                              className="px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold cursor-pointer"
                            >
                              Difícil · {suggestedForGame.hard.toLocaleString()}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* FORMULARIO: PREMIO MASIVO */}
              {actionType === 'REWARD' && (
                <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm font-bold text-amber-400 block">Habilitar Premio en el Grupo</span>
                      <span className="text-xs text-muted-foreground">
                        Se aplicará a todas las pantallas del grupo que tengan juego activo.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={rewardEnabled}
                      onChange={(e) => setRewardEnabled(e.target.checked)}
                      className="w-5 h-5 rounded accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {rewardEnabled && (
                    <div className="space-y-3 pt-2 border-t border-amber-500/20 text-xs">
                      <div>
                        <label className="block text-slate-300 font-medium mb-1">Título / Descripción del Premio</label>
                        <input
                          type="text"
                          required={rewardEnabled}
                          placeholder="Ej: 1 Café Gratis o 15% de Descuento"
                          value={rewardTitle}
                          onChange={(e) => setRewardTitle(e.target.value)}
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-2 text-white"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-300 font-medium mb-1">Puntaje Mínimo</label>
                          <input
                            type="number"
                            min={1}
                            required={rewardEnabled}
                            value={rewardMinScore}
                            onChange={(e) => setRewardMinScore(parseInt(e.target.value, 10) || 1)}
                            className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-300 font-medium mb-1">Minutos para Canjear</label>
                          <input
                            type="number"
                            min={1}
                            max={120}
                            required={rewardEnabled}
                            value={rewardExpireMinutes}
                            onChange={(e) => setRewardExpireMinutes(parseInt(e.target.value, 10) || 15)}
                            className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-2 text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* FORMULARIO: VIDEOS */}
              {actionType === 'VIDEOS' && (
                <>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setVideoMode('ADD')}
                      className={`flex-1 py-2 rounded-xl border font-semibold cursor-pointer ${
                        videoMode === 'ADD'
                          ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                          : 'bg-white/[0.02] border-white/10 text-slate-400'
                      }`}
                    >
                      Agregar a los actuales
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoMode('REPLACE')}
                      className={`flex-1 py-2 rounded-xl border font-semibold cursor-pointer ${
                        videoMode === 'REPLACE'
                          ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                          : 'bg-white/[0.02] border-white/10 text-slate-400'
                      }`}
                    >
                      Reemplazar playlist
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium uppercase text-slate-300 mb-2">
                      Videos del Cliente ({selectedVideoIds.length} seleccionados)
                    </label>
                    {videosForActionGroup.length === 0 ? (
                      <p className="text-xs text-amber-400/80 italic">
                        Este cliente no tiene videos subidos aún en su biblioteca.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto p-2 bg-black/30 rounded-xl border border-white/5">
                        {videosForActionGroup.map((vid) => {
                          const checked = selectedVideoIds.includes(vid.id);
                          return (
                            <div
                              key={vid.id}
                              onClick={() =>
                                setSelectedVideoIds((prev) =>
                                  checked ? prev.filter((id) => id !== vid.id) : [...prev, vid.id]
                                )
                              }
                              className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between text-xs transition-all ${
                                checked
                                  ? 'bg-purple-500/20 border-purple-500/50 text-purple-200'
                                  : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/5'
                              }`}
                            >
                              <span className="truncate font-medium">{vid.title}</span>
                              {checked && <Check className="w-4 h-4 text-purple-400 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-white/5">
                {actionType === 'GAME' ? (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={(e) => handleApplyAction(e, true)}
                    className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold cursor-pointer"
                  >
                    Quitar Juego al Grupo
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActionGroup(null);
                      setActionType(null);
                    }}
                    className="px-4 py-2 rounded-xl hover:bg-white/5 text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={applying || (actionType === 'GAME' && games.length === 0)}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {applying ? 'Aplicando...' : 'Aplicar al Grupo'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
