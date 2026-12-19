// ==============================================================================
// DUCK HUNT - Retro Arcade NES Host Script (Master Pixel Edition)
// Auténtico clásico de cacería con Zapper, patos pixel-art, perro cazador y WebRTC
// ==============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const playerNickElement = document.getElementById('player-nick');
const roundCountElement = document.getElementById('round-count');
const ammoCountElement = document.getElementById('ammo-count');
const gameOverOverlay = document.getElementById('game-over-overlay');
const gameOverTitle = document.getElementById('game-over-title');
const gameOverSubtitle = document.getElementById('game-over-subtitle');
const waitingOverlay = document.getElementById('waiting-overlay');
const mainScreen = document.getElementById('main-screen');
const rankingList = document.getElementById('ranking-list');
const qrContainer = document.getElementById('qrcode');
const roomIdElement = document.getElementById('room-id');
const livesCountElement = document.getElementById('lives-count');
const mpScoreBar = document.getElementById('mp-score-bar');
const mpPodium = document.getElementById('mp-podium');
const mpPodiumList = document.getElementById('mp-podium-list');
const lobbyPanel = document.getElementById('lobby-panel');
const lobbySlotsEl = document.getElementById('lobby-slots');
const lobbyCountdownEl = document.getElementById('lobby-countdown');
const attractBanner = document.getElementById('attract-banner');

const adVideoOverlay = document.getElementById('ad-video-overlay');
const adVideoPlayer = document.getElementById('ad-video-player');
const adCountdown = document.getElementById('ad-countdown');
const adPilotName = document.getElementById('ad-pilot-name');
let cachedAdVideoUrl = null;
let adVideoPromise = null;

const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 320;
const GROUND_Y = 245;

// Paleta oficial Multijugador MyPlayAd (1-4 jugadores)
const PLAYER_COLORS = ['#3dff8a', '#ffb703', '#00e5ff', '#ff4d94'];
const PLAYER_LABELS = ['P1', 'P2', 'P3', 'P4'];
const MAX_PLAYERS = (typeof CONFIG !== 'undefined' && CONFIG.MAX_PLAYERS) ? CONFIG.MAX_PLAYERS : 4;

// Mapeos WebRTC globales por playerId y estado de Lobby / Jugadores activos
const peerConnections = new Map();
const dataChannels = new Map();
const pendingCandidates = new Map();
const lobbyPlayers = new Map(); // playerId -> { playerId, slot, nickname, color }
let activePlayers = [];         // Jugadores activos en la partida actual
const playersById = new Map();  // playerId -> player object
let pendingMatchRoster = null;
let lobbyTimerInterval = null;
let lobbyCountdown = 15;

function broadcastSFX(sound, param = null) {
    if (typeof GameState !== 'undefined' && (GameState.isDemo || GameState.adPlaying)) return;
    if (typeof dataChannels === 'undefined' || !dataChannels || dataChannels.size === 0) return;
    const payload = JSON.stringify({ type: 'sfx', sound, param });
    dataChannels.forEach(dc => {
        if (dc && dc.readyState === 'open') {
            try { dc.send(payload); } catch (_) {}
        }
    });
}

function broadcastState() {
    if (typeof GameState !== 'undefined' && GameState.isDemo) return;
    if (typeof dataChannels === 'undefined' || !dataChannels || dataChannels.size === 0) return;
    const payload = JSON.stringify({
        type: 'state',
        round: GameState.round,
        lives: GameState.lives,
        score: GameState.score
    });
    dataChannels.forEach(dc => {
        if (dc && dc.readyState === 'open') {
            try { dc.send(payload); } catch (_) {}
        }
    });
}

// ==============================================================================
// AUDIO SINTETIZADOR WEB AUDIO API (SONIDOS AUTÉNTICOS NES DUCK HUNT)
// ==============================================================================

class DuckHuntAudio {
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
                this.masterGain.gain.setValueAtTime(0.65, this.ctx.currentTime);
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
                this.masterGain.gain.setValueAtTime(this.adMuted ? 0 : 0.65, now);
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
            btn.classList.remove('muted');
            btn.textContent = '🔊 AUDIO: ON';
        } else {
            btn.classList.add('muted');
            btn.textContent = '🔇 CLIC AUDIO';
        }
    }

    isBlocked() {
        return this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo));
    }

    // Intro clásica de Duck Hunt NES
    playIntro() {
        if (this.isBlocked()) return;
        broadcastSFX('intro');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            const notes = [
                { f: 523.25, d: 0.12 }, // C5
                { f: 659.25, d: 0.12 }, // E5
                { f: 783.99, d: 0.12 }, // G5
                { f: 1046.50, d: 0.20 }, // C6
                { f: 783.99, d: 0.12 },
                { f: 1046.50, d: 0.35 }
            ];
            let offset = 0;
            notes.forEach(n => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(n.f, now + offset);
                gain.gain.setValueAtTime(0.40, now + offset);
                gain.gain.linearRampToValueAtTime(0.0001, now + offset + n.d);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + offset);
                osc.stop(now + offset + n.d);
                offset += n.d + 0.025;
            });
        } catch (_) {}
    }

    // Ladrido del perro
    playBark() {
        if (this.isBlocked()) return;
        broadcastSFX('bark');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            [0, 0.14].forEach(t => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(360, now + t);
                osc.frequency.linearRampToValueAtTime(140, now + t + 0.10);
                gain.gain.setValueAtTime(0.50, now + t);
                gain.gain.linearRampToValueAtTime(0.0001, now + t + 0.10);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + t);
                osc.stop(now + t + 0.10);
            });
        } catch (_) {}
    }

    // Aleteo del pato
    playFlap() {
        if (this.isBlocked()) return;
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.005;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(240, now);
            osc.frequency.linearRampToValueAtTime(90, now + 0.08);
            gain.gain.setValueAtTime(0.35, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.08);
        } catch (_) {}
    }

    // Disparo atronador de la Zapper NES (ruido blanco + punch grave analógico)
    playGunshot() {
        if (this.isBlocked()) return;
        broadcastSFX('gunshot');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.005;

            // 1. Punch percusivo de recámara
            const subOsc = this.ctx.createOscillator();
            const subGain = this.ctx.createGain();
            subOsc.type = 'triangle';
            subOsc.frequency.setValueAtTime(180, now);
            subOsc.frequency.linearRampToValueAtTime(35, now + 0.18);
            subGain.gain.setValueAtTime(0.55, now);
            subGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
            subOsc.connect(subGain);
            subGain.connect(this.masterGain);
            subOsc.start(now);
            subOsc.stop(now + 0.18);

            // 2. Ruido blanco de explosión de pólvora
            const bufferSize = Math.floor(this.ctx.sampleRate * 0.22);
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
            }
            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1500, now);
            filter.frequency.linearRampToValueAtTime(250, now + 0.22);

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(0.65, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.22);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.masterGain);
            noise.start(now);
        } catch (_) {}
    }

    // Graznido / Cuac del pato al ser impactado
    playQuack() {
        if (this.isBlocked()) return;
        broadcastSFX('quack');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(450, now);
            osc.frequency.setValueAtTime(580, now + 0.04);
            osc.frequency.linearRampToValueAtTime(240, now + 0.18);
            gain.gain.setValueAtTime(0.45, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.18);
        } catch (_) {}
    }

    // Silbido descendente de caída del pato
    playFall() {
        if (this.isBlocked()) return;
        broadcastSFX('fall');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now);
            osc.frequency.linearRampToValueAtTime(140, now + 0.45);
            gain.gain.setValueAtTime(0.38, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.45);
        } catch (_) {}
    }

    // Golpe sordo al caer en la hierba
    playThud() {
        if (this.isBlocked()) return;
        broadcastSFX('thud');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(160, now);
            osc.frequency.linearRampToValueAtTime(35, now + 0.14);
            gain.gain.setValueAtTime(0.50, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.14);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.14);
        } catch (_) {}
    }

    // Risa burlona del perro
    playDogLaugh() {
        if (this.isBlocked()) return;
        broadcastSFX('laugh');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            for (let i = 0; i < 7; i++) {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                const f = (i % 2 === 0) ? 620 : 780;
                osc.frequency.setValueAtTime(f, now + i * 0.09);
                gain.gain.setValueAtTime(0.38, now + i * 0.09);
                gain.gain.linearRampToValueAtTime(0.0001, now + i * 0.09 + 0.07);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + i * 0.09);
                osc.stop(now + i * 0.09 + 0.07);
            }
        } catch (_) {}
    }

    // Fanfarria de patos capturados
    playCaught() {
        if (this.isBlocked()) return;
        broadcastSFX('caught');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            const notes = [440, 554.37, 659.25, 880];
            notes.forEach((f, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(f, now + idx * 0.08);
                gain.gain.setValueAtTime(0.38, now + idx * 0.08);
                gain.gain.linearRampToValueAtTime(0.0001, now + idx * 0.08 + 0.14);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + idx * 0.08);
                osc.stop(now + idx * 0.08 + 0.14);
            });
        } catch (_) {}
    }

    // Fanfarria de victoria de ronda
    playRoundPass() {
        if (this.isBlocked()) return;
        broadcastSFX('round_pass');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            const notes = [523.25, 659.25, 783.99, 1046.50];
            notes.forEach((f, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(f, now + idx * 0.12);
                gain.gain.setValueAtTime(0.40, now + idx * 0.12);
                gain.gain.linearRampToValueAtTime(0.0001, now + idx * 0.12 + 0.22);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.22);
            });
        } catch (_) {}
    }

    // Melodía de Game Over
    playGameOver() {
        if (this.isBlocked()) return;
        broadcastSFX('gameover');
        if (!this.ctx) this.init();
        this.resume();
        if (!this.ctx) return;
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            const notes = [
                { f: 587.33, d: 0.18 },
                { f: 554.37, d: 0.18 },
                { f: 523.25, d: 0.22 },
                { f: 493.88, d: 0.45 }
            ];
            let offset = 0;
            notes.forEach(n => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(n.f, now + offset);
                gain.gain.setValueAtTime(0.38, now + offset);
                gain.gain.linearRampToValueAtTime(0.0001, now + offset + n.d);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + offset);
                osc.stop(now + offset + n.d);
                offset += n.d + 0.04;
            });
        } catch (_) {}
    }
}

const audio = new DuckHuntAudio();

// Desbloqueo y activación global de audio en cualquier interacción del usuario
['pointerdown', 'click', 'keydown', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, () => {
        if (typeof GameState !== 'undefined' && GameState.adPlaying) return;
        if (!audio.ctx) audio.init();
        else audio.resume();
    }, { passive: true });
});

// ==============================================================================
// ESTADO GLOBAL DEL JUEGO
// ==============================================================================

const GameState = {
    running: false,
    isDemo: false,
    inLobby: false,
    paused: false,
    gameOver: false,
    adPlaying: false,
    score: 0,
    highScore: 0,
    round: 1,
    targetRound: 4, // Meta: llegar al nivel 4
    lives: 3, // 3 oportunidades
    maxLives: 3,
    ammo: 4,
    maxAmmo: 4,
    currentNickname: 'HUNTER',
    roomId: Math.random().toString(36).substring(2, 6).toUpperCase(),
    lastTime: 0,
    ducksTotalInRound: 2,
    duckIndexInRound: 0,
    ducksHitInRound: 0,
    roundTargetHits: 2,
    roundHitsArray: [],
    waveInRound: 0,
    subRoundState: 'intro_dog',
    subRoundTimer: 0,
    whiteFlashTimer: 0,
    skyColor: '#63b8ff',
    targetSkyColor: '#63b8ff',
    isMobileSession: false
};

const _hudCache = {
    score: null,
    highScore: null,
    round: null,
    ammo: null,
    lives: null,
    nick: null,
    nickColor: null,
    roomId: null
};

function setHudText(el, key, text) {
    if (!el || _hudCache[key] === text) return;
    _hudCache[key] = text;
    el.textContent = text;
}

function setPlayerNickHUD(text, color = '') {
    if (!playerNickElement) return;
    setHudText(playerNickElement, 'nick', text);
    if (_hudCache.nickColor !== color) {
        _hudCache.nickColor = color;
        playerNickElement.style.color = color;
    }
}

function updateLivesHUD() {
    if (livesCountElement) {
        let hearts = '';
        for (let i = 0; i < GameState.lives; i++) hearts += '❤️';
        for (let i = GameState.lives; i < 3; i++) hearts += '🖤';
        setHudText(livesCountElement, 'lives', hearts || '---');
    }
}

let gameOverTimeout = null;
let activeDucks = [];
let floatingScores = [];
let feathers = [];
let ambientParticles = [];
let gunSmokes = [];
let fallingLeaves = [];
let screenShakeTimer = 0;

// Mirilla / Retícula de la Zapper
const Reticle = {
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT / 2,
    targetX: CANVAS_WIDTH / 2,
    targetY: CANVAS_HEIGHT / 2,
    vx: 0,
    vy: 0,
    visible: true,
    lastFire: 0,
    flashTimer: 0
};

// Perro Cazador (Dog)
const Dog = {
    x: -50,
    y: GROUND_Y - 32,
    state: 'sniff', // 'walk', 'sniff', 'alert', 'jump', 'caught_one', 'caught_two', 'laugh', 'hidden'
    frame: 0,
    timer: 0,
    animTimer: 0,
    targetY: GROUND_Y - 32,
    caughtDucksCount: 1,
    pendingPoints: 0,
    pointsAwarded: false
};

// ==============================================================================
// ENTIDAD PATO (DUCK)
// ==============================================================================

class Duck {
    constructor(round, slot = 0) {
        this.slot = slot;
        this.launchDelay = slot * 0.32; // Despegue escalonado: salen seguidos uno tras otro
        this.type = Math.random() < 0.25 ? 'red' : (Math.random() < 0.5 ? 'blue' : 'mallard');
        this.x = 70 + Math.random() * (CANVAS_WIDTH - 140);
        this.y = GROUND_Y - 14;
        
        // Velocidad y agilidad según la ronda y el tipo (calibrada para vuelo suave y medido)
        const baseSpeed = 75 + (round * 10);
        const speedMultiplier = this.type === 'red' ? 1.30 : (this.type === 'blue' ? 1.15 : 1.0);
        this.speed = baseSpeed * speedMultiplier;
        
        // Ángulo de despegue hacia arriba
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.0;
        this.vx = Math.cos(angle) * this.speed;
        this.vy = Math.sin(angle) * this.speed;

        this.state = 'flying'; // 'flying', 'fly_away', 'hit', 'falling', 'dead'
        this.frame = 0;
        this.animTimer = 0;
        this.flightTimer = (7.5 + Math.min(3.0, slot * 0.5)) - Math.min(2.0, round * 0.25); // Tiempo antes de escapar
        this.hitTimer = 0;
        this.wasHit = false;
        this.points = this.type === 'red' ? 1500 : (this.type === 'blue' ? 1000 : 500);
        this.width = 44;
        this.height = 38;
        this.flapTimer = 0;
        this.fallRotation = 0;
    }

    update(dt) {
        // Si el pato aún está agazapado en el césped esperando su turno de despegue
        if (this.launchDelay > 0) {
            this.launchDelay -= dt;
            if (this.launchDelay <= 0) {
                this.launchDelay = 0;
                audio.playFlap();
            }
            return;
        }

        if (this.state === 'flying') {
            this.animTimer += dt;
            if (this.animTimer > 0.10) {
                this.animTimer = 0;
                this.frame = (this.frame + 1) % 4;
            }

            this.flapTimer += dt;
            if (this.flapTimer > 0.24) {
                this.flapTimer = 0;
                audio.playFlap();
            }

            this.x += this.vx * dt;
            this.y += this.vy * dt;

            // Rebotar en bordes laterales y superior
            if (this.x < 20) {
                this.x = 20;
                this.vx = Math.abs(this.vx);
            } else if (this.x > CANVAS_WIDTH - 20) {
                this.x = CANVAS_WIDTH - 20;
                this.vx = -Math.abs(this.vx);
            }

            if (this.y < 26) {
                this.y = 26;
                this.vy = Math.abs(this.vy);
            } else if (this.y > GROUND_Y - 24) {
                this.y = GROUND_Y - 24;
                this.vy = -Math.abs(this.vy);
            }

            // Cambios de dirección aleatorios más fluidos y con velocidad uniforme
            if (Math.random() < 0.02) {
                const newAngle = (Math.random() * 0.6 + 0.2) * Math.PI;
                const dirX = Math.random() > 0.5 ? 1 : -1;
                const dirY = Math.random() > 0.5 ? 1 : -1;
                this.vx = dirX * Math.cos(newAngle) * this.speed;
                this.vy = dirY * Math.sin(newAngle) * this.speed;
            }

            this.flightTimer -= dt;
            if (this.flightTimer <= 0) {
                this.state = 'fly_away';
                this.vx = 0;
                this.vy = -this.speed * 1.35;
                GameState.targetSkyColor = '#ff8ea3';
            }

        } else if (this.state === 'fly_away') {
            this.animTimer += dt;
            if (this.animTimer > 0.06) {
                this.animTimer = 0;
                this.frame = (this.frame + 1) % 4;
            }
            this.y += this.vy * dt;
            if (this.y < -45) {
                this.state = 'escaped';
            }

        } else if (this.state === 'hit') {
            this.hitTimer -= dt;
            if (this.hitTimer <= 0) {
                this.state = 'falling';
                audio.playFall();
            }

        } else if (this.state === 'falling') {
            this.y += 320 * dt; // Caída rápida hacia el césped
            this.fallRotation += 16 * dt;
            this.animTimer += dt;
            if (this.animTimer > 0.08) {
                this.animTimer = 0;
                this.frame = (this.frame + 1) % 2;
            }

            if (this.y >= GROUND_Y - 14) {
                this.y = GROUND_Y - 14;
                this.state = 'dead';
                audio.playThud();
                createFeathers(this.x, this.y, 18);
            }
        }
    }

