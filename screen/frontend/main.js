const envParam = typeof window !== 'undefined'
    ? (new URLSearchParams(window.location.search).get('env') || '').toLowerCase()
    : '';
const isDev = typeof window !== 'undefined' && (
    envParam === 'staging' ||
    envParam === 'dev' ||
    window.location.hostname.includes('dev') || 
    window.location.hostname.includes('staging') || 
    window.location.hostname.includes('test')
);
const PORTAL_URL = isDev ? 'https://dev-portal.myplayad.com' : 'https://portal.myplayad.com';
const VIDEO_SERVER_URL = isDev ? 'https://dev-videos.myplayad.com' : 'https://videos.myplayad.com';
const POLL_INTERVAL = 10000; // 10 segundos

const standby = document.getElementById('standby');
const gameFrame = document.getElementById('game-frame');
const videoPlayer = document.getElementById('video-player');
const videoRankingOverlay = document.getElementById('video-ranking-overlay');
const videoRankingList = document.getElementById('video-ranking-list');
const upcomingContainer = document.getElementById('upcoming-games-container');
const upcomingList = document.getElementById('upcoming-games-list');

let screenId = new URLSearchParams(window.location.search).get('screenId');
let currentGameSlug = 'outrun';
let currentUrl = '';

let videoPlaylist = [];
let videoIndex = 0;
let playlistSyncInterval = null;
let upcomingGamesData = [];
let activeOrientation = null;
let hasActiveGame = false;

function updateLayoutMode() {
    const screenLayoutEl = document.getElementById('screen-layout');
    if (!screenLayoutEl) return;

    const hasVideos = videoPlaylist.length > 0;
    screenLayoutEl.classList.remove('game-only', 'video-only');

    if (hasActiveGame && !hasVideos) {
        screenLayoutEl.classList.add('game-only');
    } else if (!hasActiveGame && hasVideos) {
        screenLayoutEl.classList.add('video-only');
    }

    // Re-escalar consola de video e iframe de juego tras cambio de layout
    setTimeout(() => {
        if (typeof autoScaleVideo === 'function') autoScaleVideo();
        if (gameFrame && gameFrame.contentWindow) {
            try { gameFrame.contentWindow.postMessage({ type: 'RESCALE' }, '*'); } catch (_) {}
        }
    }, 60);
}

let cachedRanking = null;
let isGameAdPlaying = false;
let isGameSessionActive = false;
let screenAudioEnabled = false; // Por defecto TV silenciada (audio en el celular); se habilita desde el Portal
let screenAudioVolume = 50; // Volumen TV 0..100% controlado desde el Portal (CEC + salida HDMI)

function syncScreenAudioState() {
    const volRatio = Math.max(0, Math.min(1, screenAudioVolume / 100));
    if (videoPlayer) {
        videoPlayer.muted = !screenAudioEnabled || screenAudioVolume <= 0 || isGameAdPlaying || isGameSessionActive;
        try { videoPlayer.volume = volRatio; } catch (_) {}
    }
    if (gameFrame && gameFrame.contentWindow) {
        try {
            gameFrame.contentWindow.postMessage({
                type: 'SET_SCREEN_AUDIO',
                enabled: screenAudioEnabled && screenAudioVolume > 0,
                volume: screenAudioVolume
            }, '*');
        } catch (_) {}
    }
}

function requestRankingFromGame() {
    if (gameFrame && gameFrame.contentWindow) {
        try {
            gameFrame.contentWindow.postMessage({ type: 'GET_RANKING' }, '*');
        } catch (_) {}
    }
}

