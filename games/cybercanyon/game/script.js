// ==============================================================================
// CYBER CANYON: QuestWorld 3D - Arcade Host Script
// Vuelo supersónico en primera persona a través de un cañón vectorial CRT
// ==============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const playerNickElement = document.getElementById('player-nick');
const shieldsCountElement = document.getElementById('shields-count');
const speedIndicator = document.getElementById('speed-indicator');
const gameOverOverlay = document.getElementById('game-over-overlay');
const waitingOverlay = document.getElementById('waiting-overlay');
const mainScreen = document.getElementById('main-screen');
const rankingList = document.getElementById('ranking-list');
const qrContainer = document.getElementById('qrcode');
const iceRouteElement = document.getElementById('ice-route');

const adVideoOverlay = document.getElementById('ad-video-overlay');
const adVideoPlayer = document.getElementById('ad-video-player');
const adCountdown = document.getElementById('ad-countdown');
const adPilotName = document.getElementById('ad-pilot-name');
let cachedAdVideoUrl = null;
let adVideoPromise = null;

const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 320;
const FOV = 230;

// Estado Global de la Partida
const GameState = {
    running: false,
    isDemo: false,
    paused: false,
    gameOver: false,
    adPlaying: false,
    score: 0,
    highScore: 0,
    distance: 0,
    shields: 3,
    maxShields: 3,
    speed: 135, // km/h
    baseSpeed: 135,
    maxSpeed: 380,
    boost: false,
    currentNickname: 'PILOT',
    roomId: Math.random().toString(36).substring(2, 6).toUpperCase(),
    lastTime: 0,
    screenShake: 0,
    glitchFlash: 0
};

let gameOverTimeout = null;
let gameOverTime = 0;

// Nave / Cámara del Jugador (Vuelo libre 3D en cabina)
const Player = {
    x: 0,          // Posición X en el mundo
    y: 0,          // Posición Y en el mundo (altitud de vuelo)
    z: 0,          // Distancia avanzada a lo largo del cañón
    vx: 0,
    vy: 0,
    speed: 160,
    roll: 0,       // Inclinación lateral (banking)
    targetRoll: 0,
    pitch: 0,      // Cabeceo de vuelo (morro arriba/abajo)
    yaw: 0,        // Orientación hacia las curvas
    invulnerableTime: 0,
    fireCooldown: 0,
    fireRate: 0.16,
    isFiring: false
};

// Sistema de Audio Web Audio API Sintetizado
class CyberAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.droneOsc = null;
        this.droneGain = null;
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
                this.masterGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
                this.startEngineDrone();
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
                this.masterGain.gain.setValueAtTime(this.adMuted ? 0 : 0.4, now);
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

    startEngineDrone() {
        if (!this.ctx || this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        if (this.droneOsc) return;
        try {
            this.droneOsc = this.ctx.createOscillator();
            this.droneGain = this.ctx.createGain();
            this.droneOsc.type = 'sawtooth';
            this.droneOsc.frequency.setValueAtTime(50, this.ctx.currentTime);
            this.droneGain.gain.setValueAtTime(0.04, this.ctx.currentTime);

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(220, this.ctx.currentTime);

            this.droneOsc.connect(filter);
            filter.connect(this.droneGain);
            this.droneGain.connect(this.masterGain);
            this.droneOsc.start();
        } catch (e) {}
    }

    stopEngineDrone() {
        if (this.droneOsc) {
            try { this.droneOsc.stop(); } catch (_) {}
            try { this.droneOsc.disconnect(); } catch (_) {}
            this.droneOsc = null;
        }
        if (this.droneGain) {
            try { this.droneGain.disconnect(); } catch (_) {}
            this.droneGain = null;
        }
    }

    updateDroneSpeed(speedRatio) {
        if (!this.ctx || !this.droneOsc || this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        const targetFreq = 50 + speedRatio * 85;
        this.droneOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
    }

    playPassGate() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('gate');
        if (!this.ctx) return;
        this.resume();
        const t = this.ctx.currentTime;
        const freqs = [523.25, 659.25, 783.99, 1046.5];
        freqs.forEach((f, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t + idx * 0.04);
            gain.gain.setValueAtTime(0.18, t + idx * 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.04 + 0.25);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.04);
            osc.stop(t + idx * 0.04 + 0.25);
        });
    }

    playEnemyLaser() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('laser');
        if (!this.ctx) return;
        this.resume();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(850, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.16);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.18);
    }

    playPlayerLaser() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('player_laser');
        if (!this.ctx) return;
        this.resume();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1150, t);
        osc.frequency.exponentialRampToValueAtTime(220, t + 0.12);
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.14);
    }

    playExplosion() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('explosion');
        if (!this.ctx) return;
        this.resume();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(35, t + 0.35);
        gain.gain.setValueAtTime(0.38, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.38);
    }

    playWallHit() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('hit');
        if (!this.ctx) return;
        this.resume();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, t);
        osc.frequency.linearRampToValueAtTime(40, t + 0.18);
        gain.gain.setValueAtTime(0.35, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.22);
    }

    playCrash() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('crash');
        if (!this.ctx) return;
        this.resume();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(25, t + 0.6);
        gain.gain.setValueAtTime(0.4, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.65);
    }
}

const audio = new CyberAudio();

// ==============================================================================
// MODELADO PROCEDURAL DEL CAÑÓN (CURVAS EN S, PROFUNDIDAD Y ESTRATOS ORGÁNICOS)
// ==============================================================================

const CANYON_NUM_TIERS = 13;
const CANYON_TIERS = [];
for (let t = 0; t < CANYON_NUM_TIERS; t++) {
    const u = t / (CANYON_NUM_TIERS - 1); // 0 = fosa inferior, 1 = cresta superior
    const signed = (u - 0.5) * 2;         // -1 abajo .. +1 arriba
    CANYON_TIERS.push({
        u,
        signed,
        // Ancho proporcionado al aspecto 400x320: las líneas barren limpiamente de borde izquierdo/derecho hacia la garganta central
        xExpand: 0.72 + 0.24 * Math.pow(Math.abs(signed), 1.4),
        // Altura balanceada (-0.64..+0.64) para cubrir toda la altura lateral sin escaparse por arriba/abajo
        yFactor: 0.64 - u * 1.28,
        // Desfase muy sutil para relieve esculpido paralelo (cero cruces)
        phase: t * 0.05
    });
}

function getCanyonAt(z) {
    // Curvas horizontales en S elegantes, siempre visibles al frente sin doblarse sobre sí mismas
    const cX = 64 * Math.sin(z * 0.0032) + 24 * Math.sin(z * 0.0066 + 0.7);
    // Ondulación vertical suave (colinas y valles del cañón)
    const cY = -16 * Math.sin(z * 0.0032) - 7 * Math.sin(z * 0.0068);
    // Relieve orgánico suave en acantilados (sin bucles ni inversiones de dirección)
    const leftBulge = 9 * Math.sin(z * 0.011) + 4 * Math.sin(z * 0.021 + 0.5);
    const rightBulge = 9 * Math.sin(z * 0.011 + 1.1) + 4 * Math.sin(z * 0.021 + 1.6);
    const halfWidth = 88;   // Ancho jugable seguro
    const wallHeight = 148; // Altura de paredes proporcionada al encuadre
    return { cX, cY, halfWidth, wallHeight, leftBulge, rightBulge };
}

// Compuertas / Anillos de datos cibernéticos
const GATES = [];
const GATE_INTERVAL = 140;
let nextGateZ = 160;

function spawnGatesAhead(playerZ) {
    while (nextGateZ < playerZ + 550) {
        const canyon = getCanyonAt(nextGateZ);
        GATES.push({
            z: nextGateZ,
            x: canyon.cX + (Math.sin(nextGateZ * 0.015) * 20),
            y: canyon.cY + (Math.cos(nextGateZ * 0.012) * 14),
            radius: 36,
            passed: false
        });
        nextGateZ += GATE_INTERVAL;
    }
    while (GATES.length > 0 && GATES[0].z < playerZ - 60) {
        GATES.shift();
    }
}

// Obstáculos estáticos del cañón (Monolitos y barreras láser)
const OBSTACLES = [];
const OBSTACLE_INTERVAL = 240;
let nextObstacleZ = 220;

function spawnObstaclesAhead(playerZ) {
    while (nextObstacleZ < playerZ + 550) {
        const canyon = getCanyonAt(nextObstacleZ);
        const isPillar = (Math.floor(nextObstacleZ / OBSTACLE_INTERVAL) % 2 === 0);
        if (isPillar) {
            const laneOffsets = [-36, 0, 36];
            const chosenX = laneOffsets[Math.floor(Math.random() * laneOffsets.length)];
            OBSTACLES.push({
                type: 'pillar',
                z: nextObstacleZ,
                relX: chosenX,
                x: canyon.cX + chosenX,
                y: canyon.cY + (canyon.wallHeight * 0.35) - 35,
                width: 24,
                height: 80,
                passed: false
            });
        } else {
            const isHigh = Math.random() > 0.5;
            const barrierRelY = isHigh ? -(canyon.wallHeight * 0.38) : (canyon.wallHeight * 0.12);
            OBSTACLES.push({
                type: 'barrier',
                z: nextObstacleZ,
                relX: 0,
                x: canyon.cX,
                y: canyon.cY + barrierRelY,
                width: canyon.halfWidth * 1.5,
                height: 16,
                passed: false
            });
        }
        nextObstacleZ += OBSTACLE_INTERVAL;
    }
    while (OBSTACLES.length > 0 && OBSTACLES[0].z < playerZ - 60) {
        OBSTACLES.shift();
    }
}