    draw() {
        // Los patos muertos, que no han salido o que escaparon NO se dibujan en el aire
        if (this.launchDelay > 0 || this.state === 'dead' || this.state === 'escaped') return;

        ctx.save();
        ctx.translate(Math.round(this.x), Math.round(this.y));

        const dir = this.vx >= 0 ? 1 : -1;
        ctx.scale(dir, 1);

        // Paleta 16-bit arcade de alta definición por variedad
        let headDark = '#064e3b';
        let headMid = '#15803d';
        let headLight = '#22c55e';
        let headSheen = '#86efac';
        let collarColor = '#ffffff';
        let chestDark = '#451a03';
        let chestMid = '#7c2d12';
        let chestLight = '#9a3412';
        let bodyDark = '#292524';
        let bodyMid = '#57534e';
        let bodyLight = '#a8a29e';
        let wingBase = '#44403c';
        let wingDark = '#1c1917';
        let speculum = '#1d4ed8'; // Azul cobalto auténtico ánade real
        let specBorder = '#ffffff';
        let beakColor = '#f59e0b';
        let beakDark = '#b45309';
        let feetColor = '#ea580c';

        if (this.type === 'blue') {
            headDark = '#082f49';
            headMid = '#0369a1';
            headLight = '#0284c7';
            headSheen = '#38bdf8';
            collarColor = '#e0f2fe';
            chestDark = '#0f172a';
            chestMid = '#334155';
            chestLight = '#475569';
            bodyDark = '#1e293b';
            bodyMid = '#475569';
            bodyLight = '#94a3b8';
            wingBase = '#1e293b';
            wingDark = '#0f172a';
            speculum = '#059669'; // Verde cerceta esmeralda
            specBorder = '#ffffff';
            beakColor = '#0f172a';
            beakDark = '#020617';
            feetColor = '#f97316';
        } else if (this.type === 'red') {
            headDark = '#7f1d1d';
            headMid = '#b91c1c';
            headLight = '#ef4444';
            headSheen = '#fca5a5';
            collarColor = '#fef08a';
            chestDark = '#78350f';
            chestMid = '#9a3412';
            chestLight = '#c2410c';
            bodyDark = '#451a03';
            bodyMid = '#b45309';
            bodyLight = '#fde047';
            wingBase = '#78350f';
            wingDark = '#451a03';
            speculum = '#7c3aed'; // Púrpura real
            specBorder = '#fef08a';
            beakColor = '#18181b';
            beakDark = '#ea580c';
            feetColor = '#f97316';
        }

        if (this.state === 'hit') {
            // ==========================================
            // IMPACTO ZAPPER: ESTRELLA DE CHOQUE CARTOON
            // ==========================================
            // Destello de impacto exterior
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
                const angle = (i * Math.PI) / 5;
                const r = (i % 2 === 0) ? 28 : 14;
                const sx = Math.cos(angle) * r;
                const sy = Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
            ctx.fill();

            // Centro blanco de choque
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const angle = (i * Math.PI) / 4 + Math.PI / 8;
                const r = (i % 2 === 0) ? 16 : 8;
                const sx = Math.cos(angle) * r;
                const sy = Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
            ctx.fill();

            // Pato congelado en shock
            ctx.fillStyle = chestMid;
            ctx.fillRect(-12, -8, 22, 16);
            ctx.fillStyle = bodyLight;
            ctx.fillRect(-16, -5, 8, 10);

            // Cabeza aturdida
            ctx.fillStyle = headLight;
            ctx.fillRect(4, -16, 14, 14);
            ctx.fillStyle = collarColor;
            ctx.fillRect(2, -4, 6, 4);

            // Ojos con cruz de impacto ('X X')
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(8, -14, 8, 8);
            ctx.fillStyle = '#dc2626'; // Sangre cómica/venas
            ctx.fillRect(9, -13, 6, 2);
            ctx.fillRect(9, -9, 6, 2);
            ctx.fillStyle = '#000000';
            ctx.fillRect(11, -14, 2, 8);

            // Pico abierto graznando con lengua
            ctx.fillStyle = beakColor;
            ctx.fillRect(18, -15, 9, 4); // Mandíbula sup
            ctx.fillStyle = '#dc2626';  // Interior rojo boca
            ctx.fillRect(18, -11, 7, 3);
            ctx.fillStyle = '#f43f5e';  // Lengua
            ctx.fillRect(20, -10, 4, 2);
            ctx.fillStyle = beakColor;
            ctx.fillRect(18, -8, 8, 3); // Mandíbula inf

            // Patas temblando de miedo
            ctx.fillStyle = feetColor;
            ctx.fillRect(-8, 9, 5, 8);
            ctx.fillRect(2, 9, 5, 8);

        } else if (this.state === 'falling') {
            // ==========================================
            // CAÍDA EN ESPIRAL VERTICAL 360° CON VIENTO
            // ==========================================
            ctx.rotate(this.fallRotation * dir);

            // Estelas de viento de caída
            ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.fillRect(-15, -34, 3, 20);
            ctx.fillRect(10, -38, 2, 24);
            ctx.fillRect(-4, -28, 2, 14);

            // Cuerpo en picada
            ctx.fillStyle = chestMid;
            ctx.fillRect(-9, -12, 18, 24);
            ctx.fillStyle = bodyDark;
            ctx.fillRect(-7, -16, 14, 7);

            // Cabeza colgando hacia abajo
            ctx.fillStyle = headLight;
            ctx.fillRect(-6, 12, 12, 10);
            ctx.fillStyle = collarColor;
            ctx.fillRect(-5, 9, 10, 3);
            ctx.fillStyle = beakColor;
            ctx.fillRect(-4, 22, 8, 5);

            // Ojos mareados en espiral
            ctx.fillStyle = '#000000';
            ctx.fillRect(-4, 15, 8, 2);

            // Alas descontroladas
            ctx.fillStyle = wingBase;
            if (this.frame === 0) {
                ctx.fillRect(-18, -6, 10, 15);
                ctx.fillRect(8, -6, 10, 15);
                ctx.fillStyle = speculum;
                ctx.fillRect(-16, -2, 6, 5);
                ctx.fillRect(10, -2, 6, 5);
            } else {
                ctx.fillRect(-14, -14, 8, 18);
                ctx.fillRect(6, -14, 8, 18);
                ctx.fillStyle = speculum;
                ctx.fillRect(-12, -10, 5, 6);
                ctx.fillRect(8, -10, 5, 6);
            }

            // Patas extendidas flácidas
            ctx.fillStyle = feetColor;
            ctx.fillRect(-8, -22, 4, 8);
            ctx.fillRect(4, -22, 4, 8);

        } else {
            // ==========================================
            // VUELO 16-BIT AERODINÁMICO CON ESPECULO
            // ==========================================
            // Inclinación según ascenso/descenso
            const tilt = Math.min(0.42, Math.max(-0.42, (this.vy / this.speed) * 0.44 * dir));
            ctx.rotate(tilt);

            // 1. Sombra de vientre y pluma rizada de la cola
            ctx.fillStyle = bodyDark;
            ctx.fillRect(-20, -5, 8, 8);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(-22, -8, 5, 4); // Rizo ánade real
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-20, -2, 6, 2); // Borde blanco supracaucal

            // 2. Torso anatómico con textura de escamas de pluma
            ctx.fillStyle = bodyMid;
            ctx.fillRect(-15, -4, 20, 11);
            ctx.fillStyle = bodyLight;
            ctx.fillRect(-10, 4, 14, 5); // Vientre claro
            ctx.fillStyle = chestDark;
            ctx.fillRect(-1, -6, 10, 13); // Pecho castaño profundo
            ctx.fillStyle = chestMid;
            ctx.fillRect(1, -5, 8, 10);
            ctx.fillStyle = chestLight;
            ctx.fillRect(3, -4, 5, 6);  // Relieve de pecho

            // 3. Patas palmeadas recogidas en vuelo
            ctx.fillStyle = feetColor;
            ctx.fillRect(-7, 7, 7, 3);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(-3, 8, 3, 2);

            // 4. Cuello y cabeza estilizada con brillo iridiscente
            ctx.fillStyle = collarColor;
            ctx.fillRect(7, -7, 4, 9); // Anillo blanco nupcial
            ctx.fillStyle = headDark;
            ctx.fillRect(8, -17, 15, 13);
            ctx.fillStyle = headMid;
            ctx.fillRect(10, -16, 11, 8);
            ctx.fillStyle = headLight;
            ctx.fillRect(12, -15, 8, 6); // Brillo verde esmeralda
            ctx.fillStyle = headSheen;
            ctx.fillRect(13, -16, 7, 3); // Corona brillante

            // 5. Pico anatómico con orificio nasal y comisura
            ctx.fillStyle = beakColor;
            ctx.fillRect(21, -12, 10, 5);
            ctx.fillStyle = beakDark;
            ctx.fillRect(28, -10, 3, 3); // Punta
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(23, -12, 2, 2); // Fosa nasal
            ctx.fillStyle = '#451a03';
            ctx.fillRect(21, -9, 8, 1);  // Línea comisura

            // 6. Ojo expresivo con destello especular
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(14, -14, 5, 5);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(15, -14, 3, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(16, -14, 1, 2); // Brillo blanco pupila

            // 7. Alas 16-bit articuladas con el auténtico ESPÉCULO
            if (this.frame === 0) {
                // FASE 1: Alas alzadas en carrera ascendente
                // Ala trasera
                ctx.fillStyle = wingDark;
                ctx.fillRect(-6, -26, 12, 18);
                // Ala delantera
                ctx.fillStyle = wingBase;
                ctx.fillRect(-8, -30, 16, 24);
                // Banda del espéculo
                ctx.fillStyle = specBorder;
                ctx.fillRect(-6, -27, 12, 6);
                ctx.fillStyle = speculum;
                ctx.fillRect(-5, -26, 10, 4);
                // Puntas primarias oscuras separadas
                ctx.fillStyle = wingDark;
                ctx.fillRect(-4, -32, 4, 4);
                ctx.fillRect(1, -32, 4, 4);

            } else if (this.frame === 1) {
                // FASE 2: Planeo horizontal mostrando todo el perfil
                ctx.fillStyle = wingBase;
                ctx.fillRect(-15, -6, 26, 10);
                // Banda del espéculo completa en el centro
                ctx.fillStyle = specBorder;
                ctx.fillRect(-10, -5, 18, 7);
                ctx.fillStyle = speculum;
                ctx.fillRect(-8, -4, 14, 5);
                // Remeras primarias oscuras
                ctx.fillStyle = wingDark;
                ctx.fillRect(-20, -3, 6, 6);
                ctx.fillRect(-18, 0, 5, 4);

            } else if (this.frame === 2) {
                // FASE 3: Golpe descendente de alas potente
                ctx.fillStyle = wingBase;
                ctx.fillRect(-8, 4, 18, 22);
                ctx.fillStyle = specBorder;
                ctx.fillRect(-6, 7, 14, 6);
                ctx.fillStyle = speculum;
                ctx.fillRect(-5, 8, 12, 4);
                // Puntas empujando hacia abajo
                ctx.fillStyle = wingDark;
                ctx.fillRect(-4, 24, 6, 4);
                ctx.fillRect(3, 22, 5, 4);

            } else {
                // FASE 4: Recogida ágil preparando el siguiente aleteo
                ctx.fillStyle = wingBase;
                ctx.fillRect(-10, -15, 20, 15);
                ctx.fillStyle = specBorder;
                ctx.fillRect(-8, -13, 12, 6);
                ctx.fillStyle = speculum;
                ctx.fillRect(-7, -12, 10, 4);
                ctx.fillStyle = wingDark;
                ctx.fillRect(-8, -8, 15, 5);
            }
        }

        ctx.restore();
    }
}

// ==============================================================================
// SISTEMA DEL PERRO CAZADOR (NES DOG CONTROLLER)
// ==============================================================================

function updateDog(dt) {
    if (Dog.state === 'walk') {
        Dog.animTimer += dt;
        if (Dog.animTimer > 0.14) {
            Dog.animTimer = 0;
            Dog.frame = (Dog.frame + 1) % 4;
        }
        Dog.x += 65 * dt;
        if (Dog.x > 140) {
            Dog.state = 'sniff';
            Dog.timer = 1.0;
        }

    } else if (Dog.state === 'sniff') {
        Dog.timer -= dt;
        Dog.frame = Math.floor(Date.now() / 180) % 2;
        if (Dog.timer <= 0) {
            Dog.state = 'alert';
            Dog.timer = 0.8;
            audio.playBark();
        }

    } else if (Dog.state === 'alert') {
        Dog.timer -= dt;
        if (Dog.timer <= 0) {
            Dog.state = 'jump';
            Dog.timer = 0.85;
            Dog.targetY = GROUND_Y - 55;
        }

    } else if (Dog.state === 'jump') {
        Dog.timer -= dt;
        Dog.y += (Dog.targetY - Dog.y) * 8 * dt;
        Dog.x += 35 * dt;
        if (Dog.timer <= 0.45) {
            Dog.targetY = GROUND_Y + 40; // Cae detrás de los arbustos
        }
        if (Dog.timer <= 0) {
            Dog.state = 'hidden';
            startRoundHunting();
        }

    } else if (Dog.state === 'caught_one' || Dog.state === 'caught_two' || Dog.state === 'laugh') {
        Dog.timer -= dt;
        // Asoma desde la hierba y luego vuelve a esconderse
        if (Dog.timer > 0.6) {
            Dog.y += ((GROUND_Y - 45) - Dog.y) * 10 * dt;
        } else {
            Dog.y += ((GROUND_Y + 30) - Dog.y) * 10 * dt;
        }

        // ¡AQUÍ ES DONDE EL PERRO RECOGE LOS PATOS Y SE CELEBRAN LOS PUNTOS!
        if ((Dog.state === 'caught_one' || Dog.state === 'caught_two') && !Dog.pointsAwarded && Dog.y <= GROUND_Y - 32) {
            Dog.pointsAwarded = true;
            if (Dog.caughtDucksCount > 0) {
                GameState.ducksHitInRound += Dog.caughtDucksCount;
                if (Dog.pendingPoints > 0) {
                    if (activePlayers.length > 0) {
                        const bonusPerPlayer = Math.round(Dog.pendingPoints / activePlayers.length);
                        activePlayers.forEach(p => { p.score += bonusPerPlayer; });
                        syncTopScoreToHUD();
                    } else {
                        GameState.score += Dog.pendingPoints;
                        setHudText(scoreElement, 'score', `SCORE: ${String(GameState.score).padStart(6, '0')}`);
                    }
                    addFloatingScore(`+${Dog.pendingPoints} BONUS`, Dog.x, Dog.y - 48, '#fde047');
                }
                audio.playCaught();
                if (Dog.caughtDucksCount >= 3) {
                    addFloatingScore(`¡${Dog.caughtDucksCount} PATOS!`, Dog.x, Dog.y - 62, '#38bdf8');
                } else if (Dog.caughtDucksCount === 2) {
                    addFloatingScore('¡DOBLETE!', Dog.x, Dog.y - 62, '#38bdf8');
                } else {
                    addFloatingScore('¡CAZADO!', Dog.x, Dog.y - 62, '#38bdf8');
                }
            }
        }

        if (Dog.timer <= 0) {
            if ((Dog.state === 'caught_one' || Dog.state === 'caught_two') && !Dog.pointsAwarded) {
                Dog.pointsAwarded = true;
                if (Dog.caughtDucksCount > 0) {
                    GameState.ducksHitInRound += Dog.caughtDucksCount;
                    if (Dog.pendingPoints > 0) {
                        if (activePlayers.length > 0) {
                            const bonusPerPlayer = Math.round(Dog.pendingPoints / activePlayers.length);
                            activePlayers.forEach(p => { p.score += bonusPerPlayer; });
                            syncTopScoreToHUD();
                        } else {
                            GameState.score += Dog.pendingPoints;
                            setHudText(scoreElement, 'score', `SCORE: ${String(GameState.score).padStart(6, '0')}`);
                        }
                    }
                    audio.playCaught();
                }
            }
            Dog.state = 'hidden';
            checkNextDuckOrEndRound();
        }
    }
}