// Escalar el contenedor del bisel del video simétricamente con el juego sin recortar bordes
function autoScaleVideo() {
    const section = document.querySelector('.video-section');
    const container = document.querySelector('.video-container');
    if (!section || !container) return;

    // Medir dimensiones reales sin transformar del bisel (incluye cabecera, pantalla y footer)
    const naturalW = container.offsetWidth || 480;
    const naturalH = container.offsetHeight || 525;

    const availableW = section.clientWidth || section.offsetWidth;
    const availableH = section.clientHeight || section.offsetHeight;
    if (!availableW || !availableH) return;

    const padding = 24;
    const scaleX = (availableW - padding) / naturalW;
    const scaleY = (availableH - padding) / naturalH;
    const scale = Math.max(0.1, Math.min(scaleX, scaleY) * 0.96);

    container.style.transform = `scale(${scale})`;

    // Avisar al iframe del juego para que re-escale su propio canvas
    if (gameFrame && gameFrame.contentWindow) {
        try {
            gameFrame.contentWindow.postMessage({ type: 'RESCALE' }, '*');
        } catch (_) {}
    }
}

window.addEventListener('resize', autoScaleVideo);
window.addEventListener('orientationchange', () => setTimeout(autoScaleVideo, 150));

// Sincronizar lista de videos locales
async function syncLocalPlaylist() {
    if (!screenId) return;
    let newVideos = [];
    try {
        const cacheRes = await fetch(`/api/cache/${screenId}`);
        if (cacheRes.ok) {
            const cacheData = await cacheRes.json();
            if (Array.isArray(cacheData.videos)) {
                newVideos = cacheData.videos;
            }
        }
    } catch (e) {
        console.warn('Error sincronizando playlist local vía cache:', e);
    }

    if (!newVideos.length) {
        try {
            const localRes = await fetch(`/api/videos/${screenId}`);
            if (localRes.ok) {
                const localData = await localRes.json();
                if (Array.isArray(localData.videos) && localData.videos.length > 0) {
                    newVideos = localData.videos;
                }
            }
        } catch (_) {}
    }

    // Actualizar siempre la playlist, incluso si ahora está vacía (desasignaron todos los videos)
    const wasEmpty = videoPlaylist.length === 0;
    videoPlaylist = newVideos;

    if (videoPlaylist.length === 0) {
        if (videoPlayer && !videoPlayer.paused) {
            videoPlayer.pause();
            videoPlayer.removeAttribute('src');
            videoPlayer.load();
        }
        if (videoRankingOverlay) {
            videoRankingOverlay.classList.add('hidden');
        }
    } else {
        if (videoRankingOverlay) {
            videoRankingOverlay.classList.add('hidden');
        }
        if (wasEmpty || videoPlayer.paused) {
            playCurrentVideo();
        }
    }

    updateLayoutMode();
}

// Reproducir video actual
function playCurrentVideo() {
    if (!videoPlaylist.length) return;
    if (videoIndex >= videoPlaylist.length) videoIndex = 0;
    const rawFilename = videoPlaylist[videoIndex] || '';
    const filename = rawFilename.split('/').pop();
    const localSrc = `/videos/${screenId}/${encodeURIComponent(filename)}`;
    const remoteSrc = `${VIDEO_SERVER_URL}/videos/${screenId}/${encodeURIComponent(filename)}`;
    
    videoPlayer.src = localSrc;
    
    videoPlayer.onerror = () => {
        if (videoPlayer.src.includes(localSrc)) {
            console.warn('Video local no encontrado, usando streaming remoto...');
            videoPlayer.src = remoteSrc;
            videoPlayer.load();
            videoPlayer.play().catch(e => console.warn('Autoplay bloqueado:', e));
        }
    };
    
    videoPlayer.muted = true;
    videoPlayer.defaultMuted = true;
    videoPlayer.setAttribute('muted', 'true');
    videoPlayer.setAttribute('playsinline', 'true');
    videoPlayer.setAttribute('autoplay', 'true');
    
    videoPlayer.load();
    const playPromise = videoPlayer.play();
    if (playPromise !== undefined) {
        playPromise.catch(e => {
            console.warn('Autoplay bloqueado:', e);
            setTimeout(() => {
                videoPlayer.muted = true;
                videoPlayer.play().catch(err => console.log('Re-intento fallido', err));
            }, 150);
        });
    }
}

