const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const playerNickElement = document.getElementById('player-nick');
const livesCountElement = document.getElementById('lives-count');
const singleHudLeft = document.getElementById('single-hud-left');
const livesContainer = document.getElementById('lives-container');
const mpScoreBar = document.getElementById('mp-score-bar');
const gameOverOverlay = document.getElementById('game-over-overlay');
const waitingOverlay = document.getElementById('waiting-overlay');
const lobbyPanel = document.getElementById('lobby-panel');
const lobbyRoster = document.getElementById('lobby-roster');
const lobbyCountdownEl = document.getElementById('lobby-countdown');
const mpPodiumContainer = document.getElementById('mp-podium-container');
const mpPodiumList = document.getElementById('mp-podium-list');
const mainScreen = document.getElementById('main-screen');
const rankingList = document.getElementById('ranking-list');
const videoRankingList = document.getElementById('video-ranking-list');
const qrContainer = document.getElementById('qrcode');
const iceRouteElement = document.getElementById('ice-route');

const adVideoOverlay = document.getElementById('ad-video-overlay');
const adVideoPlayer = document.getElementById('ad-video-player');
const adCountdown = document.getElementById('ad-countdown');
const adPilotName = document.getElementById('ad-pilot-name');
let cachedAdVideoUrl = null;
let adVideoPromise = null;

// Cache de escrituras DOM del HUD (evita mutaciones innecesarias a 60fps en RPi 5)
const _hudCache = {};
function setHudText(el, key, text) {
    if (!el || _hudCache[key] === text) return;
    _hudCache[key] = text;
    el.textContent = text;
}
function setPlayerNickHud(text, color = '') {
    if (!playerNickElement) return;
    if (_hudCache.playerNick !== text) {
        _hudCache.playerNick = text;
        playerNickElement.textContent = text;
    }
    if (_hudCache.playerNickColor !== color) {
        _hudCache.playerNickColor = color;
        playerNickElement.style.color = color;
    }
}

// Retro Arcade Snake Web Audio API Synthesizer
class SnakeAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.adMuted = false;
    }

    init() {
        if (this.adMuted || (typeof GameState !== 'undefined' && GameState.adPlaying)) return;
        if (!this.ctx) {
            try {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (!AudioContext) return;
                this.ctx = new AudioContext();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.45, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
            } catch (e) {
                console.warn('Audio no soportado:', e);
            }
        }
        this.resume();
    }

    setMutedForAd(muted) {
        this.adMuted = Boolean(muted);
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            if (this.masterGain) {
                this.masterGain.gain.cancelScheduledValues(now);
                this.masterGain.gain.setValueAtTime(this.adMuted ? 0 : 0.45, now);
            }
            if (this.adMuted) {
                if (this.ctx.state === 'running') {
                    this.ctx.suspend().catch(() => {});
                }
            } else {
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume().then(() => this.updateUI()).catch(() => {});
                }
            }
        } catch (e) {}
    }

    resume() {
        if (this.adMuted || (typeof GameState !== 'undefined' && GameState.adPlaying)) return;
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().then(() => this.updateUI()).catch(() => {});
        } else if (this.ctx && this.ctx.state === 'running' && this._uiRunning !== true) {
            this.updateUI();
        }
    }

    updateUI() {
        const isRunning = Boolean(this.ctx && this.ctx.state === 'running');
        if (this._uiRunning === isRunning) return;
        this._uiRunning = isRunning;
        const btn = document.getElementById('audio-toggle-btn');
        if (!btn) return;
        if (isRunning) {
            btn.textContent = '🔊 AUDIO: ON';
            btn.classList.remove('muted');
        } else {
            btn.textContent = '🔇 CLIC AUDIO';
            btn.classList.add('muted');
        }
    }

    playBeep() {
        if (this.adMuted || GameState.adPlaying) return;
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(587.33, t);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.08);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.08);
        } catch (e) {}
    }

    playEat() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('eat');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(523.25, t);
            osc.frequency.linearRampToValueAtTime(783.99, t + 0.08);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.08);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.08);
        } catch (e) {}
    }

    playBonus() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('bonus');
        if (!this.ctx) return;
        this.resume();
        try {
            const notes = [523.25, 659.25, 783.99, 1046.5];
            const t = this.ctx.currentTime;
            notes.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, t + idx * 0.05);
                gain.gain.setValueAtTime(0.24, t + idx * 0.05);
                gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.05 + 0.1);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t + idx * 0.05);
                osc.stop(t + idx * 0.05 + 0.11);
            });
        } catch (e) {}
    }

    playTurn() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(420, t);
            gain.gain.setValueAtTime(0.16, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.03);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.03);
        } catch (e) {}
    }

    playDie() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('die');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(260, t);
            osc.frequency.linearRampToValueAtTime(55, t + 0.35);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.35);
        } catch (e) {}
    }

    playStart() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('start');
        if (!this.ctx) return;
        this.resume();
        const notes = [392, 523.25, 659.25];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t + idx * 0.08);
            gain.gain.setValueAtTime(0.26, t + idx * 0.08);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.08 + 0.12);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.08);
            osc.stop(t + idx * 0.08 + 0.13);
        });
    }

    playGameOver() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('gameover');
        if (!this.ctx) return;
        this.resume();
        const notes = [392, 329.63, 261.63, 196];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t + idx * 0.15);
            gain.gain.setValueAtTime(0.28, t + idx * 0.15);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.15 + 0.18);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.15);
            osc.stop(t + idx * 0.15 + 0.2);
        });
    }
}
const audio = new SnakeAudio();

function broadcastSFX(sound, param = null) {
    if (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo)) return;
    if (typeof dataChannels === 'undefined') return;
    const payload = JSON.stringify({ type: 'sfx', sound, param });
    dataChannels.forEach(ch => {
        if (ch && ch.readyState === 'open') {
            try { ch.send(payload); } catch (e) {}
        }
    });
}

// Desbloqueo y gestión global de audio en cualquier interacción
['pointerdown', 'click', 'keydown', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, () => {
        if (typeof GameState !== 'undefined' && GameState.adPlaying) return;
        if (!audio.ctx) audio.init();
        else audio.resume();
    }, { passive: true });
});

// Configuration (Resolución HD 400x320 con celdas de 20px)
const GRID_SIZE = 20;
const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 320;
const COLS = CANVAS_WIDTH / GRID_SIZE; // 20 columnas lógicas
const ROWS = CANVAS_HEIGHT / GRID_SIZE; // 16 filas lógicas
const MATRIX_GREEN = '#3dff8a';
const INITIAL_GAME_SPEED = 150; // Velocidad más suave y controlable (150ms por casilla)
const MIN_GAME_SPEED = 75;      // Límite máximo de velocidad tras comer manzanas
const MAX_PARTICLES = 30;       // Límite de partículas para fluidez en Raspberry Pi 5 1GB
const LOBBY_COUNTDOWN_SECONDS = 15;
const SURVIVAL_BONUS = 500;
const INITIAL_LIVES = 5;

// Paleta Oficial Multijugador MyPlayAd (1-4P)
const PLAYER_PALETTE = [
    { slot: 0, tag: 'P1', hex: '#3dff8a', head: '#00e676', rgbStart: [61, 255, 138], rgbEnd: [6, 120, 85], pulse: '#00f5d4' },
    { slot: 1, tag: 'P2', hex: '#ffb703', head: '#ffc42e', rgbStart: [255, 183, 3], rgbEnd: [145, 82, 0], pulse: '#fff176' },
    { slot: 2, tag: 'P3', hex: '#00e5ff', head: '#33ecff', rgbStart: [0, 229, 255], rgbEnd: [0, 96, 135], pulse: '#ffffff' },
    { slot: 3, tag: 'P4', hex: '#ff4d94', head: '#ff70a9', rgbStart: [255, 77, 148], rgbEnd: [138, 18, 72], pulse: '#ffb3d1' }
];

const SPAWN_CONFIGS = [
    { head: { x: 4, y: 3 }, dir: { x: 1, y: 0 } },                       // P1: top-left moving right
    { head: { x: COLS - 5, y: ROWS - 4 }, dir: { x: -1, y: 0 } },        // P2: bottom-right moving left
    { head: { x: COLS - 4, y: 4 }, dir: { x: 0, y: 1 } },                // P3: top-right moving down
    { head: { x: 3, y: ROWS - 5 }, dir: { x: 0, y: -1 } }                // P4: bottom-left moving up
];

// Cache estático de fondo, rejilla y retículo (0 asignaciones de gradiente por frame)
let staticBgCanvas = null;
function getStaticBgCanvas() {
    if (staticBgCanvas) return staticBgCanvas;
    const off = document.createElement('canvas');
    off.width = CANVAS_WIDTH;
    off.height = CANVAS_HEIGHT;
    const octx = off.getContext('2d', { alpha: false }) || off.getContext('2d');

    const bgGrad = octx.createRadialGradient(
        CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 40,
        CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_WIDTH * 0.68
    );
    bgGrad.addColorStop(0, '#0d2217');
    bgGrad.addColorStop(0.65, '#06120b');
    bgGrad.addColorStop(1, '#020604');
    octx.fillStyle = bgGrad;
    octx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Rejilla cibernética sutil dentro de la arena jugable
    octx.strokeStyle = 'rgba(61, 255, 138, 0.055)';
    octx.lineWidth = 1;
    octx.beginPath();
    for (let c = 1; c < COLS - 1; c++) {
        const gx = c * GRID_SIZE;
        octx.moveTo(gx, GRID_SIZE);
        octx.lineTo(gx, CANVAS_HEIGHT - GRID_SIZE);
    }
    for (let r = 1; r < ROWS - 1; r++) {
        const gy = r * GRID_SIZE;
        octx.moveTo(GRID_SIZE, gy);
        octx.lineTo(CANVAS_WIDTH - GRID_SIZE, gy);
    }
    octx.stroke();

    // Micro-nodos cibernéticos en intersecciones
    octx.fillStyle = 'rgba(61, 255, 138, 0.16)';
    for (let c = 1; c < COLS - 1; c++) {
        for (let r = 1; r < ROWS - 1; r++) {
            octx.fillRect(c * GRID_SIZE - 1, r * GRID_SIZE - 1, 2, 2);
        }
    }

    // Retículo táctico central en el fondo
    const cx = CANVAS_WIDTH / 2;
    const cy = CANVAS_HEIGHT / 2;
    octx.strokeStyle = 'rgba(61, 255, 138, 0.04)';
    octx.lineWidth = 1.2;
    octx.beginPath();
    octx.arc(cx, cy, 52, 0, Math.PI * 2);
    octx.arc(cx, cy, 26, 0, Math.PI * 2);
    octx.moveTo(cx - 65, cy); octx.lineTo(cx - 40, cy);
    octx.moveTo(cx + 40, cy); octx.lineTo(cx + 65, cy);
    octx.moveTo(cx, cy - 65); octx.lineTo(cx, cy - 40);
    octx.moveTo(cx, cy + 40); octx.lineTo(cx, cy + 65);
    octx.stroke();

    staticBgCanvas = off;
    return staticBgCanvas;
}

// Game state encapsulation
const GameState = {
    snakes: [],
    foods: [],
    bonusFood: null,
    bonusTimer: 0,
    foodsEaten: 0,
    particles: [],
    floatingTexts: [],
    screenShake: 0,
    score: 0,
    highScore: 0,
    lives: INITIAL_LIVES,
    isMultiplayer: false,
    inLobby: false,
    deathCounter: 0,
    gameRunning: false,
    running: false,
    isDemo: false,
    paused: false,
    gameOver: false,
    victory: false,
    adPlaying: false,
    isRespawning: false,
    lastTime: 0,
    lastFrameTime: 0,
    gameSpeed: INITIAL_GAME_SPEED,
    currentNickname: 'Player',
    roomId: Math.random().toString(36).substring(2, 6).toUpperCase()
};

// WebRTC & Signaling (per-playerId Maps)
const peerConnections = new Map();
const dataChannels = new Map();
const pendingCandidates = new Map();
const lobbyPlayers = new Map();
let lobbyCountdown = LOBBY_COUNTDOWN_SECONDS;
let lobbyTimerInterval = null;
let socket;

// ==========================================
// 📺 Sistema de Publicidad Pre-Juego
// ==========================================
function broadcastToControllers(msg) {
    const payload = JSON.stringify(msg);
    dataChannels.forEach(dc => {
        if (dc && dc.readyState === 'open') {
            try { dc.send(payload); } catch (_) {}
        }
    });
}

function broadcastGameStart() {
    const sentIds = new Set();
    lobbyPlayers.forEach((p, pid) => {
        const dc = dataChannels.get(pid);
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'game_start',
                    slot: p.slot,
                    color: p.color
                }));
                sentIds.add(pid);
            } catch (_) {}
        }
    });
    dataChannels.forEach((dc, pid) => {
        if (!sentIds.has(pid) && dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'game_start',
                    slot: 0,
                    color: PLAYER_PALETTE[0].hex
                }));
            } catch (_) {}
        }
    });
}