function drawDog() {
    if (Dog.state === 'hidden') return;

    ctx.save();
    ctx.translate(Math.round(Dog.x), Math.round(Dog.y));

    // Paleta 16-bit del perro cazador arcade
    const furMain = '#b45309';      // Castaño cálido
    const furLight = '#d97706';     // Reflejo ámbar
    const furDark = '#78350f';      // Sombra profunda
    const earDark = '#451a03';      // Chocolate oscuro orejas y mancha
    const bellyCream = '#fed7aa';   // Pecho, hocico y almohadillas crema
    const muzzleLight = '#fef3c7';
    const noseBlack = '#0f172a';
    const eyeWhite = '#ffffff';
    const tonguePink = '#fb7185';

    if (Dog.state === 'walk') {
        // ==========================================
        // PERRO CAMINANDO: RÍTMICO CON COLA Y OREJAS
        // ==========================================
        const tailWag = Math.sin(Date.now() * 0.02) * 3;
        const earBob = Math.sin(Date.now() * 0.015) * 2;

        // Cola alegre moviéndose
        ctx.fillStyle = furMain;
        ctx.fillRect(-18, -16 + tailWag, 6, 4);
        ctx.fillRect(-22, -20 + tailWag, 5, 4);

        // Cuerpo con mancha dorsal y vientre crema
        ctx.fillStyle = furMain;
        ctx.fillRect(-14, -14, 28, 18);
        ctx.fillStyle = earDark;
        ctx.fillRect(-6, -14, 12, 8); // Mancha marrón oscura en el lomo
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-8, -2, 18, 6);   // Vientre claro

        // Cabeza y hocico
        ctx.fillStyle = furMain;
        ctx.fillRect(8, -24, 16, 16);
        ctx.fillStyle = furLight;
        ctx.fillRect(10, -23, 12, 4); // Brillo corona
        ctx.fillStyle = earDark;
        ctx.fillRect(6, -22 + earBob, 6, 14); // Oreja caída ondeante

        // Ojo entusiasta
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(16, -21, 4, 4);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(18, -20, 2, 3);
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(19, -21, 1, 1);

        // Hocico con botón negro y bigotes
        ctx.fillStyle = bellyCream;
        ctx.fillRect(18, -16, 8, 7);
        ctx.fillStyle = muzzleLight;
        ctx.fillRect(20, -15, 5, 4);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(24, -17, 4, 4);
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(25, -17, 1, 1); // Brillo nariz

        // Patas caminando en 4 tiempos con almohadillas
        ctx.fillStyle = furMain;
        if (Dog.frame === 0) {
            ctx.fillRect(-12, 4, 5, 10); ctx.fillRect(8, 4, 5, 10);
            ctx.fillStyle = bellyCream;
            ctx.fillRect(-12, 12, 5, 2); ctx.fillRect(8, 12, 5, 2);
        } else if (Dog.frame === 1) {
            ctx.fillRect(-9, 4, 5, 10); ctx.fillRect(5, 4, 5, 10);
            ctx.fillStyle = bellyCream;
            ctx.fillRect(-9, 12, 5, 2); ctx.fillRect(5, 12, 5, 2);
        } else if (Dog.frame === 2) {
            ctx.fillRect(-6, 4, 5, 10); ctx.fillRect(11, 4, 5, 10);
            ctx.fillStyle = bellyCream;
            ctx.fillRect(-6, 12, 5, 2); ctx.fillRect(11, 12, 5, 2);
        } else {
            ctx.fillRect(-9, 4, 5, 10); ctx.fillRect(7, 4, 5, 10);
            ctx.fillStyle = bellyCream;
            ctx.fillRect(-9, 12, 5, 2); ctx.fillRect(7, 12, 5, 2);
        }

    } else if (Dog.state === 'sniff') {
        // ==========================================
        // PERRO OLIENDO EL SUELO CURIOSO
        // ==========================================
        const sniffTwitch = Math.sin(Date.now() * 0.04) * 1.5;

        // Cola baja vibrando
        ctx.fillStyle = furMain;
        ctx.fillRect(-18, -10 + sniffTwitch, 6, 3);
        ctx.fillRect(-22, -12 + sniffTwitch, 5, 3);

        // Cuerpo agachado
        ctx.fillStyle = furMain;
        ctx.fillRect(-14, -10, 28, 16);
        ctx.fillStyle = earDark;
        ctx.fillRect(-4, -10, 10, 7);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-8, 0, 18, 5);

        // Cabeza pegada a la hierba
        ctx.fillStyle = furMain;
        ctx.fillRect(10, -12, 16, 14);
        ctx.fillStyle = earDark;
        ctx.fillRect(6, -15, 6, 15); // Orejas hacia adelante

        // Ojo olfateador enfocado hacia abajo
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(17, -10, 4, 4);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(19, -8, 2, 2);

        // Hocico tocando el césped con temblor de olfato
        ctx.fillStyle = bellyCream;
        ctx.fillRect(18, -4 + sniffTwitch, 8, 5);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(25, -4 + sniffTwitch, 4, 4);

        // Patas plantadas en el suelo
        ctx.fillStyle = furMain;
        ctx.fillRect(-10, 6, 5, 8);
        ctx.fillRect(8, 6, 5, 8);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-10, 12, 5, 2);
        ctx.fillRect(8, 12, 5, 2);

    } else if (Dog.state === 'alert') {
        // ==========================================
        // PERRO EN ALERTA: OREJAS TIESAS Y '!' RETRO
        // ==========================================
        // Cola recta tiesa
        ctx.fillStyle = furMain;
        ctx.fillRect(-18, -20, 5, 8);

        // Cuerpo erguido
        ctx.fillStyle = furMain;
        ctx.fillRect(-14, -16, 28, 18);
        ctx.fillStyle = earDark;
        ctx.fillRect(-4, -16, 10, 8);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-6, -4, 16, 6);

        // Cabeza alta
        ctx.fillStyle = furMain;
        ctx.fillRect(8, -28, 16, 16);
        ctx.fillStyle = earDark;
        ctx.fillRect(6, -38, 5, 14); // Oreja izquierda erecta
        ctx.fillRect(12, -38, 5, 14); // Oreja derecha erecta

        // Ojos abiertos como platos con asombro
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(15, -26, 6, 6);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(17, -25, 3, 4);
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(18, -25, 1, 1);

        // Hocico
        ctx.fillStyle = bellyCream;
        ctx.fillRect(18, -20, 7, 6);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(23, -21, 4, 4);

        // Patas firmes listas para el salto
        ctx.fillStyle = furMain;
        ctx.fillRect(-10, 2, 5, 12);
        ctx.fillRect(8, 2, 5, 12);

        // ¡SIGNO DE EXCLAMACIÓN RETRO LUMINOSO!
        const pulse = Math.sin(Date.now() * 0.015) > 0 ? 1 : 0;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.fillRect(12 - pulse, -52 - pulse, 6 + pulse * 2, 18 + pulse * 2);

        ctx.fillStyle = '#ef4444';
        ctx.fillRect(13, -50, 4, 10);
        ctx.fillRect(13, -37, 4, 4);

        ctx.fillStyle = '#fef08a'; // Núcleo amarillo brillante
        ctx.fillRect(14, -48, 2, 6);
        ctx.fillRect(14, -36, 2, 2);

    } else if (Dog.state === 'jump') {
        // ==========================================
        // SALTO OLÍMPICO EN ARCO SOBRE LA HIERBA
        // ==========================================
        // Silueta aerodinámica inclinada
        ctx.fillStyle = furMain;
        ctx.fillRect(-18, -12, 34, 16);
        ctx.fillStyle = earDark;
        ctx.fillRect(-6, -12, 12, 8);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-10, -2, 20, 6);

        // Cabeza extendida hacia adelante
        ctx.fillStyle = furMain;
        ctx.fillRect(12, -22, 16, 14);
        ctx.fillStyle = earDark;
        ctx.fillRect(6, -26, 6, 14); // Orejas flotando atrás con el viento

        // Ojo decidido
        ctx.fillStyle = eyeWhite;
        ctx.fillRect(18, -20, 4, 4);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(20, -19, 2, 3);

        // Hocico al frente
        ctx.fillStyle = bellyCream;
        ctx.fillRect(22, -16, 7, 6);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(27, -17, 4, 4);

        // Patas extendidas: traseras hacia atrás, delanteras estiradas
        ctx.fillStyle = furMain;
        ctx.fillRect(-26, 0, 12, 6); // Traseras
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-28, 2, 4, 4);

        ctx.fillStyle = furMain;
        ctx.fillRect(20, 0, 12, 6);  // Delanteras
        ctx.fillStyle = bellyCream;
        ctx.fillRect(30, 2, 4, 4);

        // Cola estirada
        ctx.fillStyle = furMain;
        ctx.fillRect(-24, -16, 8, 4);

    } else if (Dog.state === 'laugh') {
        // ==========================================
        // LA ICÓNICA RISA BURLONA DE DUCK HUNT
        // ==========================================
        // Sacudida rápida del vientre por la risa
        const chuckle = Math.sin(Date.now() * 0.038) * 2;

        // Torso y cuello
        ctx.fillStyle = furMain;
        ctx.fillRect(-14, -22 + chuckle, 28, 22);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-8, -12 + chuckle, 16, 12);

        // Cabeza temblando de risa
        ctx.fillStyle = furMain;
        ctx.fillRect(-12, -34 + chuckle, 24, 16);
        ctx.fillStyle = earDark;
        ctx.fillRect(-18, -36 + chuckle, 8, 16); // Oreja izquierda
        ctx.fillRect(10, -36 + chuckle, 8, 16);  // Oreja derecha

        // Ojos cerrados burlones en ángulo (> <)
        ctx.fillStyle = noseBlack;
        ctx.fillRect(-8, -28 + chuckle, 5, 2);
        ctx.fillRect(-9, -29 + chuckle, 2, 4);
        ctx.fillRect(3, -28 + chuckle, 5, 2);
        ctx.fillRect(7, -29 + chuckle, 2, 4);

        // Mejillas sonrojadas de tanta risa
        ctx.fillStyle = 'rgba(244, 63, 94, 0.4)';
        ctx.fillRect(-11, -25 + chuckle, 4, 3);
        ctx.fillRect(7, -25 + chuckle, 4, 3);

        // Patas tapándose la boca riéndose
        ctx.fillStyle = furMain;
        ctx.fillRect(-8, -18 + chuckle, 6, 8);
        ctx.fillRect(2, -18 + chuckle, 6, 8);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-8, -18 + chuckle, 6, 4);
        ctx.fillRect(2, -18 + chuckle, 6, 4);

        // Boca abierta riéndose con lengua
        const mouthOpen = Math.floor(Date.now() / 110) % 2 === 0;
        ctx.fillStyle = '#000000';
        ctx.fillRect(-4, -23 + chuckle, 8, mouthOpen ? 7 : 4);
        ctx.fillStyle = tonguePink;
        ctx.fillRect(-2, -20 + chuckle, 4, mouthOpen ? 4 : 2);

        // Ondas de sonido de carcajada ("HA HA HA")
        const laughWave = Math.floor(Date.now() / 140) % 2;
        ctx.fillStyle = laughWave === 0 ? '#fde047' : '#ffffff';
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillText('HA', -28, -34 + chuckle);
        ctx.fillText('HA!', 14, -34 + chuckle);

        // Corchetes de sonido
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-22, -28 + chuckle, 2, 6);
        ctx.fillRect(-24, -26 + chuckle, 2, 2);
        ctx.fillRect(20, -28 + chuckle, 2, 6);
        ctx.fillRect(22, -26 + chuckle, 2, 2);

    } else if (Dog.state === 'caught_one' || Dog.state === 'caught_two') {
        // ==========================================
        // PERRO ORGULLOSO: SOSTENIENDO LOS PATOS CAZADOS
        // ==========================================
        // Torso asomando sobre la hierba
        ctx.fillStyle = furMain;
        ctx.fillRect(-14, -24, 28, 24);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-8, -14, 16, 14);

        // Cabeza con sonrisa victoriosa
        ctx.fillStyle = furMain;
        ctx.fillRect(-12, -36, 24, 16);
        ctx.fillStyle = earDark;
        ctx.fillRect(-18, -36, 7, 14);
        ctx.fillRect(11, -36, 7, 14);

        // Ojos felices cerrados (^ ^)
        ctx.fillStyle = noseBlack;
        ctx.fillRect(-8, -30, 4, 2);
        ctx.fillRect(-9, -29, 2, 2);
        ctx.fillRect(-5, -29, 2, 2);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(4, -30, 4, 2);
        ctx.fillRect(3, -29, 2, 2);
        ctx.fillRect(7, -29, 2, 2);

        // Mejillas rosadas
        ctx.fillStyle = 'rgba(244, 63, 94, 0.4)';
        ctx.fillRect(-10, -26, 4, 3);
        ctx.fillRect(6, -26, 4, 3);

        // Nariz y hocico sonriente
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-4, -26, 8, 6);
        ctx.fillStyle = noseBlack;
        ctx.fillRect(-2, -27, 4, 3);

        // Destellos de victoria (✦)
        const sparkBlink = Math.floor(Date.now() / 200) % 2 === 0;
        if (sparkBlink) {
            ctx.fillStyle = '#fde047';
            ctx.fillRect(-20, -42, 2, 6); ctx.fillRect(-22, -40, 6, 2);
            ctx.fillRect(16, -44, 2, 6); ctx.fillRect(14, -42, 6, 2);
        }

        // ==========================================
        // PATO 1 SOSTENIDO EN SU PATA IZQUIERDA (MALLARD)
        // ==========================================
        // Pata del perro sujetando al pato
        ctx.fillStyle = furMain;
        ctx.fillRect(-20, -18, 8, 8);
        ctx.fillStyle = bellyCream;
        ctx.fillRect(-20, -18, 4, 4);

        // Cuerpo flácido del pato cazado
        ctx.fillStyle = '#7c2d12'; // Pecho castaño
        ctx.fillRect(-30, -14, 12, 16);
        ctx.fillStyle = '#1d4ed8'; // Espéculo azul auténtico en el ala flácida
        ctx.fillRect(-28, -8, 6, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-29, -9, 8, 1);

        // Cabeza verde colgando flácida
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-32, -18, 6, 2); // Collar blanco
        ctx.fillStyle = '#15803d';
        ctx.fillRect(-34, -24, 8, 8);
        ctx.fillStyle = '#f59e0b'; // Pico amarillo colgando
        ctx.fillRect(-38, -22, 6, 3);

        // Patas naranjas colgando flácidas hacia abajo
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(-28, 2, 3, 6);
        ctx.fillRect(-24, 2, 3, 6);

        if (Dog.state === 'caught_two') {
            // ==========================================
            // PATO 2 SOSTENIDO EN SU PATA DERECHA (BLUE TEAL)
            // ==========================================
            ctx.fillStyle = furMain;
            ctx.fillRect(12, -18, 8, 8);
            ctx.fillStyle = bellyCream;
            ctx.fillRect(16, -18, 4, 4);

            // Cuerpo azul/gris flácido
            ctx.fillStyle = '#334155';
            ctx.fillRect(18, -14, 12, 16);
            ctx.fillStyle = '#059669'; // Espéculo verde esmeralda
            ctx.fillRect(22, -8, 6, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(21, -9, 8, 1);

            // Cabeza azul cerúleo colgando
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(26, -18, 6, 2);
            ctx.fillStyle = '#0284c7';
            ctx.fillRect(26, -24, 8, 8);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(32, -22, 6, 3);

            // Patas flácidas
            ctx.fillStyle = '#f97316';
            ctx.fillRect(21, 2, 3, 6);
            ctx.fillRect(25, 2, 3, 6);
        }

        // Insignia de cazador experto si atrapó 3 o más patos en la misma tanda
        if (Dog.caughtDucksCount >= 3) {
            const pulse = Math.sin(Date.now() * 0.02) * 1.5;
            ctx.save();
            ctx.font = '8px "Press Start 2P", monospace';
            ctx.textAlign = 'center';
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#000000';
            ctx.strokeText(`x${Dog.caughtDucksCount}`, 0, -44 + pulse);
            ctx.fillStyle = '#fde047';
            ctx.fillText(`x${Dog.caughtDucksCount}`, 0, -44 + pulse);
            ctx.restore();
        }
    }

    ctx.restore();
}

// ==============================================================================
// AMBIENTE Y ESCENARIO RETRO NES (FONDO, LAGO, ÁRBOL Y PRIMER PLANO)
// ==============================================================================

// Caché de degradados estáticos (evita recrear objetos CanvasGradient en cada frame en RPi)
let cachedSkyGradDay = null;
let cachedSkyGradSunset = null;
let cachedSunHaloGrad = null;
let cachedLakeGrad = null;
let cachedBeamGrad = null;

function ensureEnvGradients() {
    if (cachedSkyGradDay) return;

    cachedSkyGradDay = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    cachedSkyGradDay.addColorStop(0.0, '#1e40af'); // Azul arcade profundo
    cachedSkyGradDay.addColorStop(0.28, '#38bdf8'); // Celeste nítido
    cachedSkyGradDay.addColorStop(0.75, '#7dd3fc'); // Neblina celeste
    cachedSkyGradDay.addColorStop(1.0, '#fef9c3'); // Calidez dorada del horizonte matutino

    cachedSkyGradSunset = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    cachedSkyGradSunset.addColorStop(0.0, '#3b0764'); // Violeta cósmico
    cachedSkyGradSunset.addColorStop(0.35, '#9d174d'); // Rosa oscuro
    cachedSkyGradSunset.addColorStop(0.70, '#ea580c'); // Naranja atardecer
    cachedSkyGradSunset.addColorStop(1.0, '#fef08a'); // Amarillo horizonte cálido

    cachedSunHaloGrad = ctx.createRadialGradient(305, 44, 4, 305, 44, 42);
    cachedSunHaloGrad.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
    cachedSunHaloGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.16)');
    cachedSunHaloGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');

    cachedLakeGrad = ctx.createLinearGradient(0, 216, 0, GROUND_Y);
    cachedLakeGrad.addColorStop(0, '#0284c7');
    cachedLakeGrad.addColorStop(0.5, '#0369a1');
    cachedLakeGrad.addColorStop(1, '#0f766e');

    cachedBeamGrad = ctx.createLinearGradient(300, 40, 160, GROUND_Y);
    cachedBeamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.16)');
    cachedBeamGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.06)');
    cachedBeamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
}