// Enemigos estáticos (Torretas centinela con disparos de plasma)
const ENEMIES = [];
const ENEMY_INTERVAL = 280;
let nextEnemyZ = 320;

function spawnEnemiesAhead(playerZ) {
    while (nextEnemyZ < playerZ + 550) {
        const canyon = getCanyonAt(nextEnemyZ);
        const wallOffsets = [-40, 40, 0];
        const chosenOffset = wallOffsets[Math.floor(Math.random() * wallOffsets.length)];
        ENEMIES.push({
            id: Math.random(),
            type: 'turret',
            z: nextEnemyZ,
            relX: chosenOffset,
            x: canyon.cX + chosenOffset,
            y: canyon.cY + (Math.sin(nextEnemyZ * 0.02) * 16),
            radius: 16,
            hasShot: false,
            passed: false
        });
        nextEnemyZ += ENEMY_INTERVAL;
    }
    while (ENEMIES.length > 0 && ENEMIES[0].z < playerZ - 60) {
        ENEMIES.shift();
    }
}

// Proyectiles de plasma enemigos
const PROJECTILES = [];

// Disparos láser de la nave del jugador
const PLAYER_LASERS = [];

// Sistema de partículas de explosión vectorial CRT (capado a 35 para RPi 5 1GB)
const PARTICLES = [];
const MAX_PARTICLES = 35;

// Vértices unitarios precalculados para compuertas hexagonales
const HEX_COS = [0, 1, 2, 3, 4, 5].map(a => Math.cos(a * Math.PI / 3));
const HEX_SIN = [0, 1, 2, 3, 4, 5].map(a => Math.sin(a * Math.PI / 3));

function firePlayerLaser() {
    audio.playPlayerLaser();
    const forwardSpeed = (GameState.speed * (GameState.boost ? 1.55 : 1.0)) / 3.6;
    const laserSpeed = forwardSpeed + 260; // m/s
    const launchZ = Player.z + 10;

    // Disparo gemelo (ala izquierda y ala derecha de la nave)
    PLAYER_LASERS.push({
        x: Player.x - 14,
        y: Player.y + 4,
        z: launchZ,
        vx: Player.yaw * 110,
        vy: Player.pitch * 110,
        vz: laserSpeed,
        radius: 6,
        life: 1.5
    });

    PLAYER_LASERS.push({
        x: Player.x + 14,
        y: Player.y + 4,
        z: launchZ,
        vx: Player.yaw * 110,
        vy: Player.pitch * 110,
        vz: laserSpeed,
        radius: 6,
        life: 1.5
    });
}

function spawnExplosion(x, y, z, color = '#3dff8a', count = 16) {
    audio.playExplosion();
    const spawnCount = Math.min(count, 14);
    const overflow = (PARTICLES.length + spawnCount) - MAX_PARTICLES;
    if (overflow > 0) {
        PARTICLES.splice(0, overflow);
    }
    for (let i = 0; i < spawnCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 55;
        PARTICLES.push({
            x: x,
            y: y,
            z: z,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            vz: (Math.random() - 0.5) * 45,
            color: color,
            life: 0.55,
            maxLife: 0.55,
            size: 3 + Math.random() * 3.5
        });
    }
}

// ==============================================================================
// RED WEBRTC Y SEÑALIZACIÓN
// ==============================================================================

const peerConnections = new Map();
const dataChannels = new Map();
const pendingCandidates = new Map();
let socket = null;

const signalingState = {
    shouldReconnect: true,
    manualClose: false
};

function setIceRouteText(text) {
    if (iceRouteElement) iceRouteElement.textContent = `ICE: ${text}`;
}

function getIceRouteType(stats) {
    let localCandidate = null;
    stats.forEach(report => {
        if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            localCandidate = stats.get(report.localCandidateId);
        }
    });
    return localCandidate ? (localCandidate.candidateType === 'relay' ? 'TURN' : 'STUN') : null;
}

function refreshIceRoute(pc) {
    pc.getStats().then(stats => {
        const routeType = getIceRouteType(stats);
        setIceRouteText(routeType || 'DIRECT');
    }).catch(() => setIceRouteText('OK'));
}

function connectSignalingServer() {
    if (socket && socket.readyState === WebSocket.OPEN) return;

    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const serverUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const signalingUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    updateQrCode();
    const currentSocket = socket = new WebSocket(signalingUrl);

    currentSocket.onopen = () => {
        if (socket !== currentSocket) return;
        document.getElementById('room-id').textContent = `ID: ${GameState.roomId}`;
        socket.send(JSON.stringify({ 
            type: 'register', 
            role: 'host', 
            roomId: GameState.roomId,
            maxPlayers: CONFIG.MAX_PLAYERS 
        }));
    };

    currentSocket.onerror = (e) => console.error('WebSocket error:', e);

    currentSocket.onclose = () => {
        if (!signalingState.manualClose) {
            setTimeout(connectSignalingServer, 2000);
        }
    };

    currentSocket.onmessage = async (message) => {
        try {
            const data = JSON.parse(message.data);

            if (data.type === 'offer') {
                await handleOffer(data);
            } else if (data.type === 'candidate') {
                const pc = peerConnections.get(data.playerId);
                if (pc && pc.remoteDescription) {
                    await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                } else {
                    if (!pendingCandidates.has(data.playerId)) {
                        pendingCandidates.set(data.playerId, []);
                    }
                    pendingCandidates.get(data.playerId).push(data.candidate);
                }
            } else if (data.type === 'controller_connected') {
                waitingOverlay.classList.add('hidden');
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
            }
        } catch (e) {
            console.error('Error procesando señalización:', e);
        }
    };
}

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

    // Congelar inmediatamente la simulación y silenciar todo audio del juego
    GameState.adPlaying = true;
    GameState.isDemo = false;
    GameState.running = false;
    GameState.paused = true;
    audio.setMutedForAd(true);
    Player.vx = 0;
    Player.vy = 0;
    Player.isFiring = false;
    GameState.boost = false;

    if (waitingOverlay) waitingOverlay.classList.add('hidden');
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

    const startDirectlyWithoutAd = () => {
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        broadcastToControllers({ type: 'game_start' });
        startGameCallback();
    };

    if (!adVideoOverlay || !adVideoPlayer) {
        startDirectlyWithoutAd();
        return;
    }

    let adAbortedBeforeStart = false;
    window._abortCurrentAd = () => {
        adAbortedBeforeStart = true;
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
        if (window.parent && window.parent !== window) {
            try { window.parent.postMessage({ type: 'GAME_AD_END' }, '*'); } catch (_) {}
        }
    };

    const startAdPlayback = (videoUrl) => {
        if (adAbortedBeforeStart) return;
        if (!videoUrl) {
            console.log('[ad] No hay video publicitario configurado. Arrancando partida de una.');
            startDirectlyWithoutAd();
            return;
        }

        // SOLO avisar al celular si REALMENTE hay un video publicitario válido para reproducir
        broadcastToControllers({ type: 'ad_playing', nickname: nickname });

        GameState.adPlaying = true;
        if (adPilotName) adPilotName.textContent = `PILOTO: ${(nickname || 'PILOT').toUpperCase()}`;
        if (adCountdown) adCountdown.textContent = 'INICIANDO...';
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

            broadcastToControllers({ type: 'game_start' });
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
                if (adCountdown) adCountdown.textContent = `JUEGO EN: ${remaining}s`;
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

        safetyTimer = setTimeout(finishAd, 65000);
    };

    requestAdVideo().then((videoUrl) => {
        if (adAbortedBeforeStart) return;
        startAdPlayback(videoUrl);
    });
}

function handleControllerDisconnect(playerId, force = false) {
    const dc = dataChannels.get(playerId);
    const pc = peerConnections.get(playerId);

    if (!force && dc && dc.readyState === 'open') {
        console.log(`[webrtc] Desconexión ignorada para player ${playerId}: DataChannel sigue abierto`);
        return;
    }

    try { if (dc) dc.close(); } catch (_) {}
    try { if (pc) pc.close(); } catch (_) {}
    peerConnections.delete(playerId);
    dataChannels.delete(playerId);
    pendingCandidates.delete(playerId);

    // Preservar la transición de GAME OVER / Victoria hasta que termine su temporizador (3s)
    if (GameState.gameOver || GameState.victory) {
        return;
    }
    if (peerConnections.size === 0 && !GameState.isDemo) {
        // Cancelar cualquier publicidad pre-juego en curso y restaurar estado inicial con nuevo QR
        if (typeof window._abortCurrentAd === 'function') {
            window._abortCurrentAd();
        } else if (GameState.adPlaying) {
            if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);
        }
        audio.stopEngineDrone();
        if (gameOverTimeout) {
            clearTimeout(gameOverTimeout);
            gameOverTimeout = null;
        }
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

        // Generar nueva sala y código QR listo para el siguiente jugador
        GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
        const roomEl = document.getElementById('room-id');
        if (roomEl) roomEl.textContent = `ID: ${GameState.roomId}`;
        updateQrCode();
        if (socket && socket.readyState === WebSocket.OPEN) {
            try {
                socket.send(JSON.stringify({
                    type: 'register',
                    role: 'host',
                    roomId: GameState.roomId,
                    maxPlayers: CONFIG.MAX_PLAYERS
                }));
            } catch (_) {}
        }
        startAttractMode();
    }
}