function requestAdVideo() {
    if (!cachedAdVideoUrl) {
        try {
            const urlAd = new URLSearchParams(window.location.search).get('adVideo');
            if (urlAd) cachedAdVideoUrl = decodeURIComponent(urlAd);
        } catch (_) {}
    }
    if (cachedAdVideoUrl) return Promise.resolve(cachedAdVideoUrl);
    if (adVideoPromise) return adVideoPromise;

    adVideoPromise = new Promise((resolve) => {
        if (cachedAdVideoUrl) return resolve(cachedAdVideoUrl);

        const sId = new URLSearchParams(window.location.search).get('screenId');
        const isDev = typeof window !== 'undefined' && (
            window.location.hostname.includes('dev') ||
            window.location.hostname.includes('staging') ||
            window.location.hostname.includes('test')
        );
        const videoServer = (typeof CONFIG !== 'undefined' && CONFIG.VIDEO_SERVER_URL)
            ? CONFIG.VIDEO_SERVER_URL
            : (isDev ? 'https://dev-videos.myplayad.com' : 'https://videos.myplayad.com');

        let settled = false;
        const finalize = (url) => {
            if (settled) return;
            settled = true;
            if (url) {
                cachedAdVideoUrl = url;
            } else {
                adVideoPromise = null;
            }
            resolve(cachedAdVideoUrl || null);
        };

        const msgHandler = (event) => {
            if (event.data && event.data.type === 'AD_VIDEO_RESPONSE') {
                window.removeEventListener('message', msgHandler);
                finalize(event.data.videoUrl || null);
            }
        };
        window.addEventListener('message', msgHandler);

        if (window.parent && window.parent !== window) {
            try { window.parent.postMessage({ type: 'GET_AD_VIDEO' }, '*'); } catch (_) {}
        }

        if (sId) {
            fetch(`${videoServer}/api/videos/${sId}`)
                .then(r => r.ok ? r.json() : null)
                .then(d => {
                    if (d && d.videos && d.videos.length > 0) {
                        const rawName = d.videos[0] || '';
                        const cleanName = rawName.split('/').pop();
                        const fullUrl = `${videoServer}/videos/${sId}/${encodeURIComponent(cleanName)}`;
                        finalize(fullUrl);
                    }
                })
                .catch(() => {});
        }

        setTimeout(() => {
            window.removeEventListener('message', msgHandler);
            finalize(cachedAdVideoUrl || null);
        }, 1200);
    });

    return adVideoPromise;
}

window.addEventListener('message', (event) => {
    if (!event.data) return;
    if (event.data.type === 'AD_VIDEO_RESPONSE') {
        if (event.data.videoUrl) {
            cachedAdVideoUrl = event.data.videoUrl;
        }
    }
});

function playPreGameAdThenStart(nickname, startGameCallback) {
    if (GameState.adPlaying) return;

    // Congelar inmediatamente el juego y silenciar todo audio del juego para no mezclarse con la publicidad
    GameState.adPlaying = true;
    GameState.isDemo = false;
    GameState.gameRunning = false;
    GameState.running = false;
    GameState.paused = true;
    audio.setMutedForAd(true);

    if (waitingOverlay) waitingOverlay.classList.add('hidden');
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

    const startDirectlyWithoutAd = () => {
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        broadcastGameStart();
        startGameCallback();
    };

    if (!adVideoOverlay || !adVideoPlayer) {
        startDirectlyWithoutAd();
        return;
    }

    const startAdPlayback = (videoUrl) => {
        if (!videoUrl) {
            console.log('[ad] No hay video publicitario configurado. Arrancando partida de una.');
            startDirectlyWithoutAd();
            return;
        }

        // SOLO avisar al celular si REALMENTE hay un video publicitario válido para reproducir
        broadcastToControllers({ type: 'ad_playing', nickname: nickname });

        GameState.adPlaying = true;
        setHudText(adPilotName, 'adPilotName', `PILOTO: ${(nickname || 'VIPER').toUpperCase()}`);
        setHudText(adCountdown, 'adCountdown', 'INICIANDO...');
        adVideoOverlay.classList.remove('hidden');

        // Latido continuo para mantener vivo WebRTC / NAT en móviles durante el video
        let adHeartbeatInterval = setInterval(() => {
            if (!GameState.adPlaying) {
                clearInterval(adHeartbeatInterval);
                return;
            }
            broadcastToControllers({ type: 'ad_heartbeat', t: Date.now() });
        }, 2000);

        if (window.parent && window.parent !== window) {
            try { window.parent.postMessage({ type: 'GAME_AD_START' }, '*'); } catch (_) {}
        }

        let adFinished = false;
        let safetyTimer = null;

        const finishAd = () => {
            if (adFinished) return;
            adFinished = true;
            if (safetyTimer) clearTimeout(safetyTimer);
            if (adHeartbeatInterval) clearInterval(adHeartbeatInterval);

            adVideoPlayer.onended = null;
            adVideoPlayer.onerror = null;
            adVideoPlayer.ontimeupdate = null;

            try {
                adVideoPlayer.pause();
                adVideoPlayer.muted = true;
                adVideoPlayer.removeAttribute('src');
                adVideoPlayer.load();
            } catch (_) {}

            adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);

            if (window.parent && window.parent !== window) {
                try { window.parent.postMessage({ type: 'GAME_AD_END' }, '*'); } catch (_) {}
            }

            broadcastGameStart();
            startGameCallback();
        };

        const abortAd = () => {
            if (adFinished) return;
            adFinished = true;
            if (safetyTimer) clearTimeout(safetyTimer);
            if (adHeartbeatInterval) clearInterval(adHeartbeatInterval);

            adVideoPlayer.onended = null;
            adVideoPlayer.onerror = null;
            adVideoPlayer.ontimeupdate = null;

            try {
                adVideoPlayer.pause();
                adVideoPlayer.muted = true;
                adVideoPlayer.removeAttribute('src');
                adVideoPlayer.load();
            } catch (_) {}

            adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);

            if (window.parent && window.parent !== window) {
                try { window.parent.postMessage({ type: 'GAME_AD_END' }, '*'); } catch (_) {}
            }
        };

        window._finishCurrentAd = finishAd;
        window._abortCurrentAd = abortAd;

        adVideoPlayer.onended = finishAd;
        adVideoPlayer.onerror = (err) => {
            console.warn('[ad] Error en video publicitario, omitiendo:', err);
            finishAd();
        };

        adVideoPlayer.ontimeupdate = () => {
            if (adVideoPlayer.duration && !isNaN(adVideoPlayer.duration)) {
                const remaining = Math.max(0, Math.ceil(adVideoPlayer.duration - adVideoPlayer.currentTime));
                setHudText(adCountdown, 'adCountdown', `JUEGO EN: ${remaining}s`);
            }
        };

        adVideoPlayer.src = videoUrl;
        adVideoPlayer.currentTime = 0;
        adVideoPlayer.muted = (window.__MYPLAYAD_SCREEN_AUDIO_ENABLED === false);

        const p = adVideoPlayer.play();
        if (p !== undefined) {
            p.catch(() => {
                console.warn('[ad] Autoplay con audio bloqueado, reintentando silenciado...');
                adVideoPlayer.muted = true;
                adVideoPlayer.play().catch(finishAd);
            });
        }

        safetyTimer = setTimeout(finishAd, 35000);
    };

    requestAdVideo().then((videoUrl) => {
        if (!GameState.adPlaying) return;
        startAdPlayback(videoUrl);
    });
}

const signalingState = {
    shouldReconnect: true,
    manualClose: false,
    reconnectAttempts: 0,
    reconnectTimer: null,
    baseDelay: 1000,
    maxAttempts: 8
};

const configuration = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

function getIceConfig() {
    const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    const turnPublicIp = localStorage.getItem('TURN_PUBLIC_IP');
    let turnUser = localStorage.getItem('TURN_USER') || 'game';
    if (turnUser === 'user') turnUser = 'game';
    const turnPass = localStorage.getItem('TURN_PASS') || 'changeme';

    if (turnPublicIp && turnUser && turnPass) {
        iceServers.push({
            urls: [
                `turn:${turnPublicIp}:3478?transport=udp`,
                `turn:${turnPublicIp}:3478?transport=tcp`,
                `turn:${turnPublicIp}:5349?transport=udp`,
                `turn:${turnPublicIp}:5349?transport=tcp`
            ],
            username: turnUser,
            credential: turnPass
        });
    }

    return { iceServers };
}

function loadTurnParams() {
    const urlParams = new URLSearchParams(window.location.search);
    const turnIp = urlParams.get('turn_ip');
    const turnUser = urlParams.get('turn_user');
    const turnPass = urlParams.get('turn_pass');

    if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
    if (turnUser) localStorage.setItem('TURN_USER', turnUser);
    if (turnPass) localStorage.setItem('TURN_PASS', turnPass);
}

window.addEventListener('load', loadTurnParams);

function setIceRouteText(text) {
    setHudText(iceRouteElement, 'iceRoute', `ICE: ${text}`);
}

function getIceRouteType(stats) {
    let selectedPair = null;
    let localCandidate = null;
    let remoteCandidate = null;

    stats.forEach(report => {
        if (report.type === 'candidate-pair' && (report.selected || report.state === 'succeeded' || report.selectedCandidatePairId)) {
            selectedPair = report;
        }
    });

    if (!selectedPair) {
        stats.forEach(report => {
            if (report.type === 'candidate-pair' && report.state === 'succeeded') {
                selectedPair = report;
            }
        });
    }

    if (selectedPair) {
        stats.forEach(report => {
            if (report.type === 'local-candidate' && report.id === selectedPair.localCandidateId) {
                localCandidate = report;
            }
            if (report.type === 'remote-candidate' && report.id === selectedPair.remoteCandidateId) {
                remoteCandidate = report;
            }
        });
    }

    const types = [localCandidate?.candidateType, remoteCandidate?.candidateType].filter(Boolean);
    if (types.includes('relay')) return 'relay';
    if (types.includes('srflx')) return 'srflx';
    if (types.includes('host')) return 'host';
    return types[0] || 'unknown';
}

async function refreshIceRoute(pc) {
    if (!pc) return;
    try {
        const stats = await pc.getStats();
        const routeType = getIceRouteType(stats);
        setIceRouteText(routeType);
    } catch (err) {
        console.warn('Error obteniendo ICE stats:', err);
    }
}

function loadRanking() {
    const ranking = JSON.parse(localStorage.getItem('snake-ranking')) || [];
    const top5 = ranking.slice(0, 5);
    if (top5.length > 0) {
        GameState.highScore = top5[0].score;
        setHudText(highScoreElement, 'highScore', `HI: ${GameState.highScore.toString().padStart(3, '0')}`);
    }
    displayRanking(ranking);

    if (window.parent && window.parent !== window) {
        try {
            window.parent.postMessage({
                type: 'RANKING_UPDATE',
                slug: 'snake',
                ranking: top5
            }, '*');
        } catch (_) {}
    }
}

function saveRanking(newScore, nickname) {
    let ranking = JSON.parse(localStorage.getItem('snake-ranking')) || [];
    ranking.push({ name: nickname, score: newScore, date: new Date().toLocaleDateString() });
    ranking.sort((a, b) => b.score - a.score);
    ranking = ranking.slice(0, 5); 
    localStorage.setItem('snake-ranking', JSON.stringify(ranking));
    loadRanking();
}

function displayRanking(ranking) {
    const listHtml = ranking.slice(0, 5).map((entry, index) => 
        `<li style="list-style: none; margin: 2px 0;">${index + 1}. ${entry.name.substring(0,8).toUpperCase().padEnd(8,'.')} ${entry.score.toString().padStart(3, '0')}</li>`
    ).join('');
    
    if (rankingList) rankingList.innerHTML = listHtml;

    if (videoRankingList) {
        videoRankingList.innerHTML = ranking.slice(0, 5).map((entry, index) => 
            `<li><span>${index + 1}. ${entry.name.toUpperCase()}</span> <span>${entry.score.toString().padStart(3, '0')}</span></li>`
        ).join('');
    }
}

function getControlUrl() {
    const baseUrl = CONFIG.CONTROL_URL;
    const sId = new URLSearchParams(window.location.search).get('screenId');
    const screenParam = sId ? `&screenId=${encodeURIComponent(sId)}` : '';
    const separator = baseUrl.includes('?') ? '&' : '?';
    return baseUrl.includes('://')
        ? `${baseUrl}${separator}room=${GameState.roomId}${screenParam}`
        : `${window.location.protocol}//${baseUrl}${separator}room=${GameState.roomId}${screenParam}`;
}