function drawBackgroundEnvironment() {
    ensureEnvGradients();

    // 1. Cielo con degradado atmosférico dinámico celestial (cacheado)
    ctx.fillStyle = (GameState.targetSkyColor === '#ff8ea3') ? cachedSkyGradSunset : cachedSkyGradDay;
    ctx.fillRect(0, 0, CANVAS_WIDTH, GROUND_Y);

    // 2. Sol radiante con halo y destellos (durante el día)
    if (GameState.targetSkyColor !== '#ff8ea3') {
        const sunX = 305;
        const sunY = 44;

        // Halo difuso (cacheado)
        ctx.fillStyle = cachedSunHaloGrad;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 42, 0, Math.PI * 2);
        ctx.fill();

        // Núcleo solar
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sunX, sunY, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Destellos de corona solar
        ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
        ctx.fillRect(sunX - 22, sunY - 1, 44, 2);
        ctx.fillRect(sunX - 1, sunY - 22, 2, 44);
    }

    // 3. Cadena montañosa distante (Capa 1 - Picos alpinos en perspectiva)
    ctx.fillStyle = (GameState.targetSkyColor === '#ff8ea3') ? '#4a154b' : '#334155';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 198);
    ctx.lineTo(35, 172);
    ctx.lineTo(75, 192);
    ctx.lineTo(130, 166);
    ctx.lineTo(185, 188);
    ctx.lineTo(245, 162);
    ctx.lineTo(300, 184);
    ctx.lineTo(355, 168);
    ctx.lineTo(400, 186);
    ctx.lineTo(400, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Aristas iluminadas y nieve en picos lejanos
    ctx.fillStyle = (GameState.targetSkyColor === '#ff8ea3') ? '#701a75' : '#475569';
    ctx.beginPath();
    ctx.moveTo(35, 172); ctx.lineTo(46, 192); ctx.lineTo(24, 192); ctx.closePath(); ctx.fill();
    ctx.moveTo(130, 166); ctx.lineTo(146, 188); ctx.lineTo(114, 188); ctx.closePath(); ctx.fill();
    ctx.moveTo(245, 162); ctx.lineTo(264, 184); ctx.lineTo(228, 184); ctx.closePath(); ctx.fill();
    ctx.moveTo(355, 168); ctx.lineTo(372, 186); ctx.lineTo(340, 186); ctx.closePath(); ctx.fill();

    // 4. Colinas ondulantes en pradera (Capa 2 - Verde bosque)
    ctx.fillStyle = (GameState.targetSkyColor === '#ff8ea3') ? '#78350f' : '#14532d';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 214);
    ctx.quadraticCurveTo(80, 200, 160, 216);
    ctx.quadraticCurveTo(250, 202, 330, 220);
    ctx.quadraticCurveTo(370, 208, 400, 212);
    ctx.lineTo(400, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Cresta soleada de las colinas
    ctx.strokeStyle = (GameState.targetSkyColor === '#ff8ea3') ? '#b45309' : '#16a34a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 5. Lago / Humedal natural en el fondo con nenúfares y reflejos
    const lakeY = 216;
    const lakeH = GROUND_Y - lakeY;
    ctx.fillStyle = cachedLakeGrad;
    ctx.fillRect(80, lakeY, CANVAS_WIDTH - 80, lakeH);

    // Ondas y reflejos en el agua
    const waterTime = Date.now() * 0.003;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (let wy = lakeY + 3; wy < GROUND_Y - 2; wy += 5) {
        const offset = Math.sin(waterTime * 2 + wy) * 8;
        ctx.fillRect(100 + offset, wy, 24, 1.2);
        ctx.fillRect(160 - offset, wy, 18, 1.2);
        ctx.fillRect(230 + offset * 0.7, wy, 32, 1.2);
        ctx.fillRect(310 - offset, wy, 22, 1.2);
    }

    // Nenúfares / Hojas de loto flotantes con flores rosas
    [
        { x: 130, y: lakeY + 8 },
        { x: 210, y: lakeY + 14 },
        { x: 280, y: lakeY + 6 },
        { x: 350, y: lakeY + 12 }
    ].forEach(pad => {
        // Hoja verde de nenúfar
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y, 7, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        // Flor rosa
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(pad.x - 1, pad.y - 2, 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pad.x, pad.y - 1, 1, 1);
    });

    // 6. Nubes esponjosas 3D flotantes con relieve
    const cloudShift = (Date.now() * 0.005) % (CANVAS_WIDTH + 140) - 70;
    const clouds = [
        { x: 30 + cloudShift * 0.8, y: 36, scale: 1.0 },
        { x: 190 + cloudShift * 1.0, y: 28, scale: 1.25 },
        { x: 340 + cloudShift * 0.6, y: 55, scale: 0.85 }
    ];

    clouds.forEach(c => {
        let cx = c.x;
        if (cx > CANVAS_WIDTH + 70) cx -= (CANVAS_WIDTH + 140);
        if (cx < -70) cx += (CANVAS_WIDTH + 140);

        ctx.save();
        ctx.translate(Math.round(cx), Math.round(c.y));
        ctx.scale(c.scale, c.scale);

        // Sombra inferior de la nube
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 8, 14, 0, Math.PI * 2);
        ctx.arc(18, 9, 13, 0, Math.PI * 2);
        ctx.arc(-16, 9, 11, 0, Math.PI * 2);
        ctx.fill();

        // Cuerpo blanco de la nube
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 3, 15, 0, Math.PI * 2);
        ctx.arc(16, 5, 13, 0, Math.PI * 2);
        ctx.arc(-14, 5, 12, 0, Math.PI * 2);
        ctx.arc(6, -6, 12, 0, Math.PI * 2);
        ctx.arc(-8, -4, 11, 0, Math.PI * 2);
        ctx.fill();

        // Base plana clásica
        ctx.fillRect(-22, 4, 44, 8);

        ctx.restore();
    });

    // 7. El icónico roble nudoso retorcido de Duck Hunt (a la izquierda)
    // Raíces y base ensanchada
    ctx.fillStyle = '#381a06'; // Sombra de corteza profunda
    ctx.fillRect(30, GROUND_Y - 20, 42, 20);
    ctx.fillStyle = '#78350f'; // Madera cálida
    ctx.fillRect(32, GROUND_Y - 18, 36, 18);
    ctx.fillStyle = '#9a3412'; // Luz en la raíz izquierda
    ctx.fillRect(28, GROUND_Y - 10, 10, 10);

    // Tronco principal con nudos y veta
    ctx.fillStyle = '#451a03';
    ctx.fillRect(42, 92, 22, GROUND_Y - 92);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(45, 92, 16, GROUND_Y - 92);
    ctx.fillStyle = '#9a3412'; // Veta iluminada lateral
    ctx.fillRect(45, 92, 5, GROUND_Y - 92);

    // Curvatura del tronco
    ctx.fillStyle = '#78350f';
    ctx.fillRect(38, 122, 12, 18);
    ctx.fillRect(58, 152, 12, 16);

    // Agujero de nudo en el tronco
    ctx.fillStyle = '#1c0d02';
    ctx.beginPath();
    ctx.ellipse(53, 164, 5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Ramas principales que se abren hacia la pantalla
    ctx.fillStyle = '#5c2b09';
    // Rama izquierda
    ctx.fillRect(22, 106, 24, 9);
    ctx.fillRect(16, 102, 12, 7);
    // Rama derecha hacia el centro
    ctx.fillRect(60, 110, 32, 10);
    ctx.fillRect(84, 116, 16, 8);

    // Copa frondosa del roble con 5 esferas de follaje 16-bit
    const foliagePuffs = [
        { x: 34, y: 70, r: 30 },
        { x: 72, y: 62, r: 32 },
        { x: 50, y: 40, r: 28 },
        { x: 92, y: 82, r: 24 },
        { x: 20, y: 90, r: 22 }
    ];

    foliagePuffs.forEach(p => {
        // 1. Sombra interior profunda
        ctx.fillStyle = '#064e3b';
        ctx.beginPath();
        ctx.arc(p.x, p.y + 4, p.r, 0, Math.PI * 2);
        ctx.fill();

        // 2. Follaje verde esmeralda medio
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r - 2, 0, Math.PI * 2);
        ctx.fill();

        // 3. Brillo de luz solar en el domo superior
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(p.x - 3, p.y - 4, p.r * 0.65, 0, Math.PI * 2);
        ctx.fill();

        // 4. Toques de luz lima pura
        ctx.fillStyle = '#a7f3d0';
        ctx.fillRect(p.x - p.r * 0.4, p.y - p.r * 0.6, p.r * 0.5, 3);
    });

    // 8. Arbusto espeso con bayas silvestres rojas (a la derecha)
    const bushX = 302;
    const bushY = GROUND_Y - 44;

    // Follaje del arbusto en 3 tonos
    ctx.fillStyle = '#064e3b';
    ctx.beginPath();
    ctx.arc(bushX + 16, bushY + 20, 24, 0, Math.PI * 2);
    ctx.arc(bushX + 46, bushY + 20, 26, 0, Math.PI * 2);
    ctx.arc(bushX + 30, bushY + 10, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(bushX + 16, bushY + 18, 20, 0, Math.PI * 2);
    ctx.arc(bushX + 46, bushY + 18, 22, 0, Math.PI * 2);
    ctx.arc(bushX + 30, bushY + 9, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(bushX + 14, bushY + 14, 14, 0, Math.PI * 2);
    ctx.arc(bushX + 44, bushY + 14, 15, 0, Math.PI * 2);
    ctx.arc(bushX + 28, bushY + 6, 13, 0, Math.PI * 2);
    ctx.fill();

    // Racimos de bayas rojas silvestres brillantes
    const berries = [
        { x: bushX + 10, y: bushY + 12 },
        { x: bushX + 14, y: bushY + 16 },
        { x: bushX + 26, y: bushY + 8 },
        { x: bushX + 32, y: bushY + 12 },
        { x: bushX + 44, y: bushY + 14 },
        { x: bushX + 50, y: bushY + 20 },
        { x: bushX + 36, y: bushY + 24 }
    ];
    berries.forEach(b => {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(b.x, b.y, 4, 4);
        ctx.fillStyle = '#fee2e2'; // Brillo blanco de la baya
        ctx.fillRect(b.x, b.y, 1, 1);
    });

    // 9. Suelo estratificado 16-bit (Tierra, grava y subsuelo)
    // Capa 1: Manto de humus vegetal
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, GROUND_Y, CANVAS_WIDTH, 18);
    // Capa 2: Subsuelo arcilloso
    ctx.fillStyle = '#5c2b09';
    ctx.fillRect(0, GROUND_Y + 18, CANVAS_WIDTH, 26);
    // Capa 3: Roca madre profunda
    ctx.fillStyle = '#381a06';
    ctx.fillRect(0, GROUND_Y + 44, CANVAS_WIDTH, CANVAS_HEIGHT - (GROUND_Y + 44));

    // Guijarros y piedras incrustadas
    [
        { x: 30, y: GROUND_Y + 12, w: 4, h: 3 },
        { x: 95, y: GROUND_Y + 26, w: 6, h: 4 },
        { x: 175, y: GROUND_Y + 8, w: 5, h: 3 },
        { x: 260, y: GROUND_Y + 34, w: 6, h: 4 },
        { x: 340, y: GROUND_Y + 16, w: 4, h: 3 },
        { x: 385, y: GROUND_Y + 48, w: 7, h: 4 }
    ].forEach(s => {
        ctx.fillStyle = '#78716c';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = '#a8a29e';
        ctx.fillRect(s.x, s.y, s.w - 1, 1);
    });
}

function drawSunbeams() {
    if (GameState.targetSkyColor === '#ff8ea3') return;
    ensureEnvGradients();
    ctx.save();
    // Rayos crepusculares / haces de luz solar diagonales atravesando el cielo (cacheado)
    ctx.fillStyle = cachedBeamGrad;
    // Haz 1
    ctx.beginPath();
    ctx.moveTo(290, 42); ctx.lineTo(315, 42); ctx.lineTo(210, GROUND_Y); ctx.lineTo(160, GROUND_Y);
    ctx.closePath(); ctx.fill();

    // Haz 2
    ctx.beginPath();
    ctx.moveTo(300, 42); ctx.lineTo(325, 42); ctx.lineTo(360, GROUND_Y); ctx.lineTo(320, GROUND_Y);
    ctx.closePath(); ctx.fill();

    // Haz 3 hacia la izquierda cerca del roble
    ctx.beginPath();
    ctx.moveTo(280, 42); ctx.lineTo(300, 42); ctx.lineTo(90, GROUND_Y); ctx.lineTo(50, GROUND_Y);
    ctx.closePath(); ctx.fill();

    ctx.restore();
}

function drawForegroundGrass() {
    // 1. Línea base de césped
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(0, GROUND_Y - 3, CANVAS_WIDTH, 5);

    const windTime = Date.now() * 0.004;

    // 2. Mechones de hierba oscilantes en dos capas de profundidad (OCULTAN LAS PATAS DEL PERRO)
    for (let x = 0; x < CANVAS_WIDTH; x += 5) {
        const sway = Math.sin(windTime + x * 0.08) * 3.2;
        const bladeHeight = (x % 15 === 0) ? 18 : ((x % 10 === 0) ? 14 : 10);

        // Capa trasera de hierba (verde bosque profundo)
        ctx.fillStyle = '#15803d';
        ctx.fillRect(x, GROUND_Y - bladeHeight + 3, 3, bladeHeight);

        // Capa delantera con inclinación por viento (verde lima radiante)
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y);
        ctx.lineTo(x + 3.5, GROUND_Y);
        ctx.lineTo(x + 2 + sway, GROUND_Y - bladeHeight);
        ctx.lineTo(x + sway, GROUND_Y - bladeHeight);
        ctx.closePath();
        ctx.fill();

        // Puntas brillantes amarillentas
        ctx.fillStyle = '#bef264';
        ctx.fillRect(Math.round(x + 1 + sway), Math.round(GROUND_Y - bladeHeight), 2, 2);

        // Margaritas silvestres y flores de trébol en la pradera
        if (x % 32 === 0 && x > 25 && x < 375) {
            const flowerX = x + 2 + sway * 0.5;
            const flowerY = GROUND_Y - bladeHeight + 5;
            // Pétalos blancos
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(flowerX - 2, flowerY, 5, 2);
            ctx.fillRect(flowerX, flowerY - 2, 2, 5);
            // Centro amarillo
            ctx.fillStyle = '#facc15';
            ctx.fillRect(flowerX, flowerY, 2, 2);
        } else if (x % 48 === 0 && x > 30) {
            // Flor de trébol rosa
            const flowerX = x + 1 + sway * 0.5;
            const flowerY = GROUND_Y - bladeHeight + 6;
            ctx.fillStyle = '#f472b6';
            ctx.fillRect(flowerX - 1, flowerY - 1, 3, 3);
            ctx.fillStyle = '#fb7185';
            ctx.fillRect(flowerX, flowerY, 1, 1);
        }
    }

    // 3. Espadañas / Juncos palustres (Cattails) en el primer plano
    const cattails = [
        { x: 18, h: 32 },
        { x: 75, h: 28 },
        { x: 215, h: 30 },
        { x: 275, h: 35 },
        { x: 382, h: 32 }
    ];

    cattails.forEach(c => {
        const sway = Math.sin(windTime * 0.8 + c.x * 0.05) * 2;
        // Tallo verde flexible
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c.x, GROUND_Y);
        ctx.quadraticCurveTo(c.x + sway * 0.5, GROUND_Y - c.h * 0.5, c.x + sway, GROUND_Y - c.h);
        ctx.stroke();

        // Mazorca cilíndrica de la espadaña (marrón aterciopelado)
        const headX = c.x + sway;
        const headY = GROUND_Y - c.h;
        ctx.fillStyle = '#381a06';
        ctx.fillRect(headX - 2, headY, 5, 14);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(headX - 1, headY + 1, 2, 12); // Brillo
        // Punta de pelusa
        ctx.fillStyle = '#fed7aa';
        ctx.fillRect(headX, headY - 3, 2, 3);
    });
}

function initAmbientParticles() {
    ambientParticles = [];
    for (let i = 0; i < 24; i++) {
        ambientParticles.push({
            x: Math.random() * CANVAS_WIDTH,
            y: Math.random() * (GROUND_Y - 20),
            vx: 10 + Math.random() * 16,
            vy: (Math.random() - 0.5) * 8,
            seed: Math.random() * Math.PI * 2,
            size: Math.random() < 0.3 ? 2 : 1.5,
            alpha: 0.35 + Math.random() * 0.45
        });
    }
}

function updateAmbient(dt) {
    // 1. Partículas flotantes de polen / motas doradas
    const time = Date.now() * 0.003;
    ambientParticles.forEach(p => {
        p.x += (p.vx + Math.sin(time + p.seed) * 14) * dt;
        p.y += (p.vy + Math.cos(time * 0.8 + p.seed) * 10) * dt;
        if (p.x > CANVAS_WIDTH + 10) p.x = -10;
        if (p.y < 10) p.y = GROUND_Y - 20;
        if (p.y > GROUND_Y - 10) p.y = 20;
    });

    // 2. Hojas cayendo del roble
    if (Math.random() < 0.04 && fallingLeaves.length < 8) {
        fallingLeaves.push({
            x: 40 + Math.random() * 55,
            y: 70 + Math.random() * 30,
            vx: 25 + Math.random() * 30,
            vy: 20 + Math.random() * 25,
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 6,
            color: Math.random() < 0.5 ? '#84cc16' : (Math.random() < 0.8 ? '#eab308' : '#ca8a04')
        });
    }

    for (let i = fallingLeaves.length - 1; i >= 0; i--) {
        const l = fallingLeaves[i];
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.rot += l.rotSpeed * dt;
        if (l.y >= GROUND_Y - 4) {
            fallingLeaves.splice(i, 1);
        }
    }

    // 3. Humo de disparos
    for (let i = gunSmokes.length - 1; i >= 0; i--) {
        const s = gunSmokes[i];
        s.life -= dt;
        s.r += 18 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) gunSmokes.splice(i, 1);
    }

    // 4. Temporizador de screen shake
    if (screenShakeTimer > 0) {
        screenShakeTimer -= dt;
    }
}