// Cargar y renderizar el Ranking / Hall of Fame
function getRankingData() {
    if (cachedRanking && cachedRanking.length > 0) return cachedRanking;
    
    // Mapeo exhaustivo de posibles claves según el slug del juego
    const keyMap = {
        'circus': ['circus_halloffame', 'circus-ranking'],
        'starwars': ['starwars_scores', 'starwars-ranking'],
        'arkanoid': ['arkanoid-ranking', 'arkanoid_halloffame'],
        'invaders': ['space-invaders-ranking', 'invaders-ranking'],
        'duckhunt': ['duckhunt_scores', 'duckhunt-ranking'],
        'megaman': ['megaman_halloffame', 'megaman-ranking']
    };
    const possibleKeys = [
        `${currentGameSlug}-ranking`,
        ...(keyMap[currentGameSlug] || []),
        'myplayad-ranking'
    ];

    for (const key of possibleKeys) {
        try {
            const stored = localStorage.getItem(key);
            if (stored) {
                const parsed = JSON.parse(stored);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed.slice(0, 5);
                }
            }
        } catch (_) {}
    }

    return [];
}

function renderRankingOverlay() {
    requestRankingFromGame();
    const ranking = getRankingData();
    if (videoRankingList) {
        if (!ranking || ranking.length === 0) {
            videoRankingList.innerHTML = `
                <li style="justify-content: center; color: var(--amber); font-family: 'Press Start 2P', monospace; font-size: 8px; padding: 12px 0; text-align: center; letter-spacing: 1px;">
                    ★ SE EL PRIMERO ★
                </li>
                <li style="opacity: 0.35;">
                    <span class="pos">01</span>
                    <span class="pilot">--------</span>
                    <span class="score">00000</span>
                </li>
                <li style="opacity: 0.25;">
                    <span class="pos">02</span>
                    <span class="pilot">--------</span>
                    <span class="score">00000</span>
                </li>
                <li style="opacity: 0.15;">
                    <span class="pos">03</span>
                    <span class="pilot">--------</span>
                    <span class="score">00000</span>
                </li>
            `;
        } else {
            videoRankingList.innerHTML = ranking.slice(0, 5).map((entry, index) => {
                const rankClass = index === 0 ? 'top-1' : (index === 1 ? 'top-2' : (index === 2 ? 'top-3' : ''));
                const rankPos = String(index + 1).padStart(2, '0');
                const nick = (entry.name || entry.nickname || 'PILOT').toUpperCase().slice(0, 8);
                const score = String(entry.score || 0).padStart(5, '0');
                return `
                    <li class="${rankClass}">
                        <span class="pos">${rankPos}</span>
                        <span class="pilot">${nick}</span>
                        <span class="score">${score}</span>
                    </li>
                `;
            }).join('');
        }
    }

    if (upcomingGamesData && upcomingGamesData.length > 0) {
        upcomingList.innerHTML = upcomingGamesData.map(item => `
            <li>
                <span style="color:#60a5fa; font-weight:bold;">${item.name}</span>
                <span style="color:#cbd5e1;">${item.time}</span>
            </li>
        `).join('');
        upcomingContainer.classList.remove('hidden');
    } else {
        upcomingContainer.classList.add('hidden');
    }
}

// EVENTO FIN DE VIDEO: Rotación de videos y ranking de 5 segundos al terminar la secuencia completa
videoPlayer.onended = () => {
    videoIndex = videoIndex + 1;
    
    // Si terminó la secuencia completa de todos los videos de la playlist:
    if (videoIndex >= videoPlaylist.length) {
        videoIndex = 0;
        
        // Mostrar Ranking / Hall of Fame durante exactamente 5 segundos
        renderRankingOverlay();
        videoRankingOverlay.classList.remove('hidden');
        
        setTimeout(() => {
            videoRankingOverlay.classList.add('hidden');
            if (!isGameAdPlaying && !isGameSessionActive) {
                playCurrentVideo();
            }
        }, 5000);
        return;
    }
    
    // Si aún quedan videos en la secuencia, reproducir el siguiente inmediatamente
    playCurrentVideo();
};