// Watchdog de desconexión silenciosa (si el celular cierra/pierde señal sin avisar)
setInterval(() => {
    if (peerConnections.size === 0 || GameState.isDemo || GameState.gameOver || GameState.victory) return;
    const now = Date.now();
    for (const [playerId, dc] of Array.from(dataChannels.entries())) {
        if (!dc || dc.readyState === 'closed' || dc.readyState === 'closing') {
            handleControllerDisconnect(playerId, true);
        } else if (dc._lastSeen && now - dc._lastSeen > 9000) {
            console.log(`[watchdog] Controlador ${playerId} inactivo >9s, regresando a QR`);
            handleControllerDisconnect(playerId, true);
        }
    }
}, 2000);

async function handleOffer(data) {
    const { playerId } = data;
    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) ? window.GAME_CONFIG.getIceConfig() : { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
    const pc = new RTCPeerConnection(rtcConfig);

    peerConnections.set(playerId, pc);
    pendingCandidates.set(playerId, []);

    pc.onicecandidate = (event) => {
        if (event.candidate) {
            socket.send(JSON.stringify({
                type: 'candidate',
                candidate: event.candidate,
                playerId: playerId
            }));
        }
    };

    pc.ondatachannel = (event) => {
        const receiveChannel = event.channel;
        dataChannels.set(playerId, receiveChannel);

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
                    GameState.currentNickname = (input.value || input.nickname || 'PILOT').toUpperCase();
                    const nickStr = `PILOT: ${GameState.currentNickname}`;
                    _hudCache.nick = nickStr;
                    _hudCache.nickColor = '';
                    playerNickElement.textContent = nickStr;
                    playerNickElement.style.color = '';
                    playPreGameAdThenStart(GameState.currentNickname, () => {
                        resetGame();
                    });
                } else {
                    handleControllerInput(input);
                }
            } catch (err) {}
        };

        receiveChannel.onopen = () => {
            receiveChannel._lastSeen = Date.now();
            waitingOverlay.classList.add('hidden');
            refreshIceRoute(pc);
        };

        receiveChannel.onclose = () => {
            handleControllerDisconnect(playerId, true);
        };
    };

    pc.oniceconnectionstatechange = () => {
        refreshIceRoute(pc);
        const state = pc.iceConnectionState;
        if (state === 'disconnected' || state === 'failed' || state === 'closed') {
            handleControllerDisconnect(playerId, true);
        }
    };

    pc.onconnectionstatechange = () => {
        refreshIceRoute(pc);
        const state = pc.connectionState;
        if (state === 'disconnected' || state === 'failed' || state === 'closed') {
            handleControllerDisconnect(playerId, true);
        }
    };

    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }));

    const queued = pendingCandidates.get(playerId) || [];
    for (const c of queued) {
        try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (err) {}
    }
    pendingCandidates.delete(playerId);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    socket.send(JSON.stringify({
        type: 'answer',
        sdp: answer.sdp,
        playerId: playerId
    }));
}

function handleControllerInput(input) {
    if (GameState.adPlaying || GameState.isDemo || !GameState.running) return;
    if (input.x !== undefined && input.y !== undefined) {
        Player.vx = input.x * Player.speed;
        // Control intuitivo: Stick arriba (input.y < 0) = Subir/Ascender (vy < 0); Stick abajo = Bajar/Descender (vy > 0)
        Player.vy = input.y * Player.speed;
    }
    if (input.boost !== undefined) {
        GameState.boost = Boolean(input.boost);
    }
    if (input.fire !== undefined) {
        Player.isFiring = Boolean(input.fire);
    }
}

function broadcastSFX(sfxType) {
    if (GameState.adPlaying || GameState.isDemo) return;
    dataChannels.forEach(dc => {
        if (dc.readyState === 'open') {
            dc.send(JSON.stringify({ type: 'sfx', sound: sfxType }));
        }
    });
}

function notifyGameOver() {
    dataChannels.forEach(channel => {
        if (channel.readyState === 'open') {
            channel.send(JSON.stringify({ type: 'game_over', score: GameState.score }));
        }
    });
}

// ==============================================================================
// LÓGICA DE PARTIDA Y ACTUALIZACIÓN
// ==============================================================================

function initWorldState() {
    const startCanyon = getCanyonAt(0);
    Player.x = startCanyon.cX;
    Player.y = startCanyon.cY;
    Player.z = 0;
    Player.vx = 0;
    Player.vy = 0;
    Player.roll = 0;
    Player.targetRoll = 0;
    Player.pitch = 0;
    Player.yaw = 0;
    Player.invulnerableTime = 0;

    GATES.length = 0;
    nextGateZ = 140;

    OBSTACLES.length = 0;
    nextObstacleZ = 210;

    ENEMIES.length = 0;
    nextEnemyZ = 270;

    PROJECTILES.length = 0;
    PLAYER_LASERS.length = 0;
    PARTICLES.length = 0;
    Player.fireCooldown = 0;
    Player.isFiring = false;

    spawnGatesAhead(0);
    spawnObstaclesAhead(0);
    spawnEnemiesAhead(0);
}

function startAttractMode() {
    GameState.victory = false;
    if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
    stopAttractMode();
    audio.stopEngineDrone();
    const qrPanel = document.getElementById('waiting-qr-panel');

    fetchRanking();

    // Activar Demo Gameplay 3D en vivo (100% silencioso)
    GameState.isDemo = true;
    GameState.adPlaying = false;
    GameState.paused = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.score = 0;
    GameState.distance = 0;
    GameState.shields = GameState.maxShields;
    GameState.speed = 165;
    GameState.boost = false;
    GameState.screenShake = 0;
    GameState.glitchFlash = 0;
    GameState.currentNickname = 'DEMO';

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_END' }, '*'); } catch (_) {}
    }

    initWorldState();
    updateUI();

    if (waitingOverlay) waitingOverlay.classList.remove('hidden');
    if (qrPanel) qrPanel.classList.remove('hidden');
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
}

function stopAttractMode() {
    GameState.isDemo = false;
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
}

function updateDemoAI(dt) {
    const canyonAhead = getCanyonAt(Player.z + 28);
    let targetX = canyonAhead.cX + Math.sin(Player.z * 0.014) * 16;
    let targetY = canyonAhead.cY + Math.cos(Player.z * 0.011) * 9;

    // 1. Alinear hacia el próximo anillo cibernético si está cerca
    for (const gate of GATES) {
        const relZ = gate.z - Player.z;
        if (relZ > 15 && relZ < 140 && !gate.passed) {
            targetX = gate.x;
            targetY = gate.y;
            break;
        }
    }

    // 2. Esquivar monolitos y barreras láser con anticipación
    for (const obs of OBSTACLES) {
        const relZ = obs.z - Player.z;
        if (relZ > 0 && relZ < 155) {
            const obsCanyon = getCanyonAt(obs.z);
            if (obs.type === 'pillar') {
                if (Math.abs(targetX - obs.x) < obs.width / 2 + 26) {
                    targetX = (obs.relX >= 0) ? (obsCanyon.cX - 44) : (obsCanyon.cX + 44);
                }
            } else if (obs.type === 'barrier') {
                if (Math.abs(targetY - obs.y) < obs.height / 2 + 26) {
                    targetY = (obs.y > obsCanyon.cY) ? (obsCanyon.cY - 38) : (obsCanyon.cY + 26);
                }
            }
            break;
        }
    }

    // 3. Esquivar proyectiles enemigos cercanos
    for (const proj of PROJECTILES) {
        const relZ = proj.z - Player.z;
        if (relZ > 0 && relZ < 95) {
            const dx = Player.x - proj.x;
            const dy = Player.y - proj.y;
            if (Math.hypot(dx, dy) < 35) {
                targetX += (dx >= 0 ? 32 : -32);
                targetY += (dy >= 0 ? 22 : -22);
            }
        }
    }

    // 4. Apuntar y disparar láseres contra torretas enemigas (y ráfagas periódicas llamativas)
    let shouldFire = false;
    for (const enemy of ENEMIES) {
        const relZ = enemy.z - Player.z;
        if (relZ > 35 && relZ < 240) {
            shouldFire = true;
            // Si el enemigo está cerca y no hay obstáculo más próximo, alinearse brevemente
            if (relZ > 80 && Math.abs(Player.x - enemy.x) < 32) {
                targetX = enemy.x;
                targetY = enemy.y;
            }
            break;
        }
    }
    // Ráfaga visual ocasional para que el vuelo demo muestre los láseres neón
    if (!shouldFire && (Math.floor(Player.z / 70) % 3 === 0)) {
        shouldFire = true;
    }
    Player.isFiring = shouldFire;

    // 5. Mantener siempre el objetivo dentro de los márgenes seguros del cañón
    const curCanyon = getCanyonAt(Player.z);
    const maxSafeX = curCanyon.halfWidth - 22;
    const maxFloorY = curCanyon.wallHeight * 0.35 - 16;
    const maxRimY = curCanyon.wallHeight * 0.65 - 18;
    targetX = Math.max(curCanyon.cX - maxSafeX, Math.min(curCanyon.cX + maxSafeX, targetX));
    targetY = Math.max(curCanyon.cY - maxRimY, Math.min(curCanyon.cY + maxFloorY, targetY));

    Player.vx = Math.max(-Player.speed, Math.min(Player.speed, (targetX - Player.x) * 4.2));
    Player.vy = Math.max(-Player.speed, Math.min(Player.speed, (targetY - Player.y) * 4.2));
    GameState.boost = false;

    // Mantener velocidad ágil y constante en demo
    if (GameState.speed > 210) GameState.speed = 210;
}

