'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  QrCode,
  Camera,
  CameraOff,
  Printer,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Cpu,
  Monitor,
  User,
  ExternalLink,
  CheckSquare,
  Square,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { buildHubQrPayload } from '@/lib/serialQr';
import { getHardwareShortPrefix, getHardwareLabel } from '@/lib/billing';

function formatHubDisplayName(name: string, hardwareType?: string | null): string {
  const prefix = getHardwareShortPrefix(hardwareType);
  return name.toLowerCase().startsWith(prefix.toLowerCase()) ? name : `${prefix} · ${name}`;
}

type ScreenRow = {
  id: string;
  name: string;
  location?: string | null;
  consoleId?: string | null;
  hardwareSerial?: string | null;
  hardwareType?: string | null;
  lastSeen?: string | null;
  planBillingCycle?: string | null;
  plan?: { id: string; name: string } | null;
  user?: {
    id: string;
    name: string;
    username: string;
    isActive?: boolean;
    planEndsAt?: string | null;
  } | null;
};

type LookupResult = {
  found: boolean;
  matchedBy: 'hardwareSerial' | 'screenId' | 'consoleId';
  accountStatus: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'PENDING' | 'UNASSIGNED';
  screen: {
    id: string;
    name: string;
    location?: string | null;
    consoleId?: string | null;
    hardwareSerial?: string | null;
    hardwareType: string;
    hardwareMonthlyPrice: number;
    orientation: string;
    displayState: string;
    lastSeen?: string | null;
    isOnline: boolean;
    planBillingCycle: string;
    plan?: { id: string; name: string } | null;
  };
  client: {
    id: string;
    name: string;
    username: string;
    isActive: boolean;
    planStartsAt?: string | null;
    planEndsAt?: string | null;
    accountStatus: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'PENDING' | 'UNASSIGNED';
  } | null;
};

type PrintFormat = 'a4' | 'thermal-60x40' | 'thermal-50x30';

function StatusBadge({ status }: { status: LookupResult['accountStatus'] }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
        <CheckCircle2 className="w-4 h-4" />
        CLIENTE ACTIVO
      </span>
    );
  }
  if (status === 'INACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-500/15 text-red-400 border border-red-500/30">
        <XCircle className="w-4 h-4" />
        CLIENTE DESHABILITADO
      </span>
    );
  }
  if (status === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
        <AlertTriangle className="w-4 h-4" />
        PLAN VENCIDO
      </span>
    );
  }
  if (status === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
        <AlertTriangle className="w-4 h-4" />
        PLAN PENDIENTE DE INICIO
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-zinc-700/40 text-zinc-300 border border-zinc-600/40">
      <AlertTriangle className="w-4 h-4" />
      SIN CLIENTE ASIGNADO (EN BODEGA)
    </span>
  );
}

function SerialsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [screens, setScreens] = useState<ScreenRow[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [printIds, setPrintIds] = useState<string[] | null>(null);
  const [printFormat, setPrintFormat] = useState<PrintFormat>('thermal-60x40');
  const [filterText, setFilterText] = useState('');
  const [onlyBound, setOnlyBound] = useState(false);

  // Escáner y búsqueda
  const [manualQuery, setManualQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const runLookup = useCallback(async (params: { hw?: string | null; id?: string | null; q?: string | null }) => {
    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const qs = new URLSearchParams();
      if (params.hw) qs.set('hw', params.hw);
      if (params.id) qs.set('id', params.id);
      if (params.q) qs.set('q', params.q);
      const res = await fetch(`/api/serials/lookup?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'No se encontró ningún Hub con ese código.');
      } else {
        setLookupResult(data);
      }
    } catch {
      setLookupError('Error de conexión al consultar el serial.');
    } finally {
      setLookupLoading(false);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setScannerOpen(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Tu navegador no permite acceso a la cámara (requiere HTTPS).');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      // Intentar BarcodeDetector nativo si existe, con fallback universal jsQR
      const hasNativeDetector =
        typeof window !== 'undefined' && 'BarcodeDetector' in window;
      const detector = hasNativeDetector
        ? new (window as unknown as { BarcodeDetector: new (opts: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector({
            formats: ['qr_code'],
          })
        : null;

      let lastTick = 0;
      const scanFrame = async (now: number) => {
        if (!streamRef.current) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;

        if (vid && vid.readyState >= 2 && now - lastTick > 140) {
          lastTick = now;
          try {
            let decoded: string | null = null;
            if (detector) {
              const codes = await detector.detect(vid);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                decoded = codes[0].rawValue;
              }
            }
            if (!decoded && canvas && vid.videoWidth > 0 && vid.videoHeight > 0) {
              canvas.width = vid.videoWidth;
              canvas.height = vid.videoHeight;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (code?.data) decoded = code.data;
              }
            }

            if (decoded) {
              if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                try {
                  navigator.vibrate(80);
                } catch {}
              }
              stopCamera();
              setManualQuery(decoded);
              runLookup({ q: decoded });
              return;
            }
          } catch {
            // ignorar frame fallido y seguir escaneando
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar la cámara.';
      setCameraError(msg);
      stopCamera();
    }
  }, [runLookup, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Verificar sesión SUPER_ADMIN y cargar Hubs
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meRes = await fetch('/api/auth/me');
        if (!meRes.ok) {
          router.replace('/login');
          return;
        }
        const meData = await meRes.json();
        if (meData.user?.role !== 'SUPER_ADMIN') {
          router.replace('/');
          return;
        }
        if (!active) return;
        setAuthorized(true);

        const screensRes = await fetch('/api/screens');
        if (screensRes.ok) {
          const list: ScreenRow[] = await screensRes.json();
          if (!active) return;
          setScreens(list);

          const origin = typeof window !== 'undefined' ? window.location.origin : 'https://portal.myplayad.com';
          const entries = await Promise.all(
            list.map(async (s) => {
              const payload = buildHubQrPayload(origin, s.id, s.hardwareSerial);
              const dataUrl = await QRCode.toDataURL(payload, {
                errorCorrectionLevel: 'M',
                margin: 1,
                width: 240,
                color: { dark: '#000000', light: '#ffffff' },
              });
              return [s.id, dataUrl] as const;
            })
          );
          if (active) {
            setQrMap(Object.fromEntries(entries));
          }
        }
      } catch (e) {
        console.error('Error cargando seriales:', e);
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  // Auto-lookup si viene de cámara nativa (?hw=...&id=...)
  useEffect(() => {
    if (!authorized) return;
    const hw = searchParams?.get('hw') || null;
    const id = searchParams?.get('id') || null;
    if (hw || id) {
      runLookup({ hw, id });
    }
  }, [authorized, searchParams, runLookup]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredScreens = screens.filter((s) => {
    if (onlyBound && !s.hardwareSerial) return false;
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      (s.hardwareSerial || '').toLowerCase().includes(q) ||
      (s.consoleId || '').toLowerCase().includes(q) ||
      (s.user?.name || '').toLowerCase().includes(q) ||
      (s.user?.username || '').toLowerCase().includes(q)
    );
  });

  const triggerPrint = (ids: string[]) => {
    if (ids.length === 0) return;
    setPrintIds(ids);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  if (authorized === null) {
    return (
      <div className="p-8 text-muted-foreground flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Cargando módulo de Etiquetas y Seriales...
      </div>
    );
  }

  const screensToPrint = (printIds ? screens.filter((s) => printIds.includes(s.id)) : filteredScreens);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Estilos dedicados de impresión (Etiqueta térmica o Hoja Carta/A4) */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #serial-print-area,
          #serial-print-area * {
            visibility: visible !important;
          }
          #serial-print-area {
            position: fixed !important;
            inset: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
            z-index: 99999 !important;
          }
          .thermal-label {
            page-break-after: always;
            break-after: page;
          }
          .thermal-label:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* Cabecera (no imprimir) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <QrCode className="w-7 h-7 text-primary" />
            Etiquetas QR y Seriales de Hardware
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Escanea la etiqueta de un Hub/Kiosco con la cámara del celular para verificar cliente y estado, o imprime etiquetas QR con Serial de CPU + ID.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (scannerOpen ? stopCamera() : startCamera())}
          className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all cursor-pointer shadow-lg ${
            scannerOpen
              ? 'bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30'
              : 'bg-primary text-primary-foreground hover:opacity-90'
          }`}
        >
          {scannerOpen ? <CameraOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
          {scannerOpen ? 'Cerrar Cámara' : 'Escanear QR con Cámara'}
        </button>
      </div>

      {/* Panel Escáner + Búsqueda Manual */}
      <div className="print:hidden glass rounded-2xl border border-border/50 p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualQuery.trim()) runLookup({ q: manualQuery.trim() });
            }}
            className="flex-1 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Buscar por Serial CPU (ej. 6f0863f6fabdda79), UUID de Hub o URL QR..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background/60 border border-border/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
            <button
              type="submit"
              disabled={lookupLoading || !manualQuery.trim()}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-border/60 text-sm font-medium transition-colors disabled:opacity-40 cursor-pointer"
            >
              {lookupLoading ? 'Buscando...' : 'Consultar'}
            </button>
          </form>
        </div>

        {/* Visor de Cámara en vivo */}
        {scannerOpen && (
          <div className="relative rounded-2xl overflow-hidden bg-black border border-primary/40 max-w-md mx-auto">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full aspect-square object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-56 h-56 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
            <div className="absolute bottom-3 inset-x-3 text-center">
              <span className="inline-block px-3 py-1 rounded-full bg-black/75 text-xs text-emerald-300 border border-emerald-500/40">
                Apunta al código QR de la etiqueta del Hub...
              </span>
            </div>
          </div>
        )}

        {cameraError && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}

        {lookupError && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}

        {/* Ficha resultado del Hub escaneado */}
        {lookupResult && (
          <div className="p-5 rounded-2xl bg-background/70 border border-primary/30 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/50 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Monitor className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-bold">
                    {formatHubDisplayName(lookupResult.screen.name, lookupResult.screen.hardwareType)}
                  </h2>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-muted-foreground">
                    Match por {lookupResult.matchedBy === 'hardwareSerial' ? 'Serial CPU' : lookupResult.matchedBy === 'screenId' ? 'ID de Hub' : 'Consola'}
                  </span>
                </div>
                {lookupResult.screen.location && (
                  <p className="text-xs text-muted-foreground mt-0.5">{lookupResult.screen.location}</p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={lookupResult.accountStatus} />
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                    lookupResult.screen.isOnline
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  }`}
                >
                  {lookupResult.screen.isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                  {lookupResult.screen.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-white/5 border border-border/40">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <User className="w-3.5 h-3.5" /> Cliente Asignado
                </div>
                <div className="font-semibold mt-1">
                  {lookupResult.client ? lookupResult.client.name : 'Sin asignar (Bodega)'}
                </div>
                {lookupResult.client && (
                  <div className="text-xs text-muted-foreground">
                    @{lookupResult.client.username}
                    {lookupResult.client.planEndsAt && (
                      <> · Vence {new Date(lookupResult.client.planEndsAt).toLocaleDateString('es-CO')}</>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-border/40">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5" /> Serial CPU (Hardware)
                </div>
                <div className="font-mono font-semibold mt-1 text-emerald-300">
                  {lookupResult.screen.hardwareSerial || 'Pendiente 1er arranque'}
                </div>
                <div className="text-xs text-muted-foreground">
                  Equipo: {getHardwareLabel(lookupResult.screen.hardwareType)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-border/40">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Plan del Hub</div>
                <div className="font-semibold mt-1">
                  {lookupResult.screen.plan?.name || 'Sin plan asignado'}
                </div>
                <div className="text-xs text-muted-foreground">
                  Ciclo: {lookupResult.screen.planBillingCycle === 'ANNUAL' ? 'Anual' : 'Mensual'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-border/40">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">ID del Hub</div>
                <div className="font-mono text-xs mt-1 break-all text-zinc-300">
                  {lookupResult.screen.id}
                </div>
                <div className="mt-2">
                  <Link
                    href={`/screens/${lookupResult.screen.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Gestionar Hub <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controles de Impresión en Lote */}
      <div className="print:hidden glass rounded-2xl border border-border/50 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrar lista por Hub, cliente o serial..."
            className="px-3.5 py-2 rounded-xl bg-background/60 border border-border/60 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={onlyBound}
              onChange={(e) => setOnlyBound(e.target.checked)}
              className="rounded border-border"
            />
            Solo con Serial CPU vinculado
          </label>
          <button
            type="button"
            onClick={() => {
              if (selectedIds.size === filteredScreens.length && filteredScreens.length > 0) {
                setSelectedIds(new Set());
              } else {
                setSelectedIds(new Set(filteredScreens.map((s) => s.id)));
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-border/50 text-xs font-medium cursor-pointer"
          >
            {selectedIds.size === filteredScreens.length && filteredScreens.length > 0 ? (
              <CheckSquare className="w-4 h-4 text-primary" />
            ) : (
              <Square className="w-4 h-4" />
            )}
            {selectedIds.size > 0 ? `${selectedIds.size} seleccionadas` : 'Seleccionar todas'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={printFormat}
            onChange={(e) => setPrintFormat(e.target.value as PrintFormat)}
            className="px-3 py-2 rounded-xl bg-background/80 border border-border/60 text-xs font-medium focus:outline-none"
            aria-label="Formato de etiqueta"
          >
            <option value="thermal-60x40">Etiqueta Térmica 60×40 mm</option>
            <option value="thermal-50x30">Etiqueta Térmica 50×30 mm</option>
            <option value="a4">Hoja Carta / A4 (Grilla 3 col)</option>
          </select>

          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={() => triggerPrint(Array.from(selectedIds))}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir seleccionadas ({selectedIds.size})
          </button>
        </div>
      </div>

      {/* Grilla de Etiquetas en Pantalla */}
      <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredScreens.map((s) => {
          const isSelected = selectedIds.has(s.id);
          const qr = qrMap[s.id];
          const clientInactive = s.user && s.user.isActive === false;
          return (
            <div
              key={s.id}
              className={`glass rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                isSelected ? 'border-primary ring-1 ring-primary/40' : 'border-border/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleSelect(s.id)}
                  className="flex items-start gap-2 text-left cursor-pointer"
                >
                  {isSelected ? (
                    <CheckSquare className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  )}
                  <div>
                    <div className="font-semibold text-sm leading-tight">
                      {formatHubDisplayName(s.name, s.hardwareType)}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {s.user ? (
                        <span className={clientInactive ? 'text-red-400' : ''}>
                          {s.user.name} {clientInactive ? '(Inactivo)' : ''}
                        </span>
                      ) : (
                        'Sin cliente (Bodega)'
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => triggerPrint([s.id])}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-muted-foreground hover:text-white transition-colors cursor-pointer"
                  title="Imprimir esta etiqueta"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-3.5 bg-white text-black rounded-xl p-3">
                {qr ? (
                  <img
                    src={qr}
                    alt={`QR ${s.name}`}
                    className="w-24 h-24 shrink-0 border border-zinc-200 rounded"
                  />
                ) : (
                  <div className="w-24 h-24 shrink-0 bg-zinc-200 animate-pulse rounded" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[10px] font-extrabold tracking-widest uppercase text-zinc-500">
                    MYPLAYAD · {getHardwareShortPrefix(s.hardwareType)}
                  </div>
                  <div className="text-xs font-bold leading-tight truncate">{s.name}</div>
                  <div className="pt-1 border-t border-zinc-200">
                    <div className="text-[9px] uppercase text-zinc-500 font-semibold">Serial CPU</div>
                    <div className="font-mono text-xs font-bold truncate">
                      {s.hardwareSerial || 'SIN VINCULAR'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-zinc-500 font-semibold">Hub ID</div>
                    <div className="font-mono text-[10px] text-zinc-700 truncate">
                      {s.id.slice(0, 18)}…
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Área dedicada solo para impresión (@media print) */}
      <div id="serial-print-area" className="hidden print:block">
        <div
          className={
            printFormat === 'a4'
              ? 'grid grid-cols-3 gap-3 p-4'
              : 'flex flex-col'
          }
        >
          {screensToPrint.map((s) => {
            const qr = qrMap[s.id];
            const isSmallThermal = printFormat === 'thermal-50x30';
            const isThermal = printFormat !== 'a4';
            return (
              <div
                key={`print-${s.id}`}
                className={isThermal ? 'thermal-label' : ''}
                style={
                  printFormat === 'thermal-60x40'
                    ? { width: '60mm', height: '40mm', padding: '2.5mm', boxSizing: 'border-box', border: '0.2mm solid #ccc', display: 'flex', alignItems: 'center', gap: '2.5mm' }
                    : printFormat === 'thermal-50x30'
                    ? { width: '50mm', height: '30mm', padding: '2mm', boxSizing: 'border-box', border: '0.2mm solid #ccc', display: 'flex', alignItems: 'center', gap: '2mm' }
                    : { padding: '3mm', border: '0.3mm dashed #999', display: 'flex', alignItems: 'center', gap: '3mm', breakInside: 'avoid' }
                }
              >
                {qr && (
                  <img
                    src={qr}
                    alt={s.id}
                    style={{
                      width: isSmallThermal ? '24mm' : '30mm',
                      height: isSmallThermal ? '24mm' : '30mm',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ minWidth: 0, flex: 1, fontFamily: 'monospace, sans-serif', color: '#000' }}>
                  <div style={{ fontSize: isSmallThermal ? '7pt' : '8pt', fontWeight: 800, letterSpacing: '0.5px' }}>
                    MYPLAYAD
                  </div>
                  <div style={{ fontSize: isSmallThermal ? '6.5pt' : '7.5pt', fontWeight: 700, marginTop: '1mm', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {getHardwareShortPrefix(s.hardwareType).toUpperCase()}
                  </div>
                  <div style={{ fontSize: isSmallThermal ? '6pt' : '7pt', marginTop: '1.5mm' }}>
                    <strong>CPU:</strong> {s.hardwareSerial || 'PENDIENTE'}
                  </div>
                  <div style={{ fontSize: isSmallThermal ? '5.5pt' : '6.5pt', marginTop: '0.8mm', wordBreak: 'break-all' }}>
                    <strong>ID:</strong> {s.id.slice(0, 13)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function SerialsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-muted-foreground flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Cargando Etiquetas y Seriales...
        </div>
      }
    >
      <SerialsPageInner />
    </Suspense>
  );
}