let _lastQrUrl = null;
function updateQrCode() {
    const controlUrl = getControlUrl();
    const qrContainer = document.getElementById('qrcode');
    if (controlUrl === _lastQrUrl && qrContainer && qrContainer.childNodes.length > 0) return;
    _lastQrUrl = controlUrl;
    if (qrContainer) {
        qrContainer.innerHTML = '';
        try {
            if (typeof QRCode !== 'undefined') {
                new QRCode(qrContainer, {
                    text: controlUrl,
                    width: 200,
                    height: 200,
                    colorDark: '#000000',
                    colorLight: '#ffffff',
                    correctLevel: QRCode.CorrectLevel.L
                });
            } else {
                throw new Error('QRCode not loaded');
            }
        } catch (e) {
            console.warn('QRCode error, using fallback API:', e);
            qrContainer.innerHTML = `<img id="qr-code-img" src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(controlUrl)}&margin=4" alt="QR" style="width: 100px; height: 100px; display: block;">`;
        }
    } else {
        const qrCodeImg = document.getElementById('qr-code-img');
        if (qrCodeImg) {
            qrCodeImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(controlUrl)}&margin=4`;
        }
    }
}

function resetSignaling() {
    console.log('Reiniciando sala para nueva partida...');
    stopLobby();
    closeSignalingIntentional();
    
    peerConnections.forEach(pc => { try { pc.close(); } catch (_) {} });
    peerConnections.clear();
    dataChannels.clear();
    pendingCandidates.clear();
    lobbyPlayers.clear();

    GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
    connectSignaling();
    gameOverOverlay.classList.add('hidden');
    startAttractMode();
}

function clearSignalingReconnect() {
    if (signalingState.reconnectTimer) {
        clearTimeout(signalingState.reconnectTimer);
        signalingState.reconnectTimer = null;
    }
}

function resetSignalingReconnect() {
    clearSignalingReconnect();
    signalingState.reconnectAttempts = 0;
}

function closeSignalingIntentional() {
    signalingState.manualClose = true;
    signalingState.shouldReconnect = false;
    clearSignalingReconnect();
    if (socket && socket.readyState !== WebSocket.CLOSED) {
        socket.close();
    }
}

function scheduleSignalingReconnect() {
    if (!signalingState.shouldReconnect || signalingState.manualClose) return;
    if (signalingState.reconnectAttempts >= signalingState.maxAttempts) {
        console.error('No se pudo reconectar al servidor de señalización después de varios intentos.');
        return;
    }

    signalingState.reconnectAttempts += 1;
    const delay = Math.min(30000, signalingState.baseDelay * 2 ** (signalingState.reconnectAttempts - 1));
    console.warn(`Reintentando conexión de señalización en ${delay} ms (intento ${signalingState.reconnectAttempts})`);

    clearSignalingReconnect();
    signalingState.reconnectTimer = setTimeout(() => {
        connectSignaling();
    }, delay);
}

// ==========================================
// 🎮 Sistema de Lobby Multijugador (1-4P)
// ==========================================
function getFreeSlot() {
    const maxPlayers = Math.min(4, CONFIG.MAX_PLAYERS || 4);
    const used = new Set();
    lobbyPlayers.forEach(p => used.add(p.slot));
    for (let s = 0; s < maxPlayers; s++) {
        if (!used.has(s)) return s;
    }
    return -1;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderLobbyUI() {
    if (lobbyCountdownEl) {
        lobbyCountdownEl.textContent = `INICIO: ${Math.max(0, lobbyCountdown)}s`;
    }
    if (!lobbyRoster) return;
    const maxPlayers = Math.min(4, CONFIG.MAX_PLAYERS || 4);
    const bySlot = new Map();
    lobbyPlayers.forEach(p => bySlot.set(p.slot, p));

    let html = '';
    for (let s = 0; s < maxPlayers; s++) {
        const pal = PLAYER_PALETTE[s];
        const player = bySlot.get(s);
        if (player) {
            const hostTag = s === 0 ? '<span class="lobby-slot-tag">★ HOST</span>' : '<span class="lobby-slot-tag" style="color:#3dff8a;">LISTO</span>';
            html += `<div class="lobby-slot-row occupied" style="border-color:${pal.hex};">
                <div class="lobby-slot-left">
                    <span class="lobby-slot-badge" style="background:${pal.hex};">${pal.tag}</span>
                    <span class="lobby-slot-name" style="color:${pal.hex};">${escapeHtml(player.nickname)}</span>
                </div>
                ${hostTag}
            </div>`;
        } else {
            html += `<div class="lobby-slot-row empty">
                <div class="lobby-slot-left">
                    <span class="lobby-slot-badge" style="background:#263a2f;color:#7fae94;">${pal.tag}</span>
                    <span class="lobby-slot-name">ESPERANDO...</span>
                </div>
            </div>`;
        }
    }
    lobbyRoster.innerHTML = html;
}

function broadcastLobbyUpdate() {
    const playersList = Array.from(lobbyPlayers.values())
        .sort((a, b) => a.slot - b.slot)
        .map(p => ({
            slot: p.slot,
            nickname: p.nickname,
            color: p.color,
            isHost: p.slot === 0
        }));

    lobbyPlayers.forEach((p, pid) => {
        const dc = dataChannels.get(pid);
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'lobby_update',
                    slot: p.slot,
                    color: p.color,
                    isHost: p.slot === 0,
                    players: playersList,
                    countdown: lobbyCountdown
                }));
            } catch (_) {}
        }
    });
}

function stopLobby() {
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    GameState.inLobby = false;
    if (lobbyPanel) lobbyPanel.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('lobby-active');
}

function enterOrJoinLobby(playerId, rawNickname) {
    // No interrumpir una partida activa o anuncio en reproducción
    if (GameState.adPlaying || (GameState.gameRunning && !GameState.isDemo) || GameState.gameOver) {
        return;
    }

    const cleanNick = (rawNickname || 'VIPER').toString().trim().toUpperCase().substring(0, 10) || 'VIPER';

    if (lobbyPlayers.has(playerId)) {
        lobbyPlayers.get(playerId).nickname = cleanNick;
    } else {
        const slot = getFreeSlot();
        if (slot === -1) {
            console.warn(`Sala llena, ignorando join de player ${playerId}`);
            return;
        }
        const pal = PLAYER_PALETTE[slot];
        lobbyPlayers.set(playerId, {
            playerId,
            slot,
            nickname: cleanNick,
            color: pal.hex
        });
    }

    if (!GameState.inLobby) {
        GameState.inLobby = true;
        lobbyCountdown = LOBBY_COUNTDOWN_SECONDS;
        if (waitingOverlay) {
            waitingOverlay.classList.remove('hidden');
            waitingOverlay.classList.add('lobby-active');
        }
        if (lobbyPanel) lobbyPanel.classList.remove('hidden');
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

        if (lobbyTimerInterval) clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = setInterval(() => {
            if (!GameState.inLobby) {
                clearInterval(lobbyTimerInterval);
                lobbyTimerInterval = null;
                return;
            }
            lobbyCountdown--;
            if (lobbyCountdown <= 0) {
                startMatchFromLobby();
            } else {
                renderLobbyUI();
                broadcastLobbyUpdate();
            }
        }, 1000);
    }

    renderLobbyUI();
    broadcastLobbyUpdate();

    const maxPlayers = Math.min(4, CONFIG.MAX_PLAYERS || 4);
    if (lobbyPlayers.size >= maxPlayers) {
        startMatchFromLobby();
    }
}

function startMatchFromLobby() {
    if (!GameState.inLobby) return;
    const roster = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
    stopLobby();
    if (waitingOverlay) waitingOverlay.classList.add('hidden');

    if (roster.length === 0) {
        startAttractMode();
        return;
    }

    const displayNames = roster.length === 1
        ? roster[0].nickname
        : roster.map(p => p.nickname).join(' vs ');
    GameState.currentNickname = roster[0].nickname;
    playPreGameAdThenStart(displayNames, () => startGame(roster));
}

function connectSignaling() {
    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const serverUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const signalingUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    signalingState.shouldReconnect = true;
    signalingState.manualClose = false;
    resetSignalingReconnect();

    updateQrCode();
    const currentSocket = socket = new WebSocket(signalingUrl);

    currentSocket.onopen = () => {
        if (socket !== currentSocket) return;
        console.log('Conectado al servidor de señalización (Sala: ' + GameState.roomId + ')');
        setHudText(document.getElementById('room-id'), 'roomId', `ROOM: ${GameState.roomId}`);
        socket.send(JSON.stringify({ 
            type: 'register', 
            role: 'host', 
            roomId: GameState.roomId,
            maxPlayers: CONFIG.MAX_PLAYERS || 4
        }));
    };

    currentSocket.onerror = (error) => {
        if (socket !== currentSocket) return;
        console.error('WebSocket error:', error);
    };

    currentSocket.onclose = (event) => {
        if (socket !== currentSocket) return;
        console.warn('WebSocket cerrado:', event);
        if (!signalingState.manualClose) {
            scheduleSignalingReconnect();
        }
    };

    currentSocket.onmessage = async (message) => {
        try {
            const data = JSON.parse(message.data);

            if (data.type === 'offer') {
                await handleOffer(data);
            } else if (data.type === 'candidate') {
                const pc = peerConnections.get(data.playerId);
                if (pc && data.candidate) {
                    if (pc.remoteDescription) {
                        try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (_) {}
                    } else {
                        if (!pendingCandidates.has(data.playerId)) pendingCandidates.set(data.playerId, []);
                        pendingCandidates.get(data.playerId).push(data.candidate);
                    }
                } else if (data.candidate && data.playerId != null) {
                    if (!pendingCandidates.has(data.playerId)) pendingCandidates.set(data.playerId, []);
                    pendingCandidates.get(data.playerId).push(data.candidate);
                }
            } else if (data.type === 'controller_connected') {
                console.log(`Controlador ${data.playerId} conectado. Esperando oferta...`);
            } else if (data.type === 'controller_disconnected') {
                if (data.reason === 'leave') {
                    handleControllerDisconnect(data.playerId, true);
                    return;
                }
                const dc = dataChannels.get(data.playerId);
                const recentlyActive = dc && dc.readyState === 'open' && dc._lastSeen && (Date.now() - dc._lastSeen < 5000);
                if (recentlyActive && !GameState.adPlaying) {
                    console.log(`[signaling] Ignorando controller_disconnected transitorio para player ${data.playerId}: DataChannel activo`);
                    return;
                }
                handleControllerDisconnect(data.playerId, true);
            } else if (data.type === 'room_status') {
                console.log(`Estado de sala: ${data.players.length}/${data.maxPlayers} jugadores.`);
            }
        } catch (e) {
            console.error('Error procesando mensaje de señalización:', e);
        }
    };
}

function handleControllerDisconnect(playerId, force = false) {
    const dc = dataChannels.get(playerId);
    const pc = peerConnections.get(playerId);

    if (!force && dc && dc.readyState === 'open') {
        console.log(`[webrtc] Desconexión ignorada para player ${playerId}: DataChannel sigue abierto`);
        return;
    }

    console.log(`Controlador ${playerId} desconectado.`);
    try { if (dc) dc.close(); } catch (_) {}
    try { if (pc) pc.close(); } catch (_) {}
    peerConnections.delete(playerId);
    dataChannels.delete(playerId);
    pendingCandidates.delete(playerId);

    // Preservar la transición de GAME OVER / Victoria hasta que termine su temporizador
    if (GameState.gameOver || GameState.victory) {
        lobbyPlayers.delete(playerId);
        return;
    }

    // Si estamos en el Lobby 1-4P
    if (GameState.inLobby) {
        const removed = lobbyPlayers.get(playerId);
        lobbyPlayers.delete(playerId);
        if (lobbyPlayers.size === 0) {
            stopLobby();
            reRegisterFreshRoomAndAttract();
            return;
        }
        // Si salió P1 (host), promover al jugador con menor slot al slot 0
        if (removed && removed.slot === 0) {
            const remaining = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
            if (remaining.length > 0) {
                remaining[0].slot = 0;
                remaining[0].color = PLAYER_PALETTE[0].hex;
            }
        }
        renderLobbyUI();
        broadcastLobbyUpdate();
        return;
    }

    lobbyPlayers.delete(playerId);

    // Si estamos en medio de una partida real (no demo): marcar solo a este jugador como muerto
    if (GameState.gameRunning && !GameState.isDemo) {
        const disconnectedSnake = GameState.snakes.find(s => s.playerId === playerId);
        if (disconnectedSnake && disconnectedSnake.alive) {
            eliminateSnake(disconnectedSnake, true);
            checkMatchEndAfterElimination();
        }
        if (GameState.gameOver || GameState.victory) {
            return;
        }
    }

    if (peerConnections.size === 0 && !GameState.isDemo) {
        if (typeof window._abortCurrentAd === 'function') {
            window._abortCurrentAd();
        } else if (GameState.adPlaying) {
            if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);
        }
        if (window.resetTimeout) {
            clearTimeout(window.resetTimeout);
            window.resetTimeout = null;
        }
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
        reRegisterFreshRoomAndAttract();
    }
}

function reRegisterFreshRoomAndAttract() {
    GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
    setHudText(document.getElementById('room-id'), 'roomId', `ROOM: ${GameState.roomId}`);
    updateQrCode();
    if (socket && socket.readyState === WebSocket.OPEN) {
        try {
            socket.send(JSON.stringify({
                type: 'register',
                role: 'host',
                roomId: GameState.roomId,
                maxPlayers: CONFIG.MAX_PLAYERS || 4
            }));
        } catch (_) {}
    }
    startAttractMode();
}

// Watchdog de desconexión silenciosa (si el celular cierra/pierde señal sin avisar)
setInterval(() => {
    if (peerConnections.size === 0 || (GameState.isDemo && !GameState.inLobby) || GameState.gameOver || GameState.victory) return;
    const now = Date.now();
    for (const [playerId, dc] of Array.from(dataChannels.entries())) {
        if (!dc || dc.readyState === 'closed' || dc.readyState === 'closing') {
            handleControllerDisconnect(playerId, true);
        } else if (dc._lastSeen && now - dc._lastSeen > 9000) {
            console.log(`[watchdog] Controlador ${playerId} inactivo >9s, limpiando sesión`);
            handleControllerDisconnect(playerId, true);
        }
    }
}, 2000);

async function handleOffer(data) {
    const { playerId, sdp } = data;
    console.log(`Recibida oferta de jugador ${playerId}`);

    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) ? window.GAME_CONFIG.getIceConfig() : getIceConfig();
    const pc = new RTCPeerConnection(rtcConfig);
    if (!pendingCandidates.has(playerId)) pendingCandidates.set(playerId, []);
    peerConnections.set(playerId, pc);

    if (window.GAME_CONFIG && window.GAME_CONFIG.attachPCDiagnostics) {
        try { window.GAME_CONFIG.attachPCDiagnostics(pc, `pc-${playerId}`); } catch (e) { console.warn('attachPCDiagnostics failed', e); }
    }

    pc.onicecandidate = (event) => {
        if (event.candidate && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'candidate',
                candidate: event.candidate,
                roomId: GameState.roomId,
                playerId: playerId
            }));
        }
    };

    pc.ondatachannel = (event) => {
        const receiveChannel = event.channel;
        dataChannels.set(playerId, receiveChannel);

        if (window.GAME_CONFIG && window.GAME_CONFIG.attachDataChannelDiagnostics) {
            try { window.GAME_CONFIG.attachDataChannelDiagnostics(receiveChannel, `dc-${playerId}`); } catch (e) { console.warn('attachDataChannelDiagnostics failed', e); }
        }
        
        receiveChannel.onmessage = (e) => {
            receiveChannel._lastSeen = Date.now();
            try {
                const input = JSON.parse(e.data);
                if (input.type === 'ping' || input.type === 'ad_heartbeat_ack') return;
                if (input.type === 'leave') {
                    handleControllerDisconnect(playerId, true);
                    return;
                }
                if (input.type === 'nickname' || input.type === 'join') {
                    enterOrJoinLobby(playerId, input.nickname || input.value || 'VIPER');
                } else if (input.type === 'start_game') {
                    const p = lobbyPlayers.get(playerId);
                    if (GameState.inLobby && p && p.slot === 0) {
                        startMatchFromLobby();
                    }
                } else {
                    if (GameState.adPlaying || GameState.paused || GameState.isDemo || GameState.inLobby) return;
                    handleJoystickInput(input, playerId);
                }
            } catch (err) {
                console.error('Error en DataChannel message:', err);
            }
        };

        receiveChannel.onopen = () => {
            receiveChannel._lastSeen = Date.now();
            console.log(`DataChannel abierto con jugador ${playerId}`);
            refreshIceRoute(pc);
        };

        receiveChannel.onclose = () => {
            console.warn(`DataChannel cerrado para jugador ${playerId}`);
            handleControllerDisconnect(playerId, true);
        };
    };

    pc.oniceconnectionstatechange = () => {
        refreshIceRoute(pc);
        const state = pc.iceConnectionState;
        if (state === 'disconnected' || state === 'failed' || state === 'closed') {
            console.warn(`ICE connection ${state} para jugador ${playerId}`);
            handleControllerDisconnect(playerId, true);
        }
    };

    pc.onconnectionstatechange = () => {
        refreshIceRoute(pc);
        const state = pc.connectionState;
        if (state === 'disconnected' || state === 'failed' || state === 'closed') {
            console.warn(`Peer connection ${state} para jugador ${playerId}`);
            handleControllerDisconnect(playerId, true);
        }
    };

    const sdpStr = typeof sdp === 'string' ? sdp : (sdp?.sdp || '');
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: sdpStr }));
    const queued = pendingCandidates.get(playerId);
    while (queued && queued.length > 0) {
        try {
            await pc.addIceCandidate(new RTCIceCandidate(queued.shift()));
        } catch (_) {}
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    
    socket.send(JSON.stringify({
        type: 'answer',
        sdp: answer.sdp,
        roomId: GameState.roomId,
        playerId: playerId
    }));
}

function setSnakeDirection(snake, newDx, newDy) {
    if (!snake || !snake.alive) return;
    if (snake.respawnDelayTicks > 2) return;
    if (snake.dir.x === -newDx && snake.dir.y === -newDy) return;
    snake.nextDir.x = newDx;
    snake.nextDir.y = newDy;
}

function handleJoystickInput(input, playerId) {
    if (GameState.adPlaying || GameState.paused || GameState.isDemo || GameState.inLobby || GameState.isRespawning) return;
    if (!GameState.gameRunning) return;

    const snake = GameState.snakes.find(s => s.playerId === playerId && s.alive);
    if (!snake) return;

    const threshold = 0.3;
    const ix = Number(input.x) || 0;
    const iy = Number(input.y) || 0;
    if (Math.abs(ix) > Math.abs(iy)) {
        if (ix > threshold) setSnakeDirection(snake, 1, 0);
        else if (ix < -threshold) setSnakeDirection(snake, -1, 0);
    } else {
        if (iy > threshold) setSnakeDirection(snake, 0, 1);
        else if (iy < -threshold) setSnakeDirection(snake, 0, -1);
    }
}

// Helper for universal rounded rectangles on canvas
function drawRoundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        return;
    }
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// Particle & Micro-Animation Systems (capped at MAX_PARTICLES = 30 for RPi 5 1GB)
function pushParticleCapped(particle) {
    if (GameState.particles.length >= MAX_PARTICLES) {
        GameState.particles.shift();
    }
    GameState.particles.push(particle);
}

function createEatBurst(gridX, gridY, customColor = null) {
    const px = gridX * GRID_SIZE + GRID_SIZE / 2;
    const py = gridY * GRID_SIZE + GRID_SIZE / 2;
    const count = customColor ? 14 : 10;
    const palette = customColor 
        ? [customColor, '#ffffff', '#fffa65', '#ffd166'] 
        : ['#ff2a6d', '#ff4d6d', '#ff7597', '#3dff8a', '#ffffff'];
    
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = Math.random() * 3.6 + 1.2;
        pushParticleCapped({
            x: px,
            y: py,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: Math.random() * 3.2 + 1.8,
            color: palette[Math.floor(Math.random() * palette.length)],
            alpha: 1.0,
            life: Math.floor(Math.random() * 16 + 18),
            maxLife: 34,
            drag: 0.93
        });
    }
}

function createBonusBurst(gridX, gridY) {
    const px = gridX * GRID_SIZE + GRID_SIZE / 2;
    const py = gridY * GRID_SIZE + GRID_SIZE / 2;
    const palette = ['#ffe600', '#ffb703', '#ffffff', '#00f5d4', '#ff7b00', '#ffea00'];
    
    for (let i = 0; i < 18; i++) {
        const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.3;
        const speed = Math.random() * 4.6 + 1.5;
        pushParticleCapped({
            x: px,
            y: py,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: Math.random() * 3.8 + 2.0,
            color: palette[Math.floor(Math.random() * palette.length)],
            alpha: 1.0,
            life: Math.floor(Math.random() * 24 + 22),
            maxLife: 46,
            drag: 0.94
        });
    }
}

function createDeathExplosion(snakeSegments, primaryColor = '#3dff8a') {
    GameState.screenShake = 12;
    const colors = [primaryColor, '#ff4d6d', '#ffb703', '#ffffff', primaryColor];
    if (!snakeSegments || snakeSegments.length === 0) return;
    const totalToSpawn = Math.min(MAX_PARTICLES, Math.max(12, snakeSegments.length * 3));

    for (let i = 0; i < totalToSpawn; i++) {
        const segment = snakeSegments[i % snakeSegments.length];
        const px = segment.x * GRID_SIZE + GRID_SIZE / 2;
        const py = segment.y * GRID_SIZE + GRID_SIZE / 2;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 4.8 + 1.4;
        pushParticleCapped({
            x: px,
            y: py,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: Math.random() * 4.2 + 2.2,
            color: colors[Math.floor(Math.random() * colors.length)],
            alpha: 1.0,
            life: Math.floor(Math.random() * 28 + 24),
            maxLife: 52,
            drag: 0.95
        });
    }
}

function createFloatingText(px, py, text, color = '#3dff8a') {
    GameState.floatingTexts.push({
        x: px,
        y: py,
        text: text,
        color: color,
        alpha: 1.0,
        life: 40,
        maxLife: 40
    });
}

function createTailDust(px, py, color = '#10b981') {
    if (GameState.particles.length >= MAX_PARTICLES) return;
    GameState.particles.push({
        x: px + (Math.random() - 0.5) * 6,
        y: py + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (Math.random() - 0.5) * 0.6,
        size: Math.random() * 2.2 + 1.2,
        color: Math.random() < 0.6 ? color : '#ffffff',
        alpha: 0.7,
        life: 18,
        maxLife: 18,
        drag: 0.91
    });
}

function updateEffects(dt = 0.0167) {
    const stepScale = Math.max(0.5, dt * 60);

    if (GameState.screenShake > 0) {
        GameState.screenShake *= Math.pow(0.85, stepScale);
        if (GameState.screenShake < 0.2) GameState.screenShake = 0;
    }

    for (let i = GameState.particles.length - 1; i >= 0; i--) {
        const p = GameState.particles[i];
        p.x += p.vx * stepScale;
        p.y += p.vy * stepScale;
        const dragPow = Math.pow(p.drag || 0.96, stepScale);
        p.vx *= dragPow;
        p.vy *= dragPow;
        p.life -= stepScale;
        p.alpha = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) {
            GameState.particles.splice(i, 1);
        }
    }

    for (let i = GameState.floatingTexts.length - 1; i >= 0; i--) {
        const ft = GameState.floatingTexts[i];
        ft.y -= 0.45 * stepScale;
        ft.life -= stepScale;
        ft.alpha = Math.max(0, ft.life / ft.maxLife);
        if (ft.life <= 0) {
            GameState.floatingTexts.splice(i, 1);
        }
    }
}

function createSnakeForPlayer(player, length = 3, invulnerableTicks = 10) {
    const slot = Math.max(0, Math.min(3, player.slot || 0));
    const palette = PLAYER_PALETTE[slot];
    const spawn = SPAWN_CONFIGS[slot];
    const segments = [];
    for (let i = 0; i < length; i++) {
        segments.push({
            x: spawn.head.x - spawn.dir.x * i,
            y: spawn.head.y - spawn.dir.y * i
        });
    }
    return {
        playerId: player.playerId != null ? player.playerId : null,
        slot,
        nickname: (player.nickname || 'VIPER').toUpperCase().substring(0, 10),
        color: palette.hex,
        palette,
        segments,
        dir: { x: spawn.dir.x, y: spawn.dir.y },
        nextDir: { x: spawn.dir.x, y: spawn.dir.y },
        score: 0,
        lives: INITIAL_LIVES,
        alive: true,
        invulnerableTicks,
        respawnDelayTicks: 0,
        deathOrder: 0
    };
}

function init(roster = null) {
    const activeRoster = (Array.isArray(roster) && roster.length > 0)
        ? roster
        : [{ playerId: null, slot: 0, nickname: GameState.currentNickname || 'VIPER', color: PLAYER_PALETTE[0].hex }];

    GameState.isMultiplayer = activeRoster.length > 1;
    GameState.deathCounter = 0;
    GameState.snakes = activeRoster.map(p => createSnakeForPlayer(p, 3, 10));
    GameState.foods = [];
    GameState.score = 0;
    GameState.gameSpeed = INITIAL_GAME_SPEED;
    GameState.foodsEaten = 0;
    GameState.bonusFood = null;
    GameState.bonusTimer = 0;
    GameState.particles = [];
    GameState.floatingTexts = [];
    GameState.screenShake = 0;

    configureHudMode(GameState.isMultiplayer);
    updateScore();
    ensureFoodCount();
    gameOverOverlay.classList.add('hidden');
}

function configureHudMode(isMp) {
    if (singleHudLeft) singleHudLeft.classList.toggle('hidden', !!isMp);
    if (livesContainer) livesContainer.classList.toggle('hidden', !!isMp);
    if (mpScoreBar) mpScoreBar.classList.toggle('hidden', !isMp);
}

function isCellOccupiedByAnySnake(x, y) {
    for (let s = 0; s < GameState.snakes.length; s++) {
        const snake = GameState.snakes[s];
        if (!snake.alive) continue;
        for (let i = 0; i < snake.segments.length; i++) {
            if (snake.segments[i].x === x && snake.segments[i].y === y) return true;
        }
    }
    return false;
}

function isCellOccupiedByFood(x, y) {
    for (let i = 0; i < GameState.foods.length; i++) {
        if (GameState.foods[i].x === x && GameState.foods[i].y === y) return true;
    }
    if (GameState.bonusFood && GameState.bonusFood.x === x && GameState.bonusFood.y === y) return true;
    return false;
}

function getTargetFoodCount() {
    if (GameState.isDemo || !GameState.isMultiplayer) return 1;
    const aliveCount = GameState.snakes.filter(s => s.alive).length;
    return Math.max(1, Math.min(3, aliveCount + 1));
}

function spawnOneFood() {
    const maxPlayableCells = (COLS - 2) * (ROWS - 2);
    const totalOccupied = GameState.snakes.reduce((acc, s) => acc + (s.alive ? s.segments.length : 0), 0);
    if (totalOccupied >= maxPlayableCells) {
        if (!GameState.isDemo) endMatch(true);
        return false;
    }

    let attempts = 0;
    while (attempts < 300) {
        attempts++;
        const nx = Math.floor(Math.random() * (COLS - 2)) + 1;
        const ny = Math.floor(Math.random() * (ROWS - 2)) + 1;
        if (!isCellOccupiedByAnySnake(nx, ny) && !isCellOccupiedByFood(nx, ny)) {
            GameState.foods.push({ x: nx, y: ny });
            return true;
        }
    }

    // Búsqueda determinística si el tablero está casi lleno
    for (let y = 1; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) {
            if (!isCellOccupiedByAnySnake(x, y) && !isCellOccupiedByFood(x, y)) {
                GameState.foods.push({ x, y });
                return true;
            }
        }
    }
    if (!GameState.isDemo && GameState.foods.length === 0) {
        endMatch(true);
    }
    return false;
}

function ensureFoodCount() {
    const target = getTargetFoodCount();
    while (GameState.foods.length < target) {
        if (!spawnOneFood()) break;
    }
}

function placeBonusFood() {
    let attempts = 0;
    while (attempts < 50) {
        attempts++;
        const nx = Math.floor(Math.random() * (COLS - 2)) + 1;
        const ny = Math.floor(Math.random() * (ROWS - 2)) + 1;
        if (!isCellOccupiedByAnySnake(nx, ny) && !isCellOccupiedByFood(nx, ny)) {
            GameState.bonusFood = { x: nx, y: ny };
            GameState.bonusTimer = 60; // ~9 segundos a velocidad normal
            createEatBurst(nx, ny, '#ffe600');
            break;
        }
    }
}

function isCellOccupiedByDemoSnake(snake, x, y, ignoreTail = true) {
    const limit = ignoreTail ? Math.max(0, snake.segments.length - 1) : snake.segments.length;
    for (let i = 0; i < limit; i++) {
        if (snake.segments[i].x === x && snake.segments[i].y === y) return true;
    }
    return false;
}

function countReachableCells(snake, startX, startY, maxVisit = 80) {
    const visited = new Set();
    const queue = [{ x: startX, y: startY }];
    visited.add(`${startX},${startY}`);
    let count = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    while (queue.length > 0 && count < maxVisit) {
        const cur = queue.shift();
        count++;
        for (let i = 0; i < 4; i++) {
            const nx = cur.x + dirs[i][0];
            const ny = cur.y + dirs[i][1];
            if (nx <= 0 || nx >= COLS - 1 || ny <= 0 || ny >= ROWS - 1) continue;
            const key = `${nx},${ny}`;
            if (visited.has(key)) continue;
            if (isCellOccupiedByDemoSnake(snake, nx, ny, true)) continue;
            visited.add(key);
            queue.push({ x: nx, y: ny });
        }
    }
    return count;
}

function computeDemoSnakeDirection(snake) {
    if (!snake || !snake.segments || snake.segments.length === 0) return;
    const head = snake.segments[0];
    const target = GameState.bonusFood || GameState.foods[0] || { x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) };
    const candidates = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 }
    ].filter(d => !(d.dx === -snake.dir.x && d.dy === -snake.dir.y));

    let bestMove = null;
    let bestScore = -Infinity;

    for (const dir of candidates) {
        const nx = head.x + dir.dx;
        const ny = head.y + dir.dy;
        if (nx <= 0 || nx >= COLS - 1 || ny <= 0 || ny >= ROWS - 1) continue;
        if (isCellOccupiedByDemoSnake(snake, nx, ny, true)) continue;

        const reachable = countReachableCells(snake, nx, ny, Math.min(90, snake.segments.length + 28));
        const dist = Math.abs(nx - target.x) + Math.abs(ny - target.y);
        const safeBonus = reachable >= snake.segments.length + 4 ? 1000 : reachable * 20;
        const wallMargin = (nx > 1 && nx < COLS - 2 && ny > 1 && ny < ROWS - 2) ? 1.5 : 0;
        const straightBonus = (dir.dx === snake.dir.x && dir.dy === snake.dir.y) ? 0.5 : 0;
        const score = safeBonus - dist * 8 + wallMargin + straightBonus;

        if (score > bestScore) {
            bestScore = score;
            bestMove = dir;
        }
    }

    if (bestMove) {
        snake.nextDir.x = bestMove.dx;
        snake.nextDir.y = bestMove.dy;
    }
}

function resetDemoSnakeSilently() {
    const startX = Math.floor(COLS / 2);
    const startY = Math.floor(ROWS / 2);
    const segments = [];
    for (let i = 0; i < 5; i++) {
        segments.push({ x: startX - i, y: startY });
    }
    const demoSnake = {
        playerId: null,
        slot: 0,
        nickname: 'DEMO',
        color: PLAYER_PALETTE[0].hex,
        palette: PLAYER_PALETTE[0],
        segments,
        dir: { x: 1, y: 0 },
        nextDir: { x: 1, y: 0 },
        score: 0,
        lives: INITIAL_LIVES,
        alive: true,
        invulnerableTicks: 0,
        respawnDelayTicks: 0,
        deathOrder: 0
    };
    GameState.isMultiplayer = false;
    GameState.snakes = [demoSnake];
    GameState.foods = [];
    GameState.score = 0;
    GameState.foodsEaten = 0;
    GameState.gameSpeed = 115;
    GameState.bonusFood = null;
    GameState.bonusTimer = 0;
    GameState.particles = [];
    GameState.floatingTexts = [];
    GameState.screenShake = 0;
    configureHudMode(false);
    ensureFoodCount();
    updateScore();
}

function isSpawnAreaClear(headX, headY, dx, dy, length, ignoreSnake) {
    for (let i = -2; i < length; i++) {
        const cx = headX - dx * i;
        const cy = headY - dy * i;
        if (cx <= 0 || cx >= COLS - 1 || cy <= 0 || cy >= ROWS - 1) return false;
        for (let s = 0; s < GameState.snakes.length; s++) {
            const other = GameState.snakes[s];
            if (!other.alive || other === ignoreSnake) continue;
            for (let k = 0; k < other.segments.length; k++) {
                if (other.segments[k].x === cx && other.segments[k].y === cy) return false;
            }
        }
    }
    return true;
}

function findSafeSpawnForSnake(snake, length = 3) {
    const order = [snake.slot];
    for (let i = 0; i < SPAWN_CONFIGS.length; i++) {
        if (i !== snake.slot) order.push(i);
    }
    for (const idx of order) {
        const cfg = SPAWN_CONFIGS[idx];
        if (isSpawnAreaClear(cfg.head.x, cfg.head.y, cfg.dir.x, cfg.dir.y, length, snake)) {
            return cfg;
        }
    }
    for (let y = 3; y < ROWS - 3; y++) {
        for (let x = 4; x < COLS - 4; x++) {
            if (isSpawnAreaClear(x, y, 1, 0, length, snake)) {
                return { head: { x, y }, dir: { x: 1, y: 0 } };
            }
        }
    }
    return SPAWN_CONFIGS[snake.slot] || SPAWN_CONFIGS[0];
}

function respawnSnake(snake) {
    const spawn = findSafeSpawnForSnake(snake, 3);
    const segments = [];
    for (let i = 0; i < 3; i++) {
        segments.push({
            x: spawn.head.x - spawn.dir.x * i,
            y: spawn.head.y - spawn.dir.y * i
        });
    }
    snake.segments = segments;
    snake.dir = { x: spawn.dir.x, y: spawn.dir.y };
    snake.nextDir = { x: spawn.dir.x, y: spawn.dir.y };
    snake.respawnDelayTicks = 4;
    snake.invulnerableTicks = 16;
    if (!GameState.isMultiplayer) {
        GameState.gameSpeed = Math.min(INITIAL_GAME_SPEED, GameState.gameSpeed + 15);
    }
}

function eliminateSnake(snake, forceFinal = false) {
    if (!snake || !snake.alive) return false;

    const crashHead = snake.segments.length > 0
        ? snake.segments[0]
        : { x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) };
    const textX = Math.max(58, Math.min(CANVAS_WIDTH - 58, crashHead.x * GRID_SIZE + GRID_SIZE / 2));
    const textY = Math.max(30, Math.min(CANVAS_HEIGHT - 22, crashHead.y * GRID_SIZE - 4));

    snake.lives = forceFinal ? 0 : Math.max(0, (typeof snake.lives === 'number' ? snake.lives : 1) - 1);
    audio.playDie();
    createDeathExplosion(snake.segments, snake.color);

    if (!GameState.isMultiplayer) {
        GameState.lives = snake.lives;
        updateLivesDisplay();
    }

    if (snake.lives > 0 && !forceFinal) {
        const label = GameState.isMultiplayer
            ? `${snake.palette.tag} -1 (${snake.lives}♥)`
            : `-1 VIDA (${snake.lives}♥)`;
        createFloatingText(textX, textY, label, '#ff4d6d');
        respawnSnake(snake);
        updateScore();
        return false;
    }

    snake.alive = false;
    snake.deathOrder = ++GameState.deathCounter;
    createFloatingText(textX, textY, GameState.isMultiplayer ? `${snake.palette.tag} KO!` : 'KO!', snake.color);
    updateScore();
    return true;
}

function checkMatchEndAfterElimination() {
    if (GameState.isDemo || GameState.gameOver) return;
    const aliveSnakes = GameState.snakes.filter(s => s.alive);
    if (GameState.isMultiplayer) {
        if (aliveSnakes.length === 1) {
            const survivor = aliveSnakes[0];
            survivor.score += SURVIVAL_BONUS;
            updateScore();
            if (survivor.segments.length > 0) {
                const sh = survivor.segments[0];
                createBonusBurst(sh.x, sh.y);
                createFloatingText(sh.x * GRID_SIZE + GRID_SIZE / 2, sh.y * GRID_SIZE - 8, `+${SURVIVAL_BONUS} SURVIVOR!`, survivor.color);
            }
            endMatch(false);
        } else if (aliveSnakes.length === 0) {
            endMatch(false);
        }
    } else {
        if (aliveSnakes.length === 0) {
            endMatch(false);
        }
    }
}

function moveSnakes() {
    const aliveSnakes = GameState.snakes.filter(s => s.alive);
    if (aliveSnakes.length === 0) return;

    if (GameState.isDemo) {
        computeDemoSnakeDirection(aliveSnakes[0]);
    }

    // 1. Aplicar dirección y calcular próxima cabeza para cada serpiente viva
    const proposals = [];
    for (const snake of aliveSnakes) {
        if (snake.respawnDelayTicks > 0) {
            snake.respawnDelayTicks--;
            proposals.push({ snake, oldHead: snake.segments[0], nextHead: snake.segments[0], hitWall: false, dead: false, skipMove: true });
            continue;
        }
        if (snake.dir.x !== snake.nextDir.x || snake.dir.y !== snake.nextDir.y) {
            audio.playTurn();
        }
        snake.dir.x = snake.nextDir.x;
        snake.dir.y = snake.nextDir.y;

        if (snake.invulnerableTicks > 0) {
            snake.invulnerableTicks--;
        }

        const oldHead = snake.segments[0];
        const nextHead = { x: oldHead.x + snake.dir.x, y: oldHead.y + snake.dir.y };
        proposals.push({ snake, oldHead, nextHead, hitWall: false, dead: false, skipMove: false });
    }

    // 2. Detectar colisiones simultáneas (pared, cuerpo propio, otros cuerpos, choque cabeza-cabeza)
    for (const p of proposals) {
        if (p.skipMove) continue;
        const { snake, nextHead } = p;
        const isInvuln = snake.invulnerableTicks > 0;

        // Colisión con pared
        if (nextHead.x <= 0 || nextHead.x >= COLS - 1 || nextHead.y <= 0 || nextHead.y >= ROWS - 1) {
            if (GameState.isDemo) {
                resetDemoSnakeSilently();
                return;
            }
            if (isInvuln) {
                p.skipMove = true;
                continue;
            }
            p.dead = true;
            continue;
        }

        if (isInvuln) continue;

        // Colisión con cuerpo propio (excluyendo la cola que se moverá)
        const selfLimit = Math.max(0, snake.segments.length - 1);
        for (let i = 0; i < selfLimit; i++) {
            if (snake.segments[i].x === nextHead.x && snake.segments[i].y === nextHead.y) {
                if (GameState.isDemo) {
                    resetDemoSnakeSilently();
                    return;
                }
                p.dead = true;
                break;
            }
        }
        if (p.dead) continue;

        // Colisión con el cuerpo de CUALQUIER otra serpiente viva
        for (const other of aliveSnakes) {
            if (other === snake || other.respawnDelayTicks > 0) continue;
            for (let i = 0; i < other.segments.length; i++) {
                if (other.segments[i].x === nextHead.x && other.segments[i].y === nextHead.y) {
                    p.dead = true;
                    break;
                }
            }
            if (p.dead) break;
        }
    }

    // Choque cabeza contra cabeza (misma casilla destino o intercambio de cabezas)
    for (let i = 0; i < proposals.length; i++) {
        for (let j = i + 1; j < proposals.length; j++) {
            const a = proposals[i];
            const b = proposals[j];
            if (a.skipMove || b.skipMove) continue;
            const sameTarget = a.nextHead.x === b.nextHead.x && a.nextHead.y === b.nextHead.y;
            const headSwap = (a.nextHead.x === b.oldHead.x && a.nextHead.y === b.oldHead.y) &&
                             (b.nextHead.x === a.oldHead.x && b.nextHead.y === a.oldHead.y);
            if (sameTarget || headSwap) {
                if (a.snake.invulnerableTicks <= 0) a.dead = true;
                if (b.snake.invulnerableTicks <= 0) b.dead = true;
            }
        }
    }

    // 3. Procesar eliminaciones / pérdida de vidas
    let anyEliminated = false;
    for (const p of proposals) {
        if (p.dead) {
            if (eliminateSnake(p.snake)) {
                anyEliminated = true;
            }
        }
    }

    if (anyEliminated) {
        checkMatchEndAfterElimination();
        if (GameState.gameOver) return;
    }

    // 4. Avanzar serpientes sobrevivientes y comprobar comida
    let foodWasEaten = false;
    for (const p of proposals) {
        if (p.dead || p.skipMove) continue;
        const { snake, nextHead } = p;
        snake.segments.unshift(nextHead);

        let ateFood = false;

        // Comer Manzana Normal
        const foodIdx = GameState.foods.findIndex(f => f.x === nextHead.x && f.y === nextHead.y);
        if (foodIdx !== -1) {
            ateFood = true;
            foodWasEaten = true;
            GameState.foods.splice(foodIdx, 1);
            audio.playEat();
            snake.score += 10;
            GameState.foodsEaten++;
            createEatBurst(nextHead.x, nextHead.y, GameState.isMultiplayer ? snake.color : null);
            createFloatingText(nextHead.x * GRID_SIZE + GRID_SIZE / 2, nextHead.y * GRID_SIZE - 4, '+10', snake.color);
            if (GameState.gameSpeed > MIN_GAME_SPEED) GameState.gameSpeed -= 1;

            // Generar estrella dorada cada 4 manzanas
            if (GameState.foodsEaten % 4 === 0 && !GameState.bonusFood) {
                placeBonusFood();
            }
        }

        // Comer Estrella / Fruta Dorada Bonus
        if (GameState.bonusFood && nextHead.x === GameState.bonusFood.x && nextHead.y === GameState.bonusFood.y) {
            ateFood = true;
            if (audio.playBonus) audio.playBonus(); else audio.playEat();
            snake.score += 50;
            createBonusBurst(nextHead.x, nextHead.y);
            createFloatingText(nextHead.x * GRID_SIZE + GRID_SIZE / 2, nextHead.y * GRID_SIZE - 6, '+50 BONUS!', '#ffe600');
            GameState.bonusFood = null;
            GameState.bonusTimer = 0;
        }

        if (!ateFood) {
            snake.segments.pop();
        }
    }

    if (foodWasEaten) {
        ensureFoodCount();
        updateScore();
    } else if (GameState.bonusFood === null) {
        updateScore();
    }

    // Cuenta regresiva del bonus
    if (GameState.bonusFood) {
        GameState.bonusTimer--;
        if (GameState.bonusTimer <= 0) {
            createEatBurst(GameState.bonusFood.x, GameState.bonusFood.y, '#ffb703');
            GameState.bonusFood = null;
        }
    }

    // Mantener demo fluido si la serpiente se vuelve demasiado larga
    if (GameState.isDemo && GameState.snakes[0] && GameState.snakes[0].segments.length > 36) {
        resetDemoSnakeSilently();
    }
}

function gameLoop(timestamp) {
    requestAnimationFrame(gameLoop);

    // No gastar CPU/GPU dibujando canvas mientras se reproduce la publicidad pre-juego
    if (GameState.adPlaying) {
        GameState.lastFrameTime = timestamp;
        GameState.lastTime = timestamp;
        return;
    }

    if (!GameState.lastFrameTime) GameState.lastFrameTime = timestamp;
    const elapsedMs = timestamp - GameState.lastFrameTime;

    // En modo demostración (junto al video publicitario en RPi 5 1GB), limitar a ~24 FPS para fluidez del video
    if (GameState.isDemo && elapsedMs < 41) return;

    const dt = Math.min(elapsedMs / 1000, 0.05);
    GameState.lastFrameTime = timestamp;

    if (!GameState.paused) {
        if (GameState.gameRunning && timestamp - GameState.lastTime > GameState.gameSpeed) {
            moveSnakes();
            GameState.lastTime = timestamp;
        }
        updateEffects(dt);
        draw(timestamp);
    }
}

function updateLivesDisplay() {
    setHudText(livesCountElement, 'lives', String(GameState.lives));
    if (livesContainer) {
        const nextColor = GameState.lives <= 1 ? 'var(--danger)' : '';
        if (_hudCache.livesColor !== nextColor) {
            _hudCache.livesColor = nextColor;
            livesContainer.style.color = nextColor;
        }
    }
}

function drawSingleSnake(snake, time) {
    if (!snake || !snake.alive || !snake.segments || snake.segments.length === 0) return;

    const pal = snake.palette || PLAYER_PALETTE[0];
    const [r0, g0, b0] = pal.rgbStart;
    const [r1, g1, b1] = pal.rgbEnd;
    const totalSegments = snake.segments.length;
    const pulseSegment = Math.floor((time / 70) % (totalSegments + 6));
    const segBoxSize = 15;

    ctx.save();
    if (snake.invulnerableTicks > 0) {
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time / 60);
    }

    // 1. Sombras del cuerpo entero
    ctx.fillStyle = 'rgba(0, 0, 0, 0.40)';
    for (let i = totalSegments - 1; i >= 0; i--) {
        const seg = snake.segments[i];
        const sx = seg.x * GRID_SIZE + 10;
        const sy = seg.y * GRID_SIZE + 10;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 7.5, 6, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // 2. Puentes continuos entre segmentos adyacentes
    for (let i = totalSegments - 1; i > 0; i--) {
        const seg = snake.segments[i];
        const prev = snake.segments[i - 1];
        const pdx = prev.x - seg.x;
        const pdy = prev.y - seg.y;
        const sx = seg.x * GRID_SIZE + 10;
        const sy = seg.y * GRID_SIZE + 10;

        if (Math.abs(pdx) <= 1 && Math.abs(pdy) <= 1) {
            const t = i / Math.max(1, totalSegments - 1);
            const r = Math.round(r0 * (1 - t) + r1 * t);
            const g = Math.round(g0 * (1 - t) + g1 * t);
            const b = Math.round(b0 * (1 - t) + b1 * t);
            const bridgeCol = (i === pulseSegment) ? pal.pulse : `rgb(${r}, ${g}, ${b})`;

            ctx.fillStyle = bridgeCol;
            if (pdx === 1) ctx.fillRect(sx, sy - 6.5, GRID_SIZE, 13);
            else if (pdx === -1) ctx.fillRect(sx - GRID_SIZE, sy - 6.5, GRID_SIZE, 13);
            else if (pdy === 1) ctx.fillRect(sx - 6.5, sy, 13, GRID_SIZE);
            else if (pdy === -1) ctx.fillRect(sx - 6.5, sy - GRID_SIZE, 13, GRID_SIZE);
        }
    }

    // 3. Segmentos de cola a cuello
    for (let i = totalSegments - 1; i > 0; i--) {
        const seg = snake.segments[i];
        const sx = seg.x * GRID_SIZE + 2.5;
        const sy = seg.y * GRID_SIZE + 2.5;
        const t = i / Math.max(1, totalSegments - 1);

        const r = Math.round(r0 * (1 - t) + r1 * t);
        const g = Math.round(g0 * (1 - t) + g1 * t);
        const b = Math.round(b0 * (1 - t) + b1 * t);
        const isPulse = (i === pulseSegment);
        const segColor = isPulse ? pal.pulse : `rgb(${r}, ${g}, ${b})`;

        if (i === totalSegments - 1) {
            ctx.fillStyle = segColor;
            drawRoundRect(ctx, sx + 2, sy + 2, 11, 11, 5.5);
            ctx.fill();

            ctx.fillStyle = '#ffea00';
            drawRoundRect(ctx, sx + 4, sy + 4, 7, 7, 3.5);
            ctx.fill();

            if (Math.random() < 0.22 && GameState.gameRunning) {
                createTailDust(sx + 7.5, sy + 7.5, pal.hex);
            }
        } else {
            ctx.fillStyle = segColor;
            drawRoundRect(ctx, sx, sy, segBoxSize, segBoxSize, 5);
            ctx.fill();

            ctx.fillStyle = isPulse ? '#ffffff' : 'rgba(255, 255, 255, 0.42)';
            ctx.beginPath();
            ctx.ellipse(sx + segBoxSize / 2, sy + 3.8, 4.2, 1.8, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = isPulse ? pal.pulse : 'rgba(0, 0, 0, 0.28)';
            ctx.fillRect(sx + segBoxSize / 2 - 1.5, sy + segBoxSize / 2 - 1.5, 3, 3);
        }
    }

    // 4. Cabeza Viperina Esculpida (Segmento 0)
    const hSeg = snake.segments[0];
    const hx = hSeg.x * GRID_SIZE + 2;
    const hy = hSeg.y * GRID_SIZE + 2;
    const headSize = 16;
    const dx = snake.dir.x;
    const dy = snake.dir.y;
    const centerHx = hx + headSize / 2;
    const centerHy = hy + headSize / 2;

    // Resplandor neón ligero alrededor de la cabeza en su color
    ctx.fillStyle = pal.hex;
    ctx.globalAlpha = (snake.invulnerableTicks > 0 ? 0.14 : 0.20);
    ctx.beginPath();
    ctx.arc(centerHx, centerHy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = snake.invulnerableTicks > 0 ? (0.65 + 0.35 * Math.sin(time / 60)) : 1.0;

    ctx.fillStyle = pal.head;
    drawRoundRect(ctx, hx, hy, headSize, headSize, 6);
    ctx.fill();

    // Placa dorsal de la cabeza
    ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
    ctx.beginPath();
    ctx.ellipse(centerHx, centerHy - 1, 5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ojos de depredador calculados según dirección
    let eye1, eye2;
    if (dx === 1) {
        eye1 = { x: centerHx + 3.5, y: centerHy - 4.2 };
        eye2 = { x: centerHx + 3.5, y: centerHy + 4.2 };
    } else if (dx === -1) {
        eye1 = { x: centerHx - 3.5, y: centerHy - 4.2 };
        eye2 = { x: centerHx - 3.5, y: centerHy + 4.2 };
    } else if (dy === 1) {
        eye1 = { x: centerHx - 4.2, y: centerHy + 3.5 };
        eye2 = { x: centerHx + 4.2, y: centerHy + 3.5 };
    } else {
        eye1 = { x: centerHx - 4.2, y: centerHy - 3.5 };
        eye2 = { x: centerHx + 4.2, y: centerHy - 3.5 };
    }

    [eye1, eye2].forEach(e => {
        ctx.fillStyle = '#02180c';
        ctx.beginPath();
        ctx.arc(e.x, e.y, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffea00';
        ctx.beginPath();
        ctx.arc(e.x, e.y, 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000000';
        const pupilW = Math.abs(dx) > 0 ? 0.9 : 1.8;
        const pupilH = Math.abs(dx) > 0 ? 3.0 : 0.9;
        ctx.fillRect(e.x - pupilW / 2 + dx * 0.6, e.y - pupilH / 2 + dy * 0.6, pupilW, pupilH);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(e.x - 0.7, e.y - 1.2, 1.2, 1.2);
    });

    // Lengua bífida animada
    const tongueCycle = Math.sin(time / 70 + snake.slot);
    if (tongueCycle > 0.25 && GameState.gameRunning) {
        const tx = centerHx + dx * 8.5;
        const ty = centerHy + dy * 8.5;
        const tipX = tx + dx * 6.5;
        const tipY = ty + dy * 6.5;

        ctx.strokeStyle = '#ff0055';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tipX, tipY);

        const perpX = -dy;
        const perpY = dx;
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX + dx * 2.8 + perpX * 2.8, tipY + dy * 2.8 + perpY * 2.8);
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX + dx * 2.8 - perpX * 2.8, tipY + dy * 2.8 - perpY * 2.8);
        ctx.stroke();
    }

    // Escudo de invulnerabilidad (gracia inicial de 10 ticks)
    if (snake.invulnerableTicks > 0) {
        const shieldRadius = 15 + Math.sin(time / 80) * 1.5;
        ctx.strokeStyle = pal.hex;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(centerHx, centerHy, shieldRadius, 0, Math.PI * 2);
        ctx.stroke();

        const shieldAngle = time / 90;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(centerHx, centerHy, shieldRadius, shieldAngle, shieldAngle + Math.PI * 0.65);
        ctx.stroke();
    }

    // Etiqueta P1/P2/P3/P4 sobre la cabeza en modo Multijugador
    if (GameState.isMultiplayer) {
        const tagY = hy > GRID_SIZE + 12 ? hy - 3 : hy + headSize + 9;
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.5;
        ctx.strokeText(pal.tag, centerHx, tagY);
        ctx.fillStyle = pal.hex;
        ctx.fillText(pal.tag, centerHx, tagY);
        ctx.textAlign = 'left';
    }

    ctx.restore();
}

function draw(time = performance.now()) {
    ctx.save();
    
    // Sacudida de pantalla (Screen Shake) — rellenar borde opaco antes de trasladar (alpha: false)
    if (GameState.screenShake > 0) {
        ctx.fillStyle = '#020604';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        const shakeX = (Math.random() - 0.5) * GameState.screenShake;
        const shakeY = (Math.random() - 0.5) * GameState.screenShake;
        ctx.translate(shakeX, shakeY);
    }

    // Fondo opaco + rejilla + nodos + retículo pre-renderizados en cache estático
    ctx.drawImage(getStaticBgCanvas(), 0, 0);

    // Detección de peligro por proximidad a los muros perimetrales (cualquier serpiente viva)
    let nearWall = false;
    for (let i = 0; i < GameState.snakes.length; i++) {
        const s = GameState.snakes[i];
        if (!s.alive || s.segments.length === 0) continue;
        const h = s.segments[0];
        if (h.x <= 1 || h.x >= COLS - 2 || h.y <= 1 || h.y >= ROWS - 2) {
            nearWall = true;
            break;
        }
    }
    const wallAlarm = nearWall && Math.floor(time / 110) % 2 === 0;

    // Pared perimetral de peligro (Grosor = 20px)
    ctx.fillStyle = '#08140e';
    ctx.fillRect(0, 0, CANVAS_WIDTH, GRID_SIZE);
    ctx.fillRect(0, CANVAS_HEIGHT - GRID_SIZE, CANVAS_WIDTH, GRID_SIZE);
    ctx.fillRect(0, 0, GRID_SIZE, CANVAS_HEIGHT);
    ctx.fillRect(CANVAS_WIDTH - GRID_SIZE, 0, GRID_SIZE, CANVAS_HEIGHT);

    // Franjas diagonales hazard de peligro
    ctx.fillStyle = wallAlarm ? 'rgba(255, 77, 109, 0.35)' : (nearWall ? 'rgba(255, 183, 3, 0.20)' : 'rgba(61, 255, 138, 0.09)');
    for (let i = 0; i < CANVAS_WIDTH; i += 24) {
        ctx.fillRect(i + 3, 3, 8, GRID_SIZE - 6);
        ctx.fillRect(i + 3, CANVAS_HEIGHT - GRID_SIZE + 3, 8, GRID_SIZE - 6);
    }
    for (let i = 0; i < CANVAS_HEIGHT; i += 24) {
        ctx.fillRect(3, i + 3, GRID_SIZE - 6, 8);
        ctx.fillRect(CANVAS_WIDTH - GRID_SIZE + 3, i + 3, GRID_SIZE - 6, 8);
    }

    // Línea láser perimetral neón con resplandor
    const laserCol = wallAlarm ? '#ff4d6d' : (nearWall ? '#ffb703' : '#3dff8a');
    ctx.strokeStyle = laserCol;
    ctx.lineWidth = 2.0;
    ctx.strokeRect(GRID_SIZE - 0.5, GRID_SIZE - 0.5, CANVAS_WIDTH - 2 * GRID_SIZE + 1, CANVAS_HEIGHT - 2 * GRID_SIZE + 1);

    // 4 Nodos / Torretas de energía en las esquinas con capacitores
    const cornerW = GRID_SIZE;
    const corners = [
        [0, 0],
        [CANVAS_WIDTH - cornerW, 0],
        [0, CANVAS_HEIGHT - cornerW],
        [CANVAS_WIDTH - cornerW, CANVAS_HEIGHT - cornerW]
    ];
    corners.forEach(([kx, ky]) => {
        ctx.fillStyle = '#102419';
        ctx.fillRect(kx, ky, cornerW, cornerW);
        ctx.strokeStyle = laserCol;
        ctx.lineWidth = 1;
        ctx.strokeRect(kx + 1.5, ky + 1.5, cornerW - 3, cornerW - 3);

        const corePulse = 3.6 + Math.sin(time / 140) * 0.9;
        ctx.fillStyle = wallAlarm ? '#ff4d6d' : '#ffea00';
        ctx.beginPath();
        ctx.arc(kx + cornerW / 2, ky + cornerW / 2, corePulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(kx + cornerW / 2 - 1, ky + cornerW / 2 - 1, 2, 2);
    });

    // ----------------------------------------------------
    // Comidas Principales: Manzanas Neón 3D (1 en 1P, hasta 3 en MP)
    // ----------------------------------------------------
    for (let fIdx = 0; fIdx < GameState.foods.length; fIdx++) {
        const food = GameState.foods[fIdx];
        const fx = food.x * GRID_SIZE;
        const fy = food.y * GRID_SIZE;
        const bob = Math.sin(time / 160 + fIdx * 1.4) * 1.5;
        const appleX = fx + 10;
        const appleY = fy + 10 + bob;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(appleX, fy + 17, Math.max(2, 6.5 - bob * 0.4), Math.max(1, 2.2 - bob * 0.15), 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 42, 109, 0.16)';
        ctx.beginPath();
        ctx.arc(appleX, appleY, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 42, 109, 0.28)';
        ctx.beginPath();
        ctx.arc(appleX, appleY, 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#d81b60';
        ctx.beginPath();
        ctx.arc(appleX - 2.8, appleY + 0.5, 5.0, 0, Math.PI * 2);
        ctx.arc(appleX + 2.8, appleY + 0.5, 5.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff1744';
        ctx.beginPath();
        ctx.arc(appleX, appleY + 1.5, 5.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.ellipse(appleX - 2.8, appleY - 2.2, 2.0, 1.2, -Math.PI / 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(61, 255, 138, 0.35)';
        ctx.beginPath();
        ctx.arc(appleX + 3.2, appleY + 4.0, 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#8d6e63';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(appleX, appleY - 3.5);
        ctx.quadraticCurveTo(appleX + 1.5, appleY - 6.5, appleX + 3.5, appleY - 7.5);
        ctx.stroke();

        ctx.fillStyle = '#00e676';
        ctx.beginPath();
        ctx.ellipse(appleX + 4.5, appleY - 5.5, 3.2, 1.8, Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b9f6ca';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(appleX + 2.5, appleY - 5.5);
        ctx.lineTo(appleX + 6.5, appleY - 5.5);
        ctx.stroke();
    }

    // ----------------------------------------------------
    // Comida Bonus: Estrella Dorada Cósmica Centelleante
    // ----------------------------------------------------
    if (GameState.bonusFood) {
        const bx = GameState.bonusFood.x * GRID_SIZE;
        const by = GameState.bonusFood.y * GRID_SIZE;
        const bBob = Math.sin(time / 110) * 2.0;
        const starX = bx + 10;
        const starY = by + 10 + bBob;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.40)';
        ctx.beginPath();
        ctx.ellipse(starX, by + 17, 7, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 183, 3, 0.18)';
        ctx.beginPath();
        ctx.arc(starX, starY, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 215, 0, 0.34)';
        ctx.beginPath();
        ctx.arc(starX, starY, 12, 0, Math.PI * 2);
        ctx.fill();

        const timerFraction = Math.max(0, GameState.bonusTimer / 60);
        const ringCol = timerFraction > 0.4 ? '#ffea00' : '#ff4d6d';
        ctx.strokeStyle = ringCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(starX, starY, 13.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * timerFraction);
        ctx.stroke();

        const outerR = 8.5;
        const innerR = 3.8;
        ctx.fillStyle = '#ffb300';
        ctx.beginPath();
        for (let p = 0; p < 16; p++) {
            const r = (p % 2 === 0) ? outerR : innerR;
            const a = (p * Math.PI) / 8 - Math.PI / 2;
            const px = starX + Math.cos(a) * r;
            const py = starY + Math.sin(a) * r;
            if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(starX, starY, 3.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.fillRect(starX - 5.5, starY - 0.75, 11, 1.5);
        ctx.fillRect(starX - 0.75, starY - 5.5, 1.5, 11);

        const orbitA = time / 110;
        const ox1 = starX + Math.cos(orbitA) * 11;
        const oy1 = starY + Math.sin(orbitA) * 11;
        const ox2 = starX + Math.cos(orbitA + Math.PI) * 11;
        const oy2 = starY + Math.sin(orbitA + Math.PI) * 11;

        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ox1, oy1, 2.0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffea00';
        ctx.beginPath(); ctx.arc(ox1, oy1, 3.2, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ox2, oy2, 2.0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#00f5d4';
        ctx.beginPath(); ctx.arc(ox2, oy2, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // ----------------------------------------------------
    // Las Cyber-Víboras (1 a 4 jugadores simultáneos)
    // ----------------------------------------------------
    for (let s = 0; s < GameState.snakes.length; s++) {
        drawSingleSnake(GameState.snakes[s], time);
    }

    // ----------------------------------------------------
    // Efectos de Partículas Activas
    // ----------------------------------------------------
    GameState.particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, p.size), 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1.0;

    // ----------------------------------------------------
    // Textos Flotantes (+10, +50 BONUS!, +500 SURVIVOR!)
    // ----------------------------------------------------
    GameState.floatingTexts.forEach(ft => {
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.globalAlpha = ft.alpha;
        
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, ft.x, ft.y);
        
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
    });
    ctx.globalAlpha = 1.0;
    ctx.textAlign = 'left';

    // ----------------------------------------------------
    // HUD Cibernético en Pantalla
    // ----------------------------------------------------
    if (GameState.gameRunning) {
        ctx.font = '8px "Press Start 2P", monospace';
        if (GameState.isMultiplayer) {
            const aliveCount = GameState.snakes.filter(s => s.alive).length;
            ctx.fillStyle = 'rgba(61, 255, 138, 0.85)';
            ctx.fillText(`ALIVE:${aliveCount}/${GameState.snakes.length}`, 28, CANVAS_HEIGHT - 6);
        } else if (GameState.snakes[0]) {
            ctx.fillStyle = 'rgba(61, 255, 138, 0.75)';
            ctx.fillText(`LEN:${GameState.snakes[0].segments.length}`, 28, CANVAS_HEIGHT - 6);
        }

        if (GameState.bonusFood && GameState.bonusTimer > 0) {
            ctx.fillStyle = '#ffb703';
            ctx.textAlign = 'right';
            const remainSec = Math.ceil(GameState.bonusTimer / (60 / 9));
            ctx.fillText(`STAR:${remainSec}s`, CANVAS_WIDTH - 28, CANVAS_HEIGHT - 6);
            ctx.textAlign = 'left';
        }
    }

    ctx.restore();
}

function updateScore() {
    if (GameState.isMultiplayer) {
        const topScore = GameState.snakes.reduce((m, s) => Math.max(m, s.score), 0);
        GameState.score = topScore;
        if (mpScoreBar) {
            const html = GameState.snakes.map(s => {
                const deadCls = s.alive ? '' : ' dead';
                const shortNick = escapeHtml(s.nickname.substring(0, 5));
                const livesCount = typeof s.lives === 'number' ? s.lives : 0;
                return `<span class="mp-score-pill${deadCls}" style="color:${s.color};"><span class="pill-slot">${s.palette.tag}</span> ${shortNick} <span class="pill-lives">♥${livesCount}</span> <span class="pill-score">${s.score}</span></span>`;
            }).join('');
            if (_hudCache.mpScoreBar !== html) {
                _hudCache.mpScoreBar = html;
                mpScoreBar.innerHTML = html;
            }
        }
    } else {
        const p1Score = GameState.snakes[0] ? GameState.snakes[0].score : 0;
        GameState.score = p1Score;
        setHudText(scoreElement, 'score', `SCORE: ${GameState.score.toString().padStart(3, '0')}`);
    }
}

function startAttractMode() {
    stopLobby();
    GameState.victory = false;
    if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
    if (mpPodiumContainer) mpPodiumContainer.classList.add('hidden');
    stopAttractMode();
    if (window.resetTimeout) {
        clearTimeout(window.resetTimeout);
        window.resetTimeout = null;
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    loadRanking();

    GameState.isDemo = true;
    GameState.adPlaying = false;
    GameState.gameRunning = true;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.paused = false;
    GameState.isRespawning = false;
    GameState.lives = INITIAL_LIVES;
    GameState.currentNickname = 'DEMO';

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_END' }, '*'); } catch (_) {}
    }

    resetDemoSnakeSilently();
    GameState.lastTime = performance.now();
    updateLivesDisplay();
    setPlayerNickHud('PLAYER: DEMO', 'var(--amber)');

    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('hidden');
    if (qrPanel) qrPanel.classList.remove('hidden');
}

function stopAttractMode() {
    GameState.isDemo = false;
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
}

function endMatch(isVictory = false) {
    if (GameState.isDemo) {
        resetDemoSnakeSilently();
        return;
    }
    if (GameState.gameOver) return;

    const ranked = [...GameState.snakes].sort((a, b) => {
        if (a.alive !== b.alive) return a.alive ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        return b.deathOrder - a.deathOrder;
    });

    const winner = ranked[0] || { nickname: GameState.currentNickname || 'VIPER', score: GameState.score, color: PLAYER_PALETTE[0].hex };
    const isMp = ranked.length > 1;

    if ((isVictory || isMp) && audio.playBonus) {
        audio.playBonus();
    } else {
        audio.playGameOver();
    }

    GameState.gameRunning = false;
    GameState.running = false;
    GameState.gameOver = true;
    GameState.victory = !!isVictory || isMp;

    // Guardar el puntaje más alto en el Hall of Fame
    saveRanking(winner.score, winner.nickname);

    // Notificar individualmente a cada controlador conectado con su puntaje y posición
    const notifiedIds = new Set();
    ranked.forEach((p, idx) => {
        if (p.playerId != null) {
            const ch = dataChannels.get(p.playerId);
            if (ch && ch.readyState === 'open') {
                try {
                    ch.send(JSON.stringify({
                        type: 'game_over',
                        score: p.score,
                        rank: idx + 1,
                        totalPlayers: ranked.length,
                        winnerName: winner.nickname,
                        victory: (idx === 0 && isMp) || !!isVictory
                    }));
                    notifiedIds.add(p.playerId);
                } catch (_) {}
            }
        }
    });

    // Fallback para cualquier canal abierto no incluido en ranked
    dataChannels.forEach((ch, pid) => {
        if (!notifiedIds.has(pid) && ch && ch.readyState === 'open') {
            try {
                ch.send(JSON.stringify({
                    type: 'game_over',
                    score: winner.score,
                    rank: 1,
                    totalPlayers: ranked.length,
                    winnerName: winner.nickname,
                    victory: !!isVictory
                }));
            } catch (_) {}
        }
    });

    if (gameOverOverlay) {
        const titleEl = gameOverOverlay.querySelector('h2');
        if (isMp) {
            if (titleEl) {
                titleEl.innerHTML = `🏆 ¡${escapeHtml(winner.nickname)} GANA!`;
                titleEl.style.color = winner.color;
            }
            if (mpPodiumContainer && mpPodiumList) {
                const medals = ['🥇 1°', '🥈 2°', '🥉 3°', '4°'];
                mpPodiumList.innerHTML = ranked.map((p, idx) =>
                    `<li class="podium-row" style="color:${p.color};">
                        <span class="podium-left"><span>${medals[idx] || (idx + 1) + '°'}</span> <span>${p.palette.tag} ${escapeHtml(p.nickname.substring(0, 8))}</span></span>
                        <span class="podium-score">${p.score.toString().padStart(3, '0')}</span>
                    </li>`
                ).join('');
                mpPodiumContainer.classList.remove('hidden');
            }
        } else {
            if (titleEl) {
                titleEl.innerHTML = isVictory ? '¡FELICITACIONES!<br>¡GANASTE!' : 'GAME OVER';
                titleEl.style.color = isVictory ? '#3dff8a' : '';
            }
            if (mpPodiumContainer) mpPodiumContainer.classList.add('hidden');
        }
        gameOverOverlay.classList.toggle('victory-mode', !!isVictory || isMp);
        gameOverOverlay.classList.remove('hidden');
    }

    const resetDelayMs = isMp ? 5000 : 3000;
    if (window.resetTimeout) clearTimeout(window.resetTimeout);
    window.resetTimeout = setTimeout(() => {
        if (!GameState.gameRunning && !GameState.adPlaying) {
            GameState.victory = false;
            if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
            resetSignaling();
        }
    }, resetDelayMs);
}

// Alias retrocompatible
function gameOver(isVictory = false) {
    endMatch(isVictory);
}

function startGame(roster = null) {
    if (GameState.isRespawning) return;

    stopLobby();
    stopAttractMode();
    if (window.resetTimeout) {
        clearTimeout(window.resetTimeout);
        window.resetTimeout = null;
    }

    init(roster);
    GameState.isDemo = false;
    GameState.adPlaying = false;
    GameState.paused = false;
    GameState.gameOver = false;
    GameState.victory = false;
    GameState.lives = INITIAL_LIVES;
    updateLivesDisplay();
    GameState.gameRunning = true;
    GameState.running = true;
    GameState.lastTime = performance.now();

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_START' }, '*'); } catch (_) {}
    }

    // Ocultar overlays inmediatamente
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

    if (playerNickElement && !GameState.isMultiplayer) {
        const nick = (!GameState.currentNickname || GameState.currentNickname === 'Player' || GameState.currentNickname === 'DEMO')
            ? 'VIPER'
            : GameState.currentNickname;
        GameState.currentNickname = nick;
        setPlayerNickHud(`PLAYER: ${nick.toUpperCase().substring(0, 8)}`, '');
    }

    audio.init();
    audio.playStart();
}

window.addEventListener('keydown', (e) => {
    if (GameState.adPlaying) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
            if (typeof window._finishCurrentAd === 'function') {
                window._finishCurrentAd();
            }
        }
        return;
    }

    if (audio.init) audio.init();
    if (GameState.isRespawning) return;

    const key = e.key.toLowerCase();

    // Si está en lobby, Espacio/Enter inicia la partida multijugador inmediatamente
    if (GameState.inLobby) {
        if (key === ' ' || key === 'enter') {
            e.preventDefault();
            startMatchFromLobby();
        }
        return;
    }

    // Si está en modo demo, pausa o game over, Espacio/Enter/Flechas/WASD inicia partida local 1P
    if (GameState.isDemo || !GameState.gameRunning || GameState.gameOver) {
        if ([' ', 'enter', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) {
            e.preventDefault();
            GameState.currentNickname = 'VIPER';
            playPreGameAdThenStart('VIPER', () => {
                startGame();
                const p1 = GameState.snakes[0];
                if (p1) {
                    if (['arrowup', 'w'].includes(key)) setSnakeDirection(p1, 0, -1);
                    if (['arrowdown', 's'].includes(key)) setSnakeDirection(p1, 0, 1);
                    if (['arrowleft', 'a'].includes(key)) setSnakeDirection(p1, -1, 0);
                    if (['arrowright', 'd'].includes(key)) setSnakeDirection(p1, 1, 0);
                }
            });
            return;
        }
    }

    const p1 = GameState.snakes[0];
    if (p1 && p1.alive) {
        if (['arrowup', 'w'].includes(key)) setSnakeDirection(p1, 0, -1);
        if (['arrowdown', 's'].includes(key)) setSnakeDirection(p1, 0, 1);
        if (['arrowleft', 'a'].includes(key)) setSnakeDirection(p1, -1, 0);
        if (['arrowright', 'd'].includes(key)) setSnakeDirection(p1, 1, 0);
    }
});

[mainScreen, gameOverOverlay].forEach(el => {
    if (el) {
        el.addEventListener('click', () => {
            if (GameState.adPlaying) return;
            if (audio.init) audio.init();
            if (GameState.inLobby) {
                startMatchFromLobby();
                return;
            }
            if ((GameState.isDemo || !GameState.gameRunning || GameState.gameOver) && !GameState.isRespawning) {
                GameState.currentNickname = 'VIPER';
                playPreGameAdThenStart('VIPER', () => startGame());
            }
        });
    }
});

// Dimensiones de referencia de la consola arcade (fallback si aún no hay layout)
const ARCADE_NATURAL_W = 534;
const ARCADE_NATURAL_H = 488;

// Auto-scale to fit browser window with high responsiveness
let _lastScaleKey = '';
function autoScale() {
    const container = document.querySelector('.container');
    if (!container) return;

    // offsetWidth / offsetHeight devuelven siempre las dimensiones sin transform
    const naturalW = container.offsetWidth || ARCADE_NATURAL_W;
    const naturalH = container.offsetHeight || ARCADE_NATURAL_H;
    const availableW = window.innerWidth || document.documentElement.clientWidth;
    const availableH = window.innerHeight || document.documentElement.clientHeight;
    if (!availableW || !availableH || !naturalW || !naturalH) return;

    const scaleKey = `${availableW}x${availableH}x${naturalW}x${naturalH}`;
    if (scaleKey === _lastScaleKey) return;
    _lastScaleKey = scaleKey;

    const padding = 8;
    const scaleX = (availableW - padding) / naturalW;
    const scaleY = (availableH - padding) / naturalH;
    const scale = Math.max(0.1, Math.min(scaleX, scaleY));

    container.style.transform = `scale(${scale})`;
}

// Inicialización inmediata y arranque de modo demostración
loadRanking();
startAttractMode();
updateQrCode();
autoScale();
draw();
requestAnimationFrame(gameLoop);
connectSignaling();

function initDomAndAttract() {
    updateQrCode();
    autoScale();
    loadRanking();
    if (!GameState.isDemo && !GameState.gameRunning && !GameState.adPlaying && !GameState.inLobby) {
        startAttractMode();
    }

    const audioToggleBtn = document.getElementById('audio-toggle-btn');
    if (audioToggleBtn) {
        audioToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            if (!audio.ctx) audio.init();
            else audio.resume();
            audio.playBeep();
        });
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel) {
        qrPanel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying || GameState.inLobby) return;
            audio.init();
            GameState.currentNickname = 'VIPER';
            playPreGameAdThenStart('VIPER', () => startGame());
        });
    }
}

// Soporte robusto tanto para carga síncrona como asíncrona dentro de iframes
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDomAndAttract);
} else {
    initDomAndAttract();
}

// Multi-stage event bindings to ensure accurate dimensions
window.addEventListener('resize', autoScale);
document.addEventListener('fullscreenchange', autoScale);
document.addEventListener('webkitfullscreenchange', autoScale);
window.addEventListener('load', () => {
    updateQrCode();
    autoScale();
    if (!GameState.gameRunning && !GameState.isDemo && !GameState.adPlaying) {
        startAttractMode();
    }
});
if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
        autoScale();
    });
}

// Observe document body changes
if (window.ResizeObserver) {
    let resizeTimer = null;
    const ro = new ResizeObserver(() => {
        if (!resizeTimer) {
            resizeTimer = requestAnimationFrame(() => {
                autoScale();
                resizeTimer = null;
            });
        }
    });
    ro.observe(document.body);
}

// Listen for messages from screen parent frame (rescale, get ranking)
window.addEventListener('message', (event) => {
    if (!event.data) return;
    if (event.data.type === 'RESCALE') {
        autoScale();
    } else if (event.data.type === 'GET_RANKING') {
        loadRanking();
    }
});

// Periodic retries after mount to handle dynamic layout shifts (images, QR)
[0, 50, 150, 300, 600, 1200].forEach(delay => setTimeout(autoScale, delay));

requestAdVideo();

// === Control de Audio en Pantalla TV desde el Portal (por defecto silenciado dentro del Hub; audio siempre activo en el control móvil) ===
(function setupPortalScreenAudioControl() {
    if (window.__myPlayAdScreenAudioInstalled) return;
    window.__myPlayAdScreenAudioInstalled = true;

    const isEmbeddedInHub = window.parent && window.parent !== window;
    // Si corre dentro del Hub (iframe), la TV arranca silenciada hasta que el Portal envíe audioEnabled=true.
    // Si se abre standalone (pruebas locales con teclado), mantiene audio activo al 100%.
    window.__MYPLAYAD_SCREEN_AUDIO_ENABLED = !isEmbeddedInHub;
    window.__MYPLAYAD_SCREEN_AUDIO_VOLUME = isEmbeddedInHub ? 50 : 100;

    const applyAudioPolicy = () => {
        const volPct = Math.max(0, Math.min(100, Number(window.__MYPLAYAD_SCREEN_AUDIO_VOLUME ?? 50)));
        const volRatio = volPct / 100;
        const allowScreenAudio = Boolean(window.__MYPLAYAD_SCREEN_AUDIO_ENABLED) && volPct > 0;
        try {
            if (typeof audio !== 'undefined' && audio) {
                if (!audio.__portalAudioHooked) {
                    audio.__portalAudioHooked = true;
                    audio.__lastAdMuteReq = Boolean(audio.adMuted);
                    audio.__defaultGain = (audio.masterGain && audio.masterGain.gain && audio.masterGain.gain.value > 0)
                        ? audio.masterGain.gain.value
                        : 0.45;

                    if (typeof audio.init === 'function') {
                        audio.__origInit = audio.init.bind(audio);
                        audio.init = function() {
                            const v = Math.max(0, Math.min(100, Number(window.__MYPLAYAD_SCREEN_AUDIO_VOLUME ?? 50)));
                            if (!window.__MYPLAYAD_SCREEN_AUDIO_ENABLED || v <= 0) return;
                            return audio.__origInit();
                        };
                    }
                    if (typeof audio.resume === 'function') {
                        audio.__origResume = audio.resume.bind(audio);
                        audio.resume = function() {
                            const v = Math.max(0, Math.min(100, Number(window.__MYPLAYAD_SCREEN_AUDIO_VOLUME ?? 50)));
                            if (!window.__MYPLAYAD_SCREEN_AUDIO_ENABLED || v <= 0) return;
                            return audio.__origResume();
                        };
                    }
                    if (typeof audio.setMutedForAd === 'function') {
                        audio.__origSetMutedForAd = audio.setMutedForAd.bind(audio);
                        audio.setMutedForAd = function(muted) {
                            audio.__lastAdMuteReq = Boolean(muted);
                            // adMuted controla únicamente la pausa durante el video publicitario
                            // para NO bloquear broadcastSFX() hacia el celular durante la partida.
                            const res = audio.__origSetMutedForAd(audio.__lastAdMuteReq);
                            const v = Math.max(0, Math.min(100, Number(window.__MYPLAYAD_SCREEN_AUDIO_VOLUME ?? 50)));
                            const allowed = Boolean(window.__MYPLAYAD_SCREEN_AUDIO_ENABLED) && v > 0;
                            if (audio.ctx) {
                                try {
                                    if (!allowed) {
                                        if (audio.masterGain) {
                                            audio.masterGain.gain.cancelScheduledValues(audio.ctx.currentTime);
                                            audio.masterGain.gain.setValueAtTime(0, audio.ctx.currentTime);
                                        }
                                        if (audio.ctx.state === 'running') {
                                            audio.ctx.suspend().catch(() => {});
                                        }
                                    } else if (!audio.__lastAdMuteReq && audio.masterGain) {
                                        audio.masterGain.gain.cancelScheduledValues(audio.ctx.currentTime);
                                        audio.masterGain.gain.setValueAtTime((audio.__defaultGain || 0.45) * (v / 100), audio.ctx.currentTime);
                                    }
                                } catch (_) {}
                            }
                            return res;
                        };
                    }
                }

                // Mantener audio.adMuted fiel al estado real de publicidad (nunca forzar true por TV mute)
                audio.adMuted = Boolean(audio.__lastAdMuteReq);

                if (allowScreenAudio && !audio.__lastAdMuteReq) {
                    if (!audio.ctx && typeof audio.__origInit === 'function') {
                        audio.__origInit();
                    }
                    if (audio.ctx) {
                        try {
                            if (audio.masterGain) {
                                audio.masterGain.gain.cancelScheduledValues(audio.ctx.currentTime);
                                audio.masterGain.gain.setValueAtTime((audio.__defaultGain || 0.45) * volRatio, audio.ctx.currentTime);
                            }
                            if (audio.ctx.state === 'suspended') {
                                audio.ctx.resume().catch(() => {});
                            }
                        } catch (_) {}
                    }
                } else if (audio.ctx) {
                    try {
                        if (audio.masterGain) {
                            audio.masterGain.gain.cancelScheduledValues(audio.ctx.currentTime);
                            audio.masterGain.gain.setValueAtTime(0, audio.ctx.currentTime);
                        }
                        if (audio.ctx.state === 'running') {
                            audio.ctx.suspend().catch(() => {});
                        }
                    } catch (_) {}
                }
            }
        } catch (_) {}

        try {
            const adEl = document.getElementById('ad-video-player');
            if (adEl) {
                adEl.muted = !allowScreenAudio;
                adEl.volume = volRatio;
            }
        } catch (_) {}
    };

    window.addEventListener('message', (event) => {
        if (!event.data || typeof event.data !== 'object') return;
        if (event.data.type === 'SET_SCREEN_AUDIO') {
            window.__MYPLAYAD_SCREEN_AUDIO_ENABLED = Boolean(event.data.enabled);
            if (typeof event.data.volume === 'number' && Number.isFinite(event.data.volume)) {
                window.__MYPLAYAD_SCREEN_AUDIO_VOLUME = Math.max(0, Math.min(100, Math.round(event.data.volume)));
            }
            applyAudioPolicy();
        } else if (event.data.type === 'AD_VIDEO_RESPONSE') {
            if (typeof event.data.audioEnabled === 'boolean') {
                window.__MYPLAYAD_SCREEN_AUDIO_ENABLED = Boolean(event.data.audioEnabled);
            }
            if (typeof event.data.audioVolume === 'number' && Number.isFinite(event.data.audioVolume)) {
                window.__MYPLAYAD_SCREEN_AUDIO_VOLUME = Math.max(0, Math.min(100, Math.round(event.data.audioVolume)));
            }
            applyAudioPolicy();
        }
    });

    // Aplicar política inicial tras la creación de `audio` y al iniciar anuncios
    setTimeout(applyAudioPolicy, 0);
    setTimeout(applyAudioPolicy, 800);
})();