function drawFallingLeaves() {
    fallingLeaves.forEach(l => {
        ctx.save();
        ctx.translate(Math.round(l.x), Math.round(l.y));
        ctx.rotate(l.rot);
        ctx.fillStyle = l.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

function drawGunSmokes() {
    gunSmokes.forEach(s => {
        const alpha = Math.max(0, s.life / s.maxLife) * 0.45;
        ctx.save();
        ctx.fillStyle = `rgba(240, 240, 250, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

function drawAmbientParticles() {
    const isSunset = (GameState.targetSkyColor === '#ff8ea3');
    ambientParticles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = isSunset ? '#fde047' : '#ffffff';
        ctx.beginPath();
        ctx.arc(Math.round(p.x), Math.round(p.y), p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

// ==============================================================================
// RETÍCULA ZAPPER Y PARTICULAS
// ==============================================================================

function drawSingleReticle(rx, ry, color, flashTimer, labelText = null) {
    ctx.save();
    ctx.translate(Math.round(rx), Math.round(ry));

    // Pulso sutil de la mira
    const pulse = Math.sin(Date.now() * 0.008) * 1.5;

    // Destello de disparo Zapper / Fogonazo
    if (flashTimer > 0) {
        const flashAlpha = Math.min(1.0, flashTimer / 0.15);
        ctx.save();
        // Anillo de expansión
        ctx.strokeStyle = `rgba(254, 240, 138, ${flashAlpha})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 22 + (1 - flashAlpha) * 14, 0, Math.PI * 2);
        ctx.stroke();

        // Destello central en estrella
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4;
            const r = (i % 2 === 0) ? 18 : 6;
            const fx = Math.cos(angle) * r;
            const fy = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(fx, fy);
            else ctx.lineTo(fx, fy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    // Anillo exterior de precisión con muescas cardinales
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + pulse * 0.4, 0.25, Math.PI * 0.5 - 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 14 + pulse * 0.4, Math.PI * 0.5 + 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 14 + pulse * 0.4, Math.PI + 0.25, Math.PI * 1.5 - 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 14 + pulse * 0.4, Math.PI * 1.5 + 0.25, Math.PI * 2 - 0.25);
    ctx.stroke();

    // Puntas cardinales
    ctx.fillStyle = color;
    ctx.fillRect(-22, -1, 7, 2);
    ctx.fillRect(15, -1, 7, 2);
    ctx.fillRect(-1, -22, 2, 7);
    ctx.fillRect(-1, 15, 2, 7);

    // Puntos diagonales de guía
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = color;
    ctx.fillRect(-8, -8, 2, 2);
    ctx.fillRect(7, -8, 2, 2);
    ctx.fillRect(-8, 7, 2, 2);
    ctx.fillRect(7, 7, 2, 2);
    ctx.globalAlpha = 1;

    // Punto central láser
    ctx.fillStyle = color;
    ctx.fillRect(-2, -2, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1, -1, 2, 2);

    // Etiqueta P1..P4 junto a la retícula
    if (labelText) {
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.textAlign = 'left';
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(labelText, 17, -10);
        ctx.fillStyle = color;
        ctx.fillText(labelText, 17, -10);
    }

    ctx.restore();
}

function drawReticle() {
    if (!Reticle.visible) return;
    if (GameState.isDemo || activePlayers.length === 0) {
        drawSingleReticle(Reticle.x, Reticle.y, '#ef4444', Reticle.flashTimer, null);
        return;
    }
    for (let i = 0; i < activePlayers.length; i++) {
        const p = activePlayers[i];
        if (p.connected === false) continue;
        drawSingleReticle(p.x, p.y, p.color, p.muzzleFlash, p.label);
    }
}

const MAX_FEATHERS = 40;
const MAX_GUN_SMOKES = 12;
const MAX_FLOATING_SCORES = 16;

function createFeathers(x, y, count = 12) {
    for (let i = 0; i < count; i++) {
        feathers.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 90,
            vy: (Math.random() - 0.5) * 80 - 25,
            color: Math.random() < 0.4 ? '#22c55e' : (Math.random() < 0.7 ? '#f59e0b' : '#38bdf8'),
            life: 1.0,
            maxLife: 1.0,
            size: Math.random() * 3 + 2,
            swayOffset: Math.random() * Math.PI * 2,
            swaySpeed: 4 + Math.random() * 4
        });
    }
    if (feathers.length > MAX_FEATHERS) {
        feathers.splice(0, feathers.length - MAX_FEATHERS);
    }
}

function updateFeathers(dt) {
    for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        f.life -= dt;
        f.x += (f.vx + Math.sin(Date.now() * 0.008 + f.swayOffset) * 26) * dt;
        f.y += f.vy * dt;
        f.vy += 55 * dt; // Gravedad suave flotante
        if (f.life <= 0) feathers.splice(i, 1);
    }
}

function drawFeathers() {
    feathers.forEach(f => {
        const alpha = Math.max(0.1, f.life / f.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = f.color;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size * 1.5);
        // Punta blanca de pluma
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
        ctx.restore();
    });
}

function addFloatingScore(text, x, y, color = '#facc15') {
    if (floatingScores.length >= MAX_FLOATING_SCORES) {
        floatingScores.shift();
    }
    floatingScores.push({
        text,
        x,
        y,
        color,
        life: 0.9,
        maxLife: 0.9
    });
}

function updateAndDrawFloatingScores(dt) {
    for (let i = floatingScores.length - 1; i >= 0; i--) {
        const fs = floatingScores[i];
        fs.life -= dt;
        fs.y -= 24 * dt;
        if (fs.life <= 0) {
            floatingScores.splice(i, 1);
            continue;
        }

        const fx = Math.round(fs.x);
        const fy = Math.round(fs.y);
        ctx.save();
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(fs.text, fx, fy);
        ctx.fillStyle = fs.color;
        ctx.fillText(fs.text, fx, fy);
        ctx.restore();
    }
}

// ==============================================================================
// HUD RETRO ESTILO NES (BARRA DE 10 PATOS EN EL FONDO)
// ==============================================================================

function drawHUDDuckIcon(px, py, status, anim) {
    const isHit = (status === true);
    const isEscaped = (status === false);
    const isPending = !isHit && !isEscaped;

    // Paleta 16-bit arcade detallada por estado
    const headColor = isHit ? '#ef4444' : (isEscaped ? '#475569' : (anim ? '#15803d' : '#22c55e'));
    const bodyColor = isHit ? '#dc2626' : (isEscaped ? '#334155' : '#57534e');
    const chestColor = isHit ? '#b91c1c' : (isEscaped ? '#1e293b' : '#7c2d12');
    const beakColor = isHit ? '#fde047' : (isEscaped ? '#64748b' : '#f59e0b');
    const beakDark = isHit ? '#ca8a04' : (isEscaped ? '#334155' : '#b45309');
    const eyeWhite = isHit ? '#ffffff' : (isEscaped ? '#94a3b8' : '#ffffff');
    const pupilColor = isHit ? '#7f1d1d' : (isEscaped ? '#0f172a' : '#000000');
    const wingColor = isHit ? '#ef4444' : (isEscaped ? '#1e293b' : '#1d4ed8');
    const feetColor = isHit ? '#f97316' : (isEscaped ? '#334155' : '#ea580c');

    ctx.save();

    // 1. Cola respingada de pato hacia arriba
    ctx.fillStyle = bodyColor;
    ctx.fillRect(px, py + 5, 2, 2);
    ctx.fillRect(px - 1, py + 4, 2, 2);
    ctx.fillRect(px - 2, py + 3, 1, 1);

    // 2. Cuerpo y vientre regordete
    ctx.fillStyle = bodyColor;
    ctx.fillRect(px + 1, py + 5, 6, 4);
    ctx.fillRect(px + 2, py + 8, 5, 1);

    // 3. Pecho delantero redondeado
    ctx.fillStyle = chestColor;
    ctx.fillRect(px + 5, py + 4, 4, 4);

    // 4. Cuello y cabeza erguida
    ctx.fillStyle = headColor;
    ctx.fillRect(px + 6, py + 1, 4, 3);
    ctx.fillRect(px + 7, py - 1, 4, 3);

    // Collarín blanco característico de ánade real en patos pendientes
    if (isPending) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 6, py + 3, 4, 1);
    }

    // 5. Pico plano alargado de pato
    ctx.fillStyle = beakColor;
    ctx.fillRect(px + 10, py + 1, 3, 2);
    ctx.fillRect(px + 13, py + 2, 1, 1);
    ctx.fillStyle = beakDark;
    ctx.fillRect(px + 10, py + 2, 3, 1);

    // 6. Ojo con pupila
    ctx.fillStyle = eyeWhite;
    ctx.fillRect(px + 8, py, 2, 2);
    ctx.fillStyle = pupilColor;
    ctx.fillRect(px + 9, py, 1, 1);

    // 7. Ala (animada en vuelo con espéculo)
    if (anim) {
        ctx.fillStyle = wingColor;
        ctx.fillRect(px + 3, py + 1, 3, 4);
        ctx.fillRect(px + 2, py - 1, 2, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 3, py + 2, 3, 1);
    } else {
        ctx.fillStyle = wingColor;
        ctx.fillRect(px + 2, py + 5, 5, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 3, py + 6, 3, 1);
    }

    // 8. Patitas palmeadas
    ctx.fillStyle = feetColor;
    ctx.fillRect(px + 3, py + 9, 2, 2);
    ctx.fillRect(px + 6, py + 9, 2, 2);

    ctx.restore();
}

function drawNESBottomHUD() {
    const hudY = CANVAS_HEIGHT - 28;

    ctx.save();
    ctx.font = '7px "Press Start 2P", monospace';

    // 1. Contador de Balas / Cartuchos de escopeta 3D (adaptativo a la cantidad de patos)
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SHOT', 10, hudY + 8);
    const maxBullets = Math.min(7, GameState.maxAmmo);
    const spacing = maxBullets > 4 ? 8 : 10;
    for (let i = 0; i < maxBullets; i++) {
        const bx = 10 + i * spacing;
        if (i < GameState.ammo) {
            // Cartucho cargado 3D
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(bx, hudY + 12, 6, 10);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(bx + 1, hudY + 13, 4, 2); // Brillo
            // Base metálica de latón dorada
            ctx.fillStyle = '#ca8a04';
            ctx.fillRect(bx - 1, hudY + 20, 8, 3);
            ctx.fillStyle = '#fde047';
            ctx.fillRect(bx, hudY + 20, 6, 1);
        } else {
            // Cartucho gastado (recámara vacía)
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 1;
            ctx.strokeRect(bx, hudY + 12, 6, 11);
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(bx + 1, hudY + 13, 4, 9);
        }
    }

    // 2. Barra de patos del nivel actual (Siluetas pixel-art auténticas de pato)
    ctx.fillStyle = '#ffffff';
    ctx.fillText('HIT', 100, hudY + 8);

    const totalDucks = GameState.ducksTotalInRound || 2;
    const duckSpacing = totalDucks > 5 ? 16 : 19;
    const animWing = Math.floor(Date.now() / 160) % 2 === 0;

    for (let i = 0; i < totalDucks; i++) {
        const px = 104 + i * duckSpacing;
        const py = hudY + 11;
        const res = GameState.roundHitsArray[i];

        drawHUDDuckIcon(px, py, res, animWing);
    }

    // 3. Marcador de Ronda y Vidas a la derecha con insignia arcade
    ctx.textAlign = 'right';
    ctx.fillStyle = '#22c55e';
    ctx.fillText(`R=${GameState.round}/4`, CANVAS_WIDTH - 14, hudY + 22);

    ctx.fillStyle = '#ef4444';
    let heartStr = '';
    for (let i = 0; i < GameState.lives; i++) heartStr += '❤️';
    ctx.fillText(heartStr || '0 VIDAS', CANVAS_WIDTH - 14, hudY + 10);

    ctx.restore();
}

// ==============================================================================
// GESTIÓN DE JUGADORES MULTIJUGADOR (1-4P) Y HUD
// ==============================================================================

function createPlayerObj(id, slot, nickname, totalCount = 1) {
    const safeSlot = Math.max(0, Math.min(3, slot));
    const startX = totalCount > 1
        ? Math.round(CANVAS_WIDTH * (safeSlot + 1) / (totalCount + 1))
        : CANVAS_WIDTH / 2;
    return {
        id,
        slot: safeSlot,
        label: PLAYER_LABELS[safeSlot],
        nickname: (nickname || `PLAYER ${safeSlot + 1}`).toUpperCase().substring(0, 10),
        color: PLAYER_COLORS[safeSlot],
        x: startX,
        y: CANVAS_HEIGHT / 2 - 20,
        vx: 0,
        vy: 0,
        score: 0,
        ammo: 3,
        maxAmmo: 3,
        muzzleFlash: 0,
        ducksHit: 0,
        connected: true
    };
}

function updateMultiScoreBar() {
    if (!mpScoreBar) return;
    if (GameState.isDemo || activePlayers.length <= 1) {
        mpScoreBar.classList.add('hidden');
        return;
    }
    mpScoreBar.classList.remove('hidden');
    mpScoreBar.innerHTML = '';
    activePlayers.forEach(p => {
        const chip = document.createElement('div');
        chip.className = `mp-player-chip${p.connected === false ? ' disconnected' : ''}`;
        chip.style.borderColor = p.color;
        chip.innerHTML = `<span class="mp-chip-tag" style="color:${p.color}">${p.label}</span><span class="mp-chip-nick">${p.nickname}</span><span class="mp-chip-score">${String(p.score).padStart(4, '0')}</span>`;
        mpScoreBar.appendChild(chip);
    });
}

function syncTopScoreToHUD() {
    if (activePlayers.length > 0) {
        let best = activePlayers[0];
        for (let i = 1; i < activePlayers.length; i++) {
            if (activePlayers[i].score > best.score) best = activePlayers[i];
        }
        GameState.score = best.score;
    }
    setHudText(scoreElement, 'score', `SCORE: ${String(GameState.score).padStart(6, '0')}`);
    updateMultiScoreBar();
}

function sendAmmoToPlayer(player) {
    if (GameState.isDemo || !player) return;
    const dc = dataChannels.get(player.id);
    if (dc && dc.readyState === 'open') {
        try {
            dc.send(JSON.stringify({ type: 'ammo', count: player.ammo, maxAmmo: player.maxAmmo }));
        } catch (_) {}
    }
}

function broadcastAmmo() {
    if (GameState.isDemo) return;
    if (activePlayers.length > 0) {
        activePlayers.forEach(p => sendAmmoToPlayer(p));
        if (activePlayers.length === 1) {
            setHudText(ammoCountElement, 'ammo', '● '.repeat(Math.max(0, activePlayers[0].ammo)).trim() || '---');
        } else {
            const totalAmmo = activePlayers.reduce((sum, p) => sum + (p.connected !== false ? p.ammo : 0), 0);
            setHudText(ammoCountElement, 'ammo', `${totalAmmo} TOTAL`);
        }
        return;
    }
    dataChannels.forEach(dc => {
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({ type: 'ammo', count: GameState.ammo, maxAmmo: GameState.maxAmmo }));
            } catch (_) {}
        }
    });
}

// ==============================================================================
// MECÁNICA DE DISPARO Y GESTIÓN DE RONDAS
// ==============================================================================

function fireShot(aimX, aimY, shooter = null) {
    if (!GameState.running || GameState.gameOver) return;
    if (GameState.subRoundState !== 'hunting') return;

    const player = GameState.isDemo ? null : (shooter || activePlayers[0] || null);
    if (player) {
        if (player.ammo <= 0) return;
        player.ammo--;
        player.muzzleFlash = 0.15;
        GameState.ammo = activePlayers.length === 1
            ? player.ammo
            : activePlayers.reduce((sum, p) => sum + (p.connected !== false ? p.ammo : 0), 0);
    } else {
        if (GameState.ammo <= 0) return;
        GameState.ammo--;
        Reticle.flashTimer = 0.15;
    }

    audio.playGunshot();
    GameState.whiteFlashTimer = 0.06; // Destello Zapper NES
    screenShakeTimer = 0.08; // Retroceso / sacudida contundente de pantalla

    // Humo de pólvora saliendo del impacto de la Zapper (tope para RPi)
    if (gunSmokes.length >= MAX_GUN_SMOKES) {
        gunSmokes.shift();
    }
    gunSmokes.push({
        x: aimX + (Math.random() - 0.5) * 8,
        y: aimY + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 22,
        vy: -18 - Math.random() * 20,
        r: 6,
        life: 0.45,
        maxLife: 0.45
    });

    // Sincronizar balas con el mando móvil específico
    if (player) {
        sendAmmoToPlayer(player);
        if (activePlayers.length === 1) {
            setHudText(ammoCountElement, 'ammo', '● '.repeat(Math.max(0, player.ammo)).trim() || '---');
        } else {
            setHudText(ammoCountElement, 'ammo', `${GameState.ammo} TOTAL`);
        }
    } else {
        broadcastAmmo();
        setHudText(ammoCountElement, 'ammo', '● '.repeat(Math.max(0, GameState.ammo)).trim() || '---');
    }

    let hitCount = 0;
    activeDucks.forEach(duck => {
        if (duck.launchDelay <= 0 && (duck.state === 'flying' || duck.state === 'fly_away')) {
            const dist = Math.hypot(duck.x - aimX, duck.y - aimY);
            // Hitbox generosa para diversión arcade (44x38 sprite)
            if (dist < 36) {
                hitCount++;
                duck.state = 'hit';
                duck.hitTimer = 0.35;
                duck.wasHit = true;
                duck.hitBy = player;
                audio.playQuack();
                createFeathers(duck.x, duck.y, 16);

                // Acreditar puntuación inmediata al cazador que acertó el disparo
                if (player) {
                    player.score += duck.points || 500;
                    player.ducksHit++;
                    syncTopScoreToHUD();
                    const tag = activePlayers.length > 1 ? ` ${player.label}` : '';
                    addFloatingScore(`+${duck.points || 500}${tag}`, duck.x, duck.y - 12, player.color);
                } else {
                    GameState.score += duck.points || 500;
                    setHudText(scoreElement, 'score', `SCORE: ${String(GameState.score).padStart(6, '0')}`);
                    addFloatingScore(`+${duck.points || 500}`, duck.x, duck.y - 12, '#fde047');
                }
            }
        }
    });

    // Si TODOS los jugadores activos agotaron sus balas y los patos siguen volando, se escapan
    const anyAmmoLeft = player
        ? activePlayers.some(p => p.connected !== false && p.ammo > 0)
        : (GameState.ammo > 0);
    if (!anyAmmoLeft) {
        activeDucks.forEach(duck => {
            if (duck.state === 'flying') {
                duck.state = 'fly_away';
                duck.vx = 0;
                duck.vy = -duck.speed * 1.35;
                GameState.targetSkyColor = '#ff8ea3';
            } else if (duck.launchDelay > 0) {
                duck.launchDelay = 0;
                duck.state = 'fly_away';
                duck.vx = 0;
                duck.vy = -duck.speed * 1.35;
                GameState.targetSkyColor = '#ff8ea3';
            }
        });
    }
}