function getTargetGameUrl(slug) {
    const s = slug || new URLSearchParams(window.location.search).get('game') || 'outrun';
    currentGameSlug = s;
    return `/games/${s}/?screenId=${screenId || ''}&v=44`;
}

function loadGame(slug) {
    const targetUrl = getTargetGameUrl(slug);
    if (currentUrl !== targetUrl) {
        currentUrl = targetUrl;
        cachedRanking = null;
        gameFrame.src = targetUrl;
        gameFrame.onload = () => {
            requestRankingFromGame();
            [50, 200, 600].forEach(delay => {
                setTimeout(() => {
                    if (gameFrame && gameFrame.contentWindow) {
                        try { gameFrame.contentWindow.postMessage({ type: 'RESCALE' }, '*'); } catch (_) {}
                    }
                }, delay);
            });
        };
    }
}

let currentVersionStr = 'v1.1';
let baseKernelRotation = null;

function orientationToDeg(orient) {
    const o = String(orient || '').toUpperCase();
    if (o === 'LANDSCAPE' || o === '0') return 0;
    if (o === 'LANDSCAPE_INVERTED' || o === '180') return 180;
    if (o === 'PORTRAIT_INVERTED' || o === '270') return 270;
    return 90;
}

/**
 * Aplica la orientación directamente en el navegador (CSS 0°/90°/180°/270°)
 * al instante, sin reiniciar el Hub ni depender de Cage/sudo.
 */
function applyBrowserOrientation(targetOrientation) {
    const o = String(targetOrientation || 'PORTRAIT').toUpperCase();
    const norm =
        o === 'LANDSCAPE' || o === 'LANDSCAPE_INVERTED' || o === 'PORTRAIT_INVERTED'
            ? o
            : 'PORTRAIT';
    activeOrientation = norm;

    // Usar el viewport real de Chromium (labwc ignora rotate= de /proc/cmdline)
    const baseDeg = window.innerHeight > window.innerWidth ? 90 : 0;
    const targetDeg = orientationToDeg(norm);
    const deltaDeg = ((targetDeg - baseDeg) % 360 + 360) % 360;

    const layoutEl = document.getElementById('screen-layout');
    if (layoutEl) {
        layoutEl.classList.remove('rot-deg-0', 'rot-deg-90', 'rot-deg-180', 'rot-deg-270');
        layoutEl.classList.add(`rot-deg-${deltaDeg}`);
        const isLandscapeTarget = norm === 'LANDSCAPE' || norm === 'LANDSCAPE_INVERTED';
        layoutEl.classList.toggle('layout-landscape', isLandscapeTarget);
        layoutEl.classList.toggle('layout-portrait', !isLandscapeTarget);
    }

    updateVersionBadge(currentVersionStr, norm);
    setTimeout(autoScaleVideo, 120);
    setTimeout(() => {
        if (gameFrame && gameFrame.contentWindow) {
            try {
                gameFrame.contentWindow.postMessage({ type: 'RESCALE' }, '*');
            } catch (_) {}
        }
    }, 250);
    console.log(`[orientacion] Aplicada en navegador: ${norm} (${targetDeg}deg, baseKernel=${baseDeg}deg, cssDelta=${deltaDeg}deg)`);
}

function updateVersionBadge(version, orientation) {
    if (version) {
        currentVersionStr = version.startsWith('v') ? version : `v${version}`;
    }
    const badge = document.getElementById('version-text');
    if (badge) {
        const cur = orientation || activeOrientation;
        const orientStr =
            cur === 'LANDSCAPE' ? 'H' :
            cur === 'LANDSCAPE_INVERTED' ? 'H-180' :
            cur === 'PORTRAIT_INVERTED' ? 'V-270' : 'V';
        badge.textContent = `HUB ${currentVersionStr} [${orientStr}]`;
    }
}

