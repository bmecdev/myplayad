'use client';

import { useState, useEffect } from 'react';
import { Film, Upload, Trash2, Monitor, Loader2, CheckCircle2, AlertCircle, Users, UserCheck } from 'lucide-react';

type UserSummary = {
  id: string;
  name: string;
  username: string;
  role?: string;
  plan?: {
    id: string;
    name: string;
    maxVideosPerScreen?: number;
  } | null;
};

type Screen = {
  id: string;
  name: string;
  userId?: string | null;
  user?: UserSummary | null;
  schedules?: Array<{
    id: string;
    videoId?: string | null;
    gameId?: string | null;
  }>;
};

type Video = {
  id: string;
  title: string;
  filename: string;
  createdAt: string;
  userId?: string | null;
  user?: UserSummary | null;
  schedules: any[];
};

export default function VideosPage() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [screens, setScreens] = useState<Screen[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [currentUser, setCurrentUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [screenId, setScreenId] = useState('none');
  const [uploadClientId, setUploadClientId] = useState('none');
  const [selectedClientFilter, setSelectedClientFilter] = useState('ALL');
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [uploadMessage, setUploadMessage] = useState('');
  
  // Assign screens modal state
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [selectedScreenIds, setSelectedScreenIds] = useState<string[]>([]);
  const [isAssigning, setIsAssigning] = useState(false);

  // Assign client modal state (for Super Admin)
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [videoForClientAssign, setVideoForClientAssign] = useState<Video | null>(null);
  const [targetClientId, setTargetClientId] = useState<string>('none');
  const [isSavingClient, setIsSavingClient] = useState(false);

  const fetchData = async () => {
    try {
      const [meRes, vidRes, scrRes] = await Promise.all([
        fetch('/api/auth/me'),
        fetch('/api/videos'),
        fetch('/api/screens')
      ]);

      if (meRes.ok) {
        const meData = await meRes.json();
        setCurrentUser(meData.user);
        if (meData.user?.role === 'SUPER_ADMIN') {
          const usersRes = await fetch('/api/users');
          if (usersRes.ok) {
            setUsers(await usersRes.json());
          }
        }
      }
      if (vidRes.ok) setVideos(await vidRes.json());
      if (scrRes.ok) setScreens(await scrRes.json());
      setScreenId('none');
    } catch (e) {
      console.error('Error fetching data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title) return;

    setUploadStatus('uploading');
    setUploadMessage('Subiendo archivo... esto puede tardar un poco dependiendo del tamaño.');
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title);
    // If we want to use the same video server upload logic, we can pass "pool" or an empty screenId
    const actualScreenId = (!screenId || screenId === 'none') ? 'pool' : screenId;
    formData.append('screenId', actualScreenId);

    try {
      // 1. Solicitar token HMAC efímero y URL del servidor de videos del entorno activo
      const tokenRes = await fetch('/api/upload/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenId: actualScreenId }),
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

      const uploadRes = await fetch(`${videoServerUrl}/api/upload/${actualScreenId}`, {
        method: 'POST',
        headers: uploadHeaders,
        body: file, // Raw body to bypass Next.js middleware limits completely
      });

      if (!uploadRes.ok) {
        const errBody = await uploadRes.json().catch(() => ({}));
        throw new Error(errBody.error || 'Error al subir el archivo al servidor de videos.');
      }

      const uploadData = await uploadRes.json();
      
      if (!uploadData.success) {
        throw new Error(uploadData.error || 'Error al subir el video.');
      }

      // 2. Register in the database via Next.js API
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title,
          screenId,
          filename: uploadData.filename,
          clientId: uploadClientId !== 'none' ? uploadClientId : undefined,
        }),
      });
      
      const res = await response.json();
      
      if (!response.ok || !res.success) {
        setUploadStatus('error');
        setUploadMessage(res.error || 'Error desconocido al subir el video.');
      } else {
        setUploadStatus('success');
        setUploadMessage('¡Video subido y asignado correctamente!');
        fetchData();
        
        // Cierra el modal automáticamente después de 2.5 segundos de éxito
        setTimeout(() => {
          setIsModalOpen(false);
          setFile(null);
          setTitle('');
          setUploadStatus('idle');
          setUploadMessage('');
        }, 2500);
      }
    } catch (error: any) {
      setUploadStatus('error');
      setUploadMessage(error.message || 'Hubo un error de conexión al subir el video.');
    }
  };

  const handleDelete = async (id: string, title?: string) => {
    const videoName = title ? `"${title}"` : 'este video';
    if (confirm(`¿Estás seguro de borrar ${videoName} y todas sus programaciones?\n\nSe eliminará de la biblioteca y de todos los Hubs donde esté asignado actualmente.`)) {
      try {
        const res = await fetch(`/api/videos/${id}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.error || 'Error al eliminar el video.');
        } else {
          fetchData();
        }
      } catch (err: any) {
        alert(err.message || 'Error de conexión al eliminar el video.');
      }
    }
  };

  const openAssignModal = (video: Video) => {
    setSelectedVideo(video);
    // Extraer los IDs de los Hubs donde este video ya está asignado
    const assignedScreenIds = video.schedules.map(s => s.screenId).filter(Boolean);
    setSelectedScreenIds(assignedScreenIds);
    setIsAssignModalOpen(true);
  };

  const handleAssignScreens = async () => {
    if (!selectedVideo) return;
    setIsAssigning(true);
    try {
      const res = await fetch(`/api/videos/${selectedVideo.id}/screens`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenIds: selectedScreenIds })
      });
      const data = await res.json();
      if (res.ok) {
        setIsAssignModalOpen(false);
        fetchData();
      } else {
        alert(data.error || 'Error al asignar Hubs');
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error de conexión');
    } finally {
      setIsAssigning(false);
    }
  };

  const openClientModal = (video: Video) => {
    setVideoForClientAssign(video);
    setTargetClientId(video.userId || 'none');
    setIsClientModalOpen(true);
  };

  const handleSaveClientAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoForClientAssign) return;
    setIsSavingClient(true);
    try {
      const res = await fetch(`/api/videos/${videoForClientAssign.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: targetClientId === 'none' ? null : targetClientId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Error al asignar el video al cliente');
      } else {
        setIsClientModalOpen(false);
        fetchData();
      }
    } catch (err: any) {
      console.error('Error al asignar cliente:', err);
      alert(err.message || 'Error de conexión');
    } finally {
      setIsSavingClient(false);
    }
  };

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const filteredVideos = videos.filter(video => {
    if (!isSuperAdmin) return true;
    if (selectedClientFilter === 'ALL') return true;
    if (selectedClientFilter === 'UNASSIGNED') return !video.userId;
    return video.userId === selectedClientFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Film className="w-8 h-8 text-purple-500" /> {isSuperAdmin ? 'Videos Publicitarios' : 'Mis Videos'}
          </h1>
          <p className="text-muted-foreground mt-2">
            {isSuperAdmin
              ? 'Biblioteca general de videos segmentada por cliente.'
              : 'Sube y gestiona los videos de tus campañas para tus Hubs.'}
          </p>
        </div>
        <button 
          onClick={() => {
            setTitle('');
            setFile(null);
            setScreenId('none');
            setUploadClientId('none');
            setUploadStatus('idle');
            setUploadMessage('');
            setIsModalOpen(true);
          }}
          className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl flex items-center gap-2 transition-colors font-medium shadow-[0_0_15px_rgba(147,51,234,0.3)] cursor-pointer"
        >
          <Upload className="w-5 h-5" /> Subir Video
        </button>
      </div>

      {/* Barra de Filtro por Cliente (Super Admin) */}
      {isSuperAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-4 bg-black/40 border border-white/10 rounded-2xl px-5 py-3.5 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-purple-400" />
            <span className="text-sm font-semibold text-slate-200">Filtrar Videos por Cliente:</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedClientFilter}
              onChange={(e) => setSelectedClientFilter(e.target.value)}
              className="bg-black/60 border border-white/20 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 cursor-pointer min-w-[260px]"
            >
              <option value="ALL">Todos los clientes ({videos.length} videos)</option>
              {users.filter(u => u.role !== 'SUPER_ADMIN').map(u => {
                const count = videos.filter(v => v.userId === u.id).length;
                return (
                  <option key={u.id} value={u.id}>
                    {u.name} (@{u.username}) — {count} {count === 1 ? 'video' : 'videos'}
                  </option>
                );
              })}
              <option value="UNASSIGNED">
                Sin cliente asignado ({videos.filter(v => !v.userId).length} videos)
              </option>
            </select>

            {selectedClientFilter !== 'ALL' && (
              <button
                onClick={() => setSelectedClientFilter('ALL')}
                className="text-xs text-slate-400 hover:text-white px-3 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-colors cursor-pointer"
              >
                Ver todos ({videos.length})
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-10">Cargando...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredVideos.map(video => (
            <div key={video.id} className="glass-card rounded-2xl overflow-hidden group border border-purple-500/10 hover:border-purple-500/30 transition-all flex flex-col justify-between">
              <div>
                <div className="aspect-video bg-black/50 flex items-center justify-center relative">
                  <Film className="w-12 h-12 text-purple-500/30" />
                  <button 
                    onClick={() => handleDelete(video.id, video.title)}
                    className="absolute top-2 right-2 bg-black/60 text-destructive hover:bg-destructive hover:text-white p-2 rounded-lg backdrop-blur-md opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
                    title="Eliminar Video"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4">
                  {/* Badge de Cliente Propietario (Super Admin) - Clic para Asignar/Cambiar */}
                  {isSuperAdmin && (
                    <div className="mb-2">
                      <button
                        type="button"
                        onClick={() => openClientModal(video)}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer group/badge ${
                          video.user 
                            ? 'bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/20 hover:border-blue-500/40' 
                            : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:border-amber-500/50'
                        }`}
                        title="Clic para asignar o cambiar el cliente propietario"
                      >
                        <UserCheck className={`w-3 h-3 ${video.user ? 'text-blue-400' : 'text-amber-400'}`} />
                        <span className="truncate max-w-[130px]">{video.user ? video.user.name : 'Sin Asignar (Asignar ahora)'}</span>
                        <span className="text-[10px] text-blue-400/70 group-hover/badge:text-blue-200">✎</span>
                      </button>
                    </div>
                  )}

                  <h3 className="font-bold truncate" title={video.title}>{video.title}</h3>
                  <p className="text-xs text-muted-foreground truncate mt-1">{video.filename}</p>
                </div>
              </div>

              <div className="p-4 pt-0">
                <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-3">
                  <div 
                    className="flex items-center gap-1.5 text-xs bg-purple-500/10 text-purple-300 w-max px-2 py-1 rounded cursor-help"
                    title={video.schedules.length > 0 ? video.schedules.map((s: any) => s.screen?.name).filter(Boolean).join('\n') : 'No está asignado a ningun Hub'}
                  >
                    <Monitor className="w-3 h-3" />
                    {video.schedules.length === 0 
                      ? 'Sin asignar' 
                      : video.schedules.length === 1 
                        ? '1 Pantalla' 
                        : `${video.schedules.length} Hubs`
                    }
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isSuperAdmin && (
                      <button 
                        type="button"
                        onClick={() => openClientModal(video)}
                        className="text-xs flex items-center gap-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/20 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                        title="Asignar o cambiar el cliente propietario"
                      >
                        <Users className="w-3 h-3" />
                        Cliente
                      </button>
                    )}
                    <button 
                      type="button"
                      onClick={() => openAssignModal(video)}
                      className="text-xs flex items-center gap-1 bg-white/5 hover:bg-white/10 text-white px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                      title="Gestionar Hubs"
                    >
                      <Monitor className="w-3 h-3" />
                      Hubs
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {filteredVideos.length === 0 && (
            <div className="col-span-full text-center py-12 glass-card rounded-2xl border-dashed">
              <Film className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-50" />
              <p className="text-muted-foreground">
                {selectedClientFilter === 'ALL'
                  ? 'No hay videos subidos todavía.'
                  : 'No hay videos para el cliente seleccionado.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Modal Subir Video */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <h2 className="text-2xl font-bold mb-4">Subir Nuevo Video</h2>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Título</label>
                <input 
                  required
                  type="text" 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Ej: Promo Verano"
                />
              </div>

              {/* Selector de Cliente (Solo Super Admin) */}
              {isSuperAdmin && (
                <div>
                  <label className="block text-sm font-medium mb-1">Cliente Propietario del Video</label>
                  <select 
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500/50 cursor-pointer"
                    value={uploadClientId}
                    onChange={e => {
                      setUploadClientId(e.target.value);
                      setScreenId('none');
                    }}
                  >
                    <option value="none">-- Sin cliente específico (Global) --</option>
                    {users.filter(u => u.role !== 'SUPER_ADMIN').map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} (@{u.username})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">Asignar a Pantalla Inicialmente</label>
                <select 
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500/50 cursor-pointer"
                  value={screenId}
                  onChange={e => {
                    const newScreenId = e.target.value;
                    setScreenId(newScreenId);
                    if (isSuperAdmin && newScreenId !== 'none') {
                      const scr = screens.find(s => s.id === newScreenId);
                      if (scr?.userId) {
                        setUploadClientId(scr.userId);
                      }
                    }
                  }}
                >
                  <option value="none">Ninguna (Solo subir a la biblioteca)</option>
                  {screens
                    .filter(s => {
                      if (!isSuperAdmin) return true;
                      if (uploadClientId === 'none') return true;
                      return s.userId === uploadClientId;
                    })
                    .map(s => {
                      const videoCount = (s.schedules || []).filter((sc: any) => sc.videoId).length;
                      const maxAllowed = (s as any).plan?.maxVideosPerScreen ?? s.user?.plan?.maxVideosPerScreen ?? 15;
                      const isFull = videoCount >= maxAllowed;
                      return (
                        <option key={s.id} value={s.id} disabled={isFull}>
                          {s.name} ({videoCount} / {maxAllowed} videos usados){isFull ? ' - LLENA' : ''}
                        </option>
                      );
                    })}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Archivo MP4</label>
                <input 
                  required
                  type="file" 
                  accept="video/mp4"
                  onChange={e => setFile(e.target.files?.[0] || null)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-purple-500/20 file:text-purple-300 hover:file:bg-purple-500/30 cursor-pointer"
                />
              </div>

              <div className="flex gap-3 justify-end mt-6">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
                  disabled={uploadStatus === 'uploading'}
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  disabled={uploadStatus === 'uploading' || !file || uploadStatus === 'success'}
                  className={`px-4 py-2 rounded-xl transition-colors font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer ${
                    uploadStatus === 'success' ? 'bg-green-600 text-white' : 
                    uploadStatus === 'error' ? 'bg-red-600 text-white hover:bg-red-700' :
                    'bg-purple-600 hover:bg-purple-700 text-white'
                  }`}
                >
                  {uploadStatus === 'uploading' && <Loader2 className="w-5 h-5 animate-spin" />}
                  {uploadStatus === 'success' && <CheckCircle2 className="w-5 h-5" />}
                  {uploadStatus === 'error' && <AlertCircle className="w-5 h-5" />}
                  
                  {uploadStatus === 'idle' && 'Subir Video'}
                  {uploadStatus === 'uploading' && 'Subiendo...'}
                  {uploadStatus === 'success' && 'Completado'}
                  {uploadStatus === 'error' && 'Reintentar'}
                </button>
              </div>
              
              {/* Feedback messages */}
              {uploadStatus !== 'idle' && (
                <div className={`mt-4 p-4 rounded-xl text-sm flex items-start gap-3 animate-in fade-in slide-in-from-bottom-2 ${
                  uploadStatus === 'uploading' ? 'bg-blue-500/10 text-blue-300 border border-blue-500/20' :
                  uploadStatus === 'success' ? 'bg-green-500/10 text-green-300 border border-green-500/20' :
                  'bg-red-500/10 text-red-300 border border-red-500/20'
                }`}>
                  {uploadStatus === 'uploading' && <Loader2 className="w-5 h-5 animate-spin shrink-0 mt-0.5" />}
                  {uploadStatus === 'success' && <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />}
                  {uploadStatus === 'error' && <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />}
                  <p>{uploadMessage}</p>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Modal Asignar a Hubs */}
      {isAssignModalOpen && selectedVideo && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10 flex flex-col max-h-[80vh]">
            <h2 className="text-2xl font-bold mb-2">Asignar a Hubs</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Selecciona en qué Hubs se mostrará el video <strong>{selectedVideo.title}</strong>.
            </p>
            
            <div className="overflow-y-auto flex-1 space-y-2 mb-4 pr-2">
              {(() => {
                const assignableScreens = screens.filter(s => {
                  if (!isSuperAdmin) return true;
                  // Si el video pertenece a un cliente, SOLO mostrar Hubs de ese mismo cliente
                  if (selectedVideo.userId) {
                    return s.userId === selectedVideo.userId;
                  }
                  // Si el video no tiene cliente (es global / sin asignar), Super Admin puede asignarlo a cualquier pantalla
                  return true;
                });

                if (assignableScreens.length === 0) {
                  return (
                    <div className="text-center py-6 text-muted-foreground text-sm">
                      <p>No hay Hubs disponibles en el sistema.</p>
                    </div>
                  );
                }

                return assignableScreens.map(screen => {
                  const sVideoCount = (screen.schedules || []).filter((sc: any) => sc.videoId).length;
                  const maxAllowed = (screen as any).plan?.maxVideosPerScreen ?? screen.user?.plan?.maxVideosPerScreen ?? 15;
                  const isAlreadyAssigned = selectedScreenIds.includes(screen.id);
                  const isFull = sVideoCount >= maxAllowed && !isAlreadyAssigned;

                  return (
                    <label key={screen.id} className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                      isFull 
                        ? 'opacity-50 cursor-not-allowed bg-black/20 border-white/5'
                        : 'hover:bg-white/5 border-white/5 cursor-pointer'
                    }`}>
                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox" 
                          disabled={isFull}
                          className="w-4 h-4 rounded border-white/20 bg-black/40 text-purple-600 focus:ring-purple-500/50"
                          checked={selectedScreenIds.includes(screen.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedScreenIds([...selectedScreenIds, screen.id]);
                            } else {
                              setSelectedScreenIds(selectedScreenIds.filter(id => id !== screen.id));
                            }
                          }}
                        />
                        <div className="w-10 h-10 bg-black/40 rounded-lg flex items-center justify-center">
                          <Monitor className="w-5 h-5 text-purple-500/50" />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm">{screen.name}</h4>
                          <span className="text-[11px] text-muted-foreground">
                            {screen.user ? `${screen.user.name} • ` : 'Sin cliente • '}
                            {sVideoCount} / {maxAllowed} videos en rotación
                          </span>
                        </div>
                      </div>
                      {isFull && (
                        <span className="text-[10px] text-amber-400 font-semibold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                          Llena
                        </span>
                      )}
                    </label>
                  );
                });
              })()}
            </div>

            <div className="flex gap-3 justify-end pt-4 border-t border-white/10">
              <button 
                type="button" 
                onClick={() => setIsAssignModalOpen(false)}
                className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
                disabled={isAssigning}
              >
                Cancelar
              </button>
              <button 
                onClick={handleAssignScreens}
                disabled={isAssigning}
                className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl transition-colors font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isAssigning && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar Asignación
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Asignar Video a Cliente (Super Admin) */}
      {isClientModalOpen && videoForClientAssign && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="glass rounded-2xl w-full max-w-md p-6 shadow-2xl border border-white/10">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold">Asignar Video a Cliente</h2>
                <p className="text-xs text-muted-foreground truncate max-w-[280px]">
                  {videoForClientAssign.title}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveClientAssignment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-slate-200">
                  Cliente Propietario
                </label>
                <select
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm text-white cursor-pointer"
                  value={targetClientId}
                  onChange={(e) => setTargetClientId(e.target.value)}
                >
                  <option value="none">-- Sin cliente específico (Global) --</option>
                  {users
                    .filter((u) => u.role !== 'SUPER_ADMIN')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (@{u.username}) {u.plan ? `• Plan ${u.plan.name}` : ''}
                      </option>
                    ))}
                </select>
                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                  Al asignarlo a un cliente, el video pasará a su biblioteca personal y podrá asignarse a sus Hubs respetando los límites de su plan.
                </p>
              </div>

              {videoForClientAssign.schedules.length > 0 && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-200/90 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>Aviso:</strong> Este video está asignado a {videoForClientAssign.schedules.length} {videoForClientAssign.schedules.length === 1 ? 'pantalla' : 'Hubs'}. Si cambias el cliente, se desvinculará automáticamente de cualquier pantalla que no pertenezca al nuevo cliente seleccionado.
                  </div>
                </div>
              )}

              <div className="flex gap-3 justify-end pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsClientModalOpen(false)}
                  className="px-4 py-2 rounded-xl hover:bg-white/5 transition-colors disabled:opacity-50 text-sm cursor-pointer"
                  disabled={isSavingClient}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingClient}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl transition-colors font-medium flex items-center gap-2 disabled:opacity-50 text-sm cursor-pointer shadow-lg shadow-blue-600/30"
                >
                  {isSavingClient && <Loader2 className="w-4 h-4 animate-spin" />}
                  Guardar Asignación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