function startRoundIntro() {
    activeDucks = [];
    GameState.roundWon = false;
    GameState.subRoundState = 'intro_dog';
    GameState.duckIndexInRound = 0;
    GameState.ducksHitInRound = 0;
    GameState.targetSkyColor = '#63b8ff';

    // En 2-4P: Math.min(3, Math.max(2, activePlayers.length)) patos por oleada
    // En 1P: Nivel 1 (2 patos), Nivel 2 (3 patos), Nivel 3 (4 patos)
    if (!GameState.isDemo && activePlayers.length > 1) {
        GameState.ducksTotalInRound = Math.min(3, Math.max(2, activePlayers.length));
    } else {
        GameState.ducksTotalInRound = Math.min(8, GameState.round + 1);
    }
    GameState.roundHitsArray = new Array(GameState.ducksTotalInRound).fill(null);

    setHudText(roundCountElement, 'round', String(GameState.round).padStart(2, '0'));
    updateLivesHUD();
    updateMultiScoreBar();
    broadcastState();

    addFloatingScore(`NIVEL ${GameState.round} / 4`, CANVAS_WIDTH / 2, 95, '#fde047');
    addFloatingScore(`${GameState.ducksTotalInRound} PATOS EN OLEADA`, CANVAS_WIDTH / 2, 115, '#38bdf8');
    addFloatingScore(`VIDAS: ${'❤️'.repeat(Math.max(0, GameState.lives))}`, CANVAS_WIDTH / 2, 135, '#ef4444');

    Dog.x = -40;
    Dog.y = GROUND_Y - 26;
    Dog.state = 'walk';
    Dog.animTimer = 0;
    audio.playIntro();
}

function startRoundHunting() {
    spawnDuckWave();
}

function spawnDuckWave() {
    const isMulti = !GameState.isDemo && activePlayers.length > 1;
    const ducksToSpawn = isMulti
        ? Math.min(3, Math.max(2, activePlayers.length))
        : GameState.ducksTotalInRound;
    GameState.ducksTotalInRound = ducksToSpawn;

    // Recargar munición de todos los jugadores activos en cada nueva oleada
    if (isMulti) {
        GameState.maxAmmo = 3;
        activePlayers.forEach(p => {
            p.maxAmmo = 3;
            p.ammo = 3;
        });
        GameState.ammo = activePlayers.reduce((sum, p) => sum + (p.connected !== false ? p.ammo : 0), 0);
    } else {
        const waveAmmo = Math.max(3, ducksToSpawn + 2);
        GameState.maxAmmo = waveAmmo;
        GameState.ammo = waveAmmo;
        if (activePlayers[0]) {
            activePlayers[0].maxAmmo = waveAmmo;
            activePlayers[0].ammo = waveAmmo;
        }
    }

    broadcastAmmo();
    if (!isMulti) {
        setHudText(ammoCountElement, 'ammo', '● '.repeat(GameState.ammo).trim());
    }
    GameState.targetSkyColor = '#63b8ff';

    activeDucks = [];
    for (let i = 0; i < ducksToSpawn; i++) {
        activeDucks.push(new Duck(GameState.round, i));
    }

    GameState.subRoundState = 'hunting';
}

function checkNextDuckOrEndRound() {
    // En modo demostración, ciclar rondas infinitamente sin Game Over ni envío de score
    if (GameState.isDemo) {
        GameState.round = (GameState.round % 3) + 1;
        GameState.lives = 3;
        GameState.ducksTotalInRound = Math.min(4, GameState.round + 1);
        GameState.roundHitsArray = new Array(GameState.ducksTotalInRound).fill(null);
        GameState.targetSkyColor = '#63b8ff';
        setHudText(roundCountElement, 'round', String(GameState.round).padStart(2, '0'));
        updateLivesHUD();
        setTimeout(() => {
            if (GameState.isDemo && GameState.running && !GameState.adPlaying && !GameState.gameOver) {
                spawnDuckWave();
            }
        }, 900);
        return;
    }

    // Si mató a todos los patos del nivel avanza, de lo contrario pierde 1 oportunidad y regresa al nivel 1
    const killedAll = !!GameState.roundWon;

    if (killedAll) {
        GameState.round++;
        broadcastState();

        if (GameState.round >= 4) {
            // ¡LLEGÓ AL NIVEL 4! VICTORIA Y MISIÓN CUMPLIDA
            triggerVictory();
            return;
        }

        audio.playRoundPass();
        addFloatingScore(`¡NIVEL ${GameState.round - 1} COMPLETADO!`, CANVAS_WIDTH / 2, 95, '#22c55e');
        addFloatingScore(`SIGUIENTE: NIVEL ${GameState.round} / 4`, CANVAS_WIDTH / 2, 115, '#fde047');
        setTimeout(() => {
            if (GameState.running && !GameState.gameOver) {
                startRoundIntro();
            }
        }, 1800);
    } else {
        // No mató a todos los patos: ¡PIERDE 1 OPORTUNIDAD!
        GameState.lives--;
        updateLivesHUD();
        broadcastState();

        if (GameState.lives <= 0) {
            // Agotó las 3 oportunidades sin llegar al nivel 4: ¡PIERDE Y DEBE VOLVER A ESCANEAR QR!
            triggerGameOver();
        } else {
            // Le quedan oportunidades: REGRESA AL NIVEL 1
            audio.playGameOver();
            GameState.round = 1;
            addFloatingScore(`¡OPORTUNIDAD PERDIDA! TE QUEDAN ${GameState.lives}`, CANVAS_WIDTH / 2, 95, '#ef4444');
            addFloatingScore('REGRESAS AL NIVEL 1', CANVAS_WIDTH / 2, 115, '#fde047');
            setTimeout(() => {
                if (GameState.running && !GameState.gameOver) {
                    startRoundIntro();
                }
            }, 1800);
        }
    }
}

function handleDucksFinished() {
    // Identificar patos cazados en este nivel (SOLO los impactados que cayeron al suelo)
    const hitDucks = activeDucks.filter(d => d.wasHit === true && (d.state === 'dead' || d.state === 'falling' || d.state === 'hit'));
    const hits = hitDucks.length;
    const escapes = activeDucks.length - hits;

    // Actualizar historial certero en los iconos inferiores del HUD
    activeDucks.forEach((d, idx) => {
        if (idx < GameState.ducksTotalInRound) {
            GameState.roundHitsArray[idx] = (d.wasHit === true);
        }
    });
    GameState.duckIndexInRound = GameState.ducksTotalInRound;

    GameState.subRoundState = 'dog_result';

    // ¿Mató a TODOS los patos del nivel?
    const killedAll = (hits === GameState.ducksTotalInRound);
    GameState.roundWon = killedAll;

    if (killedAll) {
        // ==========================================
        // ¡ÉXITO! MATÓ A TODOS LOS PATOS DEL NIVEL
        // ==========================================
        const avgX = hitDucks.reduce((acc, d) => acc + d.x, 0) / hitDucks.length;
        Dog.x = Math.max(50, Math.min(CANVAS_WIDTH - 50, avgX));
        Dog.y = GROUND_Y + 30;
        Dog.state = hits >= 2 ? 'caught_two' : 'caught_one';
        Dog.caughtDucksCount = hits;
        Dog.timer = 2.0;
        Dog.pointsAwarded = false;

        // Bonus adicional por bandada completa de 3+ patos (los puntos base ya se acreditaron al impactar)
        Dog.pendingPoints = hits >= 3 ? hits * 400 : 0;

    } else {
        // ==========================================
        // ¡FALLÓ! NO MATÓ A TODOS -> PIERDE 1 OPORTUNIDAD
        // ==========================================
        Dog.x = CANVAS_WIDTH / 2 - 14;
        Dog.y = GROUND_Y + 30;
        Dog.state = 'laugh';
        Dog.timer = 2.2;
        Dog.caughtDucksCount = 0;
        Dog.pendingPoints = 0;
        Dog.pointsAwarded = true;
        audio.playDogLaugh();

        const remaining = Math.max(0, GameState.lives - 1);
        if (hits > 0) {
            addFloatingScore(`¡NO CAZASTE TODOS! (${hits}/${GameState.ducksTotalInRound})`, Dog.x, GROUND_Y - 60, '#ef4444');
            addFloatingScore(`TE QUEDAN ${remaining} OPORTUNIDAD${remaining === 1 ? '' : 'ES'}`, Dog.x, GROUND_Y - 44, '#fde047');
        } else {
            addFloatingScore('¡SE ESCAPARON!', Dog.x, GROUND_Y - 60, '#ef4444');
            addFloatingScore(`TE QUEDAN ${remaining} OPORTUNIDAD${remaining === 1 ? '' : 'ES'}`, Dog.x, GROUND_Y - 44, '#fde047');
        }
    }
}

function renderGameOverPodium(ranked) {
    if (!mpPodium || !mpPodiumList) return;
    if (!ranked || ranked.length <= 1) {
        mpPodium.classList.add('hidden');
        return;
    }
    const medals = ['🥇 1°', '🥈 2°', '🥉 3°', '4°'];
    mpPodiumList.innerHTML = '';
    ranked.forEach((p, idx) => {
        const li = document.createElement('li');
        li.className = idx === 0 ? 'rank-1' : '';
        li.style.borderLeftColor = p.color;
        li.innerHTML = `<span>${medals[idx] || `${idx + 1}°`} <strong style="color:${p.color}">${p.label}</strong> ${p.nickname}</span><span style="color:#ffb703">${String(p.score).padStart(6, '0')}</span>`;
        mpPodiumList.appendChild(li);
    });
    mpPodium.classList.remove('hidden');
}

function finishMatchWithPodium(isVictory = false) {
    if (GameState.isDemo) {
        startAttractMode();
        return;
    }
    if (GameState.gameOver) return;
    GameState.gameOver = true;
    GameState.victory = !!isVictory;
    GameState.running = false;

    if (isVictory) {
        audio.playRoundPass();
        if (activePlayers.length > 0) {
            activePlayers.forEach(p => { p.score += 5000; });
            syncTopScoreToHUD();
        } else {
            GameState.score += 5000;
            setHudText(scoreElement, 'score', `SCORE: ${String(GameState.score).padStart(6, '0')}`);
        }
    } else {
        audio.playGameOver();
    }

    const ranked = activePlayers.length > 0
        ? [...activePlayers].sort((a, b) => (b.score - a.score) || (b.ducksHit - a.ducksHit) || (a.slot - b.slot))
        : [{ id: 'local', slot: 0, label: 'P1', nickname: GameState.currentNickname, color: PLAYER_COLORS[0], score: GameState.score }];

    const winner = ranked[0];
    GameState.score = winner.score;
    setHudText(scoreElement, 'score', `SCORE: ${String(GameState.score).padStart(6, '0')}`);

    if (winner.score > GameState.highScore) {
        GameState.highScore = winner.score;
        setHudText(highScoreElement, 'highScore', `HI: ${String(GameState.highScore).padStart(6, '0')}`);
        localStorage.setItem('duckhunt_highscore', GameState.highScore);
    }

    // Enviar resultado individual a cada celular con su puntaje, posición y ganador
    ranked.forEach((p, idx) => {
        const dc = dataChannels.get(p.id);
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'game_over',
                    score: p.score,
                    rank: idx + 1,
                    totalPlayers: ranked.length,
                    winnerName: winner.nickname,
                    victory: !!isVictory
                }));
            } catch (_) {}
        }
    });

    submitScore(winner.nickname, winner.score);
    renderGameOverPodium(ranked);

    if (isVictory) {
        gameOverTitle.innerHTML = ranked.length > 1 ? `🏆 ¡GANÓ ${winner.nickname}!` : '¡FELICITACIONES!<br>¡GANASTE!';
        gameOverTitle.style.color = '#3dff8a';
        gameOverSubtitle.textContent = `¡NIVEL 4 COMPLETADO! • TOP SCORE: ${winner.score}`;
        gameOverOverlay.classList.add('victory-mode');
    } else {
        gameOverTitle.textContent = ranked.length > 1 ? `🏆 GANADOR: ${winner.nickname}` : 'GAME OVER';
        gameOverTitle.style.color = ranked.length > 1 ? winner.color : '';
        gameOverSubtitle.textContent = ranked.length > 1
            ? `FIN DE LA CACERÍA (${ranked.length} CAZADORES) • ESCANEA EL QR`
            : `AGOTASTE TUS 3 OPORTUNIDADES • ESCANEA EL CÓDIGO QR`;
        gameOverOverlay.classList.remove('victory-mode');
    }
    gameOverOverlay.classList.remove('hidden');

    if (gameOverTimeout) clearTimeout(gameOverTimeout);
    gameOverTimeout = setTimeout(() => {
        GameState.victory = false;
        gameOverOverlay.classList.remove('victory-mode');
        resetSignalingAndRoom();
    }, ranked.length > 1 ? 6000 : 3000);
}

function triggerGameOver() {
    finishMatchWithPodium(false);
}

function triggerVictory() {
    finishMatchWithPodium(true);
}

// ==============================================================================
// MODO DEMOSTRACIÓN IA (ATTRACT MODE) Y BUCLE PRINCIPAL DE JUEGO
// ==============================================================================

let demoFireCooldown = 0.6;
let demoAimDriftPhase = 0;

function updateDemoAI(dt) {
    if (!GameState.isDemo || !GameState.running || GameState.paused || GameState.adPlaying) return;

    demoAimDriftPhase += dt * 2.2;
    if (demoFireCooldown > 0) demoFireCooldown -= dt;

    if (GameState.subRoundState === 'hunting') {
        // Buscar pato activo volando
        const flyingDucks = activeDucks.filter(d => d.launchDelay <= 0 && (d.state === 'flying' || d.state === 'fly_away'));
        if (flyingDucks.length > 0) {
            // Elegir el pato más cercano a la retícula actual
            let target = flyingDucks[0];
            let bestDist = Math.hypot(target.x - Reticle.x, target.y - Reticle.y);
            for (let i = 1; i < flyingDucks.length; i++) {
                const d = Math.hypot(flyingDucks[i].x - Reticle.x, flyingDucks[i].y - Reticle.y);
                if (d < bestDist) {
                    bestDist = d;
                    target = flyingDucks[i];
                }
            }

            // Predicción suave de trayectoria
            const leadX = target.x + target.vx * 0.10 + Math.sin(demoAimDriftPhase) * 4;
            const leadY = target.y + target.vy * 0.10 + Math.cos(demoAimDriftPhase * 1.3) * 4;

            const dx = leadX - Reticle.x;
            const dy = leadY - Reticle.y;
            const dist = Math.hypot(dx, dy);
            const maxStep = 230 * dt;
            if (dist > 1) {
                const step = Math.min(dist, maxStep);
                Reticle.x += (dx / dist) * step;
                Reticle.y += (dy / dist) * step;
            }

            const aimErr = Math.hypot(target.x - Reticle.x, target.y - Reticle.y);
            if (aimErr < 24 && demoFireCooldown <= 0 && GameState.ammo > 0) {
                fireShot(Reticle.x, Reticle.y);
                demoFireCooldown = 0.55 + Math.random() * 0.35;
            }
        }
    } else {
        // Retícula patrullando suavemente el cielo mientras el perro recoge los patos
        const idleX = CANVAS_WIDTH * 0.5 + Math.sin(demoAimDriftPhase * 0.7) * 75;
        const idleY = 115 + Math.cos(demoAimDriftPhase * 0.9) * 32;
        Reticle.x += (idleX - Reticle.x) * Math.min(1, dt * 3.5);
        Reticle.y += (idleY - Reticle.y) * Math.min(1, dt * 3.5);
    }

    Reticle.x = Math.max(16, Math.min(CANVAS_WIDTH - 16, Reticle.x));
    Reticle.y = Math.max(16, Math.min(CANVAS_HEIGHT - 32, Reticle.y));
}