function showOtaBanner(title, desc, isSuccess = false) {
    const banner = document.getElementById('ota-banner');
    const titleEl = document.getElementById('ota-title');
    const descEl = document.getElementById('ota-desc');
    if (!banner) return;

    if (titleEl && title) titleEl.textContent = title;
    if (descEl && desc) descEl.textContent = desc;

    if (isSuccess) {
        banner.classList.add('success');
    } else {
        banner.classList.remove('success');
    }
    banner.classList.remove('hidden');
}

function hideOtaBanner() {
    const banner = document.getElementById('ota-banner');
    if (banner) banner.classList.add('hidden');
}

async function initialize() {
    try {
        const res = await fetch('/api/config');
        const config = await res.json();
        if (config.screenId && !screenId) {
            screenId = config.screenId;
        }
        if (config.orientation) {
            applyBrowserOrientation(config.orientation);
            console.log(`[config] Orientación inicial local: ${activeOrientation}`);
        }
        if (config.version || config.commit) {
            updateVersionBadge(config.version || config.commit, activeOrientation);
        }
    } catch (e) {
        console.warn('No se pudo obtener config de pantalla:', e);
    }

    if (!screenId) {
        standby.innerHTML = '<div style="color:#ef4444; font-size:1.6rem; text-align:center;">Falta SCREEN_ID<br><small style="color:#94a3b8; font-size:1rem;">Configura la variable o usa ?screenId=</small></div>';
        return;
    }

    // Ocultar standby y activar layout simultáneo
    standby.classList.add('hidden');

    const urlParams = new URLSearchParams(window.location.search);
    const forcedGame = urlParams.get('game');
    
    // 1. Cargar juego arcade en el marco de la izquierda/arriba
    loadGame(forcedGame || 'outrun');

    // 2. Iniciar lista de videos y reproducción local en el marco de la derecha/abajo
    await syncLocalPlaylist();
    if (videoPlaylist.length > 0) {
        playCurrentVideo();
    }
    playlistSyncInterval = setInterval(syncLocalPlaylist, 30000);

    // Ajustar escalas
    setTimeout(autoScaleVideo, 200);

    // 3. Consultar programación periódica
    checkSchedule();
    setInterval(checkSchedule, POLL_INTERVAL);

    // 4. SSE para sincronización en tiempo real
    const eventSource = new EventSource('/api/sync-stream');
    eventSource.onmessage = (event) => {
        if (event.data === 'sync') {
            console.log('[SSE] Alerta de sincronización recibida');
            checkSchedule();
            syncLocalPlaylist();
        } else if (event.data === 'identify') {
            console.log('[SSE] Alerta de identificación');
            showIdentifyIndicator();
        } else if (event.data === 'power_off') {
            console.log('[SSE] Modo reposo / pantalla apagada');
            setScreenSleepMode(true);
        } else if (event.data === 'power_on') {
            console.log('[SSE] Pantalla encendida');
            setScreenSleepMode(false);
        } else if (event.data === 'rotate' || (typeof event.data === 'string' && event.data.startsWith('orientation:'))) {
            const newOrient = event.data.startsWith('orientation:')
                ? event.data.slice('orientation:'.length)
                : activeOrientation;
            console.log(`[SSE] Rotación instantánea recibida: ${newOrient}`);
            applyBrowserOrientation(newOrient);
        } else if (typeof event.data === 'string' && event.data.startsWith('volume:')) {
            const parsedVol = Number(event.data.slice('volume:'.length));
            if (Number.isFinite(parsedVol)) {
                screenAudioVolume = Math.max(0, Math.min(100, Math.round(parsedVol)));
                console.log(`[SSE] Volumen TV actualizado: ${screenAudioVolume}%`);
                syncScreenAudioState();
            }
        } else if (event.data === 'updating') {
            console.log('[SSE] Actualización de software en curso...');
            showOtaBanner('ACTUALIZANDO SISTEMA (OTA)', 'Descargando última versión de GitHub origin/main...');
            const badge = document.getElementById('version-text');
            if (badge) badge.textContent = 'ACTUALIZANDO...';
        } else if (event.data === 'updated') {
            console.log('[SSE] Software actualizado exitosamente, recargando...');
            showOtaBanner('¡ACTUALIZACIÓN EXITOSA!', 'Software instalado correctamente. Reiniciando pantalla...', true);
            setTimeout(() => window.location.reload(), 1800);
        }
    };
    eventSource.onerror = (err) => {
        console.warn('[SSE] EventSource error', err);
    };
}

