'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Monitor, ArrowLeft, Film, Gamepad2, Trash2, Upload, Loader2, CheckCircle2, AlertCircle, Calendar, RefreshCw, Power, RotateCw, Cpu, Copy, Check, Clock, Sun, Moon, Save, Unlink, Smartphone, Tv, Gift, Pencil, Award, Volume2, VolumeX } from 'lucide-react';
import Link from 'next/link';
import UpdateModal from '@/components/UpdateModal';
import WifiKeyCard, { WifiNetworkInfo } from '@/components/WifiKeyCard';
import { getSuggestedScoresForSlug } from '@/lib/gamesCatalog';
import { formatCurrency, getEffectiveAnnualPrice, getHardwareLabel, getHardwareShortPrefix, getHardwarePrefixClasses } from '@/lib/billing';
import { LATEST_HUB_VERSION, isHubUpdateAvailable } from '@/lib/hubVersion';

type Video = {
  id: string;
  title: string;
  filename: string;
  userId?: string | null;
  createdAt: string;
};

type Schedule = {
  id: string;
  gameId?: string;
  videoId?: string;
  game?: any;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
};

type ScreenDetail = {
  id: string;
  name: string;
  location: string;
  description: string;
  consoleId?: string | null;
  hardwareSerial?: string | null;
  hubVersion?: string | null;
  orientation?: 'PORTRAIT' | 'LANDSCAPE' | string;
  lastSeen?: string;
  userId?: string | null;
  displayState?: 'ON' | 'OFF' | string;
  audioEnabled?: boolean;
  audioVolume?: number;
  autoPowerEnabled?: boolean;
  powerOnTime?: string | null;
  powerOffTime?: string | null;
  wifiSsid?: string | null;
  hasWifiKey?: boolean;
  wifiKeyUpdatedAt?: string | null;
  wifiCurrentSsid?: string | null;
  wifiSignal?: number | null;
  wifiNetworks?: WifiNetworkInfo[];
  user?: {
    id: string;
    name: string;
    username: string;
    planStartsAt?: string | null;
    planEndsAt?: string | null;
  } | null;
  planId?: string | null;
  planBillingCycle?: 'MONTHLY' | 'ANNUAL' | string;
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
  pendingPlanId?: string | null;
  pendingPlanBillingCycle?: 'MONTHLY' | 'ANNUAL' | string | null;
  pendingPlan?: {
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
  selectedGames?: { id: string; name: string; slug: string }[];
  hardwareType?: 'OWN' | 'HUB' | 'KIOSK_MEDIUM' | 'KIOSK_LARGE' | string;
  hardwareMonthlyPrice?: number;
};

export default function ScreenDetailPage() {
  const params = useParams();
  const router = useRouter();
  const screenId = params?.id as string;
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [screen, setScreen] = useState<ScreenDetail | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [activeGameSchedule, setActiveGameSchedule] = useState<Schedule | null>(null);
  const [upcomingSchedules, setUpcomingSchedules] = useState<Schedule[]>([]);
  const [games, setGames] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(true);
  
  // Game Assignment Modal State
  const [isGameModalOpen, setIsGameModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState('');
  
  // Dates for assigning now
  const [assignStartDate, setAssignStartDate] = useState('');
  const [assignEndDate, setAssignEndDate] = useState('');
  
  // Dates for future scheduling
  const [scheduleStartDate, setScheduleStartDate] = useState('');
  const [scheduleEndDate, setScheduleEndDate] = useState('');

  // Reward Incentive Configuration State
  const [rewardEnabled, setRewardEnabled] = useState(false);
  const [rewardMinScore, setRewardMinScore] = useState(100);
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardExpireMinutes, setRewardExpireMinutes] = useState(15);
  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [savingReward, setSavingReward] = useState(false);
  const [rewardError, setRewardError] = useState<string | null>(null);

  const canUseRewards =
    currentUser?.role === 'SUPER_ADMIN' ||
    (screen?.plan ? screen.plan.allowRewards !== false : false);

  const selectedGameSlug = games.find((g) => g.id === selectedGameId)?.slug || null;

  const renderSuggestedScores = (slug?: string | null) => {
    const s = getSuggestedScoresForSlug(slug);
    return (
      <div className="pt-1">
        <span className="block text-[11px] text-slate-400 mb-1.5">
          Puntajes sugeridos para este juego (clic para aplicar):
        </span>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setRewardMinScore(s.easy)}
            className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              rewardMinScore === s.easy
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            Fácil · {s.easy.toLocaleString()}
          </button>
          <button
            type="button"
            onClick={() => setRewardMinScore(s.medium)}
            className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              rewardMinScore === s.medium
                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            Medio · {s.medium.toLocaleString()}
          </button>
          <button
            type="button"
            onClick={() => setRewardMinScore(s.hard)}
            className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              rewardMinScore === s.hard
                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-300 hover:bg-rose-500/20'
            }`}
          >
            Difícil · {s.hard.toLocaleString()}
          </button>
        </div>
      </div>
    );
  };

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  
  // Video Upload Modal State
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [uploadMessage, setUploadMessage] = useState('');
  
  // Existing Video Assignment Modal State
  const [isExistingVideoModalOpen, setIsExistingVideoModalOpen] = useState(false);
  const [allVideos, setAllVideos] = useState<Video[]>([]);
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [assigningVideos, setAssigningVideos] = useState(false);

  // Client Assignment Modal State (for Super Admin)
  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [clientUsers, setClientUsers] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('none');
  const [reassignSubmitting, setReassignSubmitting] = useState(false);

  // Console Assignment Modal State
  const [isConsoleModalOpen, setIsConsoleModalOpen] = useState(false);
  const [consoleInput, setConsoleInput] = useState('');
  const [consoleSubmitting, setConsoleSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [availablePlans, setAvailablePlans] = useState<any[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('none');
  const [selectedPlanCycle, setSelectedPlanCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [selectedHardwareType, setSelectedHardwareType] = useState<string>('OWN');
  const [selectedHardwarePrice, setSelectedHardwarePrice] = useState<number>(0);

  // Modal Renombrar Hub (Cliente y Admin)
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [renameName, setRenameName] = useState('');
  const [renameLocation, setRenameLocation] = useState('');
  const [renaming, setRenaming] = useState(false);

  // Modal Cambio Programado de Plan (Cliente -> próxima fecha de corte)
  const [isPlanChangeModalOpen, setIsPlanChangeModalOpen] = useState(false);
  const [scheduledPlanId, setScheduledPlanId] = useState<string>('');
  const [scheduledPlanCycle, setScheduledPlanCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [savingPlanChange, setSavingPlanChange] = useState(false);
  const [planChangeMsg, setPlanChangeMsg] = useState<string | null>(null);

  // OTA Update Modal State
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);

  // Power Schedule State (Horario de Encendido y Apagado) y Audio en Pantalla TV
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);
  const [audioVolume, setAudioVolume] = useState(50);
  const [savingVolume, setSavingVolume] = useState(false);
  const [autoPowerEnabled, setAutoPowerEnabled] = useState(true);
  const [powerOnTime, setPowerOnTime] = useState('08:00');
  const [powerOffTime, setPowerOffTime] = useState('22:00');
  const [savingPowerSchedule, setSavingPowerSchedule] = useState(false);
  const [powerScheduleSuccess, setPowerScheduleSuccess] = useState(false);

  // Screen Orientation State (Orientación del Hub: 0 / 90 / 180 / 270)
  const [orientation, setOrientation] = useState<'PORTRAIT' | 'PORTRAIT_INVERTED' | 'LANDSCAPE' | 'LANDSCAPE_INVERTED'>('PORTRAIT');
  const [savingOrientation, setSavingOrientation] = useState(false);
  const [orientationSuccess, setOrientationSuccess] = useState(false);

  const fetchScreenData = async () => {
    try {
      const meRes = await fetch('/api/auth/me');
      if (meRes.ok) {
        const meData = await meRes.json();
        setCurrentUser(meData.user);
        if (meData.user?.role === 'SUPER_ADMIN') {
          const usersRes = await fetch('/api/users');
          if (usersRes.ok) {
            const usersData = await usersRes.json();
            setClientUsers(usersData);
          }
        }
        const plansRes = await fetch('/api/plans');
        if (plansRes.ok) {
          const plansData = await plansRes.json();
          setAvailablePlans(plansData);
        }
      }

      const res = await fetch(`/api/screens/${screenId}`);
      if (!res.ok) {
        if (res.status === 404) router.push('/screens');
        throw new Error('Failed to fetch screen');
      }
      const data = await res.json();
      setScreen(data.screen);
      setVideos(data.videos);
      setActiveGameSchedule(data.activeGameSchedule);
      if (data.activeGameSchedule) {
        setRewardEnabled(data.activeGameSchedule.rewardEnabled ?? false);
        setRewardMinScore(data.activeGameSchedule.rewardMinScore ?? 100);
        setRewardTitle(data.activeGameSchedule.rewardTitle || '');
        setRewardExpireMinutes(data.activeGameSchedule.rewardExpireMinutes ?? 15);
      }
      setUpcomingSchedules(data.upcomingSchedules || []);
      
      // Sincronizar estado del horario de energía y audio en TV
      if (data.screen) {
        setAudioEnabled(Boolean(data.screen.audioEnabled));
        setAudioVolume(typeof data.screen.audioVolume === 'number' ? data.screen.audioVolume : 50);
        setAutoPowerEnabled(data.screen.autoPowerEnabled ?? true);
        setPowerOnTime(data.screen.powerOnTime || '08:00');
        setPowerOffTime(data.screen.powerOffTime || '22:00');
        const rawOrient = String(data.screen.orientation || 'PORTRAIT').toUpperCase();
        if (rawOrient === 'LANDSCAPE' || rawOrient === 'LANDSCAPE_INVERTED' || rawOrient === 'PORTRAIT_INVERTED') {
          setOrientation(rawOrient);
        } else {
          setOrientation('PORTRAIT');
        }
      }

      const gamesRes = await fetch(`/api/games?screenId=${screenId}`);
      const gamesData = await gamesRes.json();
      setGames(gamesData);
      if (gamesData.length > 0) setSelectedGameId(gamesData[0].id);
      
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePowerSchedule = async (e?: React.FormEvent, overrideAutoPower?: boolean) => {
    if (e) e.preventDefault();
    const effectiveAutoPower = typeof overrideAutoPower === 'boolean' ? overrideAutoPower : autoPowerEnabled;
    setSavingPowerSchedule(true);
    setPowerScheduleSuccess(false);
    try {
      const res = await fetch(`/api/screens/${screenId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoPowerEnabled: effectiveAutoPower,
          powerOnTime,
          powerOffTime,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al guardar horario');
      }
      setPowerScheduleSuccess(true);
      fetchScreenData();
      setTimeout(() => setPowerScheduleSuccess(false), 3000);
    } catch (err: any) {
      alert(err.message || 'Error guardando horario de encendido/apagado');
    } finally {
      setSavingPowerSchedule(false);
    }
  };

  const handleSaveOrientation = async (
    newOrientation: 'PORTRAIT' | 'PORTRAIT_INVERTED' | 'LANDSCAPE' | 'LANDSCAPE_INVERTED'
  ) => {
    setSavingOrientation(true);
    setOrientationSuccess(false);
    try {
      const res = await fetch(`/api/screens/${screenId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orientation: newOrientation }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Error al actualizar orientación');
      }
      setOrientation(newOrientation);
      setOrientationSuccess(true);
      if (screen) {
        setScreen({ ...screen, orientation: newOrientation });
      }
      setTimeout(() => setOrientationSuccess(false), 3500);
    } catch (err: any) {
      alert(err.message || 'Error de conexión al actualizar orientación');
    } finally {
      setSavingOrientation(false);
    }
  };

  useEffect(() => {
    fetchScreenData();
  }, [screenId]);

  const handleAssignGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGameId) return;

    await fetch(`/api/screens/${screenId}/game`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        gameId: selectedGameId,
        startDate: assignStartDate ? new Date(assignStartDate).toISOString() : undefined,
        endDate: assignEndDate ? new Date(assignEndDate).toISOString() : undefined,
        rewardEnabled: canUseRewards ? rewardEnabled : false,
        rewardMinScore,
        rewardTitle,
        rewardExpireMinutes,
      })
    });
    
    setIsGameModalOpen(false);
    fetchScreenData();
  };

  const handleScheduleGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGameId || !scheduleStartDate) return;

    await fetch(`/api/schedules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        screenId,
        gameId: selectedGameId,
        startDate: new Date(scheduleStartDate).toISOString(),
        endDate: scheduleEndDate ? new Date(scheduleEndDate).toISOString() : undefined,
        isActive: true,
        rewardEnabled: canUseRewards ? rewardEnabled : false,
        rewardMinScore,
        rewardTitle,
        rewardExpireMinutes,
      })
    });
    
    setIsScheduleModalOpen(false);
    fetchScreenData();
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReward(true);
    setRewardError(null);
    try {
      const res = await fetch(`/api/screens/${screenId}/game`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rewardEnabled,
          rewardMinScore,
          rewardTitle,
          rewardExpireMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRewardError(data.error || 'Error al guardar la configuración del premio');
        return;
      }
      setIsRewardModalOpen(false);
      fetchScreenData();
    } catch (err: any) {
      setRewardError(err.message || 'Error de conexión');
    } finally {
      setSavingReward(false);
    }
  };

  const handleToggleScreenAudio = async () => {
    if (!screen || savingAudio) return;
    const nextVal = !audioEnabled;
    setSavingAudio(true);
    setAudioEnabled(nextVal);
    try {
      const res = await fetch(`/api/screens/${screen.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioEnabled: nextVal }),
      });
      if (!res.ok) {
        setAudioEnabled(!nextVal);
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'No se pudo actualizar el audio de la pantalla');
        return;
      }
      setScreen((prev) => (prev ? { ...prev, audioEnabled: nextVal } : prev));
    } catch {
      setAudioEnabled(!nextVal);
    } finally {
      setSavingAudio(false);
    }
  };

  const handleCommitVolume = async (targetVol: number) => {
    if (!screen || savingVolume) return;
    const clamped = Math.max(0, Math.min(100, Math.round(targetVol)));
    const prevVol = typeof screen.audioVolume === 'number' ? screen.audioVolume : audioVolume;
    setAudioVolume(clamped);
    setSavingVolume(true);
    try {
      const res = await fetch(`/api/screens/${screen.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioVolume: clamped }),
      });
      if (!res.ok) {
        setAudioVolume(prevVol);
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'No se pudo ajustar el volumen de la TV');
        return;
      }
      setScreen((prev) => (prev ? { ...prev, audioVolume: clamped } : prev));
    } catch {
      setAudioVolume(prevVol);
    } finally {
      setSavingVolume(false);
    }
  };

  const handleCecVolume = async (action: 'up' | 'down' | 'mute', steps = 1) => {
    if (!screen || savingVolume) return;
    setSavingVolume(true);
    try {
      const res = await fetch(`/api/screens/${screen.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cecVolumeAction: action, cecSteps: steps }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'No se pudo enviar el comando de volumen CEC al TV');
      }
    } catch {
      alert('Error de conexión enviando volumen CEC');
    } finally {
      setSavingVolume(false);
    }
  };

  const handleTogglePower = async () => {
    if (!screen) return;
    const isCurrentlyOff = screen.displayState === 'OFF';
    const action = isCurrentlyOff ? 'POWER_ON' : 'POWER_OFF';

    if (!isCurrentlyOff && autoPowerEnabled) {
      const range = powerOnTime && powerOffTime ? ` (${powerOnTime} - ${powerOffTime})` : '';
      alert(
        `No se puede apagar la pantalla "${screen.name}" porque tiene activo el control de horario de encendido automático${range}.\n\nDesactiva primero el switch de Control Automático Diario más abajo para poder apagarla manualmente.`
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
      setScreen(prev => prev ? { ...prev, displayState: data.displayState } : null);
    } catch (err) {
      console.error('Error toggling screen power:', err);
    }
  };

  const handleReboot = async () => {
    if (!screen) return;
    if (!confirm(`¿Estás seguro de reiniciar el dispositivo del Hub "${screen.name}"?`)) return;

    try {
      const res = await fetch(`/api/screens/${screen.id}/power`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REBOOT' }),
      });
      const data = await res.json();
      alert(data.message || 'Orden de reinicio enviada.');
    } catch (err) {
      console.error('Error rebooting screen:', err);
    }
  };

  const handleRemoveGame = async () => {
    if (confirm('¿Estás seguro de quitar el juego programado? El Hub volverá a mostrar solo videos.')) {
      await fetch(`/api/screens/${screenId}/game`, {
        method: 'DELETE'
      });
      fetchScreenData();
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    if (confirm('¿Estás seguro de eliminar esta programación futura?')) {
      await fetch(`/api/schedules/${scheduleId}`, { method: 'DELETE' });
      fetchScreenData();
    }
  };

  const handleRemoveVideoFromScreen = async (videoId: string, videoTitle: string) => {
    if (confirm(`¿Deseas desasignar el video "${videoTitle}" de este Hub?\n\nDejará de rotar en este televisor, pero seguirá disponible en tu biblioteca de videos.`)) {
      try {
        const res = await fetch(`/api/screens/${screenId}/videos/${videoId}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.error || 'Error al desasignar el video.');
        } else {
          fetchScreenData();
        }
      } catch (err: any) {
        alert(err.message || 'Error de conexión');
      }
    }
  };

  const handleUploadVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title) return;

    setUploadStatus('uploading');
    setUploadMessage('Subiendo archivo...');
    
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title);
      formData.append('screenId', screenId);

      // 1. Solicitar token HMAC efímero y URL del servidor de videos del entorno activo
      const tokenRes = await fetch('/api/upload/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenId }),
      });
      const tokenData = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok) {
        throw new Error(tokenData.error || 'No se pudo autorizar la subida de video.');
      }

      const videoServerUrl =
        tokenData.uploadUrl ||
        (process.env.NODE_ENV === 'development'
          ? 'http://localhost:8090'
          : 'https://videos.myplayad.com');

      const uploadHeaders: Record<string, string> = {
        'x-file-name': encodeURIComponent(file.name),
      };
      if (tokenData.token) {
        uploadHeaders['x-upload-token'] = tokenData.token;
      }

      const uploadRes = await fetch(`${videoServerUrl}/api/upload/${screenId}`, {
        method: 'POST',
        headers: uploadHeaders,
        body: file,
      });

      if (!uploadRes.ok) {
        const errBody = await uploadRes.json().catch(() => ({}));
        throw new Error(errBody.error || 'Error subiendo al servidor de videos.');
      }
      const uploadData = await uploadRes.json();
      if (!uploadData.success) throw new Error(uploadData.error || 'Error en servidor de videos');

      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          screenId,
          filename: uploadData.filename,
          clientId: screen?.userId || undefined,
        }),
      });
      
      const res = await response.json();
      
      if (!response.ok || !res.success) {
        throw new Error(res.error || 'Error al guardar en base de datos');
      }

      setUploadStatus('success');
      setUploadMessage('¡Video subido con éxito!');
      fetchScreenData();
      
      setTimeout(() => {
        setIsVideoModalOpen(false);
        setFile(null);
        setTitle('');
        setUploadStatus('idle');
      }, 2000);

    } catch (error: any) {
      setUploadStatus('error');
      setUploadMessage(error.message || 'Error desconocido.');
    }
  };

  const openExistingVideoModal = async () => {
    setIsExistingVideoModalOpen(true);
    setSelectedVideoIds([]);
    try {
      const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
      const endpoint = isSuperAdmin 
        ? '/api/videos' 
        : (screen?.userId ? `/api/videos?userId=${screen.userId}` : '/api/videos');
      const res = await fetch(endpoint);
      if (res.ok) {
        const data = await res.json();
        // Filtrar videos ya asignados y garantizar segmentación estricta por cliente
        const existingIds = new Set(videos.map(v => v.id));
        setAllVideos(
          data.filter((v: Video) => {
            if (existingIds.has(v.id)) return false;
            if (isSuperAdmin) {
              // Super Admin puede ver videos de este cliente Y videos sin cliente asignado (globales)
              if (screen?.userId) {
                return v.userId === screen.userId || !v.userId;
              }
              return true;
            }
            // Si el Hub pertenece a un cliente, SOLO mostrar videos de ese mismo cliente
            if (screen?.userId) {
              return v.userId === screen.userId;
            }
            // Si el Hub no tiene cliente asignado, solo mostrar videos sin cliente (globales)
            return !v.userId;
          })
        );
      }
    } catch (err) {
      console.error('Error fetching videos:', err);
    }
  };

  const handleAssignExistingVideos = async () => {
    if (selectedVideoIds.length === 0) return;

    const maxAllowed = screen?.plan?.maxVideosPerScreen ?? 15;
    if (currentUser?.role === 'CLIENT' && (videos.length + selectedVideoIds.length) > maxAllowed) {
      alert(`No es posible asignar ${selectedVideoIds.length} videos. El plan de este Hub permite un máximo de ${maxAllowed} videos (actualmente ya tiene ${videos.length}).`);
      return;
    }

    setAssigningVideos(true);
    try {
      // Create schedules for each selected video
      const results = await Promise.all(
        selectedVideoIds.map(videoId => 
          fetch('/api/schedules', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              screenId,
              videoId,
              startDate: new Date().toISOString()
            })
          }).then(r => r.json())
        )
      );
      
      const failed = results.find(r => r.error);
      if (failed) {
        alert(failed.error);
      }

      setIsExistingVideoModalOpen(false);
      fetchScreenData();
    } catch (err: any) {
      console.error('Error assigning videos:', err);
      alert(err.message || 'Error asignando videos');
    } finally {
      setAssigningVideos(false);
    }
  };

  if (loading) return <div className="text-center py-10">Cargando...</div>;
  if (!screen) return null;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/screens" className="p-2 glass-card rounded-xl hover:bg-white/5 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2.5">
            <Monitor className="w-8 h-8 text-primary shrink-0" />
            <span
              className={`text-xs px-2.5 py-1 rounded-lg border font-bold uppercase tracking-wider ${getHardwarePrefixClasses(
                screen.hardwareType
              )}`}
            >
              {getHardwareShortPrefix(screen.hardwareType)}
            </span>
            <span>{screen.name}</span>
            <button
              type="button"
              onClick={() => {
                setRenameName(screen.name || '');
                setRenameLocation(screen.location || '');
                setIsRenameModalOpen(true);
              }}
              className="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
              title="Renombrar este Hub"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Renombrar</span>
            </button>
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <p className="text-muted-foreground text-sm">{screen.location}</p>
            {currentUser?.role === 'SUPER_ADMIN' ? (
              <button
                onClick={() => {
                  setSelectedClientId(screen.userId || 'none');
                  setSelectedPlanId(screen.planId || 'none');
                  setIsReassignModalOpen(true);
                }}
                className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Cambiar cliente y plan asignados a este Hub"
              >
                <span>Cliente: {screen.user ? screen.user.name : 'Sin asignar'}</span>
                <span className="text-[10px] bg-blue-500/20 px-1.5 py-0.2 rounded ml-0.5">Editar</span>
              </button>
            ) : screen.user ? (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-medium">
                Cliente: {screen.user.name}
              </span>
            ) : null}
            {currentUser?.role === 'SUPER_ADMIN' ? (
              <button
                onClick={() => {
                  setSelectedClientId(screen.userId || 'none');
                  setSelectedPlanId(screen.planId || 'none');
                  setSelectedHardwareType(screen.hardwareType || 'OWN');
                  setSelectedHardwarePrice(screen.hardwareMonthlyPrice || 0);
                  setIsReassignModalOpen(true);
                }}
                className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Cambiar el plan o equipo en arriendo de este Hub"
              >
                <span>Plan: {screen.plan ? screen.plan.name : 'Sin plan'}</span>
                <span className="text-[10px] bg-emerald-500/20 px-1.5 py-0.2 rounded ml-0.5">Cambiar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setScheduledPlanId(screen.pendingPlanId || screen.planId || '');
                  setPlanChangeMsg(null);
                  setIsPlanChangeModalOpen(true);
                }}
                className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Programar cambio de plan para la próxima fecha de corte"
              >
                <span>Plan: {screen.plan ? screen.plan.name : 'Sin Plan'}</span>
                <span className="text-[10px] bg-emerald-500/20 px-1.5 py-0.2 rounded ml-0.5">Cambiar</span>
              </button>
            )}

            {screen.pendingPlan && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                → Cambia a {screen.pendingPlan.name}
                {screen.user?.planEndsAt
                  ? ` el ${new Date(screen.user.planEndsAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', timeZone: 'UTC' })}`
                  : ' en el próximo corte'}
              </span>
            )}

            {/* Equipo en Arriendo: editable por Super Admin, solo lectura para Cliente */}
            {currentUser?.role === 'SUPER_ADMIN' ? (
              <button
                onClick={() => {
                  setSelectedClientId(screen.userId || 'none');
                  setSelectedPlanId(screen.planId || 'none');
                  setSelectedHardwareType(screen.hardwareType || 'OWN');
                  setSelectedHardwarePrice(screen.hardwareMonthlyPrice || 0);
                  setIsReassignModalOpen(true);
                }}
                className="text-xs px-2.5 py-0.5 rounded-full bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 border border-violet-500/25 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Configurar equipo en arriendo (Hub / Kiosco Mediano)"
              >
                <span>
                  {getHardwareLabel(screen.hardwareType)}
                  {screen.hardwareType && screen.hardwareType !== 'OWN' && screen.hardwareMonthlyPrice
                    ? ` · ${formatCurrency(screen.hardwareMonthlyPrice)}/mes`
                    : ''}
                </span>
                <span className="text-[10px] bg-violet-500/20 px-1.5 py-0.2 rounded ml-0.5">Editar</span>
              </button>
            ) : screen.hardwareType && screen.hardwareType !== 'OWN' ? (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-violet-500/10 text-violet-300 border border-violet-500/25 font-medium">
                {getHardwareLabel(screen.hardwareType)}
                {screen.hardwareMonthlyPrice ? ` · ${formatCurrency(screen.hardwareMonthlyPrice)}/mes` : ''}
              </span>
            ) : null}

            {/* Versión instalada en el Hub + Indicador de actualización disponible */}
            {screen.hubVersion && (
              <span
                className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/25 font-mono font-semibold flex items-center gap-1"
                title={`Versión instalada en este Hub: v${screen.hubVersion}`}
              >
                Hub v{screen.hubVersion}
              </span>
            )}
            {isHubUpdateAvailable(screen.hubVersion, LATEST_HUB_VERSION, Boolean(screen.lastSeen)) && (
              <button
                type="button"
                onClick={() => setIsUpdateModalOpen(true)}
                className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 font-mono font-semibold flex items-center gap-1.5 cursor-pointer transition-colors animate-pulse"
                title={`Nueva versión disponible: v${LATEST_HUB_VERSION}. Clic para actualizar este Hub.`}
              >
                <RefreshCw className="w-3 h-3" />
                <span>↑ v{LATEST_HUB_VERSION} disponible</span>
              </button>
            )}

            {/* Consola Hardware (Solo visible para Super Admin) */}
            {currentUser?.role === 'SUPER_ADMIN' && (
              <button
                onClick={() => {
                  setConsoleInput(screen.consoleId || '');
                  setIsConsoleModalOpen(true);
                }}
                className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Asociar o cambiar consola hardware (Raspberry Pi)"
              >
                <Cpu className="w-3.5 h-3.5 text-purple-400" />
                <span>Consola: {screen.consoleId || 'Sin vincular'}</span>
                <span className="text-[10px] bg-purple-500/20 px-1.5 py-0.2 rounded ml-0.5">Editar</span>
              </button>
            )}

            {/* Serial Hardware Zero-Trust (Solo visible para Super Admin) */}
            {currentUser?.role === 'SUPER_ADMIN' && (
              <button
                onClick={async () => {
                  if (!screen.hardwareSerial) return;
                  if (!confirm(`¿Desvincular el hardware ${screen.hardwareSerial} de este Hub? El próximo equipo con este SCREEN_ID se vinculará automáticamente.`)) return;
                  try {
                    const res = await fetch(`/api/screens/${screen.id}`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ hardwareSerial: null }),
                    });
                    if (res.ok) {
                      setScreen(prev => (prev ? { ...prev, hardwareSerial: null } : prev));
                    }
                  } catch (e) {
                    console.error('Error desvinculando hardware:', e);
                  }
                }}
                disabled={!screen.hardwareSerial}
                className={`text-xs px-2.5 py-0.5 rounded-full border font-medium flex items-center gap-1.5 transition-colors ${
                  screen.hardwareSerial
                    ? 'bg-emerald-500/10 hover:bg-red-500/15 text-emerald-400 hover:text-red-300 border-emerald-500/20 hover:border-red-500/30 cursor-pointer'
                    : 'bg-zinc-800/60 text-zinc-400 border-zinc-700/50 cursor-default'
                }`}
                title={
                  screen.hardwareSerial
                    ? `Hardware vinculado (${screen.hardwareSerial}). Haz clic para desvincular o reemplazar la Raspberry Pi.`
                    : 'Zero-Trust TOFU: se vinculará automáticamente al serial de CPU en el primer arranque del Hub.'
                }
              >
                <span>
                  {screen.hardwareSerial
                    ? `HW: ${screen.hardwareSerial.slice(0, 4)}…${screen.hardwareSerial.slice(-4)}`
                    : 'HW: Sin vincular'}
                </span>
                {screen.hardwareSerial && (
                  <span className="text-[10px] bg-red-500/20 text-red-300 px-1.5 py-0.2 rounded ml-0.5">
                    Desvincular
                  </span>
                )}
              </button>
            )}

            {/* Copiar SCREEN_ID */}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(screen.id);
                setCopiedId(true);
                setTimeout(() => setCopiedId(false), 2000);
              }}
              className="text-xs px-2.5 py-0.5 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Copiar SCREEN_ID para config.txt en la consola"
            >
              {copiedId ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400 font-sans">¡ID Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copiar ID</span>
                </>
              )}
            </button>

            <button
              onClick={() => setIsUpdateModalOpen(true)}
              className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Actualizar software o programar mantenimiento"
            >
              <RefreshCw className="w-3 h-3 text-blue-400" />
              <span>Actualizaciones OTA</span>
            </button>

            {/* Abrir como Kiosco Virtual */}
            <Link
              href={`/demo?screenId=${screen.id}`}
              className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Lanzar este Hub en el navegador como Kiosco Virtual para PC o Smart TV"
            >
              <Tv className="w-3 h-3 text-cyan-400" />
              <span>Kiosco Virtual</span>
            </Link>

            {/* Indicador de Orientación */}
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full border font-medium flex items-center gap-1.5 transition-colors ${
                orientation === 'LANDSCAPE'
                  ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              }`}
              title="Orientación física del display"
            >
              {orientation === 'LANDSCAPE' ? (
                <>
                  <Tv className="w-3 h-3 text-cyan-400" />
                  <span>Horizontal (16:9)</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-3 h-3 text-emerald-400" />
                  <span>Vertical (9:16)</span>
                </>
              )}
            </span>

            {/* Control de Audio en Pantalla TV (por defecto silenciado; audio siempre en control móvil) */}
            <button
              type="button"
              onClick={handleToggleScreenAudio}
              disabled={savingAudio}
              className={`text-xs px-2.5 py-0.5 rounded-full border font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                audioEnabled
                  ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/35'
                  : 'bg-slate-500/10 hover:bg-slate-500/20 text-slate-300 border-slate-500/25'
              }`}
              title={
                audioEnabled
                  ? 'Audio en pantalla TV habilitado. Clic para silenciar la TV (el audio sigue en el celular).'
                  : 'Pantalla TV silenciada (el audio suena en el celular del jugador). Clic para habilitar audio en la TV.'
              }
            >
              {audioEnabled ? <Volume2 className="w-3 h-3 text-sky-300" /> : <VolumeX className="w-3 h-3 text-slate-400" />}
              <span>{audioEnabled ? 'Audio TV: Activo' : 'Audio TV: Silenciado'}</span>
            </button>

            {/* Control Remoto de Volumen TV vía HDMI-CEC (0 a 100% real sin tope artificial) */}
            <div
              className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border border-sky-500/25 bg-sky-500/10 text-sky-200"
              title="Control directo de volumen físico del televisor vía HDMI-CEC (0% a 100%)"
            >
              <Volume2 className="w-3 h-3 text-sky-300 shrink-0" />
              <span className="text-[11px] font-medium text-sky-300 mr-0.5 hidden sm:inline">TV Vol</span>
              <button
                type="button"
                disabled={savingVolume}
                onClick={() => handleCecVolume('down', 5)}
                className="px-1.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 font-mono text-[11px] font-bold leading-none disabled:opacity-40 cursor-pointer"
                title="Bajar volumen del TV 5 pasos (HDMI-CEC)"
              >
                -5
              </button>
              <button
                type="button"
                disabled={savingVolume}
                onClick={() => handleCecVolume('down', 1)}
                className="px-1.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 font-mono text-[11px] font-bold leading-none disabled:opacity-40 cursor-pointer"
                title="Bajar volumen del TV 1 paso (HDMI-CEC)"
              >
                -1
              </button>
              <button
                type="button"
                disabled={savingVolume}
                onClick={() => handleCecVolume('up', 1)}
                className="px-1.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 font-mono text-[11px] font-bold leading-none disabled:opacity-40 cursor-pointer"
                title="Subir volumen del TV 1 paso (HDMI-CEC)"
              >
                +1
              </button>
              <button
                type="button"
                disabled={savingVolume}
                onClick={() => handleCecVolume('up', 5)}
                className="px-1.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 font-mono text-[11px] font-bold leading-none disabled:opacity-40 cursor-pointer"
                title="Subir volumen del TV 5 pasos (HDMI-CEC)"
              >
                +5
              </button>
              <button
                type="button"
                disabled={savingVolume}
                onClick={() => handleCecVolume('mute', 1)}
                className="px-1.5 py-0.5 rounded-full bg-slate-700/60 hover:bg-rose-500/30 text-slate-200 hover:text-rose-200 text-[11px] font-medium leading-none disabled:opacity-40 cursor-pointer ml-0.5"
                title="Silenciar / reactivar TV (HDMI-CEC Mute)"
              >
                Mute
              </button>
            </div>

            {/* Control de Energía (Encender / Apagar / Reiniciar) */}
            <button
              onClick={handleTogglePower}
              className={`text-xs px-2.5 py-0.5 rounded-full border font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                screen.displayState === 'OFF'
                  ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/20'
                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
              }`}
              title={
                screen.displayState === 'OFF'
                  ? 'Hub en Reposo / Apagada. Clic para Encender TV'
                  : autoPowerEnabled
                  ? `Horario automático activo (${powerOnTime} - ${powerOffTime}). Desactívalo primero para apagar manualmente.`
                  : 'Hub Encendido. Clic para Apagar TV (Standby HDMI-CEC)'
              }
            >
              <Power className="w-3 h-3" />
              <span>{screen.displayState === 'OFF' ? 'Hub en Reposo (Encender)' : 'Display Activo (Apagar)'}</span>
            </button>

            <button
              onClick={handleReboot}
              className="text-xs px-2.5 py-0.5 rounded-full bg-slate-500/10 hover:bg-slate-500/20 text-slate-300 border border-slate-500/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Reiniciar dispositivo"
            >
              <RotateCw className="w-3 h-3" />
              <span>Reiniciar</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Game Management Section */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold flex items-center gap-2 text-green-400">
            <Gamepad2 className="w-6 h-6" /> Juego Programado
          </h2>
          
          <div className="glass-card rounded-2xl p-6 border border-green-500/20">
            {activeGameSchedule ? (
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-2xl font-bold text-green-400">{activeGameSchedule.game.name}</h3>
                    <div className="flex flex-col gap-1 mt-1">
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <Calendar className="w-4 h-4" /> 
                        Inició: {new Date(activeGameSchedule.startDate).toLocaleString()}
                      </p>
                      {activeGameSchedule.endDate && (
                        <p className="text-sm text-slate-400 flex items-center gap-2">
                          <Calendar className="w-4 h-4" /> 
                          Finaliza: {new Date(activeGameSchedule.endDate).toLocaleString()}
                        </p>
                      )}
                      {(activeGameSchedule as any).rewardEnabled && (activeGameSchedule as any).rewardTitle ? (
                        <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-medium">
                          <span>🎁 Premio activo:</span>
                          <strong>{(activeGameSchedule as any).rewardTitle}</strong>
                          <span className="text-slate-300">({(activeGameSchedule as any).rewardMinScore}+ pts • {(activeGameSchedule as any).rewardExpireMinutes ?? 15} min)</span>
                        </div>
                      ) : (
                        <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/60 border border-white/5 text-slate-400 text-xs">
                          <Gift className="w-3.5 h-3.5 text-slate-500" />
                          <span>Sin premio por puntaje configurado</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-sm text-gray-400">
                  Este Hub mostrará este juego. Si hay videos, se mostrarán en la parte inferior o cuando el usuario no esté jugando.
                </p>
                <div className="pt-4 border-t border-white/5 flex flex-wrap gap-3">
                  {canUseRewards && (
                    <button
                      onClick={() => {
                        setRewardError(null);
                        setIsRewardModalOpen(true);
                      }}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 rounded-xl transition-colors font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gift className="w-4 h-4" />
                      Configurar Premio
                    </button>
                  )}
                  <button 
                    onClick={() => setIsGameModalOpen(true)}
                    className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm"
                  >
                    Cambiar Juego
                  </button>
                  <button 
                    onClick={() => setIsScheduleModalOpen(true)}
                    className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm"
                  >
                    Programar Juego
                  </button>
                  <button 
                    onClick={handleRemoveGame}
                    className="bg-red-500/10 hover:bg-red-500/20 text-red-500 px-4 py-2 rounded-xl transition-colors font-medium text-sm"
                  >
                    Quitar Juego
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-6">
                <Gamepad2 className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-30" />
                <p className="text-muted-foreground mb-4">No hay ningún juego programado. El Hub mostrará un ciclo de videos continuo.</p>
                <div className="flex gap-3 justify-center">
                  <button 
                    onClick={() => setIsGameModalOpen(true)}
                    className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm inline-flex items-center gap-2"
                  >
                    <Gamepad2 className="w-4 h-4" /> Asignar Juego
                  </button>
                  <button 
                    onClick={() => setIsScheduleModalOpen(true)}
                    className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm inline-flex items-center gap-2"
                  >
                    <Calendar className="w-4 h-4" /> Programar Juego
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Upcoming Schedules */}
          {upcomingSchedules.length > 0 && (
            <div className="mt-6 space-y-4">
              <h3 className="text-lg font-bold flex items-center gap-2 text-slate-300">
                <Calendar className="w-5 h-5" /> Próximos Juegos
              </h3>
              <div className="space-y-3">
                {upcomingSchedules.map(schedule => (
                  <div key={schedule.id} className="glass-card rounded-xl p-4 flex items-center justify-between group border border-white/5">
                    <div>
                      <h4 className="font-bold text-slate-200">{schedule.game?.name}</h4>
                      <div className="text-xs text-muted-foreground mt-1 flex flex-col gap-1">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Inicio: {new Date(schedule.startDate).toLocaleString()}
                        </span>
                        {schedule.endDate && (
                          <span className="flex items-center gap-1 text-slate-400">
                            <Calendar className="w-3 h-3" /> Fin: {new Date(schedule.endDate).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => handleDeleteSchedule(schedule.id)}
                      className="text-destructive/50 hover:text-destructive p-2 rounded-lg hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100"
                      title="Eliminar Programación"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Horario Programado de Energía (Auto Power) */}
          <div className="mt-6 space-y-4">
            <h3 className="text-lg font-bold flex items-center gap-2 text-amber-400">
              <Clock className="w-5 h-5" /> Horario Programado de Energía
            </h3>
            
            <div className="glass-card rounded-2xl p-5 border border-amber-500/20 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                <div>
                  <p className="font-semibold text-sm text-slate-200">Control Automático Diario (HDMI-CEC)</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Enciende y apaga el Hub automáticamente todos los días según el horario fijado.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={autoPowerEnabled}
                    disabled={savingPowerSchedule}
                    onChange={(e) => {
                      const nextVal = e.target.checked;
                      setAutoPowerEnabled(nextVal);
                      handleSavePowerSchedule(undefined, nextVal);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                  <span className="ml-2.5 text-xs font-medium text-slate-300">
                    {autoPowerEnabled ? 'Activo' : 'Desactivado'}
                  </span>
                </label>
              </div>

              <form onSubmit={handleSavePowerSchedule} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-black/30 p-3 rounded-xl border border-white/5">
                    <label className="text-xs font-medium text-emerald-400 flex items-center gap-1.5 mb-1.5 uppercase tracking-wider">
                      <Sun className="w-3.5 h-3.5" /> Hora de Encendido
                    </label>
                    <input
                      type="time"
                      disabled={!autoPowerEnabled}
                      value={powerOnTime}
                      onChange={(e) => setPowerOnTime(e.target.value)}
                      className="w-full bg-black/60 border border-slate-700/80 rounded-lg px-3 py-1.5 text-sm text-foreground focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 disabled:opacity-40 transition-colors"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">Inicio de operación diaria</p>
                  </div>

                  <div className="bg-black/30 p-3 rounded-xl border border-white/5">
                    <label className="text-xs font-medium text-indigo-400 flex items-center gap-1.5 mb-1.5 uppercase tracking-wider">
                      <Moon className="w-3.5 h-3.5" /> Hora de Apagado
                    </label>
                    <input
                      type="time"
                      disabled={!autoPowerEnabled}
                      value={powerOffTime}
                      onChange={(e) => setPowerOffTime(e.target.value)}
                      className="w-full bg-black/60 border border-slate-700/80 rounded-lg px-3 py-1.5 text-sm text-foreground focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 disabled:opacity-40 transition-colors"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">Reposo / TV Standby nocturno</p>
                  </div>
                </div>

                {powerScheduleSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>¡Horario guardado correctamente!</span>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingPowerSchedule}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl transition-colors font-medium text-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-md shadow-amber-600/20"
                  >
                    {savingPowerSchedule ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Guardar Horario</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Orientación y Disposición del Hub (Hot Rotate) */}
          <div className="mt-6 space-y-4">
            <h3 className="text-lg font-bold flex items-center gap-2 text-cyan-400">
              <Tv className="w-5 h-5" /> Orientación y Disposición del Hub
            </h3>

            <div className="glass-card rounded-2xl p-5 border border-cyan-500/20 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/5">
                <div>
                  <p className="font-semibold text-sm text-slate-200">Rotación de Pantalla en Tiempo Real</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Modifica la rotación de video en la Raspberry Pi y ajusta la distribución del juego y video.
                  </p>
                </div>
                <span
                  className={`text-xs px-3 py-1 rounded-full font-semibold shrink-0 flex items-center gap-1.5 ${
                    orientation === 'LANDSCAPE' || orientation === 'LANDSCAPE_INVERTED'
                      ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30'
                      : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {orientation === 'LANDSCAPE' ? (
                    <>
                      <Tv className="w-3.5 h-3.5" />
                      <span>Horizontal (0°)</span>
                    </>
                  ) : orientation === 'LANDSCAPE_INVERTED' ? (
                    <>
                      <Tv className="w-3.5 h-3.5 rotate-180" />
                      <span>Horizontal Inv. (180°)</span>
                    </>
                  ) : orientation === 'PORTRAIT_INVERTED' ? (
                    <>
                      <Smartphone className="w-3.5 h-3.5 rotate-180" />
                      <span>Vertical Inv. (270°)</span>
                    </>
                  ) : (
                    <>
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Vertical (90°)</span>
                    </>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Vertical (90°) */}
                <button
                  type="button"
                  onClick={() => handleSaveOrientation('PORTRAIT')}
                  disabled={savingOrientation}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative ${
                    orientation === 'PORTRAIT'
                      ? 'bg-emerald-500/15 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                      : 'bg-black/30 border-white/10 hover:bg-white/5 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-100">Vertical (90°)</p>
                      <p className="text-[11px] text-emerald-400 font-medium">Tótem / Kiosco estándar</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Rotación 90°. Juego arriba y video abajo.
                  </p>
                  {orientation === 'PORTRAIT' && (
                    <span className="absolute top-3 right-3 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                  )}
                </button>

                {/* 2. Vertical Invertido (270°) */}
                <button
                  type="button"
                  onClick={() => handleSaveOrientation('PORTRAIT_INVERTED')}
                  disabled={savingOrientation}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative ${
                    orientation === 'PORTRAIT_INVERTED'
                      ? 'bg-emerald-500/15 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                      : 'bg-black/30 border-white/10 hover:bg-white/5 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
                      <Smartphone className="w-5 h-5 rotate-180" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-100">Vertical Invertido (270°)</p>
                      <p className="text-[11px] text-emerald-400 font-medium">Tótem / TV girada al otro lado</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Rotación 270°. Vertical en sentido contrario.
                  </p>
                  {orientation === 'PORTRAIT_INVERTED' && (
                    <span className="absolute top-3 right-3 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                  )}
                </button>

                {/* 3. Horizontal (0°) */}
                <button
                  type="button"
                  onClick={() => handleSaveOrientation('LANDSCAPE')}
                  disabled={savingOrientation}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative ${
                    orientation === 'LANDSCAPE'
                      ? 'bg-cyan-500/15 border-cyan-500/60 shadow-lg shadow-cyan-500/10'
                      : 'bg-black/30 border-white/10 hover:bg-white/5 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400">
                      <Tv className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-100">Horizontal (0°)</p>
                      <p className="text-[11px] text-cyan-400 font-medium">TV / Monitor normal</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Sin rotación (0°). Juego a la izquierda y video a la derecha.
                  </p>
                  {orientation === 'LANDSCAPE' && (
                    <span className="absolute top-3 right-3 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                    </span>
                  )}
                </button>

                {/* 4. Horizontal Invertido (180°) */}
                <button
                  type="button"
                  onClick={() => handleSaveOrientation('LANDSCAPE_INVERTED')}
                  disabled={savingOrientation}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative ${
                    orientation === 'LANDSCAPE_INVERTED'
                      ? 'bg-cyan-500/15 border-cyan-500/60 shadow-lg shadow-cyan-500/10'
                      : 'bg-black/30 border-white/10 hover:bg-white/5 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400">
                      <Tv className="w-5 h-5 rotate-180" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-slate-100">Horizontal Invertido (180°)</p>
                      <p className="text-[11px] text-cyan-400 font-medium">TV montada de cabeza</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Rotación 180°. Horizontal invertido para soportes de techo.
                  </p>
                  {orientation === 'LANDSCAPE_INVERTED' && (
                    <span className="absolute top-3 right-3 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                    </span>
                  )}
                </button>
              </div>

              {orientationSuccess && (
                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>¡Orientación actualizada y comando MQTT enviado al Hub!</span>
                </div>
              )}

              {savingOrientation && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                  <span>Aplicando rotación y sincronizando Hub...</span>
                </div>
              )}
            </div>
          </div>

          {/* Tarjeta de Conexión Wi-Fi por Llave USB */}
          <WifiKeyCard
            screenId={screen.id}
            screenName={screen.name}
            wifiSsid={screen.wifiSsid}
            hasWifiKey={screen.hasWifiKey}
            wifiKeyUpdatedAt={screen.wifiKeyUpdatedAt}
            wifiCurrentSsid={screen.wifiCurrentSsid}
            wifiSignal={screen.wifiSignal}
            wifiNetworks={screen.wifiNetworks || []}
            onUpdated={fetchScreenData}
          />

          {/* Tarjeta de Plan y Suscripción de este Hub */}
          <div className="pt-4 space-y-3">
            <h2 className="text-xl font-bold flex items-center gap-2 text-emerald-400">
              <Award className="w-5 h-5" /> Plan de este Hub
            </h2>
            <div className="glass-card rounded-2xl p-6 border border-emerald-500/20 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                    Plan Actual
                  </span>
                  <div className="text-xl font-bold text-white mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{screen.plan ? screen.plan.name : 'Sin Plan Asignado'}</span>
                    {screen.plan && (
                      screen.planBillingCycle === 'ANNUAL' ? (
                        <span className="text-sm font-mono font-semibold text-cyan-300 inline-flex items-center gap-1.5">
                          <span>{formatCurrency(getEffectiveAnnualPrice(screen.plan).finalAnnual)}/año</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 uppercase">
                            Anual
                          </span>
                        </span>
                      ) : screen.plan.monthlyPrice ? (
                        <span className="text-sm font-mono font-semibold text-emerald-300 inline-flex items-center gap-1.5">
                          <span>{formatCurrency(screen.plan.monthlyPrice)}/mes</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 uppercase">
                            Mensual
                          </span>
                        </span>
                      ) : null
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (currentUser?.role === 'SUPER_ADMIN') {
                      setSelectedClientId(screen.userId || 'none');
                      setSelectedPlanId(screen.planId || 'none');
                      setSelectedPlanCycle(screen.planBillingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY');
                      setSelectedHardwareType(screen.hardwareType || 'OWN');
                      setSelectedHardwarePrice(screen.hardwareMonthlyPrice || 0);
                      setIsReassignModalOpen(true);
                    } else {
                      setScheduledPlanId(screen.pendingPlanId || screen.planId || '');
                      setScheduledPlanCycle(
                        (screen.pendingPlanBillingCycle || screen.planBillingCycle) === 'ANNUAL'
                          ? 'ANNUAL'
                          : 'MONTHLY'
                      );
                      setPlanChangeMsg(null);
                      setIsPlanChangeModalOpen(true);
                    }
                  }}
                  className="bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <Award className="w-4 h-4" />
                  {currentUser?.role === 'SUPER_ADMIN' ? 'Editar Plan / Arriendo' : 'Cambiar Plan'}
                </button>
              </div>

              {screen.plan && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-300 border border-blue-500/20 inline-flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5" />
                    Hasta {screen.plan.maxVideosPerScreen ?? 15} videos
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 inline-flex items-center gap-1.5">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    {screen.plan.maxGames === null
                      ? 'Juegos ilimitados'
                      : `Hasta ${screen.plan.maxGames ?? 3} juegos`}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg border inline-flex items-center gap-1.5 ${
                      screen.plan.allowRewards !== false
                        ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                        : 'bg-white/5 text-slate-400 border-white/10'
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    {screen.plan.allowRewards !== false ? 'Premios & Leads incluidos' : 'Sin módulo de premios'}
                  </span>
                </div>
              )}

              {screen.hardwareType && screen.hardwareType !== 'OWN' && (
                <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/25 flex items-center justify-between text-xs">
                  <span className="text-violet-200 font-medium">
                    Equipo en arriendo: <strong>{getHardwareLabel(screen.hardwareType)}</strong>
                  </span>
                  <span className="font-mono font-semibold text-violet-200">
                    {screen.hardwareMonthlyPrice ? `${formatCurrency(screen.hardwareMonthlyPrice)}/mes` : 'Incluido'}
                  </span>
                </div>
              )}

              {screen.pendingPlan ? (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-amber-200">
                    <div className="font-bold">Cambio de plan programado</div>
                    <div className="text-amber-200/80 mt-0.5">
                      Pasará a <strong>{screen.pendingPlan.name}</strong> ({formatCurrency(screen.pendingPlan.monthlyPrice || 0)}/mes)
                      {screen.user?.planEndsAt
                        ? ` el ${new Date(screen.user.planEndsAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })}`
                        : ' en la próxima fecha de corte'}.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduledPlanId(screen.pendingPlanId || screen.planId || '');
                      setPlanChangeMsg(null);
                      setIsPlanChangeModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold cursor-pointer"
                  >
                    Modificar / Cancelar
                  </button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {currentUser?.role === 'SUPER_ADMIN'
                    ? 'Como Super Admin, los cambios de plan o equipo en arriendo se aplican de inmediato.'
                    : `Puedes cambiar el plan de este Hub en cualquier momento; el nuevo plan entrará en vigencia en tu próxima fecha de corte${
                        screen.user?.planEndsAt
                          ? ` (${new Date(screen.user.planEndsAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })})`
                          : ''
                      }.`}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Videos Management Section */}
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2 text-purple-400">
                <Film className="w-6 h-6" /> Videos de este Hub
              </h2>
              {(() => {
                const maxAllowed = screen.plan?.maxVideosPerScreen ?? 15;
                const isFull = videos.length >= maxAllowed;
                return (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Capacidad en rotación:{' '}
                    <span className={`font-semibold ${isFull ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {videos.length} de {maxAllowed} videos permitidos
                    </span>{' '}
                    {isFull && <span className="text-amber-400 font-bold">(Límite alcanzado)</span>}
                  </p>
                );
              })()}
            </div>
            <div className="flex gap-2">
              <button 
                onClick={openExistingVideoModal}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-white px-3 py-1.5 rounded-lg text-sm flex items-center gap-2 transition-colors font-medium cursor-pointer"
              >
                <Monitor className="w-4 h-4" /> Seleccionar Existente
              </button>
              <button 
                onClick={() => setIsVideoModalOpen(true)}
                className="bg-purple-600 hover:bg-purple-700 text-white px-3 py-1.5 rounded-lg text-sm flex items-center gap-2 transition-colors font-medium cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Subir Video
              </button>
            </div>
          </div>
          
          <div className="space-y-3">
            {videos.length === 0 ? (
              <div className="text-center py-8 glass-card rounded-2xl border-dashed">
                <Film className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-30" />
                <p className="text-sm text-muted-foreground">No hay videos asignados a este Hub.</p>
              </div>
            ) : (
              videos.map(video => (
                <div key={video.id} className="glass-card rounded-xl p-4 flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-black/40 rounded-lg flex items-center justify-center">
                      <Film className="w-6 h-6 text-purple-500/50" />
                    </div>
                    <div>
                      <h4 className="font-bold">{video.title}</h4>
                      <p className="text-xs text-muted-foreground">{new Date(video.createdAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleRemoveVideoFromScreen(video.id, video.title)}
                    className="text-amber-400 hover:text-amber-300 px-3 py-1.5 rounded-lg hover:bg-amber-500/10 transition-colors opacity-90 sm:opacity-0 sm:group-hover:opacity-100 flex items-center gap-1.5 text-xs font-medium cursor-pointer border border-amber-500/20"
                    title="Desasignar de este Hub"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Desasignar</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Game Assignment Modal */}
      {isGameModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-2xl font-bold mb-4">Cambiar Juego</h2>
            <form onSubmit={handleAssignGame} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Seleccionar Juego</label>
                {games.length === 0 ? (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300 text-xs space-y-2">
                    <p>No tienes juegos activados aún en tu selección.</p>
                    <Link
                      href="/games"
                      className="inline-block underline font-semibold text-amber-200 hover:text-white"
                    >
                      Ir a Juegos de mi Plan para elegir tus juegos →
                    </Link>
                  </div>
                ) : (
                  <select 
                    required
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-green-500/50"
                    value={selectedGameId}
                    onChange={e => setSelectedGameId(e.target.value)}
                  >
                    {games.map(g => (
                      <option key={g.id} value={g.id} className="bg-background">{g.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 text-gray-400">Inicio (opcional)</label>
                  <input 
                    type="datetime-local" 
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/50"
                    value={assignStartDate}
                    onChange={e => setAssignStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 text-gray-400">Fin (opcional)</label>
                  <input 
                    type="datetime-local" 
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/50"
                    value={assignEndDate}
                    onChange={e => setAssignEndDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Configuración de Premio por Puntaje */}
              <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-bold text-amber-400 block">🎁 Premio por Puntaje</span>
                    <span className="text-xs text-muted-foreground">Incentiva a los clientes con un premio al superar un récord.</span>
                  </div>
                  <input
                    type="checkbox"
                    id="rewardToggleGame"
                    disabled={!canUseRewards}
                    checked={canUseRewards && rewardEnabled}
                    onChange={(e) => setRewardEnabled(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                </div>

                {!canUseRewards && (
                  <p className="text-[11px] text-amber-300/80 pt-1">
                    Tu plan actual no incluye Premios por Puntaje. Contacta al administrador para habilitarlo.
                  </p>
                )}

                {canUseRewards && rewardEnabled && (
                  <div className="space-y-3 pt-2 border-t border-amber-500/20 text-xs">
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">Título / Descripción del Premio</label>
                      <input
                        type="text"
                        placeholder="Ej: 1 Café Gratis o 15% de Descuento"
                        value={rewardTitle}
                        onChange={(e) => setRewardTitle(e.target.value)}
                        required={rewardEnabled}
                        className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-300 font-medium mb-1">Puntaje Mínimo</label>
                        <input
                          type="number"
                          min={1}
                          value={rewardMinScore}
                          onChange={(e) => setRewardMinScore(parseInt(e.target.value, 10) || 0)}
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-medium mb-1">Minutos para Canjear</label>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={rewardExpireMinutes}
                          onChange={(e) => setRewardExpireMinutes(parseInt(e.target.value, 10) || 15)}
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                    {renderSuggestedScores(selectedGameSlug)}
                    <p className="text-[11px] text-slate-400 italic">
                      * El jugador deberá registrar su nombre, email y WhatsApp para reclamar y mostrar el código en caja antes del límite.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setIsGameModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={games.length === 0}
                  className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-xl transition-colors font-medium disabled:opacity-50 disabled:pointer-events-none"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Game Modal */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-2xl font-bold mb-4">Programar Juego</h2>
            <form onSubmit={handleScheduleGame} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Seleccionar Juego</label>
                {games.length === 0 ? (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300 text-xs space-y-2">
                    <p>No tienes juegos activados aún en tu selección.</p>
                    <Link
                      href="/games"
                      className="inline-block underline font-semibold text-amber-200 hover:text-white"
                    >
                      Ir a Juegos de mi Plan para elegir tus juegos →
                    </Link>
                  </div>
                ) : (
                  <select 
                    required
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    value={selectedGameId}
                    onChange={e => setSelectedGameId(e.target.value)}
                  >
                    {games.map(g => (
                      <option key={g.id} value={g.id} className="bg-background">{g.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Inicio</label>
                  <input 
                    required
                    type="datetime-local" 
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    value={scheduleStartDate}
                    onChange={e => setScheduleStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 text-gray-400">Fin (opcional)</label>
                  <input 
                    type="datetime-local" 
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    value={scheduleEndDate}
                    onChange={e => setScheduleEndDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Configuración de Premio por Puntaje */}
              <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-bold text-amber-400 block">🎁 Premio por Puntaje</span>
                    <span className="text-xs text-muted-foreground">Incentiva a los clientes con un premio al superar un récord.</span>
                  </div>
                  <input
                    type="checkbox"
                    id="rewardToggleSchedule"
                    disabled={!canUseRewards}
                    checked={canUseRewards && rewardEnabled}
                    onChange={(e) => setRewardEnabled(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                </div>

                {!canUseRewards && (
                  <p className="text-[11px] text-amber-300/80 pt-1">
                    Tu plan actual no incluye Premios por Puntaje. Contacta al administrador para habilitarlo.
                  </p>
                )}

                {canUseRewards && rewardEnabled && (
                  <div className="space-y-3 pt-2 border-t border-amber-500/20 text-xs">
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">Título / Descripción del Premio</label>
                      <input
                        type="text"
                        placeholder="Ej: 1 Café Gratis o 15% de Descuento"
                        value={rewardTitle}
                        onChange={(e) => setRewardTitle(e.target.value)}
                        required={rewardEnabled}
                        className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-300 font-medium mb-1">Puntaje Mínimo</label>
                        <input
                          type="number"
                          min={1}
                          value={rewardMinScore}
                          onChange={(e) => setRewardMinScore(parseInt(e.target.value, 10) || 0)}
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-medium mb-1">Minutos para Canjear</label>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={rewardExpireMinutes}
                          onChange={(e) => setRewardExpireMinutes(parseInt(e.target.value, 10) || 15)}
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                    {renderSuggestedScores(selectedGameSlug)}
                    <p className="text-[11px] text-slate-400 italic">
                      * El jugador deberá registrar su nombre, email y WhatsApp para reclamar y mostrar el código en caja antes del límite.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={games.length === 0}
                  className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl transition-colors font-medium disabled:opacity-50 disabled:pointer-events-none"
                >
                  Programar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Video Upload Modal */}
      {isVideoModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-2xl font-bold mb-4">Subir Video a este Hub</h2>
            <form onSubmit={handleUploadVideo} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Título</label>
                <input 
                  required
                  type="text" 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Archivo MP4</label>
                <input 
                  required
                  type="file"
                  accept="video/mp4"
                  onChange={e => setFile(e.target.files?.[0] || null)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-purple-500/20 file:text-purple-300 hover:file:bg-purple-500/30"
                />
              </div>
              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setIsVideoModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors disabled:opacity-50"
                  disabled={uploadStatus === 'uploading'}
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={uploadStatus === 'uploading' || !file || uploadStatus === 'success'}
                  className={`px-4 py-2 rounded-xl transition-colors font-medium flex items-center gap-2 disabled:opacity-50 ${
                    uploadStatus === 'success' ? 'bg-green-600 text-white' : 
                    uploadStatus === 'error' ? 'bg-red-600 text-white hover:bg-red-700' :
                    'bg-purple-600 hover:bg-purple-700 text-white'
                  }`}
                >
                  {uploadStatus === 'uploading' && <Loader2 className="w-5 h-5 animate-spin" />}
                  {uploadStatus === 'idle' && 'Subir Video'}
                  {uploadStatus === 'uploading' && 'Subiendo...'}
                  {uploadStatus === 'success' && 'Completado'}
                  {uploadStatus === 'error' && 'Reintentar'}
                </button>
              </div>
              
              {uploadStatus !== 'idle' && (
                <div className={`mt-4 p-4 rounded-xl text-sm flex items-start gap-3 animate-in fade-in ${
                  uploadStatus === 'uploading' ? 'bg-blue-500/10 text-blue-300' :
                  uploadStatus === 'success' ? 'bg-green-500/10 text-green-300' :
                  'bg-red-500/10 text-red-300'
                }`}>
                  <p>{uploadMessage}</p>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
      {/* Existing Video Assignment Modal */}
      {isExistingVideoModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10 flex flex-col max-h-[80vh]">
            <h2 className="text-2xl font-bold mb-4">Seleccionar Video Existente</h2>
            
            <div className="overflow-y-auto flex-1 space-y-2 mb-4 pr-2">
              {allVideos.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground text-sm">
                  <p>No hay videos disponibles para este Hub o todos ya están asignados.</p>
                </div>
              ) : (
                allVideos.map(video => (
                  <label key={video.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 border border-white/5 cursor-pointer transition-colors">
                    <input 
                      type="checkbox" 
                      className="w-4 h-4 rounded border-white/20 bg-black/40 text-purple-600 focus:ring-purple-500/50"
                      checked={selectedVideoIds.includes(video.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedVideoIds([...selectedVideoIds, video.id]);
                        } else {
                          setSelectedVideoIds(selectedVideoIds.filter(id => id !== video.id));
                        }
                      }}
                    />
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-black/40 rounded-lg flex items-center justify-center">
                        <Film className="w-5 h-5 text-purple-500/50" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm">{video.title}</h4>
                          {!video.userId && (
                            <span className="text-[10px] bg-blue-500/10 text-blue-300 border border-blue-500/20 px-1.5 py-0.5 rounded font-medium">
                              Global / Sin cliente
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{new Date(video.createdAt).toLocaleDateString()}</p>
                      </div>
                    </div>
                  </label>
                ))
              )}
            </div>

            <div className="flex gap-3 justify-end pt-4 border-t border-white/10">
              <button 
                type="button" 
                onClick={() => setIsExistingVideoModalOpen(false)}
                className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors disabled:opacity-50"
                disabled={assigningVideos}
              >
                Cancelar
              </button>
              <button 
                onClick={handleAssignExistingVideos}
                disabled={assigningVideos || selectedVideoIds.length === 0}
                className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl transition-colors font-medium flex items-center gap-2 disabled:opacity-50"
              >
                {assigningVideos && <Loader2 className="w-4 h-4 animate-spin" />}
                Asignar {selectedVideoIds.length > 0 && `(${selectedVideoIds.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Renombrar Hub (Cliente y Super Admin) */}
      {isRenameModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-xl font-bold mb-1 flex items-center gap-2">
              <Pencil className="w-5 h-5 text-emerald-400" />
              Renombrar Hub
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              El prefijo <strong>{getHardwareShortPrefix(screen.hardwareType)}</strong> se mantiene automáticamente antes del nombre.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!renameName.trim()) return;
                setRenaming(true);
                try {
                  const res = await fetch(`/api/screens/${screen.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: renameName.trim(),
                      location: renameLocation.trim(),
                    }),
                  });
                  if (res.ok) {
                    setIsRenameModalOpen(false);
                    fetchScreenData();
                  }
                } finally {
                  setRenaming(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium mb-1">Nombre del Hub</label>
                <input
                  required
                  type="text"
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  placeholder="Ej: Entrada Principal"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Ubicación</label>
                <input
                  type="text"
                  value={renameLocation}
                  onChange={(e) => setRenameLocation(e.target.value)}
                  placeholder="Ej: Piso 1 - Caja"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRenameModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 text-sm"
                  disabled={renaming}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={renaming || !renameName.trim()}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2 rounded-xl text-sm disabled:opacity-50 cursor-pointer"
                >
                  {renaming ? 'Guardando...' : 'Guardar Nombre'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Programar Cambio de Plan para la próxima fecha de corte (Cliente) */}
      {isPlanChangeModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-emerald-500/25">
            <h2 className="text-xl font-bold mb-1">Cambiar Plan de este Hub</h2>
            <p className="text-xs text-muted-foreground mb-4">
              El cambio se aplicará automáticamente en tu próxima fecha de corte
              {screen.user?.planEndsAt
                ? ` (${new Date(screen.user.planEndsAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })})`
                : ''}.
              Hasta entonces seguirás usando <strong>{screen.plan?.name || 'tu plan actual'}</strong>.
            </p>

            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                onClick={() => setScheduledPlanCycle('MONTHLY')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  scheduledPlanCycle !== 'ANNUAL'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-black/30 border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                Pago Mensual
              </button>
              <button
                type="button"
                onClick={() => setScheduledPlanCycle('ANNUAL')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  scheduledPlanCycle === 'ANNUAL'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-black/30 border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                Pago Anual (con descuento)
              </button>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {availablePlans.map((p) => {
                const isCurrent =
                  p.id === screen.planId &&
                  scheduledPlanCycle === (screen.planBillingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY');
                const isSelected = p.id === scheduledPlanId;
                const annual = getEffectiveAnnualPrice(p);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setScheduledPlanId(p.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-black/30 border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm flex items-center gap-2">
                        {p.name}
                        {isCurrent && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                            Actual
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-sm font-bold text-emerald-300 flex items-center gap-1.5">
                        {scheduledPlanCycle === 'ANNUAL' ? (
                          <>
                            {annual.discountPercent > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                -{annual.discountPercent}%
                              </span>
                            )}
                            <span className="text-cyan-300">{formatCurrency(annual.finalAnnual)}/año</span>
                          </>
                        ) : (
                          <span>{formatCurrency(p.monthlyPrice || 0)}/mes</span>
                        )}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {p.maxGames === null ? 'Juegos ilimitados' : `Hasta ${p.maxGames ?? 3} juegos`} · {p.maxVideosPerScreen ?? 15} videos · {p.allowRewards !== false ? 'Con Premios & Leads' : 'Sin Premios'}
                    </div>
                  </button>
                );
              })}
            </div>

            {planChangeMsg && (
              <div className="mt-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
                {planChangeMsg}
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-2 mt-5 pt-3 border-t border-white/10">
              {screen.pendingPlanId ? (
                <button
                  type="button"
                  disabled={savingPlanChange}
                  onClick={async () => {
                    setSavingPlanChange(true);
                    try {
                      await fetch(`/api/screens/${screen.id}/plan-change`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ pendingPlanId: null }),
                      });
                      setIsPlanChangeModalOpen(false);
                      fetchScreenData();
                    } finally {
                      setSavingPlanChange(false);
                    }
                  }}
                  className="text-xs text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  Cancelar cambio programado
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlanChangeModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 text-sm"
                  disabled={savingPlanChange}
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  disabled={savingPlanChange || !scheduledPlanId}
                  onClick={async () => {
                    setSavingPlanChange(true);
                    setPlanChangeMsg(null);
                    try {
                      const res = await fetch(`/api/screens/${screen.id}/plan-change`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          pendingPlanId: scheduledPlanId,
                          pendingPlanBillingCycle: scheduledPlanCycle,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        setPlanChangeMsg(data.error || 'Error programando cambio de plan');
                        return;
                      }
                      setIsPlanChangeModalOpen(false);
                      fetchScreenData();
                    } finally {
                      setSavingPlanChange(false);
                    }
                  }}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2 rounded-xl text-sm disabled:opacity-50 cursor-pointer"
                >
                  {savingPlanChange
                    ? 'Guardando...'
                    : scheduledPlanId === screen.planId
                    ? 'Mantener Plan Actual'
                    : 'Programar para Próximo Corte'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reasignar Cliente / Plan / Arriendo (Super Admin) */}
      {isReassignModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-xl font-bold mb-2">Asignar Hub a Cliente</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Hub: <span className="text-white font-semibold">{screen.name}</span>
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setReassignSubmitting(true);
                try {
                  const res = await fetch(`/api/screens/${screen.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      userId: selectedClientId === 'none' ? null : selectedClientId,
                      planId: selectedPlanId === 'none' ? null : selectedPlanId,
                      planBillingCycle: selectedPlanCycle,
                      hardwareType: selectedHardwareType,
                      hardwareMonthlyPrice: selectedHardwareType === 'OWN' ? 0 : selectedHardwarePrice,
                    }),
                  });
                  if (!res.ok) {
                    throw new Error('Error al actualizar asignación');
                  }
                  setIsReassignModalOpen(false);
                  fetchScreenData();
                } catch (err) {
                  console.error('Error reasignando pantalla:', err);
                } finally {
                  setReassignSubmitting(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium mb-1.5">Cliente Asignado</label>
                <select
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                >
                  <option value="none" className="bg-[#181a20]">Sin asignar (Desvincular)</option>
                  {clientUsers.map((u) => (
                    <option key={u.id} value={u.id} className="bg-[#181a20]">
                      {u.name} ({u.username})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground mt-1">
                  El cliente asignado podrá visualizar este Hub, subir videos y programar juegos.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">Plan de este Hub</label>
                <select
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 text-sm"
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                >
                  <option value="none" className="bg-[#181a20]">Sin plan asignado</option>
                  {availablePlans.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#181a20]">
                      {p.name} • {p.maxGames === null ? 'Juegos ilimitados' : `${p.maxGames ?? 3} juegos`} • {p.maxVideosPerScreen ?? 15} videos
                    </option>
                  ))}
                </select>
                {selectedPlanId && selectedPlanId !== 'none' && (() => {
                  const selPlan = availablePlans.find((p) => p.id === selectedPlanId);
                  if (!selPlan) return null;
                  const annual = getEffectiveAnnualPrice(selPlan);
                  return (
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPlanCycle('MONTHLY')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedPlanCycle !== 'ANNUAL'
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
                        onClick={() => setSelectedPlanCycle('ANNUAL')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedPlanCycle === 'ANNUAL'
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
                <p className="text-xs text-muted-foreground mt-1">
                  Define el cupo de videos, juegos y permisos de premios exclusivos para este Hub.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-violet-500/[0.06] border border-violet-500/20 space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-1.5 text-violet-200">
                    Equipo en Arriendo (Solo Admin)
                  </label>
                  <select
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-500/50 text-sm"
                    value={selectedHardwareType}
                    onChange={(e) => {
                      setSelectedHardwareType(e.target.value);
                      if (e.target.value === 'OWN') setSelectedHardwarePrice(0);
                    }}
                  >
                    <option value="OWN" className="bg-[#181a20]">Equipo Propio del Cliente ($0)</option>
                    <option value="HUB" className="bg-[#181a20]">Hub MyPlayAd (En Arriendo)</option>
                    <option value="KIOSK_MEDIUM" className="bg-[#181a20]">Kiosco Mediano (En Arriendo)</option>
                    <option value="KIOSK_LARGE" className="bg-[#181a20]">Kiosco Grande (En Arriendo)</option>
                  </select>
                </div>
                {selectedHardwareType !== 'OWN' && (
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-violet-300 mb-1">
                      Canon Mensual de Arriendo (COP)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={selectedHardwarePrice === 0 ? '' : selectedHardwarePrice}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        setSelectedHardwarePrice(isNaN(val) ? 0 : val);
                      }}
                      placeholder="Ej: 80000"
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button
                  type="button"
                  onClick={() => setIsReassignModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors text-sm"
                  disabled={reassignSubmitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={reassignSubmitting}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl transition-colors font-medium text-sm"
                >
                  {reassignSubmitting ? 'Guardando...' : 'Actualizar Asignación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Vincular Consola Hardware */}
      {isConsoleModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <Cpu className="w-5 h-5 text-purple-400" />
              <h2 className="text-xl font-bold">Vincular Consola Hardware</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              Hub: <span className="text-white font-semibold">{screen.name}</span>
            </p>

            {/* Box con SCREEN_ID para copiar rápidamente a config.txt */}
            <div className="mb-4 p-3 bg-black/40 border border-white/10 rounded-xl">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-400">SCREEN_ID (para config.txt en la Pi):</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(screen.id);
                    setCopiedId(true);
                    setTimeout(() => setCopiedId(false), 2000);
                  }}
                  className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300 transition-colors cursor-pointer"
                >
                  {copiedId ? (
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
                {screen.id}
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setConsoleSubmitting(true);
                try {
                  const res = await fetch(`/api/screens/${screen.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ consoleId: consoleInput }),
                  });
                  if (!res.ok) {
                    throw new Error('Error al actualizar consola');
                  }
                  setIsConsoleModalOpen(false);
                  fetchScreenData();
                } catch (err) {
                  console.error('Error guardando consola:', err);
                } finally {
                  setConsoleSubmitting(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium mb-1.5">Identificador de la Consola (RPi)</label>
                <input
                  type="text"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-purple-500/50 text-sm font-mono"
                  placeholder="Ej: consola1, consola2, rpi5-01"
                  value={consoleInput}
                  onChange={(e) => setConsoleInput(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Usuario o nombre del Raspberry Pi 5 que corre este Hub. Deja vacío para desvincular.
                </p>
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button
                  type="button"
                  onClick={() => setIsConsoleModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors text-sm"
                  disabled={consoleSubmitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={consoleSubmitting}
                  className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm shadow-lg shadow-purple-500/20"
                >
                  {consoleSubmitting ? 'Guardando...' : 'Guardar Consola'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Directo de Configuración de Premio por Puntaje */}
      {isRewardModalOpen && activeGameSchedule && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-amber-500/20">
            <h2 className="text-xl font-bold mb-1 flex items-center gap-2 text-amber-400">
              <Gift className="w-5 h-5" /> Configurar Premio por Puntaje
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              Juego activo: <strong className="text-white">{activeGameSchedule.game?.name}</strong>
            </p>

            {rewardError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {rewardError}
              </div>
            )}

            <form onSubmit={handleSaveReward} className="space-y-4">
              <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-bold text-amber-400 block">Habilitar Premio</span>
                    <span className="text-xs text-muted-foreground">
                      Al superar los puntos, el jugador registra sus datos y recibe un código único.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    id="rewardToggleDirect"
                    checked={rewardEnabled}
                    onChange={(e) => setRewardEnabled(e.target.checked)}
                    className="w-5 h-5 rounded text-amber-500 focus:ring-amber-400 cursor-pointer"
                  />
                </div>

                {rewardEnabled && (
                  <div className="space-y-3 pt-3 border-t border-amber-500/20 text-xs">
                    <div>
                      <label className="block text-slate-300 font-medium mb-1">Título / Descripción del Premio</label>
                      <input
                        type="text"
                        placeholder="Ej: 1 Café Gratis o 15% de Descuento"
                        value={rewardTitle}
                        onChange={(e) => setRewardTitle(e.target.value)}
                        required={rewardEnabled}
                        className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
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
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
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
                          className="w-full bg-black/50 border border-amber-500/30 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                    {renderSuggestedScores(activeGameSchedule.game?.slug)}
                    <p className="text-[11px] text-slate-400 italic">
                      * El código generado (ej. WIN-7K42) expira automáticamente tras el tiempo configurado y solo puede canjearse una vez en el módulo Premios &amp; Leads.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setIsRewardModalOpen(false)}
                  disabled={savingReward}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingReward}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-xl transition-colors text-sm disabled:opacity-50 cursor-pointer"
                >
                  {savingReward ? 'Guardando...' : 'Guardar Premio'}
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
        screens={screen ? [screen] : []}
        initialScreenId={screen?.id}
        isSuperAdmin={currentUser?.role === 'SUPER_ADMIN'}
        currentUserId={currentUser?.id}
        onSuccess={fetchScreenData}
      />
    </div>
  );
}