function startAttractMode() {
    GameState.victory = false;
    if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
    stopAttractMode();
    if (gameOverTimeout) {
        clearTimeout(gameOverTimeout);
        gameOverTimeout = null;
    }

    GameState.isDemo = true;
    GameState.inLobby = false;
    GameState.adPlaying = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.paused = false;
    GameState.isMobileSession = false;
    activePlayers = [];
    playersById.clear();
    pendingMatchRoster = null;
    if (mpScoreBar) mpScoreBar.classList.add('hidden');
    if (mpPodium) mpPodium.classList.add('hidden');
    if (lobbyPanel) lobbyPanel.classList.add('hidden');
    if (attractBanner) attractBanner.classList.remove('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('lobby-active');
    GameState.score = 0;
    GameState.round = 1;
    GameState.lives = 3;
    GameState.ducksTotalInRound = 2;
    GameState.duckIndexInRound = 0;
    GameState.ducksHitInRound = 0;
    GameState.roundHitsArray = [null, null];
    GameState.currentNickname = 'DEMO';
    GameState.skyColor = '#63b8ff';
    GameState.targetSkyColor = '#63b8ff';
    GameState.whiteFlashTimer = 0;

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_END' }, '*'); } catch (_) {}
    }

    activeDucks = [];
    feathers = [];
    floatingScores = [];
    gunSmokes = [];
    fallingLeaves = [];
    screenShakeTimer = 0;
    Dog.state = 'hidden';
    Dog.pointsAwarded = false;
    Dog.pendingPoints = 0;

    Reticle.x = CANVAS_WIDTH / 2;
    Reticle.y = 120;
    Reticle.vx = 0;
    Reticle.vy = 0;
    Reticle.flashTimer = 0;
    demoFireCooldown = 0.65;

    initAmbientParticles();
    spawnDuckWave();

    // Ubicar los primeros patos ya en pleno vuelo para un modo demostración vibrante desde el primer frame
    activeDucks.forEach((duck, idx) => {
        duck.launchDelay = 0;
        duck.x = idx === 0 ? 115 : 285;
        duck.y = idx === 0 ? 145 : 108;
        duck.vx = (idx === 0 ? 1 : -1) * Math.abs(duck.vx || duck.speed * 0.75);
        duck.vy = (idx === 0 ? -0.45 : 0.4) * duck.speed;
    });

    setPlayerNickHUD('PLAYER: DEMO', 'var(--amber)');
    setHudText(scoreElement, 'score', 'SCORE: 000000');
    setHudText(roundCountElement, 'round', '01');
    setHudText(ammoCountElement, 'ammo', '● '.repeat(GameState.ammo).trim());
    updateLivesHUD();

    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('hidden');
    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel) qrPanel.classList.remove('hidden');
}

function stopAttractMode() {
    GameState.isDemo = false;
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
}

function update(dt) {
    if (!GameState.running || GameState.gameOver || GameState.paused || GameState.adPlaying) return;

    // Destello de Zapper
    if (GameState.whiteFlashTimer > 0) {
        GameState.whiteFlashTimer -= dt;
    }
    if (Reticle.flashTimer > 0) {
        Reticle.flashTimer -= dt;
    }
    for (let i = 0; i < activePlayers.length; i++) {
        if (activePlayers[i].muzzleFlash > 0) {
            activePlayers[i].muzzleFlash = Math.max(0, activePlayers[i].muzzleFlash - dt);
        }
    }

    // Suavizado de transición de color de cielo
    GameState.skyColor = GameState.targetSkyColor;

    if (GameState.isDemo) {
        updateDemoAI(dt);
    } else {
        // Actualizar movimiento de la retícula por teclado (P1 / local)
        const p0 = activePlayers[0];
        if (p0) {
            p0.x += Reticle.vx * 260 * dt;
            p0.y += Reticle.vy * 260 * dt;
            p0.x = Math.max(16, Math.min(CANVAS_WIDTH - 16, p0.x));
            p0.y = Math.max(16, Math.min(CANVAS_HEIGHT - 32, p0.y));
            Reticle.x = p0.x;
            Reticle.y = p0.y;
        } else {
            Reticle.x += Reticle.vx * 260 * dt;
            Reticle.y += Reticle.vy * 260 * dt;
            Reticle.x = Math.max(16, Math.min(CANVAS_WIDTH - 16, Reticle.x));
            Reticle.y = Math.max(16, Math.min(CANVAS_HEIGHT - 32, Reticle.y));
        }
    }

    updateDog(dt);
    updateFeathers(dt);
    updateAmbient(dt);

    // Actualizar patos en vuelo
    if (GameState.subRoundState === 'hunting') {
        let allFinished = true;
        activeDucks.forEach(duck => {
            duck.update(dt);
            if ((duck.state !== 'dead' && duck.state !== 'escaped') || duck.launchDelay > 0) {
                allFinished = false;
            }
        });

        if (allFinished && activeDucks.length > 0) {
            handleDucksFinished();
        }
    }
}