function resetGame() {
    if (gameOverTimeout) {
        clearTimeout(gameOverTimeout);
        gameOverTimeout = null;
    }
    stopAttractMode();
    audio.init();
    audio.startEngineDrone();

    GameState.isDemo = false;
    GameState.adPlaying = false;
    GameState.paused = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.score = 0;
    GameState.distance = 0;
    GameState.shields = GameState.maxShields;
    GameState.speed = GameState.baseSpeed;
    GameState.boost = false;
    GameState.screenShake = 0;
    GameState.glitchFlash = 0;

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_START' }, '*'); } catch (_) {}
    }

    initWorldState();

    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
    updateUI();
}

function handleDemoOrRealDamage() {
    if (GameState.isDemo) {
        startAttractMode();
        return true;
    }
    if (GameState.shields <= 0) {
        endGame();
        return true;
    }
    return false;
}

function update(dt) {
    if (!GameState.running || GameState.gameOver || GameState.adPlaying || GameState.paused) return;

    if (GameState.isDemo) {
        updateDemoAI(dt);
    }

    const effectiveSpeed = (GameState.speed * (GameState.boost ? 1.55 : 1.0));
    const speedRatio = (effectiveSpeed - GameState.baseSpeed) / (GameState.maxSpeed - GameState.baseSpeed);
    audio.updateDroneSpeed(speedRatio);

    const distDelta = (effectiveSpeed / 3.6) * dt; // m/s
    GameState.distance += distDelta;
    Player.z += distDelta;

    if (GameState.speed < GameState.maxSpeed) {
        GameState.speed += dt * 3.0;
    }

    GameState.score += Math.floor(distDelta * (GameState.boost ? 2.5 : 1.0));

    // Desplazamiento libre de vuelo en coordenadas de mundo
    Player.x += Player.vx * dt;
    Player.y += Player.vy * dt;

    // Alabeo reactivo controlado (Roll): mantiene las paredes del cañón monumentales y legibles
    Player.targetRoll = (Player.vx / Player.speed) * 0.22;
    Player.roll += (Player.targetRoll - Player.roll) * 7.5 * dt;

    // Cabeceo de vuelo (Pitch): Inclinación reactiva del morro al subir/bajar (arriba=cielo, abajo=suelo)
    const targetPitch = (Player.vy / Player.speed) * 0.12;
    Player.pitch += (targetPitch - Player.pitch) * 7.5 * dt;

    // Orientación predictiva suave (0.78) hacia las curvas para ver la garganta doblar al frente
    const currentCanyon = getCanyonAt(Player.z);
    const aheadCanyon = getCanyonAt(Player.z + 65);
    const targetYaw = ((aheadCanyon.cX - currentCanyon.cX) / 65) * 0.78;
    Player.yaw += (targetYaw - Player.yaw) * 4.5 * dt;

    // Posición del jugador relativa a la fosa en el punto actual
    const relX = Player.x - currentCanyon.cX;
    const relY = Player.y - currentCanyon.cY;

    const safeMarginX = currentCanyon.halfWidth - 14;
    const safeMarginYFloor = currentCanyon.wallHeight * 0.35 - 8; // Suelo del cañón
    const safeMarginYRim = currentCanyon.wallHeight * 0.65 - 8;   // Techo / Cresta

    if (Player.invulnerableTime > 0) {
        Player.invulnerableTime -= dt;
    }

    let hitWall = false;

    // Colisión lateral (Paredes del cañón si no gira a tiempo en las curvas)
    if (Math.abs(relX) > safeMarginX) {
        hitWall = true;
        Player.x = currentCanyon.cX + Math.sign(relX) * safeMarginX;
        Player.vx = -Player.vx * 0.35;
    }

    // Colisión vertical: Suelo del cañón (si el fondo sube en colina y la nave no asciende a tiempo)
    if (relY > safeMarginYFloor) {
        hitWall = true;
        Player.y = currentCanyon.cY + safeMarginYFloor;
        Player.vy = -Math.abs(Player.vy) * 0.35 - 25; // Rebote hacia arriba
    }
    // Colisión vertical: Techo / Cresta (si la nave vuela demasiado alto o no desciende en el valle)
    else if (relY < -safeMarginYRim) {
        hitWall = true;
        Player.y = currentCanyon.cY - safeMarginYRim;
        Player.vy = Math.abs(Player.vy) * 0.35 + 25; // Rebote hacia abajo
    }

    if (hitWall && Player.invulnerableTime <= 0) {
        GameState.shields--;
        Player.invulnerableTime = 1.0;
        GameState.screenShake = 14;
        GameState.glitchFlash = 1.0;
        audio.playWallHit();

        if (GameState.shields <= 0) {
            if (handleDemoOrRealDamage()) return;
        }
    }

    // Spawn y verificación de anillos cibernéticos
    spawnGatesAhead(Player.z);
    for (const gate of GATES) {
        if (!gate.passed && gate.z <= Player.z + 8 && gate.z >= Player.z - 8) {
            gate.passed = true;
            const distToGate = Math.hypot(Player.x - gate.x, Player.y - gate.y);
            if (distToGate < gate.radius) {
                GameState.score += 300;
                audio.playPassGate();
            }
        }
    }

    // Spawn y verificación de obstáculos estáticos (monolitos y barreras láser)
    spawnObstaclesAhead(Player.z);
    for (const obs of OBSTACLES) {
        const relZ = obs.z - Player.z;
        if (!obs.passed && relZ <= 8 && relZ >= -8) {
            let hit = false;
            if (obs.type === 'pillar') {
                const dx = Math.abs(Player.x - obs.x);
                const dy = Math.abs(Player.y - obs.y);
                if (dx < (obs.width / 2 + 8) && dy < (obs.height / 2 + 8)) {
                    hit = true;
                }
            } else if (obs.type === 'barrier') {
                const dy = Math.abs(Player.y - obs.y);
                const dx = Math.abs(Player.x - obs.x);
                if (dy < (obs.height / 2 + 8) && dx < (obs.width / 2)) {
                    hit = true;
                }
            }

            if (hit && Player.invulnerableTime <= 0) {
                GameState.shields--;
                Player.invulnerableTime = 1.0;
                GameState.screenShake = 16;
                GameState.glitchFlash = 1.0;
                audio.playWallHit();

                if (GameState.shields <= 0) {
                    if (handleDemoOrRealDamage()) return;
                }
            }

            if (relZ <= -6) {
                obs.passed = true;
                if (!hit) {
                    GameState.score += 150; // Bonificación por esquivar obstáculo estático
                }
            }
        }
    }

    // Spawn y verificación de enemigos estáticos (torretas que disparan proyectiles)
    spawnEnemiesAhead(Player.z);
    for (const enemy of ENEMIES) {
        const relZ = enemy.z - Player.z;

        // Disparo de plasma cuando el jugador entra en rango visual
        if (!enemy.hasShot && relZ <= 260 && relZ >= 70) {
            enemy.hasShot = true;
            audio.playEnemyLaser();

            const vClose = (effectiveSpeed / 3.6) + 75; // velocidad relativa de cierre
            const tArrival = Math.max(0.6, relZ / vClose);
            const vx = (Player.x - enemy.x) / tArrival;
            const vy = (Player.y - enemy.y) / tArrival;

            PROJECTILES.push({
                x: enemy.x,
                y: enemy.y,
                z: enemy.z,
                vx: Math.max(-45, Math.min(45, vx)),
                vy: Math.max(-45, Math.min(45, vy)),
                vz: -75,
                radius: 8
            });
        }

        // Colisión física contra la torreta estática
        if (!enemy.passed && relZ <= 8 && relZ >= -8) {
            const dist = Math.hypot(Player.x - enemy.x, Player.y - enemy.y);
            if (dist < (enemy.radius + 12) && Player.invulnerableTime <= 0) {
                GameState.shields--;
                Player.invulnerableTime = 1.0;
                GameState.screenShake = 16;
                GameState.glitchFlash = 1.0;
                audio.playWallHit();

                if (GameState.shields <= 0) {
                    if (handleDemoOrRealDamage()) return;
                }
            }

            if (relZ <= -6) {
                enemy.passed = true;
                GameState.score += 200; // Puntos por evadir al centinela
            }
        }
    }

    // Actualización y colisiones de proyectiles enemigos
    for (let p = PROJECTILES.length - 1; p >= 0; p--) {
        const proj = PROJECTILES[p];
        const oldZ = proj.z;
        proj.z += proj.vz * dt;
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;

        // 1. Colisión contra obstáculos estáticos (Monolitos y barreras bloquean proyectiles enemigos)
        let blockedByObstacle = false;
        for (const obs of OBSTACLES) {
            const minZ = Math.min(oldZ, proj.z) - 8;
            const maxZ = Math.max(oldZ, proj.z) + 8;
            if (obs.z >= minZ && obs.z <= maxZ) {
                if (obs.type === 'pillar') {
                    const dx = Math.abs(proj.x - obs.x);
                    const dy = Math.abs(proj.y - obs.y);
                    if (dx < (obs.width / 2 + proj.radius) && dy < (obs.height / 2 + proj.radius)) {
                        blockedByObstacle = true;
                        break;
                    }
                } else if (obs.type === 'barrier') {
                    const dy = Math.abs(proj.y - obs.y);
                    const dx = Math.abs(proj.x - obs.x);
                    if (dy < (obs.height / 2 + proj.radius) && dx < (obs.width / 2)) {
                        blockedByObstacle = true;
                        break;
                    }
                }
            }
        }

        if (blockedByObstacle) {
            spawnExplosion(proj.x, proj.y, proj.z, '#ff4d6d', 8);
            PROJECTILES.splice(p, 1);
            continue;
        }

        // 2. Colisión contra paredes y suelo del cañón
        const canyonAtProj = getCanyonAt(proj.z);
        const relProjX = Math.abs(proj.x - canyonAtProj.cX);
        const relProjY = proj.y - canyonAtProj.cY;
        if (relProjX > canyonAtProj.halfWidth || relProjY > canyonAtProj.wallHeight * 0.52 || relProjY < -canyonAtProj.wallHeight * 0.52) {
            spawnExplosion(proj.x, proj.y, proj.z, '#ff4d6d', 6);
            PROJECTILES.splice(p, 1);
            continue;
        }

        // 3. Colisión contra el jugador
        const relZ = proj.z - Player.z;
        if (relZ <= 7 && relZ >= -7) {
            const dist = Math.hypot(Player.x - proj.x, Player.y - proj.y);
            if (dist < 20 && Player.invulnerableTime <= 0) {
                GameState.shields--;
                Player.invulnerableTime = 1.0;
                GameState.screenShake = 16;
                GameState.glitchFlash = 1.0;
                audio.playWallHit();
                PROJECTILES.splice(p, 1);

                if (GameState.shields <= 0) {
                    if (handleDemoOrRealDamage()) return;
                }
                continue;
            }
        }

        if (proj.z < Player.z - 25) {
            PROJECTILES.splice(p, 1);
        }
    }

    // Gestión de disparo de la nave del jugador (cañones gemelos)
    if (keyState.fire || Player.isFiring) {
        Player.fireCooldown -= dt;
        if (Player.fireCooldown <= 0) {
            firePlayerLaser();
            Player.fireCooldown = Player.fireRate;
        }
    } else {
        Player.fireCooldown = Math.max(0, Player.fireCooldown - dt);
    }

    // Actualización de láseres del jugador y detección de impactos 3D
    for (let l = PLAYER_LASERS.length - 1; l >= 0; l--) {
        const laser = PLAYER_LASERS[l];
        laser.z += laser.vz * dt;
        laser.x += laser.vx * dt;
        laser.y += laser.vy * dt;
        laser.life -= dt;

        let laserConsumed = false;

        // 1. Impacto contra torretas enemigas (ÚNICO elemento destructible)
        for (let e = ENEMIES.length - 1; e >= 0; e--) {
            const enemy = ENEMIES[e];
            const dz = Math.abs(laser.z - enemy.z);
            if (dz < 16) {
                const dist = Math.hypot(laser.x - enemy.x, laser.y - enemy.y);
                if (dist < enemy.radius + 12) {
                    spawnExplosion(enemy.x, enemy.y, enemy.z, '#ff4d6d', 20);
                    ENEMIES.splice(e, 1);
                    laserConsumed = true;
                    GameState.score += 500;
                    break;
                }
            }
        }

        // 2. Chocar contra monolitos y barreras (El obstáculo es indestructible, el láser se disipa con chispas)
        if (!laserConsumed) {
            for (const obs of OBSTACLES) {
                const dz = Math.abs(laser.z - obs.z);
                if (dz < 16) {
                    let hitObs = false;
                    if (obs.type === 'pillar') {
                        const dx = Math.abs(laser.x - obs.x);
                        const dy = Math.abs(laser.y - obs.y);
                        if (dx < (obs.width / 2 + 8) && dy < (obs.height / 2 + 8)) {
                            hitObs = true;
                        }
                    } else if (obs.type === 'barrier') {
                        const dy = Math.abs(laser.y - obs.y);
                        const dx = Math.abs(laser.x - obs.x);
                        if (dy < (obs.height / 2 + 8) && dx < (obs.width / 2)) {
                            hitObs = true;
                        }
                    }
                    if (hitObs) {
                        spawnExplosion(laser.x, laser.y, laser.z, '#ffb703', 5);
                        laserConsumed = true;
                        break;
                    }
                }
            }
        }

        if (laserConsumed || laser.life <= 0 || laser.z > Player.z + 450) {
            PLAYER_LASERS.splice(l, 1);
        }
    }

    // Actualización de partículas de explosión
    for (let pt = PARTICLES.length - 1; pt >= 0; pt--) {
        const p = PARTICLES[pt];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.life -= dt;
        if (p.life <= 0) {
            PARTICLES.splice(pt, 1);
        }
    }

    if (GameState.screenShake > 0) {
        GameState.screenShake = Math.max(0, GameState.screenShake - dt * 25);
    }
    if (GameState.glitchFlash > 0) {
        GameState.glitchFlash = Math.max(0, GameState.glitchFlash - dt * 4);
    }

    updateUI();
}