function setScreenSleepMode(sleep) {
    const overlay = document.getElementById('sleep-overlay');
    const video = document.getElementById('video-player');
    if (overlay) {
        if (sleep) {
            overlay.classList.remove('hidden');
            if (video) video.pause();
        } else {
            overlay.classList.add('hidden');
            if (video && video.src) video.play().catch(() => {});
        }
    }
}

async function checkSchedule() {
    if (!screenId) return;

    const urlParams = new URLSearchParams(window.location.search);
    const forcedGame = urlParams.get('game');
    if (forcedGame) {
        loadGame(forcedGame);
        return;
    }

    try {
        const res = await fetch(`${PORTAL_URL}/api/public/screens/${screenId}/current`);
        if (!res.ok) throw new Error(`Portal respondió status ${res.status}`);
        const data = await res.json();

        // Respetar tanto el apagado manual del Portal (displayState === 'OFF') como el horario programado
        const portalDisplayOff =
            String(data.displayState || (data.power && data.power.displayState) || '').toUpperCase() === 'OFF';
        if (portalDisplayOff || data.scheduledPowerOff || (data.power && data.power.autoPowerEnabled && data.power.shouldBeOn === false)) {
            setScreenSleepMode(true);
            return;
        } else if (!portalDisplayOff && data.power && data.power.shouldBeOn === true) {
            setScreenSleepMode(false);
        }

        // Sincronizar permiso de audio y volumen en pantalla TV desde el Portal (por defecto false = silenciado)
        if (typeof data.audioEnabled === 'boolean') {
            screenAudioEnabled = data.audioEnabled;
        } else {
            screenAudioEnabled = false;
        }
        if (typeof data.audioVolume === 'number' && Number.isFinite(data.audioVolume)) {
            screenAudioVolume = Math.max(0, Math.min(100, Math.round(data.audioVolume)));
        }
        syncScreenAudioState();

        // Sincronizar orientación con el Portal al instante en el navegador (0°/90°/180°/270°)
        if (data.orientation) {
            const rawOrient = String(data.orientation).toUpperCase();
            const portalOrientation =
                rawOrient === 'LANDSCAPE' ||
                rawOrient === 'LANDSCAPE_INVERTED' ||
                rawOrient === 'PORTRAIT_INVERTED'
                    ? rawOrient
                    : 'PORTRAIT';
            if (activeOrientation !== portalOrientation) {
                applyBrowserOrientation(portalOrientation);
            }
        }

        // Si el cliente está inactivo o suspendido, no mostrar ni videos ni juegos
        if (data.inactive || data.clientActive === false) {
            if (videoPlayer && !videoPlayer.paused) {
                videoPlayer.pause();
            }
            if (gameFrame && gameFrame.src && !gameFrame.src.includes('about:blank')) {
                currentUrl = 'about:blank';
                gameFrame.src = 'about:blank';
            }
            standby.classList.remove('hidden');
            const statusEl = document.getElementById('standby-status');
            if (statusEl) {
                statusEl.innerHTML = `<span style="color:#ef4444; font-weight:bold; font-size:1.4rem; letter-spacing:1px;">PANTALLA FUERA DE SERVICIO</span><br><small style="color:#94a3b8; font-size:1rem; margin-top:8px; display:inline-block;">${data.message || 'Cliente suspendido o plan inactivo'}</small>`;
            }
            return;
        }

        // Si estaba en standby por suspensión y volvió a activarse:
        if (!standby.classList.contains('hidden') && screenId) {
            standby.classList.add('hidden');
            const statusEl = document.getElementById('standby-status');
            if (statusEl) statusEl.textContent = 'Iniciando pantalla...';
            if (!currentUrl || currentUrl === 'about:blank') {
                loadGame(forcedGame || 'outrun');
            }
            if (videoPlaylist.length > 0 && videoPlayer && videoPlayer.paused) {
                playCurrentVideo();
            }
        }

        // Procesar próximos juegos para el overlay de ranking
        if (data.upcoming && data.upcoming.length > 0) {
            const gamesMap = {};
            data.upcoming.forEach(item => {
                if (item.type === 'game') {
                    if (!gamesMap[item.name]) gamesMap[item.name] = [];
                    const d = new Date(item.startDate);
                    const now = new Date();
                    let timeString = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    if (d.toDateString() !== now.toDateString()) {
                        const dateString = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
                        timeString = `${dateString}, ${timeString}`;
                    }
                    if (!gamesMap[item.name].includes(timeString)) {
                        gamesMap[item.name].push(timeString);
                    }
                }
            });

            upcomingGamesData = Object.keys(gamesMap).map(name => ({
                name: name,
                time: gamesMap[name].join(' / ')
            }));
        } else {
            upcomingGamesData = [];
        }

        // Si hay un juego específico programado en este bloque
        if (data.type === 'game') {
            hasActiveGame = true;
            const gameUrl = data.url || getTargetGameUrl('outrun');
            if (currentUrl !== gameUrl) {
                currentUrl = gameUrl;
                cachedRanking = null;
                isGameAdPlaying = false;
                isGameSessionActive = false;
                gameFrame.src = gameUrl;
                gameFrame.onload = () => {
                    requestRankingFromGame();
                    [50, 200, 600].forEach(delay => {
                        setTimeout(() => {
                            if (gameFrame && gameFrame.contentWindow) {
                                try { gameFrame.contentWindow.postMessage({ type: 'RESCALE' }, '*'); } catch (_) {}
                            }
                        }, delay);
                    });
                };
            }
            updateLayoutMode();
        } else {
            // Sin juego asignado (solo video o standby): descargar iframe y centrar video si hay
            hasActiveGame = false;
            if (currentUrl && currentUrl !== 'about:blank') {
                currentUrl = 'about:blank';
                gameFrame.src = 'about:blank';
            }
            updateLayoutMode();
        }

    } catch (err) {
        console.warn('Error consultando programación del portal:', err.message);
    }
}