function draw(dt = 0) {
    // Fondo opaco garantizado en todo el canvas (compatible con alpha: false incluso con screenShake)
    ctx.fillStyle = '#0d0e15';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Guardar contexto para Screen Shake / Retroceso de la Zapper
    ctx.save();
    if (screenShakeTimer > 0) {
        const shakeMag = (screenShakeTimer / 0.08) * 3.5;
        const shakeX = (Math.random() - 0.5) * shakeMag;
        const shakeY = (Math.random() - 0.5) * shakeMag;
        ctx.translate(shakeX, shakeY);
    }

    // 1. Cielo, cordillera, colinas, humedal/lago, nubes y roble centenario
    drawBackgroundEnvironment();

    // 2. Hojas cayendo del roble
    drawFallingLeaves();

    // 3. Patos en vuelo
    activeDucks.forEach(d => d.draw());

    // 4. Perro cazador (dibujado detrás de la hierba para que se oculte naturalmente)
    drawDog();

    // 5. Hierba oscilante de primer plano, espadañas y flores (cubre patas del perro y patos en el suelo)
    drawForegroundGrass();

    // 6. Plumas cayendo
    drawFeathers();

    // 7. Humo de disparos
    drawGunSmokes();

    // 8. Partículas y polen ambiental flotante
    drawAmbientParticles();

    // 9. Rayos de sol volumétricos / God rays
    drawSunbeams();

    // 10. Textos flotantes
    updateAndDrawFloatingScores(dt);

    // 11. Barra NES inferior de los 10 patos y balas
    drawNESBottomHUD();

    // 12. Retícula de puntería Zapper
    if (GameState.running && !GameState.gameOver) {
        drawReticle();
    }

    ctx.restore();

    // Destello incandescente Zapper (luz translúcida elegante para no cegar la escena)
    if (GameState.whiteFlashTimer > 0) {
        const flashAlpha = Math.min(0.40, GameState.whiteFlashTimer / 0.06);
        ctx.fillStyle = `rgba(255, 255, 240, ${flashAlpha})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
}

function gameLoop(time) {
    requestAnimationFrame(gameLoop);

    // No gastar CPU/GPU dibujando canvas mientras se reproduce la publicidad pre-juego
    if (GameState.adPlaying) {
        GameState.lastTime = time;
        return;
    }

    if (!GameState.lastTime) GameState.lastTime = time;
    const elapsedMs = time - GameState.lastTime;

    // En modo demostración (junto al video publicitario en RPi 5 1GB), limitar a ~24 FPS para fluidez del video
    if (GameState.isDemo && elapsedMs < 41) return;

    const dt = Math.min(elapsedMs / 1000, 0.05);
    GameState.lastTime = time;

    try {
        update(dt);
    } catch (err) {
        console.error('[DuckHunt] update error:', err);
    }

    try {
        draw(dt);
    } catch (err) {
        console.error('[DuckHunt] draw error:', err);
    }
}

// ==============================================================================
// INICIO Y REINICIO DE PARTIDA
// ==============================================================================

function startNewGame(fromController = false, roster = null) {
    if (gameOverTimeout) {
        clearTimeout(gameOverTimeout);
        gameOverTimeout = null;
    }
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    stopAttractMode();
    GameState.isDemo = false;
    GameState.inLobby = false;
    GameState.adPlaying = false;
    GameState.paused = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.isMobileSession = !!fromController;
    GameState.score = 0;
    GameState.round = 1;
    GameState.lives = 3;
    GameState.waveInRound = 0;
    GameState.ammo = 4;
    GameState.maxAmmo = 4;

    // Construir lista de jugadores activos (1P local o 1-4P desde el lobby)
    activePlayers = [];
    playersById.clear();
    const effectiveRoster = Array.isArray(roster) && roster.length > 0
        ? roster
        : (pendingMatchRoster && pendingMatchRoster.length > 0 ? pendingMatchRoster : null);

    if (fromController && effectiveRoster && effectiveRoster.length > 0) {
        effectiveRoster.forEach((entry) => {
            const p = createPlayerObj(entry.playerId, entry.slot, entry.nickname, effectiveRoster.length);
            activePlayers.push(p);
            playersById.set(entry.playerId, p);
        });
        GameState.currentNickname = activePlayers.length === 1
            ? activePlayers[0].nickname
            : `${activePlayers.length} CAZADORES`;
    } else {
        if (!GameState.currentNickname || GameState.currentNickname === 'DEMO') {
            GameState.currentNickname = 'HUNTER';
        }
        const localP = createPlayerObj('local', 0, GameState.currentNickname, 1);
        activePlayers.push(localP);
        playersById.set('local', localP);
        Reticle.x = localP.x;
        Reticle.y = localP.y;
    }
    pendingMatchRoster = null;
    lobbyPlayers.clear();

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_START' }, '*'); } catch (_) {}
    }

    activeDucks = [];
    feathers = [];
    floatingScores = [];
    gunSmokes = [];
    fallingLeaves = [];
    screenShakeTimer = 0;
    Dog.pointsAwarded = false;
    Dog.pendingPoints = 0;
    initAmbientParticles();

    setHudText(scoreElement, 'score', 'SCORE: 000000');
    setHudText(roundCountElement, 'round', '01');
    setHudText(ammoCountElement, 'ammo', activePlayers.length > 1 ? `${activePlayers.length * 3} TOTAL` : '● ● ● ●');
    setPlayerNickHUD(
        activePlayers.length > 1 ? `MULTI: ${activePlayers.length}P` : `HUNTER: ${GameState.currentNickname}`,
        activePlayers.length === 1 ? activePlayers[0].color : 'var(--phosphor)'
    );
    updateLivesHUD();
    updateMultiScoreBar();
    broadcastState();
    broadcastAmmo();

    if (waitingOverlay) {
        waitingOverlay.classList.add('hidden');
        waitingOverlay.classList.remove('lobby-active');
    }
    if (lobbyPanel) lobbyPanel.classList.add('hidden');
    if (mpPodium) mpPodium.classList.add('hidden');
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

    audio.setMutedForAd(false);
    audio.init();
    startRoundIntro();
}

// ==============================================================================
// CONTROLES DE TECLADO Y RATÓN (PRE-PUSH OBLIGATORIO)
// ==============================================================================

// Puntería y disparo directo con el ratón en la pantalla
canvas.addEventListener('mousemove', (e) => {
    if (GameState.adPlaying || GameState.isDemo || GameState.inLobby) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const nx = (e.clientX - rect.left) * scaleX;
    const ny = (e.clientY - rect.top) * scaleY;
    Reticle.x = nx;
    Reticle.y = ny;
    if (activePlayers[0] && activePlayers[0].id === 'local') {
        activePlayers[0].x = nx;
        activePlayers[0].y = ny;
    }
});

canvas.addEventListener('mousedown', (e) => {
    if (GameState.adPlaying) return;
    if (audio.init) audio.init();
    if (GameState.inLobby) {
        e.stopPropagation();
        launchMatchFromLobby();
        return;
    }
    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        e.stopPropagation();
        playPreGameAdThenStart('HUNTER', () => startNewGame(false));
    } else {
        const p0 = activePlayers[0];
        fireShot(p0 ? p0.x : Reticle.x, p0 ? p0.y : Reticle.y, p0);
    }
});

// Controles de teclado
window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 's', 'a', 'd', ' ', 'enter'].includes(key) || e.code === 'Space') {
        e.preventDefault();
    }

    // Saltar publicidad durante pruebas de teclado si está activa y bloquear cualquier otra tecla
    if (GameState.adPlaying) {
        if ([' ', 'enter', 'escape'].includes(key) || e.code === 'Space') {
            if (typeof window._finishCurrentAd === 'function') {
                window._finishCurrentAd();
            }
        }
        return;
    }

    if (audio.init) audio.init();

    if (!GameState.isDemo && !GameState.inLobby) {
        if (key === 'arrowleft' || key === 'a') Reticle.vx = -1;
        if (key === 'arrowright' || key === 'd') Reticle.vx = 1;
        if (key === 'arrowup' || key === 'w') Reticle.vy = -1;
        if (key === 'arrowdown' || key === 's') Reticle.vy = 1;
    }

    if (e.code === 'Space' || key === 'enter') {
        if (GameState.inLobby) {
            launchMatchFromLobby();
        } else if (GameState.isDemo || !GameState.running || GameState.gameOver) {
            playPreGameAdThenStart('HUNTER', () => startNewGame(false));
        } else {
            const p0 = activePlayers[0];
            fireShot(p0 ? p0.x : Reticle.x, p0 ? p0.y : Reticle.y, p0);
        }
    }
});

window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if ((key === 'arrowleft' || key === 'a') && Reticle.vx < 0) Reticle.vx = 0;
    if ((key === 'arrowright' || key === 'd') && Reticle.vx > 0) Reticle.vx = 0;
    if ((key === 'arrowup' || key === 'w') && Reticle.vy < 0) Reticle.vy = 0;
    if ((key === 'arrowdown' || key === 's') && Reticle.vy > 0) Reticle.vy = 0;
});

if (mainScreen) {
    mainScreen.addEventListener('click', (e) => {
        if (GameState.adPlaying) return;
        if (e.target.closest('#game-over-overlay')) {
            resetSignalingAndRoom();
            return;
        }
        if (GameState.inLobby) return;
        if (!audio.ctx) audio.init();
        else audio.resume();
        if (GameState.isDemo || !GameState.running || GameState.gameOver) {
            playPreGameAdThenStart('HUNTER', () => startNewGame(false));
        }
    });
}

if (gameOverOverlay) {
    gameOverOverlay.addEventListener('click', (e) => {
        e.stopPropagation();
        resetSignalingAndRoom();
    });
}

// ==============================================================================
// WEBRTC Y SEÑALIZACIÓN (HOST SCREEN)
// ==============================================================================

let socket = null;

let _lastQrUrl = null;
function updateQrCode() {
    setHudText(roomIdElement, 'roomId', `ID: ${GameState.roomId}`);
    if (!qrContainer) return;
    const sId = new URLSearchParams(window.location.search).get('screenId');
    const screenParam = sId ? `&screenId=${encodeURIComponent(sId)}` : '';
    const baseUrl = (typeof CONFIG !== 'undefined' && CONFIG.CONTROL_URL) ? CONFIG.CONTROL_URL : 'https://controllers.myplayad.com/duckhunt';
    const controlUrl = `${baseUrl}/?room=${GameState.roomId}${screenParam}`;
    if (controlUrl === _lastQrUrl && qrContainer.childNodes.length > 0) return;
    _lastQrUrl = controlUrl;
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
}

function initSignaling() {
    const serverUrl = (typeof CONFIG !== 'undefined' && CONFIG.SIGNALING_SERVER_URL) ? CONFIG.SIGNALING_SERVER_URL : 'signaling.myplayad.com';
    const wsUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            socket.send(JSON.stringify({
                type: 'register',
                role: 'host',
                roomId: GameState.roomId,
                maxPlayers: MAX_PLAYERS
            }));
        };

        socket.onmessage = async (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'controller_connected') {
                    // Mantener QR visible en modo Lobby para permitir que se unan P2..P4
                } else if (data.type === 'offer') {
                    await handleOffer(data);
                } else if (data.type === 'candidate') {
                    const pid = data.playerId || 'controller';
                    const pc = peerConnections.get(pid);
                    if (pc && data.candidate) {
                        if (pc.remoteDescription) {
                            try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (_) {}
                        } else {
                            if (!pendingCandidates.has(pid)) pendingCandidates.set(pid, []);
                            pendingCandidates.get(pid).push(data.candidate);
                        }
                    } else if (data.candidate) {
                        if (!pendingCandidates.has(pid)) pendingCandidates.set(pid, []);
                        pendingCandidates.get(pid).push(data.candidate);
                    }
                } else if (data.type === 'controller_disconnected') {
                    const targetId = data.playerId || 'controller';
                    if (data.reason === 'leave') {
                        handleControllerDisconnect(targetId, true);
                        return;
                    }
                    const dc = dataChannels.get(targetId);
                    const recentlyActive = dc && dc.readyState === 'open' && dc._lastSeen && (Date.now() - dc._lastSeen < 5000);
                    if (recentlyActive && !GameState.adPlaying) {
                        console.log(`[signaling] Ignorando controller_disconnected transitorio para player ${targetId}: DataChannel activo`);
                        return;
                    }
                    handleControllerDisconnect(targetId, true);
                }
            } catch (err) {
                console.error('Error en socket Host:', err);
            }
        };

        socket.onclose = () => {
            setTimeout(initSignaling, 3000);
        };
    } catch (e) {
        console.warn('Fallo WebSocket signaling:', e);
    }
}

async function handleOffer(data) {
    const { playerId, type, sdp } = data;
    const targetPlayerId = playerId || 'controller';

    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) 
        ? window.GAME_CONFIG.getIceConfig() 
        : { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

    const pc = new RTCPeerConnection(rtcConfig);
    if (!pendingCandidates.has(targetPlayerId)) {
        pendingCandidates.set(targetPlayerId, []);
    }
    peerConnections.set(targetPlayerId, pc);

    pc.onicecandidate = (e) => {
        if (e.candidate && socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'candidate',
                candidate: e.candidate,
                roomId: GameState.roomId,
                playerId: targetPlayerId // OBLIGATORIO
            }));
        }
    };

    pc.ondatachannel = (e) => {
        const dc = e.channel;
        dataChannels.set(targetPlayerId, dc);
        setupDataChannel(dc, targetPlayerId);
    };

    pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'disconnected' || state === 'failed' || state === 'closed') {
            handleControllerDisconnect(targetPlayerId, true);
        }
    };

    pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'disconnected' || state === 'failed' || state === 'closed') {
            handleControllerDisconnect(targetPlayerId, true);
        }
    };

    const sdpStr = typeof sdp === 'string' ? sdp : (sdp?.sdp || '');
    await pc.setRemoteDescription(new RTCSessionDescription({ type: type || 'offer', sdp: sdpStr }));

    const queued = pendingCandidates.get(targetPlayerId) || [];
    while (queued.length > 0) {
        try { await pc.addIceCandidate(new RTCIceCandidate(queued.shift())); } catch (_) {}
    }

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    socket.send(JSON.stringify({
        type: 'answer',
        sdp: answer.sdp, // OBLIGATORIO: answer.sdp (string), NUNCA objeto completo
        roomId: GameState.roomId,
        playerId: targetPlayerId // OBLIGATORIO
    }));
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

    // Congelar inmediatamente el juego y silenciar todo audio del juego para no mezclarse con la publicidad
    GameState.adPlaying = true;
    GameState.isDemo = false;
    GameState.running = false;
    GameState.paused = true;
    audio.setMutedForAd(true);

    if (waitingOverlay) waitingOverlay.classList.add('hidden');
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

    const sendGameStartToRoster = () => {
        if (pendingMatchRoster && pendingMatchRoster.length > 0) {
            pendingMatchRoster.forEach((p) => {
                const dc = dataChannels.get(p.playerId);
                if (dc && dc.readyState === 'open') {
                    try {
                        dc.send(JSON.stringify({
                            type: 'game_start',
                            slot: p.slot,
                            color: p.color,
                            totalPlayers: pendingMatchRoster.length
                        }));
                    } catch (_) {}
                }
            });
        } else {
            broadcastToControllers({ type: 'game_start', slot: 0, color: PLAYER_COLORS[0], totalPlayers: 1 });
        }
    };

    const startDirectlyWithoutAd = () => {
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        sendGameStartToRoster();
        startGameCallback();
    };

    if (!adVideoOverlay || !adVideoPlayer) {
        startDirectlyWithoutAd();
        return;
    }

    let abortedBeforeStart = false;
    window._abortCurrentAd = () => {
        abortedBeforeStart = true;
        adVideoOverlay.classList.add('hidden');
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        if (window.parent && window.parent !== window) {
            try { window.parent.postMessage({ type: 'GAME_AD_END' }, '*'); } catch (_) {}
        }
    };

    const startAdPlayback = (videoUrl) => {
        if (abortedBeforeStart) return;
        if (!videoUrl) {
            console.log('[ad] No hay video publicitario configurado. Arrancando partida de una.');
            startDirectlyWithoutAd();
            return;
        }

        // SOLO avisar al celular si REALMENTE hay un video publicitario válido para reproducir
        broadcastToControllers({ type: 'ad_playing', nickname: nickname });

        GameState.adPlaying = true;
        if (adPilotName) adPilotName.textContent = `CAZADOR: ${(nickname || 'HUNTER').toUpperCase()}`;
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

            sendGameStartToRoster();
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

        safetyTimer = setTimeout(finishAd, 35000);
    };

    requestAdVideo().then((videoUrl) => {
        startAdPlayback(videoUrl);
    });
}

// ==============================================================================
// 🦆 LOBBY MULTIJUGADOR (1-4 JUGADORES, CUENTA REGRESIVA 15s)
// ==============================================================================

function getAvailableLobbySlot() {
    const used = new Set();
    lobbyPlayers.forEach(p => used.add(p.slot));
    for (let s = 0; s < MAX_PLAYERS; s++) {
        if (!used.has(s)) return s;
    }
    return -1;
}

function getLobbyHostId() {
    let bestId = null;
    let bestSlot = 999;
    lobbyPlayers.forEach((p, pid) => {
        if (p.slot < bestSlot) {
            bestSlot = p.slot;
            bestId = pid;
        }
    });
    return bestId;
}

function renderLobbyUI() {
    if (!lobbyPanel || !lobbySlotsEl) return;
    const hostId = getLobbyHostId();
    const bySlot = new Map();
    lobbyPlayers.forEach((p, pid) => bySlot.set(p.slot, { ...p, isHost: pid === hostId }));

    if (lobbyCountdownEl) {
        lobbyCountdownEl.textContent = `INICIO: ${Math.max(0, lobbyCountdown)}s`;
    }

    const slotEls = lobbySlotsEl.querySelectorAll('.lobby-slot');
    slotEls.forEach((el) => {
        const slotIdx = parseInt(el.getAttribute('data-slot'), 10);
        const p = bySlot.get(slotIdx);
        const color = PLAYER_COLORS[slotIdx];
        if (p) {
            el.classList.remove('empty');
            el.style.borderColor = color;
            el.innerHTML = `<span class="slot-tag" style="color:${color};border-color:${color};">${PLAYER_LABELS[slotIdx]}</span><span class="slot-name">${p.nickname}</span>${p.isHost ? '<span class="slot-host-badge">HOST</span>' : ''}`;
        } else {
            el.classList.add('empty');
            el.style.borderColor = 'rgba(255,255,255,0.14)';
            el.innerHTML = `<span class="slot-tag" style="color:${color};border-color:${color};">${PLAYER_LABELS[slotIdx]}</span><span class="slot-name">ESCANEA QR...</span>`;
        }
    });
}

function broadcastLobbyUpdate() {
    const hostId = getLobbyHostId();
    const playersSummary = Array.from(lobbyPlayers.values())
        .sort((a, b) => a.slot - b.slot)
        .map(p => ({
            slot: p.slot,
            label: PLAYER_LABELS[p.slot],
            nickname: p.nickname,
            color: p.color,
            isHost: p.playerId === hostId
        }));

    lobbyPlayers.forEach((p, pid) => {
        const dc = dataChannels.get(pid);
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'lobby_update',
                    slot: p.slot,
                    color: p.color,
                    isHost: pid === hostId,
                    players: playersSummary,
                    countdown: lobbyCountdown
                }));
            } catch (_) {}
        }
    });
}

function enterLobby() {
    if (!GameState.inLobby) {
        GameState.inLobby = true;
        lobbyCountdown = 15;
        if (lobbyTimerInterval) clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = setInterval(() => {
            if (!GameState.inLobby) {
                clearInterval(lobbyTimerInterval);
                lobbyTimerInterval = null;
                return;
            }
            lobbyCountdown--;
            renderLobbyUI();
            broadcastLobbyUpdate();
            if (lobbyCountdown <= 0) {
                launchMatchFromLobby();
            }
        }, 1000);
    }

    if (waitingOverlay) {
        waitingOverlay.classList.remove('hidden');
        waitingOverlay.classList.add('lobby-active');
    }
    if (attractBanner) attractBanner.classList.add('hidden');
    if (lobbyPanel) lobbyPanel.classList.remove('hidden');
    renderLobbyUI();
    broadcastLobbyUpdate();
}

function exitLobby() {
    GameState.inLobby = false;
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    lobbyPlayers.clear();
    if (lobbyPanel) lobbyPanel.classList.add('hidden');
    if (attractBanner) attractBanner.classList.remove('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('lobby-active');
}

function launchMatchFromLobby() {
    if (!GameState.inLobby) return;
    GameState.inLobby = false;
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    if (lobbyPanel) lobbyPanel.classList.add('hidden');
    if (attractBanner) attractBanner.classList.remove('hidden');
    if (waitingOverlay) {
        waitingOverlay.classList.remove('lobby-active');
        waitingOverlay.classList.add('hidden');
    }

    const roster = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
    if (roster.length === 0) {
        startAttractMode();
        return;
    }

    pendingMatchRoster = roster;
    const adLabel = roster.length === 1 ? roster[0].nickname : `${roster.length} CAZADORES`;
    GameState.currentNickname = adLabel;
    setPlayerNickHUD(roster.length === 1 ? `HUNTER: ${roster[0].nickname}` : `MULTI: ${roster.length}P`, roster[0].color);

    playPreGameAdThenStart(adLabel, () => {
        startNewGame(true, roster);
    });
}

function setupDataChannel(channel, playerId) {
    channel.onopen = () => {
        channel._lastSeen = Date.now();
        GameState.isMobileSession = true;
    };

    channel.onmessage = (e) => {
        channel._lastSeen = Date.now();
        try {
            const msg = JSON.parse(e.data);
            if (msg.type === 'ping' || msg.type === 'ad_heartbeat_ack') return;
            if (msg.type === 'leave') {
                handleControllerDisconnect(playerId, true);
                return;
            }
            if (msg.type === 'join' || msg.type === 'nickname') {
                const nick = (msg.nickname || msg.value || 'HUNTER').toUpperCase().substring(0, 10);
                // Solo aceptar nuevos jugadores si estamos en modo espera/demo o en lobby
                if (!GameState.isDemo && !GameState.inLobby && (GameState.running || GameState.adPlaying)) {
                    try { channel.send(JSON.stringify({ type: 'error', message: 'PARTIDA_EN_CURSO' })); } catch (_) {}
                    return;
                }
                if (!lobbyPlayers.has(playerId)) {
                    const slot = getAvailableLobbySlot();
                    if (slot < 0) {
                        try { channel.send(JSON.stringify({ type: 'error', message: 'SALA_LLENA' })); } catch (_) {}
                        return;
                    }
                    lobbyPlayers.set(playerId, {
                        playerId,
                        slot,
                        nickname: nick,
                        color: PLAYER_COLORS[slot]
                    });
                } else {
                    lobbyPlayers.get(playerId).nickname = nick;
                }

                enterLobby();

                // Si se llenaron los 4 cupos, arrancar automáticamente
                if (lobbyPlayers.size >= MAX_PLAYERS) {
                    launchMatchFromLobby();
                }
            } else if (msg.type === 'start_game') {
                if (GameState.inLobby && playerId === getLobbyHostId()) {
                    launchMatchFromLobby();
                }
            } else if (msg.type === 'aim' || msg.type === 'move' || msg.type === 'joystick') {
                if (GameState.adPlaying || GameState.isDemo || GameState.inLobby) return;
                const p = playersById.get(playerId);
                if (!p) return;
                if (msg.x !== undefined && msg.y !== undefined) {
                    p.x = Math.max(16, Math.min(CANVAS_WIDTH - 16, msg.x * CANVAS_WIDTH));
                    p.y = Math.max(16, Math.min(CANVAS_HEIGHT - 32, msg.y * CANVAS_HEIGHT));
                } else if (msg.dx !== undefined || msg.dy !== undefined) {
                    p.x = Math.max(16, Math.min(CANVAS_WIDTH - 16, p.x + (msg.dx || 0) * 14));
                    p.y = Math.max(16, Math.min(CANVAS_HEIGHT - 32, p.y + (msg.dy || 0) * 14));
                }
                if (p.slot === 0) {
                    Reticle.x = p.x;
                    Reticle.y = p.y;
                }
            } else if (msg.type === 'fire' || msg.type === 'shoot' || msg.type === 'action') {
                if (GameState.adPlaying || GameState.isDemo || GameState.inLobby) return;
                const p = playersById.get(playerId);
                if (!p) return;
                if (msg.x !== undefined && msg.y !== undefined) {
                    p.x = Math.max(16, Math.min(CANVAS_WIDTH - 16, msg.x * CANVAS_WIDTH));
                    p.y = Math.max(16, Math.min(CANVAS_HEIGHT - 32, msg.y * CANVAS_HEIGHT));
                }
                fireShot(p.x, p.y, p);
            }
        } catch (_) {}
    };

    channel.onclose = () => handleControllerDisconnect(playerId, true);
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

    // Si estamos en Lobby, solo actualizar la lista o salir del lobby si queda vacío
    if (GameState.inLobby) {
        lobbyPlayers.delete(playerId);
        if (lobbyPlayers.size === 0) {
            exitLobby();
        } else {
            renderLobbyUI();
            broadcastLobbyUpdate();
        }
        return;
    }

    // Si estamos en partida activa, marcar jugador como desconectado
    const activeP = playersById.get(playerId);
    if (activeP) {
        activeP.connected = false;
        updateMultiScoreBar();
    }

    // Preservar la transición de GAME OVER / Victoria hasta que termine su temporizador
    if (GameState.gameOver || GameState.victory) {
        return;
    }

    const connectedRemaining = activePlayers.filter(p => p.connected !== false).length;
    if (peerConnections.size === 0 && connectedRemaining === 0 && !GameState.isDemo) {
        // Si ya había partida activa con jugadores, mostrar podio/game over si hubo puntaje
        if (GameState.running && activePlayers.length > 0 && activePlayers.some(p => p.score > 0)) {
            triggerGameOver();
            return;
        }
        // Cancelar cualquier publicidad pre-juego en curso y restaurar estado inicial con nuevo QR
        if (typeof window._abortCurrentAd === 'function') {
            window._abortCurrentAd();
        } else if (GameState.adPlaying) {
            if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);
        }
        if (gameOverTimeout) {
            clearTimeout(gameOverTimeout);
            gameOverTimeout = null;
        }
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

        // Generar nueva sala y código QR listo para los siguientes jugadores
        GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
        setHudText(roomIdElement, 'roomId', `ID: ${GameState.roomId}`);
        updateQrCode();
        if (socket && socket.readyState === WebSocket.OPEN) {
            try {
                socket.send(JSON.stringify({
                    type: 'register',
                    role: 'host',
                    roomId: GameState.roomId,
                    maxPlayers: MAX_PLAYERS
                }));
            } catch (_) {}
        }
        startAttractMode();
    } else if (peerConnections.size === 0 && waitingOverlay) {
        waitingOverlay.classList.remove('hidden');
    }
}

// Watchdog de desconexión silenciosa (si el celular cierra/pierde señal sin avisar)
setInterval(() => {
    if (peerConnections.size === 0 || (GameState.isDemo && !GameState.inLobby) || GameState.gameOver || GameState.victory) return;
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

function resetSignalingAndRoom() {
    if (gameOverTimeout) {
        clearTimeout(gameOverTimeout);
        gameOverTimeout = null;
    }
    exitLobby();

    // Cerrar conexiones P2P anteriores para forzar que el móvil escanee el nuevo código QR
    peerConnections.forEach((pc) => {
        try { pc.close(); } catch (_) {}
    });
    peerConnections.clear();
    dataChannels.clear();
    pendingCandidates.clear();
    activePlayers = [];
    playersById.clear();
    pendingMatchRoster = null;

    GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
    setHudText(roomIdElement, 'roomId', `ID: ${GameState.roomId}`);

    updateQrCode();
    startAttractMode();

    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'register',
            role: 'host',
            roomId: GameState.roomId,
            maxPlayers: MAX_PLAYERS
        }));
    } else {
        initSignaling();
    }
}

function submitScore(nickname, score) {
    let scores = JSON.parse(localStorage.getItem('duckhunt_scores') || '[]');
    scores.push({ name: nickname, score: score, date: new Date().toLocaleDateString() });
    scores.sort((a, b) => b.score - a.score);
    scores = scores.slice(0, 5);
    localStorage.setItem('duckhunt_scores', JSON.stringify(scores));
    renderRanking(scores);
}

function renderRanking(scores) {
    const top5 = (scores || []).slice(0, 5);
    if (rankingList) {
        rankingList.innerHTML = '';
        top5.forEach((s, idx) => {
            const li = document.createElement('li');
            li.textContent = `${idx + 1}. ${s.name.padEnd(8, ' ')} - ${String(s.score).padStart(6, '0')}`;
            rankingList.appendChild(li);
        });
    }

    if (window.parent && window.parent !== window) {
        try {
            window.parent.postMessage({
                type: 'RANKING_UPDATE',
                slug: 'duckhunt',
                ranking: top5
            }, '*');
        } catch (_) {}
    }
}

// Dimensiones de referencia de la consola arcade (fallback si aún no hay layout)
const ARCADE_NATURAL_W = 534;
const ARCADE_NATURAL_H = 488;

// Motor reactivo autoScale multi-etapa (sin resetear transform para evitar flicker)
let _lastScaleKey = '';
function autoScale() {
    const container = document.querySelector('.container');
    if (!container) return;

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

function initDomAndAttract() {
    updateQrCode();
    autoScale();
    if (!GameState.isDemo && !GameState.running) {
        startAttractMode();
    }

    const audioBtn = document.getElementById('audio-toggle-btn');
    if (audioBtn && !audioBtn._bound) {
        audioBtn._bound = true;
        audioBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            if (!audio.ctx) audio.init();
            else audio.resume();
            audio.updateUI();
        });
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel && !qrPanel._bound) {
        qrPanel._bound = true;
        qrPanel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            audio.init();
            if (GameState.inLobby) {
                launchMatchFromLobby();
            } else {
                playPreGameAdThenStart('HUNTER', () => startNewGame(false));
            }
        });
    }
}

// Arranque inmediato y modo demostración activo desde el primer frame
const savedHi = localStorage.getItem('duckhunt_highscore');
if (savedHi) {
    GameState.highScore = parseInt(savedHi, 10) || 0;
    setHudText(highScoreElement, 'highScore', `HI: ${String(GameState.highScore).padStart(6, '0')}`);
}
renderRanking(JSON.parse(localStorage.getItem('duckhunt_scores') || '[]'));
startAttractMode();
updateQrCode();
autoScale();
draw(0);
requestAnimationFrame(gameLoop);
initSignaling();
requestAdVideo();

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
    document.fonts.ready.then(() => autoScale());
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
    if (e.data.type === 'GET_RANKING') {
        const scores = JSON.parse(localStorage.getItem('duckhunt_scores') || '[]');
        renderRanking(scores);
    }
});

[0, 50, 150, 300, 600, 1200].forEach(d => setTimeout(autoScale, d));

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