// ==============================================================================
// RENDERIZADOR 3D: CAÑÓN PROFUNDO CON CURVAS EN S Y ESTRATOS NEÓN TERRAZADOS
// ==============================================================================

function traceSmoothCurve(pointsX, pointsY, startIdx, endIdx) {
    if (endIdx - startIdx < 1) return;
    ctx.moveTo(pointsX[startIdx], pointsY[startIdx]);
    for (let i = startIdx + 1; i < endIdx; i++) {
        const mx = (pointsX[i] + pointsX[i + 1]) * 0.5;
        const my = (pointsY[i] + pointsY[i + 1]) * 0.5;
        ctx.quadraticCurveTo(pointsX[i], pointsY[i], mx, my);
    }
    ctx.lineTo(pointsX[endIdx], pointsY[endIdx]);
}

function draw() {
    ctx.fillStyle = '#020403';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const centerX = CANVAS_WIDTH / 2;
    const centerY = CANVAS_HEIGHT / 2;

    ctx.save();

    // Sacudida por impacto
    if (GameState.screenShake > 0) {
        const shakeX = (Math.random() - 0.5) * GameState.screenShake;
        const shakeY = (Math.random() - 0.5) * GameState.screenShake;
        ctx.translate(shakeX, shakeY);
    }

    // Rotación de alabeo (Roll) en el centro de visión
    ctx.translate(centerX, centerY);
    ctx.rotate(-Player.roll);
    ctx.translate(-centerX, -centerY);

    // Rebanadas profundas del cañón proyectadas de lejos hacia cerca
    const numSlices = 36;
    const sliceSpacing = 13;
    const maxZ = numSlices * sliceSpacing;
    const offsetZ = Player.z % sliceSpacing;

    const projectedSlices = [];
    // Arreglos por estrato (10 izquierda + 10 derecha) para trazado curvo continuo por lotes
    const leftStrataX = Array.from({ length: CANYON_NUM_TIERS }, () => []);
    const rightStrataX = Array.from({ length: CANYON_NUM_TIERS }, () => []);
    const strataY = Array.from({ length: CANYON_NUM_TIERS }, () => []);

    for (let i = numSlices; i >= 1; i--) {
        const relZ = (i * sliceSpacing) - offsetZ;
        if (relZ <= 6) continue;

        const worldZ = Player.z + relZ;
        const canyon = getCanyonAt(worldZ);
        const relCamX = (canyon.cX - Player.x) - Player.yaw * relZ;
        const relCamY = (canyon.cY - Player.y) - Player.pitch * relZ;

        const scale = FOV / relZ;
        const px = centerX + relCamX * scale;
        const py = centerY + relCamY * scale;

        const hw = canyon.halfWidth * scale;
        const wh = canyon.wallHeight * scale;
        const depthT = Math.max(0, Math.min(1, 1.0 - relZ / maxZ)); // 0 = muy lejos, 1 = frente a cámara
        const alpha = Math.max(0.08, Math.pow(depthT, 1.45));

        const waveBase = worldZ * 0.011;
        const floorY = py + wh * 0.44;
        const rimY = py - wh * 0.64;
        const floorLeftX = px - (canyon.halfWidth * 0.70 - canyon.leftBulge * 0.65) * scale;
        const floorRightX = px + (canyon.halfWidth * 0.70 - canyon.rightBulge * 0.65) * scale;

        for (let t = 0; t < CANYON_NUM_TIERS; t++) {
            const tier = CANYON_TIERS[t];
            // Relieve orgánico suave compartido por toda la pared (curvas limpias estilo cañón esculpido)
            const subtleRippleL = Math.sin(waveBase + tier.phase) * 2.2;
            const subtleRippleR = Math.sin(waveBase + tier.phase + 1.1) * 2.2;
            const shelfWaveL = canyon.leftBulge * 0.75 + subtleRippleL;
            const shelfWaveR = canyon.rightBulge * 0.75 + subtleRippleR;

            const lx = px - (canyon.halfWidth * tier.xExpand - shelfWaveL) * scale;
            const rx = px + (canyon.halfWidth * tier.xExpand - shelfWaveR) * scale;
            const ty = py + (canyon.wallHeight * tier.yFactor) * scale;

            leftStrataX[t].push(lx);
            rightStrataX[t].push(rx);
            strataY[t].push(ty);
        }

        projectedSlices.push({
            worldZ,
            relZ,
            scale,
            px,
            py,
            hw,
            wh,
            floorY,
            rimY,
            floorLeftX,
            floorRightX,
            depthT,
            alpha
        });
    }

    const totalPts = projectedSlices.length;

    // 1. GARGANTA CENTRAL PROFUNDA: PELDAÑOS HORIZONTALES QUE SE PIERDEN EN LA OSCURIDAD
    if (totalPts > 2) {
        // Banda lejana de peldaños del suelo (fósforo muy tenue en la profundidad)
        const midSplit = Math.floor(totalPts * 0.42);
        const nearSplit = Math.floor(totalPts * 0.74);

        const drawFloorRungs = (fromIdx, toIdx, strokeStyle, lineWidth) => {
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = lineWidth;
            ctx.beginPath();
            for (let s = fromIdx; s < toIdx; s++) {
                const sl = projectedSlices[s];
                // Escalones luminosos verticales en la garganta central (efecto túnel abismal)
                ctx.moveTo(sl.floorLeftX, sl.floorY);
                ctx.lineTo(sl.floorRightX, sl.floorY);
                // Rungs tenues a media altura y techo lejano del desfiladero central (como en la referencia)
                const midGorgeY = sl.py + (sl.wh * 0.08);
                const highGorgeY = sl.py - (sl.wh * 0.28);
                const wInset = (sl.floorRightX - sl.floorLeftX) * 0.08;
                ctx.moveTo(sl.floorLeftX + wInset, midGorgeY);
                ctx.lineTo(sl.floorRightX - wInset, midGorgeY);
                ctx.moveTo(sl.floorLeftX + wInset, highGorgeY);
                ctx.lineTo(sl.floorRightX - wInset, highGorgeY);
            }
            ctx.stroke();
        };

        drawFloorRungs(0, midSplit, 'rgba(42, 195, 105, 0.20)', 1.0);
        drawFloorRungs(midSplit, nearSplit, 'rgba(55, 225, 125, 0.30)', 1.2);
        drawFloorRungs(nearSplit, totalPts, 'rgba(72, 255, 148, 0.42)', 1.4);

        // 2. SILUETA OPACA DE ROCA EN LAS PAREDES (oclusión real de curvas lejanas)
        ctx.fillStyle = '#020503';
        // Masa rocosa izquierda
        ctx.beginPath();
        ctx.moveTo(-140, -140);
        ctx.lineTo(projectedSlices[0].floorLeftX, -140);
        for (let i = 0; i < totalPts; i++) {
            ctx.lineTo(projectedSlices[i].floorLeftX, projectedSlices[i].floorY);
        }
        ctx.lineTo(-140, CANVAS_HEIGHT + 140);
        ctx.closePath();
        ctx.fill();

        // Masa rocosa derecha
        ctx.beginPath();
        ctx.moveTo(CANVAS_WIDTH + 140, -140);
        ctx.lineTo(projectedSlices[0].floorRightX, -140);
        for (let i = 0; i < totalPts; i++) {
            ctx.lineTo(projectedSlices[i].floorRightX, projectedSlices[i].floorY);
        }
        ctx.lineTo(CANVAS_WIDTH + 140, CANVAS_HEIGHT + 140);
        ctx.closePath();
        ctx.fill();

        // 3. ESTRATOS TOPOGRÁFICOS NEÓN CURVOS EN PAREDES IZQUIERDA Y DERECHA (3 bandas de profundidad + brillo sin shadowBlur)
        const strokeBand = (startIdx, endIdx, strokeStyle, lineWidth) => {
            if (endIdx <= startIdx) return;
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = lineWidth;
            ctx.beginPath();
            for (let t = 0; t < CANYON_NUM_TIERS; t++) {
                traceSmoothCurve(leftStrataX[t], strataY[t], startIdx, endIdx);
                traceSmoothCurve(rightStrataX[t], strataY[t], startIdx, endIdx);
            }
            ctx.stroke();
        };

        const b1End = Math.min(totalPts - 1, midSplit);
        const b2Start = Math.max(0, midSplit - 1);
        const b2End = Math.min(totalPts - 1, nearSplit);
        const b3Start = Math.max(0, nearSplit - 1);
        const b3End = totalPts - 1;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Banda lejana (profundidad oscura)
        strokeBand(0, b1End, 'rgba(34, 175, 92, 0.28)', 1.0);

        // Banda media (bloom suave + neón fósforo)
        strokeBand(b2Start, b2End, 'rgba(42, 225, 115, 0.22)', 3.6);
        strokeBand(b2Start, b2End, 'rgba(61, 255, 138, 0.72)', 1.5);

        // Banda cercana (bloom amplio + fósforo intenso + núcleo brillante blanco-verde)
        strokeBand(b3Start, b3End, 'rgba(45, 255, 130, 0.26)', 6.0);
        strokeBand(b3Start, b3End, 'rgba(72, 255, 148, 0.96)', 2.2);
        strokeBand(b3Start, b3End, 'rgba(215, 255, 232, 0.85)', 0.9);
    }

    // 3. ANILLOS / COMPUERTAS CIBERNÉTICAS
    for (const gate of GATES) {
        const relZ = gate.z - Player.z;
        if (relZ > 5 && relZ < maxZ) {
            const scale = FOV / relZ;
            const gx = centerX + (gate.x - Player.x - Player.yaw * relZ) * scale;
            const gy = centerY + (gate.y - Player.y - Player.pitch * relZ) * scale;
            const gr = gate.radius * scale;
            const alpha = Math.max(0.2, Math.min(1.0, 1.0 - (relZ / maxZ)));

            ctx.lineWidth = Math.max(2, 3.5 * scale);
            ctx.strokeStyle = gate.passed 
                ? `rgba(61, 255, 138, ${(alpha * 0.35).toFixed(2)})` 
                : `rgba(255, 183, 3, ${alpha.toFixed(2)})`;

            ctx.beginPath();
            for (let a = 0; a < 6; a++) {
                const hx = gx + HEX_COS[a] * gr;
                const hy = gy + HEX_SIN[a] * gr;
                if (a === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.stroke();
        }
    }

    // 4. OBSTÁCULOS ESTÁTICOS (Monolitos y barreras láser)
    for (const obs of OBSTACLES) {
        const relZ = obs.z - Player.z;
        if (relZ > 5 && relZ < maxZ) {
            const scale = FOV / relZ;
            const ox = centerX + (obs.x - Player.x - Player.yaw * relZ) * scale;
            const oy = centerY + (obs.y - Player.y - Player.pitch * relZ) * scale;
            const alpha = Math.max(0.25, Math.min(1.0, 1.0 - Math.pow(relZ / maxZ, 1.2)));

            if (obs.type === 'pillar') {
                const pw = obs.width * scale;
                const ph = obs.height * scale;
                ctx.strokeStyle = `rgba(255, 183, 3, ${alpha.toFixed(2)})`; // Ámbar neón
                ctx.lineWidth = Math.max(1.5, 3.5 * scale);
                ctx.strokeRect(ox - pw / 2, oy - ph / 2, pw, ph);

                // Rejilla interna del monolito
                ctx.beginPath();
                ctx.moveTo(ox - pw / 2, oy);
                ctx.lineTo(ox + pw / 2, oy);
                ctx.moveTo(ox, oy - ph / 2);
                ctx.lineTo(ox, oy + ph / 2);
                ctx.stroke();
            } else if (obs.type === 'barrier') {
                const bw = obs.width * scale;
                const bh = obs.height * scale;
                ctx.strokeStyle = `rgba(255, 77, 109, ${alpha.toFixed(2)})`; // Carmesí peligro
                ctx.lineWidth = Math.max(2, 3.8 * scale);

                // Viga horizontal láser y emisores verticales
                ctx.beginPath();
                ctx.moveTo(ox - bw / 2, oy);
                ctx.lineTo(ox + bw / 2, oy);
                ctx.moveTo(ox - bw / 2, oy - bh);
                ctx.lineTo(ox - bw / 2, oy + bh);
                ctx.moveTo(ox + bw / 2, oy - bh);
                ctx.lineTo(ox + bw / 2, oy + bh);
                ctx.stroke();
            }
        }
    }

    // 5. ENEMIGOS ESTÁTICOS (Torretas Centinela Tron)
    const enemyBlinkAmber = Math.floor(Date.now() / 120) % 2 === 0;
    for (const enemy of ENEMIES) {
        const relZ = enemy.z - Player.z;
        if (relZ > 5 && relZ < maxZ) {
            const scale = FOV / relZ;
            const ex = centerX + (enemy.x - Player.x - Player.yaw * relZ) * scale;
            const ey = centerY + (enemy.y - Player.y - Player.pitch * relZ) * scale;
            const er = enemy.radius * scale;
            const alpha = Math.max(0.25, Math.min(1.0, 1.0 - (relZ / maxZ)));

            ctx.strokeStyle = `rgba(255, 77, 109, ${alpha.toFixed(2)})`; // Carmesí neón
            ctx.lineWidth = Math.max(2, 3.5 * scale);

            // Diamante / Octaedro flotante
            ctx.beginPath();
            ctx.moveTo(ex, ey - er * 1.3);
            ctx.lineTo(ex + er, ey);
            ctx.lineTo(ex, ey + er * 1.3);
            ctx.lineTo(ex - er, ey);
            ctx.closePath();
            ctx.stroke();

            // Núcleo / Ojo cañón del centinela (parpadea antes de disparar)
            ctx.fillStyle = (!enemy.hasShot && relZ <= 290) 
                ? (enemyBlinkAmber ? '#ffb703' : '#ff4d6d')
                : `rgba(255, 77, 109, ${(alpha * 0.7).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(ex, ey, Math.max(2.5, 4.5 * scale), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 6. PROYECTILES DE PLASMA ENEMIGOS (Esferas circulares de plasma, claramente diferenciadas de las torretas romboides)
    for (const proj of PROJECTILES) {
        const relZ = proj.z - Player.z;
        if (relZ > 2 && relZ < maxZ) {
            const scale = FOV / relZ;
            const px = centerX + (proj.x - Player.x - Player.yaw * relZ) * scale;
            const py = centerY + (proj.y - Player.y - Player.pitch * relZ) * scale;
            const pr = Math.max(3.5, proj.radius * scale);
            const alpha = Math.max(0.4, Math.min(1.0, 1.0 - (relZ / maxZ)));

            // Anillo / halo de radiación de plasma
            ctx.strokeStyle = `rgba(255, 77, 109, ${(alpha * 0.7).toFixed(2)})`;
            ctx.lineWidth = Math.max(1.2, 2.5 * scale);
            ctx.beginPath();
            ctx.arc(px, py, pr * 1.35, 0, Math.PI * 2);
            ctx.stroke();

            // Esfera de energía de plasma principal (cuerpo redondo relleno)
            ctx.fillStyle = `rgba(255, 60, 80, ${(alpha * 0.85).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();

            // Borde corona de energía ámbar/fuego
            ctx.strokeStyle = `rgba(255, 183, 3, ${alpha.toFixed(2)})`;
            ctx.lineWidth = Math.max(1.2, 2.2 * scale);
            ctx.stroke();

            // Núcleo esférico blanco incandescente
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, Math.max(1.5, pr * 0.45), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 7. LÁSERES DE LA NAVE DEL JUGADOR
    for (const laser of PLAYER_LASERS) {
        const relZ = laser.z - Player.z;
        if (relZ > 2 && relZ < maxZ) {
            const scale = FOV / relZ;
            const lx = centerX + (laser.x - Player.x - Player.yaw * relZ) * scale;
            const ly = centerY + (laser.y - Player.y - Player.pitch * relZ) * scale;
            const lr = Math.max(2.5, laser.radius * scale);
            const alpha = Math.max(0.4, Math.min(1.0, 1.0 - (relZ / maxZ)));

            ctx.strokeStyle = `rgba(61, 255, 138, ${alpha.toFixed(2)})`; // Fósforo verde neón
            ctx.fillStyle = '#ffffff';
            ctx.lineWidth = Math.max(2, 3.5 * scale);

            // Perno láser alargado
            const boltLength = Math.max(7, 20 * scale);
            ctx.beginPath();
            ctx.moveTo(lx, ly - boltLength);
            ctx.lineTo(lx, ly + boltLength);
            ctx.stroke();

            // Núcleo blanco brillante
            ctx.beginPath();
            ctx.arc(lx, ly, lr * 0.7, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 8. PARTÍCULAS DE EXPLOSIÓN VECTORIALES CRT (sin save/restore por partícula)
    if (PARTICLES.length > 0) {
        for (const p of PARTICLES) {
            const relZ = p.z - Player.z;
            if (relZ > 2 && relZ < maxZ) {
                const scale = FOV / relZ;
                const px = centerX + (p.x - Player.x - Player.yaw * relZ) * scale;
                const py = centerY + (p.y - Player.y - Player.pitch * relZ) * scale;
                const pSize = Math.max(1.8, p.size * scale);
                ctx.fillStyle = p.color;
                ctx.globalAlpha = Math.max(0.1, p.life / p.maxLife);
                ctx.fillRect(px - pSize / 2, py - pSize / 2, pSize, pSize);
            }
        }
        ctx.globalAlpha = 1;
    }

    // 9. CABINA INMERSIVA DE VUELO (Rota con la nave y responde al cabeceo del piloto)
    ctx.save();
    const hudColor = Player.invulnerableTime > 0 
        ? 'rgba(255, 77, 109, 0.9)' 
        : (GameState.boost ? 'rgba(255, 183, 3, 0.9)' : 'rgba(61, 255, 138, 0.75)');

    ctx.strokeStyle = hudColor;
    ctx.fillStyle = hudColor;
    ctx.lineWidth = 1.5;

    // Horizonte artificial estilizado
    const horizonY = centerY - (Player.pitch * 90);
    ctx.beginPath();
    ctx.setLineDash([8, 6]);
    ctx.moveTo(centerX - 80, horizonY);
    ctx.lineTo(centerX - 25, horizonY);
    ctx.moveTo(centerX + 25, horizonY);
    ctx.lineTo(centerX + 80, horizonY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Retícula central de la cabina
    ctx.beginPath();
    ctx.arc(centerX, centerY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.moveTo(centerX - 35, centerY);
    ctx.lineTo(centerX - 12, centerY);
    ctx.lineTo(centerX - 12, centerY + 6);
    ctx.moveTo(centerX + 35, centerY);
    ctx.lineTo(centerX + 12, centerY);
    ctx.lineTo(centerX + 12, centerY + 6);
    ctx.stroke();

    // Bordes de cabina QuestWorld
    ctx.strokeStyle = 'rgba(61, 255, 138, 0.35)';
    ctx.beginPath();
    ctx.moveTo(25, 60); ctx.lineTo(25, 25); ctx.lineTo(60, 25);
    ctx.moveTo(CANVAS_WIDTH - 25, 60); ctx.lineTo(CANVAS_WIDTH - 25, 25); ctx.lineTo(CANVAS_WIDTH - 60, 25);
    ctx.moveTo(25, CANVAS_HEIGHT - 60); ctx.lineTo(25, CANVAS_HEIGHT - 25); ctx.lineTo(60, CANVAS_HEIGHT - 25);
    ctx.moveTo(CANVAS_WIDTH - 25, CANVAS_HEIGHT - 60); ctx.lineTo(CANVAS_WIDTH - 25, CANVAS_HEIGHT - 25); ctx.lineTo(CANVAS_WIDTH - 60, CANVAS_HEIGHT - 25);
    ctx.stroke();

    ctx.restore();

    ctx.restore(); // Fin de la transformación de cámara / roll

    if (GameState.glitchFlash > 0) {
        ctx.fillStyle = `rgba(255, 77, 109, ${GameState.glitchFlash * 0.35})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
}

function gameLoop(timestamp) {
    requestAnimationFrame(gameLoop);

    // No gastar CPU/GPU dibujando canvas mientras se reproduce la publicidad pre-juego
    if (GameState.adPlaying) {
        GameState.lastTime = timestamp;
        return;
    }

    if (!GameState.lastTime) GameState.lastTime = timestamp;
    const elapsedMs = timestamp - GameState.lastTime;

    // En modo demostración (junto al video publicitario en RPi 5 1GB), limitar a ~24 FPS para fluidez del video
    if (GameState.isDemo && elapsedMs < 41) return;

    const dt = Math.min(elapsedMs / 1000, 0.05);
    GameState.lastTime = timestamp;

    update(dt);
    draw();
}

function endGame() {
    if (gameOverTimeout) {
        clearTimeout(gameOverTimeout);
        gameOverTimeout = null;
    }

    audio.playCrash();
    GameState.gameOver = true;
    GameState.running = false;
    gameOverTime = performance.now();
    gameOverOverlay.classList.remove('hidden');
    waitingOverlay.classList.add('hidden');
    notifyGameOver();
    submitScore(GameState.currentNickname, GameState.score);

    // Solo transiciona al Modo Atracción si la partida sigue en Game Over y no se ha reiniciado
    gameOverTimeout = setTimeout(() => {
        if (!GameState.running && GameState.gameOver) {
            GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
            const roomIdEl = document.getElementById('room-id');
            if (roomIdEl) roomIdEl.textContent = `ID: ${GameState.roomId}`;
            updateQrCode();

            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({ 
                    type: 'register', 
                    role: 'host', 
                    roomId: GameState.roomId,
                    maxPlayers: CONFIG.MAX_PLAYERS 
                }));
            }
            startAttractMode();
        }
    }, 3000);
}

const _hudCache = {
    nick: null,
    nickColor: null,
    score: null,
    highScore: null,
    shields: null,
    speed: null
};

function updateUI() {
    if (playerNickElement) {
        const nickStr = GameState.isDemo
            ? 'PLAYER: DEMO'
            : `PILOT: ${(GameState.currentNickname || 'PILOT').toUpperCase()}`;
        const nickColor = GameState.isDemo ? '#ffb703' : '';
        if (_hudCache.nick !== nickStr) {
            _hudCache.nick = nickStr;
            playerNickElement.textContent = nickStr;
        }
        if (_hudCache.nickColor !== nickColor) {
            _hudCache.nickColor = nickColor;
            playerNickElement.style.color = nickColor;
        }
    }

    const scoreStr = `SCORE: ${GameState.score.toString().padStart(4, '0')}`;
    if (scoreElement && _hudCache.score !== scoreStr) {
        _hudCache.score = scoreStr;
        scoreElement.textContent = scoreStr;
    }

    const hiStr = `HI: ${GameState.highScore.toString().padStart(4, '0')}`;
    if (highScoreElement && _hudCache.highScore !== hiStr) {
        _hudCache.highScore = hiStr;
        highScoreElement.textContent = hiStr;
    }
    
    let shieldBars = '';
    for (let i = 0; i < GameState.maxShields; i++) {
        shieldBars += (i < GameState.shields) ? '▰' : '▱';
    }
    if (shieldsCountElement && _hudCache.shields !== shieldBars) {
        _hudCache.shields = shieldBars;
        shieldsCountElement.textContent = shieldBars;
    }

    const currentSpeed = Math.round(GameState.speed * (GameState.boost ? 1.55 : 1.0));
    const speedStr = `${currentSpeed} KM/H${GameState.boost ? ' [BOOST]' : ''}`;
    if (speedIndicator && _hudCache.speed !== speedStr) {
        _hudCache.speed = speedStr;
        speedIndicator.textContent = speedStr;
    }
}

function getControlUrl() {
    const baseUrl = (typeof CONFIG !== 'undefined' && CONFIG.CONTROL_URL)
        ? CONFIG.CONTROL_URL
        : 'https://controllers.myplayad.com/cybercanyon';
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
            }
        } catch (e) {
            console.warn('Fallback QR code:', e);
            qrContainer.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(controlUrl)}&margin=10" alt="QR" style="width:100px;height:100px;display:block;">`;
        }
    }
}

function fetchRanking() {
    try {
        const ranking = JSON.parse(localStorage.getItem('cybercanyon-ranking')) || [];
        const top5 = ranking.slice(0, 5);
        if (top5.length > 0) {
            GameState.highScore = top5[0].score;
            updateUI();
        }
        if (rankingList) {
            rankingList.innerHTML = '';
            top5.forEach((entry, index) => {
                const li = document.createElement('li');
                li.innerHTML = `
                    <span class="rank">${index + 1}.</span>
                    <span class="nick">${entry.name.substring(0, 8)}</span>
                    <span class="score">${entry.score.toString().padStart(4, '0')}</span>
                `;
                rankingList.appendChild(li);
            });
        }

        if (window.parent && window.parent !== window) {
            try {
                window.parent.postMessage({
                    type: 'RANKING_UPDATE',
                    slug: 'cybercanyon',
                    ranking: top5
                }, '*');
            } catch (_) {}
        }
    } catch (e) {}
}

function submitScore(nickname, score) {
    if (score === 0) return;
    try {
        let ranking = JSON.parse(localStorage.getItem('cybercanyon-ranking')) || [];
        ranking = ranking.filter(entry => !(entry.name === nickname && entry.score < score));
        if (!ranking.some(entry => entry.name === nickname && entry.score === score)) {
            ranking.push({ name: nickname, score, date: new Date().toLocaleDateString() });
        }
        ranking.sort((a, b) => b.score - a.score);
        ranking = ranking.slice(0, 5);
        localStorage.setItem('cybercanyon-ranking', JSON.stringify(ranking));
        fetchRanking();
    } catch (e) {}
}

// Dimensiones de referencia de la consola arcade (fallback si aún no hay layout)
const ARCADE_NATURAL_W = 534;
const ARCADE_NATURAL_H = 488;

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

// ==============================================================================
// CONTROLES DE TECLADO (INVERSIÓN ESTILO NAVE / SIMULADOR)
// ==============================================================================

const keyState = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    fire: false
};

function updateKeyboardVelocity() {
    if (GameState.adPlaying || GameState.isDemo) return;
    let vx = 0;
    let vy = 0;
    if (keyState.left) vx -= Player.speed;
    if (keyState.right) vx += Player.speed;
    
    // Control intuitivo:
    // Flecha Arriba / W = Subir / Ascender hacia el cielo (vy negativo)
    // Flecha Abajo / S = Bajar / Descender hacia el suelo (vy positivo)
    if (keyState.up) vy -= Player.speed;
    if (keyState.down) vy += Player.speed;

    Player.vx = vx;
    Player.vy = vy;
    GameState.boost = keyState.boost;
}

window.addEventListener('keydown', (e) => {
    // Bloquear todo excepto salto de publicidad durante anuncio pre-juego
    if (GameState.adPlaying) {
        if (['Space', 'Enter', 'Escape'].includes(e.code) || [' ', 'enter', 'escape'].includes(e.key.toLowerCase())) {
            if (typeof window._finishCurrentAd === 'function') {
                window._finishCurrentAd();
            }
        }
        return;
    }

    audio.init();

    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        if (performance.now() - gameOverTime > 800) {
            if (['Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
                e.preventDefault();
                playPreGameAdThenStart('PILOT', () => resetGame());
            }
        }
        return;
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keyState.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keyState.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') keyState.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') keyState.down = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') keyState.boost = true;
    if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'Enter') keyState.fire = true;

    updateKeyboardVelocity();
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keyState.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keyState.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') keyState.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') keyState.down = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') keyState.boost = false;
    if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'Enter') keyState.fire = false;

    updateKeyboardVelocity();
});

mainScreen.addEventListener('click', () => {
    if (GameState.adPlaying) return;
    audio.init();
    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        if (performance.now() - gameOverTime > 800) {
            playPreGameAdThenStart('PILOT', () => resetGame());
        }
    }
});

// Inicialización inmediata y arranque de modo demostración
const roomIdElInit = document.getElementById('room-id');
if (roomIdElInit) roomIdElInit.textContent = `ID: ${GameState.roomId}`;
startAttractMode();
updateUI();
fetchRanking();
updateQrCode();
autoScale();
draw();
setInterval(fetchRanking, 30000);
requestAnimationFrame(gameLoop);
connectSignalingServer();
requestAdVideo();

function initDomAndAttract() {
    updateQrCode();
    autoScale();
    fetchRanking();
    if (!GameState.isDemo && !GameState.running) {
        startAttractMode();
    }

    const audioToggleBtn = document.getElementById('audio-toggle-btn');
    if (audioToggleBtn && !audioToggleBtn._clickBound) {
        audioToggleBtn._clickBound = true;
        audioToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!audio.ctx) audio.init();
            else audio.resume();
        });
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel && !qrPanel._clickBound) {
        qrPanel._clickBound = true;
        qrPanel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            audio.init();
            playPreGameAdThenStart('PILOT', () => resetGame());
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDomAndAttract);
} else {
    initDomAndAttract();
}

window.addEventListener('resize', autoScale);
document.addEventListener('fullscreenchange', autoScale);
document.addEventListener('webkitfullscreenchange', autoScale);
window.addEventListener('load', () => {
    updateQrCode();
    autoScale();
    if (!GameState.running && !GameState.isDemo) {
        startAttractMode();
    }
});
if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
        autoScale();
    });
}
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
window.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.type === 'RESCALE') autoScale();
    if (e.data.type === 'GET_RANKING') fetchRanking();
});
[0, 50, 150, 300, 600, 1200].forEach(delay => setTimeout(autoScale, delay));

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