// Identificación
let identifyTimeout = null;
function showIdentifyIndicator() {
    const indicator = document.getElementById('identify-indicator');
    if (indicator) {
        indicator.classList.remove('hidden');
        if (identifyTimeout) clearTimeout(identifyTimeout);
        identifyTimeout = setTimeout(() => {
            indicator.classList.add('hidden');
        }, 5000);
    }
}

// Escuchar mensajes del juego en iframe (ranking, cache, blob)
window.addEventListener('message', async (event) => {
    if (!event.data) return;

    if (event.data.type === 'RANKING_UPDATE') {
        if (Array.isArray(event.data.ranking)) {
            cachedRanking = event.data.ranking;
            if (event.data.slug) {
                currentGameSlug = event.data.slug;
                try {
                    localStorage.setItem(`${event.data.slug}-ranking`, JSON.stringify(cachedRanking));
                } catch (_) {}
            }
            if (videoRankingOverlay && !videoRankingOverlay.classList.contains('hidden')) {
                renderRankingOverlay();
            }
        }
    } else if (event.data.type === 'GET_AD_VIDEO') {
        let adUrl = null;
        if (videoPlaylist && videoPlaylist.length > 0) {
            const rawFilename = videoPlaylist[videoIndex % videoPlaylist.length] || '';
            const filename = rawFilename.split('/').pop();
            const baseUrl = VIDEO_SERVER_URL || window.location.origin;
            adUrl = `${baseUrl}/videos/${screenId}/${encodeURIComponent(filename)}`;
        }
        if (gameFrame && gameFrame.contentWindow) {
            gameFrame.contentWindow.postMessage({
                type: 'AD_VIDEO_RESPONSE',
                videoUrl: adUrl,
                screenId: screenId,
                audioEnabled: screenAudioEnabled && screenAudioVolume > 0,
                audioVolume: screenAudioVolume
            }, '*');
            gameFrame.contentWindow.postMessage({
                type: 'SET_SCREEN_AUDIO',
                enabled: screenAudioEnabled && screenAudioVolume > 0,
                volume: screenAudioVolume
            }, '*');
        }
    } else if (event.data.type === 'GAME_AD_START') {
        console.log('[screen] Minijuego inició video publicitario: pausando reproductor TV lateral');
        isGameAdPlaying = true;
        if (videoPlayer) {
            videoPlayer.pause();
            videoPlayer.muted = true;
        }
    } else if (event.data.type === 'GAME_AD_END') {
        console.log('[screen] Minijuego terminó video publicitario');
        isGameAdPlaying = false;
        const sleepOverlay = document.getElementById('sleep-overlay');
        const isSleeping = sleepOverlay && !sleepOverlay.classList.contains('hidden');
        // Si no arrancó partida activa, reanudar TV lateral inmediatamente
        if (!isSleeping && !isGameSessionActive && videoPlayer && videoPlaylist.length > 0) {
            videoPlayer.muted = !screenAudioEnabled;
            if (videoPlayer.paused) {
                videoPlayer.play().catch(e => console.warn('Error reanudando video lateral:', e));
            }
        }
    } else if (event.data.type === 'GAME_PLAY_START') {
        // En RPi 5 (sin decodificador H.264 por hardware), pausar decodificación CPU del video lateral
        // manteniendo el fotograma publicitario visible para dedicar 100% CPU/GPU a 60fps fluidos del juego
        isGameSessionActive = true;
        if (videoPlayer) {
            videoPlayer.muted = true;
            if (!videoPlayer.paused) videoPlayer.pause();
        }
    } else if (event.data.type === 'GAME_PLAY_END') {
        isGameSessionActive = false;
        const sleepOverlay = document.getElementById('sleep-overlay');
        const isSleeping = sleepOverlay && !sleepOverlay.classList.contains('hidden');
        if (!isSleeping && !isGameAdPlaying && videoPlayer && videoPlaylist.length > 0) {
            videoPlayer.muted = !screenAudioEnabled;
            if (videoPlayer.paused) {
                videoPlayer.play().catch(e => console.warn('Error reanudando video lateral:', e));
            }
        }
    } else if (event.data.type === 'FETCH_LOCAL_CACHE') {
        const sId = event.data.screenId || screenId;
        if (!sId) return;
        try {
            const cacheRes = await fetch(`/api/cache/${sId}`);
            if (cacheRes.ok) {
                const cacheData = await cacheRes.json();
                if (gameFrame && gameFrame.contentWindow) {
                    gameFrame.contentWindow.postMessage({
                        type: 'LOCAL_CACHE_RESPONSE',
                        data: cacheData
                    }, '*');
                }
            }
        } catch (e) {
            console.warn('[screen] Error obteniendo cache para iframe:', e);
        }
    } else if (event.data.type === 'FETCH_VIDEO_BLOB') {
        const { screenId: sId, filename } = event.data;
        if (!sId || !filename) return;
        try {
            const res = await fetch(`/videos/${sId}/${encodeURIComponent(filename)}`);
            if (res.ok) {
                const buffer = await res.arrayBuffer();
                if (gameFrame && gameFrame.contentWindow) {
                    gameFrame.contentWindow.postMessage({
                        type: 'VIDEO_BLOB_RESPONSE',
                        filename: filename,
                        buffer: buffer,
                        mime: res.headers.get('Content-Type') || 'video/mp4'
                    }, '*', [buffer]);
                }
            }
        } catch (e) {
            console.warn('[screen] Error obteniendo video blob para iframe:', e);
        }
    }
});

// Inicializar pantalla
initialize();
