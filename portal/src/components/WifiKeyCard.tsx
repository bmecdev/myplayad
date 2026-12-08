'use client';

import { useState } from 'react';
import {
  Wifi,
  KeyRound,
  Download,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Usb,
  ShieldCheck,
  Signal,
  Lock,
  RefreshCw,
} from 'lucide-react';

export type WifiNetworkInfo = {
  ssid: string;
  signal: number;
  security?: string;
};

type Props = {
  screenId: string;
  screenName: string;
  wifiSsid?: string | null;
  hasWifiKey?: boolean;
  wifiKeyUpdatedAt?: string | null;
  wifiCurrentSsid?: string | null;
  wifiSignal?: number | null;
  wifiNetworks?: WifiNetworkInfo[];
  onUpdated: () => void;
};

function triggerBrowserDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function WifiKeyCard({
  screenId,
  screenName,
  wifiSsid,
  hasWifiKey,
  wifiKeyUpdatedAt,
  wifiCurrentSsid,
  wifiSignal,
  wifiNetworks = [],
  onUpdated,
}: Props) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [step, setStep] = useState<'form' | 'instructions'>('form');
  const [ssid, setSsid] = useState(wifiSsid || wifiCurrentSsid || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedKey, setGeneratedKey] = useState<{
    filename: string;
    content: string;
    ssid: string;
  } | null>(null);

  const handleScanWifi = async () => {
    if (scanning) return;
    setScanning(true);
    try {
      await fetch(`/api/screens/${screenId}/wifi-scan`, { method: 'POST' });
      setTimeout(() => onUpdated(), 2500);
      setTimeout(() => {
        onUpdated();
        setScanning(false);
      }, 5500);
    } catch (_) {
      setScanning(false);
    }
  };

  const openModal = () => {
    setStep('form');
    setSsid(wifiSsid || wifiCurrentSsid || '');
    setPassword('');
    setShowPassword(false);
    setError(null);
    setGeneratedKey(null);
    setIsModalOpen(true);
    // Solicitar escaneo fresco por MQTT al abrir el configurador
    handleScanWifi();
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/screens/${screenId}/wifi-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ssid: ssid.trim(), password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'No se pudo generar la llave de conexión Wi-Fi.');
        return;
      }

      const keyObj = {
        filename: data.filename || 'myplayad-wifi.key',
        content: data.content,
        ssid: data.ssid,
      };
      setGeneratedKey(keyObj);
      triggerBrowserDownload(keyObj.filename, keyObj.content);
      setStep('instructions');
      onUpdated();
      // Refrescar estado del Hub tras aplicar el Wi-Fi vía MQTT
      setTimeout(() => onUpdated(), 4500);
      setTimeout(() => onUpdated(), 10000);
    } catch (err: any) {
      setError(err.message || 'Error de conexión con el servidor');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadExisting = () => {
    window.location.href = `/api/screens/${screenId}/wifi-key`;
  };

  return (
    <>
      <div className="glass-card rounded-2xl p-6 border border-sky-500/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Wifi className="w-5 h-5 text-sky-400" />
              Conexión Wi-Fi del Hub (Llave USB)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Genera una llave cifrada para conectar esta pantalla a tu red Wi-Fi copiando un solo archivo en cualquier USB.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasWifiKey && (
              <button
                type="button"
                onClick={handleDownloadExisting}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Descargar Llave de Conexión
              </button>
            )}
            <button
              type="button"
              onClick={openModal}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-lg shadow-sky-500/20"
            >
              <KeyRound className="w-4 h-4" />
              Configurar Conexión Wi-Fi
            </button>
          </div>
        </div>

        {/* Estado actual y resumen de llave */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-black/30 border border-white/5 flex items-center justify-between">
            <div>
              <span className="text-slate-400 block">Red Actual Reportada</span>
              <span className="text-sm font-semibold text-white">
                {wifiCurrentSsid ? wifiCurrentSsid : 'Sin reporte Wi-Fi aún'}
              </span>
            </div>
            {typeof wifiSignal === 'number' && (
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-300 font-mono font-bold inline-flex items-center gap-1">
                <Signal className="w-3.5 h-3.5" /> {wifiSignal}%
              </span>
            )}
          </div>

          <div className="p-3 rounded-xl bg-black/30 border border-white/5 flex items-center justify-between">
            <div>
              <span className="text-slate-400 block">Última Llave Wi-Fi Generada</span>
              <span className="text-sm font-semibold text-white">
                {hasWifiKey && wifiSsid ? wifiSsid : 'Ninguna llave creada'}
              </span>
              {wifiKeyUpdatedAt && (
                <span className="text-[11px] text-slate-400 block mt-0.5">
                  Actualizada: {new Date(wifiKeyUpdatedAt).toLocaleString()}
                </span>
              )}
            </div>
            {hasWifiKey && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Cifrada
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Modal Configurar Conexión Wi-Fi */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-sky-500/25 max-h-[90vh] flex flex-col">
            <h3 className="text-xl font-bold text-white flex items-center gap-2 mb-1">
              <Wifi className="w-5 h-5 text-sky-400" />
              {step === 'form' ? 'Configurar Conexión Wi-Fi' : '¡Llave de Conexión Lista!'}
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Pantalla: <strong className="text-white">{screenName}</strong>
            </p>

            {step === 'form' ? (
              <form onSubmit={handleCreateKey} className="space-y-4 overflow-y-auto flex-1 pr-1">
                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Lista de redes detectadas por el Hub vía MQTT */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label className="block text-xs font-medium uppercase tracking-wider text-slate-300">
                      Redes Wi-Fi Disponibles en este Hub
                    </label>
                    <button
                      type="button"
                      onClick={handleScanWifi}
                      disabled={scanning}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-sky-300 text-[11px] font-medium transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} />
                      {scanning ? 'Escaneando...' : 'Escanear redes'}
                    </button>
                  </div>

                  {wifiNetworks.length > 0 ? (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto p-2 bg-black/35 rounded-xl border border-white/10">
                      {wifiNetworks.map((net, idx) => {
                        const selected = ssid === net.ssid;
                        const isConnected = wifiCurrentSsid === net.ssid;
                        return (
                          <button
                            type="button"
                            key={`${net.ssid}-${idx}`}
                            onClick={() => setSsid(net.ssid)}
                            className={`w-full px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between transition-all cursor-pointer ${
                              selected
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                                : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/5'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <Wifi className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                              <span className="truncate">{net.ssid}</span>
                              {isConnected && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px]">
                                  Conectada
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-2 shrink-0 text-[11px] text-slate-400">
                              {net.security && <Lock className="w-3 h-3" />}
                              <span className="font-mono">{net.signal}%</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-black/30 border border-white/10 text-xs text-slate-400 flex items-center gap-2">
                      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${scanning ? 'animate-spin text-sky-400' : 'text-slate-500'}`} />
                      <span>
                        {scanning
                          ? 'Solicitando lista de redes Wi-Fi al Hub vía MQTT...'
                          : 'Aún no hay redes reportadas. Pulsa "Escanear redes" si el Hub está en línea o escribe el SSID manualmente.'}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                    Nombre de la Red Wi-Fi (SSID)
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Ej: MiNegocio_5G"
                    value={ssid}
                    onChange={(e) => setSsid(e.target.value)}
                    className="w-full bg-black/40 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  {wifiNetworks.length === 0 && (
                    <p className="text-[11px] text-slate-400 mt-1">
                      Escribe el nombre exacto de tu red Wi-Fi (respetando mayúsculas y minúsculas).
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1">
                    Clave del Wi-Fi
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Deja vacío solo si la red es abierta"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-black/40 border border-slate-700 rounded-xl pl-4 pr-10 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      title={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 text-[11px] text-slate-300 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Si el Hub está en línea (por Ethernet o Wi-Fi actual), la configuración cifrada (<strong>AES-256-GCM</strong>) se aplicará <strong>automáticamente por MQTT</strong>. También se descargará <code className="text-sky-300">myplayad-wifi.key</code> por si necesitas aplicarla vía USB sin internet.
                  </span>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl hover:bg-white/5 text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !ssid.trim()}
                    className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold px-5 py-2 rounded-xl text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-lg shadow-sky-500/20"
                  >
                    <KeyRound className="w-4 h-4" />
                    {submitting ? 'Enviando...' : 'Guardar y Enviar al Hub'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4 overflow-y-auto flex-1 pr-1">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">¡Configuración enviada por MQTT y llave descargada!</div>
                    <div className="text-xs text-emerald-200/80 mt-0.5">
                      Red objetivo: <strong>{generatedKey?.ssid}</strong>. Si el Hub está conectado (Ethernet o Wi-Fi), se conectará automáticamente en unos segundos y guardará la red permanentemente.
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-2">
                    <Usb className="w-4 h-4" />
                    ¿El Hub está sin internet? Aplícalo con USB:
                  </div>
                  <ol className="space-y-2.5 text-sm text-slate-200 list-decimal list-inside">
                    <li>
                      Conecta cualquier <strong>memoria USB</strong> (FAT32 o exFAT) a tu computador.
                    </li>
                    <li>
                      Copia el archivo <code className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-xs">myplayad-wifi.key</code> directamente en la <strong>raíz de la USB</strong> (sin meterlo dentro de ninguna carpeta).
                    </li>
                    <li>
                      Conecta la USB en cualquier puerto USB del <strong>Hub MyPlayAd</strong> encendido y espera <strong>10 segundos</strong>.
                    </li>
                    <li>
                      Retira la USB. El Hub guardará la red de forma permanente y se conectará automáticamente al Wi-Fi.
                    </li>
                  </ol>
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => {
                      if (generatedKey) {
                        triggerBrowserDownload(generatedKey.filename, generatedKey.content);
                      } else {
                        handleDownloadExisting();
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sky-300 border border-sky-500/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Volver a descargar archivo
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-5 py-2 rounded-xl text-sm cursor-pointer"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
