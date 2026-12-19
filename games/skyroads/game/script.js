// Skyroads Retro Arcade - MyPlayAd
// Pseudo-3D Space Runway & Jump Engine (Canvas 200x160)
// High-Contrast Road Palettes, 11-Lane Architecture with 2-Block Separation & 2-Block Jump Chasms
// Single-Click Jump (No Auto-Jump/Bunnyhopping), Jump Strictly on Solid Track (No Jumping in Holes), Progressive Difficulty Curve

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const playerNickElement = document.getElementById('player-nick');
const livesCountElement = document.getElementById('lives-count');
const levelCountElement = document.getElementById('level-count');
const speedMeterElement = document.getElementById('speed-meter');
const gameOverOverlay = document.getElementById('game-over-overlay');
const waitingOverlay = document.getElementById('waiting-overlay');
const mainScreen = document.getElementById('main-screen');
const rankingList = document.getElementById('ranking-list');
const videoRankingList = document.getElementById('video-ranking-list');
const qrContainer = document.getElementById('qrcode');
const adVideoOverlay = document.getElementById('ad-video-overlay');
const adVideoPlayer = document.getElementById('ad-video-player');
const adCountdown = document.getElementById('ad-countdown');
const adPilotName = document.getElementById('ad-pilot-name');
let cachedAdVideoUrl = null;

const CANVAS_WIDTH = 200;
const CANVAS_HEIGHT = 160;
const HORIZON_Y = 68;
const FOV = 110;

// ==========================================
// 🌌 High-Contrast Level Environments Configuration
// ==========================================
const ENVIRONMENTS = {
    1: {
        name: "ÓRBITA LUNAR",
        skyTop: "#02050f",
        skyMid: "#061329",
        skyBottom: "#0c2445",
        horizonGlow: "rgba(0, 210, 255, 0.4)",
        horizonLine: "#00d2ff",
        starsColor: ['#00d2ff', '#ffffff', '#ffb703'],
        trackTile1: '#5a6e82',
        trackTile2: '#415467',
        trackBorder: '#00ffff',
        flankBorder: '#ffe600',       // Solar hazard gold on side flank platforms
        slabColor: '#1d2a36',         // 3D vertical drop-off cliff wall
        abyssEdge: 'rgba(0, 255, 255, 0.45)',
        theme: 'lunar'
    },
    2: {
        name: "VALLE DE MARTE",
        skyTop: "#150207",
        skyMid: "#330713",
        skyBottom: "#560e1c",
        horizonGlow: "rgba(255, 60, 0, 0.5)",
        horizonLine: "#ff3700",
        starsColor: ['#ff8500', '#ff3700', '#ffd6a5'],
        trackTile1: '#6e7a82',
        trackTile2: '#535e66',
        trackBorder: '#00f5d4',       // Vibrant mint-cyan (complementary pop against red)
        flankBorder: '#ffea00',       // Hazard amber on side flank platforms
        slabColor: '#2b1b1a',         // Volcanic drop-off cliff wall
        abyssEdge: 'rgba(255, 60, 0, 0.5)',
        theme: 'mars'
    },
    3: {
        name: "NEBULOSA JADE",
        skyTop: "#010e08",
        skyMid: "#042314",
        skyBottom: "#0a3821",
        horizonGlow: "rgba(61, 255, 138, 0.45)",
        horizonLine: "#39ff14",
        starsColor: ['#39ff14', '#ffffff', '#80ffdb'],
        trackTile1: '#6d5e7a',
        trackTile2: '#554760',
        trackBorder: '#39ff14',       // Acid lime
        flankBorder: '#ff00aa',       // Neon magenta on side flank platforms
        slabColor: '#20162b',         // Dark violet drop-off cliff wall
        abyssEdge: 'rgba(57, 255, 20, 0.5)',
        theme: 'jade'
    },
    4: {
        name: "SYNTHWAVE SUNSET",
        skyTop: "#120021",
        skyMid: "#35004a",
        skyBottom: "#610066",
        horizonGlow: "rgba(255, 0, 127, 0.5)",
        horizonLine: "#ff007f",
        starsColor: ['#ff007f', '#00f5d4', '#ffffff'],
        trackTile1: '#4a728a',
        trackTile2: '#335469',
        trackBorder: '#ff007f',       // Hot pink
        flankBorder: '#00ffff',       // Electric cyan on side flank platforms
        slabColor: '#152533',         // Dark drop-off cliff wall
        abyssEdge: 'rgba(255, 0, 127, 0.5)',
        theme: 'synthwave'
    }
};

function getStageEnv(stage) {
    const key = ((stage - 1) % 4) + 1;
    return ENVIRONMENTS[key] || ENVIRONMENTS[1];
}

// ==========================================
// 📈 Progressive Difficulty Configuration per Level
// ==========================================
function getStageConfig(stage) {
    if (stage === 1) {
        return {
            diffName: "FÁCIL",
            diffColor: "#3dff8a",
            baseSpeed: 120,
            turboSpeed: 180,
            brakeSpeed: 75,
            patternCount: 14,
            gapBlocks: 2, // Gaps of exactly 2 blocks of distance
            allowObstacles: false,
            desc: "Huecos de 2 bloques de distancia"
        };
    } else if (stage === 2) {
        return {
            diffName: "INTERMEDIA",
            diffColor: "#ffea00",
            baseSpeed: 145,
            turboSpeed: 210,
            brakeSpeed: 80,
            patternCount: 20,
            gapBlocks: 2,
            allowObstacles: true,
            desc: "Huecos de 2 bloques y terrazas laterales"
        };
    } else if (stage === 3) {
        return {
            diffName: "DIFÍCIL",
            diffColor: "#ff8500",
            baseSpeed: 165,
            turboSpeed: 235,
            brakeSpeed: 85,
            patternCount: 26,
            gapBlocks: 3,
            allowObstacles: true,
            desc: "Gran vacío central y saltos de 2-3 bloques"
        };
    } else {
        return {
            diffName: "EXPERTO",
            diffColor: "#ff4d6d",
            baseSpeed: 185,
            turboSpeed: 250,
            brakeSpeed: 90,
            patternCount: 32,
            gapBlocks: 3,
            allowObstacles: true,
            desc: "Velocidad extrema y mega abismos"
        };
    }
}

// ==========================================
// 🔊 Retro Arcade Web Audio API Synthesizer
// ==========================================
class SkyroadsAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.engineOsc = null;
        this.engineGain = null;
        this.adMuted = false;
    }

    init() {
        if (this.adMuted || (typeof GameState !== 'undefined' && GameState.adPlaying)) return;
        if (!this.ctx) {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.ctx = new AudioCtx();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
                this.startEngineDrone();
            } catch (e) {}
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
                this.masterGain.gain.setValueAtTime(this.adMuted ? 0 : 0.35, now);
            }
            if (this.engineGain) {
                this.engineGain.gain.cancelScheduledValues(now);
                const silenceDrone = this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo));
                this.engineGain.gain.setValueAtTime(silenceDrone ? 0 : 0.04, now);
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
            btn.textContent = '🔇 AUDIO: OFF';
            btn.classList.add('muted');
        }
    }

    startEngineDrone() {
        if (!this.ctx || this.engineOsc) return;
        try {
            this.engineOsc = this.ctx.createOscillator();
            this.engineGain = this.ctx.createGain();
            this.engineOsc.type = 'sawtooth';
            this.engineOsc.frequency.setValueAtTime(65, this.ctx.currentTime);
            const silent = this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo));
            this.engineGain.gain.setValueAtTime(silent ? 0 : 0.04, this.ctx.currentTime);

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(220, this.ctx.currentTime);

            this.engineOsc.connect(filter);
            filter.connect(this.engineGain);
            this.engineGain.connect(this.masterGain);
            this.engineOsc.start();
        } catch (e) {}
    }

    updateEngineSpeed(speedRatio) {
        if (!this.engineOsc || !this.ctx) return;
        try {
            if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) {
                if (this.engineGain) {
                    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
                }
                return;
            }
            if (this.engineGain) {
                this.engineGain.gain.setTargetAtTime(0.04, this.ctx.currentTime, 0.05);
            }
            const freq = 60 + speedRatio * 95;
            this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
        } catch (e) {}
    }

    playJump() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('jump');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(220, t);
            osc.frequency.exponentialRampToValueAtTime(840, t + 0.18);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.2);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.2);
        } catch (e) {}
    }

    playLand() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('land');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(140, t);
            osc.frequency.exponentialRampToValueAtTime(45, t + 0.09);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.09);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.09);
        } catch (e) {}
    }

    playBoost() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('boost');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(350, t);
            osc.frequency.exponentialRampToValueAtTime(950, t + 0.28);
            gain.gain.setValueAtTime(0.32, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.3);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.3);
        } catch (e) {}
    }

    playCrash() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('crash');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const bufferSize = this.ctx.sampleRate * 0.4;
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(800, t);
            filter.frequency.linearRampToValueAtTime(100, t + 0.4);

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.4);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.masterGain);
            noise.start(t);
        } catch (e) {}
    }

    playStageClear() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('clear');
        if (!this.ctx) return;
        this.resume();
        const notes = [330, 392, 523, 659];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t + idx * 0.12);
            gain.gain.setValueAtTime(0.28, t + idx * 0.12);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.12 + 0.18);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.12);
            osc.stop(t + idx * 0.12 + 0.2);
        });
    }

    playRing() {
        if (this.adMuted || GameState.adPlaying || GameState.isDemo) return;
        broadcastSFX('ring');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc1 = this.ctx.createOscillator();
            const osc2 = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(880, t);
            osc1.frequency.setValueAtTime(1320, t + 0.07);

            osc2.type = 'triangle';
            osc2.frequency.setValueAtTime(1760, t);
            osc2.frequency.setValueAtTime(2640, t + 0.07);

            gain.gain.setValueAtTime(0.28, t);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(this.masterGain);

            osc1.start(t);
            osc2.start(t);
            osc1.stop(t + 0.32);
            osc2.stop(t + 0.32);
        } catch (e) {}
    }
}
const audio = new SkyroadsAudio();

function broadcastSFX(sound, param = null) {
    if (typeof dataChannels === 'undefined') return;
    if (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo)) return;
    const payload = JSON.stringify({ type: 'sfx', sound, param });
    dataChannels.forEach(ch => {
        if (ch && ch.readyState === 'open') {
            try { ch.send(payload); } catch (e) {}
        }
    });
}

['pointerdown', 'click', 'keydown', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, () => {
        if (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo)) return;
        if (!audio.ctx) audio.init();
        else audio.resume();
    }, { passive: true });
});

// ==========================================
// 🌌 Cosmic Starfield & Atmospheric Particles
// ==========================================
const STARS_COUNT = 65;
const stars = [];
for (let i = 0; i < STARS_COUNT; i++) {
    stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * (HORIZON_Y + 10),
        size: Math.random() > 0.8 ? 1.5 : 1,
        colorIndex: Math.floor(Math.random() * 3),
        speed: 0.1 + Math.random() * 0.4
    });
}

const atmosphericParticles = [];
function initAtmosphericParticles(theme) {
    atmosphericParticles.length = 0;
    const count = theme === 'mars' ? 24 : (theme === 'jade' ? 20 : 0);
    for (let i = 0; i < count; i++) {
        atmosphericParticles.push({
            x: Math.random() * CANVAS_WIDTH,
            y: Math.random() * HORIZON_Y,
            vx: (Math.random() - 0.5) * 6,
            vy: -Math.random() * 5 - 2,
            size: Math.random() * 1.5 + 0.8,
            alpha: Math.random() * 0.7 + 0.3
        });
    }
}

// ==========================================
// 🏎️ Skyroads 11-Lane Architecture: 2 Blocks of Separation & 2-Block Chasms
// ==========================================
// 11 Lanes Architecture:
// Lanes 0 & 1: Plataforma Lateral Izquierda (2 bloques sólidos)
// Lanes 2 & 3: Canal de Abismo Izquierdo (2 BLOQUES DE DISTANCIA / SEPARACIÓN)
// Lanes 4, 5, 6: Calzada Central (3 bloques sólidos)
// Lanes 7 & 8: Canal de Abismo Derecho (2 BLOQUES DE DISTANCIA / SEPARACIÓN)
// Lanes 9 & 10: Plataforma Lateral Derecha (2 bloques sólidos)
const LANES_COUNT = 11;
const LANE_WIDTH = 12;
const TRACK_WIDTH = LANES_COUNT * LANE_WIDTH; // 132 units wide (-66 to +66)
const SEGMENT_LENGTH = 32;

// Tile types:
// 0: HUECO (Abismo/Vacío - Caída libre)
// 1: PISTA SÓLIDA (Carretera estándar)
// 2: TURBO PAD (Acelerador)
// 3: JUMP PAD (Super Salto)
// 4: LOW GRAVITY (Flotación)
// 5: OBSTACLE CUBE (Bloque obstáculo)
// 9: WORMHOLE / FINISH GATE

const GameState = {
    running: false,
    isDemo: false,
    gameOver: false,
    adPlaying: false,
    paused: false,
    _gameOverTimeout: null,
    score: 0,
    stageStartScore: 0,
    highScore: 0,
    lives: 3,
    stage: 1,
    stageIntroTimer: 0,
    currentNickname: 'Pilot',
    roomId: Math.random().toString(36).substring(2, 6).toUpperCase(),
    lastTime: 0,
    
    // Spaceship Physics with Aerodynamic & Micro-Movement Features
    ship: {
        x: 0,               // -66 to +66
        y: 0,               // Height above road (0 = ground level)
        z: 0,               // Forward distance
        vx: 0,              // Current steering velocity (smoothed)
        targetVx: 0,        // Target steering velocity
        vy: 0,              // Vertical velocity
        speed: 120,         // Forward speed (adjusted per stage difficulty)
        targetSpeed: 120,
        roll: 0,            // Dynamic tilt angle when banking (smoothed spring)
        pitch: 0,           // Nose pitch (up on ascent/turbo, down on descent/brake)
        yaw: 0,             // Lateral nose deflection
        hoverTimer: 0,      // Antigrav breathing suspension timer
        hoverOffset: 0,     // Vertical floating offset
        squash: 1.0,        // Squash on landing, stretch on jump
        onGround: true,
        isFalling: false,
        isCrashing: false,
        crashTimer: 0,
        boostTimer: 0,
        checkpointZ: 0
    },

    // Camera
    camera: {
        x: 0,
        y: 28,
        z: -45
    },

    // Track Segments Array
    track: [],
    totalTrackLength: 0,
    particles: [],
    popups: []
};

// Keyboard state tracker
const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    turbo: false
};

// Jump Single-Click State: A jump requires an individual click/press, NOT holding the button
let jumpKeyHeld = false;
let jumpConsumedForCurrentPress = false;

function updateKeyInputs() {
    let steer = 0;
    if (keys.left) steer -= 1;
    if (keys.right) steer += 1;
    GameState.ship.targetVx = steer * 115;

    const cfg = getStageConfig(GameState.stage);
    if (keys.turbo) {
        GameState.ship.targetSpeed = cfg.turboSpeed;
    } else if (keys.down) {
        GameState.ship.targetSpeed = cfg.brakeSpeed;
    } else {
        GameState.ship.targetSpeed = cfg.baseSpeed;
    }
}

// ==========================================
// 🌀 Track Curvature Engine (Rightward Curved Runway System)
// ==========================================
function getTrackCenterAtZ(z) {
    const track = GameState.track;
    if (!track || track.length === 0) return 0;

    let idx = Math.floor(z / SEGMENT_LENGTH);
    if (idx < 0) idx = 0;
    if (idx >= track.length) idx = track.length - 1;

    let seg = track[idx];
    if (seg && (z < seg.z || z >= seg.z + seg.length)) {
        if (z < seg.z) {
            while (idx > 0 && z < track[idx].z) idx--;
        } else {
            while (idx < track.length - 1 && z >= track[idx].z + track[idx].length) idx++;
        }
        seg = track[idx];
    }

    if (seg) {
        const segLen = seg.length || SEGMENT_LENGTH;
        const t = Math.max(0, Math.min(1, (z - seg.z) / segLen));
        const near = seg.xNear !== undefined ? seg.xNear : (seg.x || 0);
        const far = seg.xFar !== undefined ? seg.xFar : (seg.x || 0);
        return near + (far - near) * t;
    }
    return 0;
}

function getTrackCurvature(z) {
    const track = GameState.track;
    if (!track || track.length === 0) return 0;
    let idx = Math.floor(z / SEGMENT_LENGTH);
    if (idx < 0) idx = 0;
    if (idx >= track.length) idx = track.length - 1;
    const seg = track[idx];
    return seg ? (seg.curve || 0) : 0;
}

function applyTrackCurvature(segments) {
    const total = segments.length;
    let currentX = 0;
    let currentDx = 0;

    for (let i = 0; i < total; i++) {
        const seg = segments[i];
        const progress = i / Math.max(1, total - 1); // 0.0 to 1.0

        let targetCurve = 0;

        if (progress < 0.08) {
            // 1. Pista de despegue recta inicial (arranque limpio y vista al frente)
            targetCurve = 0;
        } else if (progress < 0.42) {
            // 2. Primer Gran Giro pronunciado hacia la Derecha
            const localT = (progress - 0.08) / (0.42 - 0.08);
            // Curva sostenida con rampa suave y meseta pronunciada
            targetCurve = Math.pow(Math.sin(localT * Math.PI), 0.55) * 2.20;
        } else if (progress < 0.50) {
            // 3. Recta técnica de aceleración y saltos
            targetCurve = 0;
        } else if (progress < 0.84) {
            // 4. Segundo Gran Giro Profundo a la Derecha (Ultra pronunciada)
            const localT = (progress - 0.50) / (0.84 - 0.50);
            targetCurve = Math.pow(Math.sin(localT * Math.PI), 0.55) * 2.85;
        } else if (progress < 0.90) {
            // 5. Recta con aros
            targetCurve = 0;
        } else {
            // 6. Recta final de aproximación, gran salto con aro dorado y Portal Wormhole
            targetCurve = 0;
        }

        // Filtro paso bajo de aceleración angular para suavidad perfecta
        currentDx += (targetCurve - currentDx) * 0.20;
        seg.curve = currentDx;

        seg.xNear = currentX;
        currentX += currentDx * (seg.length / SEGMENT_LENGTH) * 5.4;
        seg.xFar = currentX;
        seg.x = (seg.xNear + seg.xFar) / 2;
    }
}

// ==========================================
// 🗺️ Level Track Generators (2 Blocks of Distance Everywhere)
// ==========================================
function generateTrack(stageNumber) {
    const cfg = getStageConfig(stageNumber);
    const segments = [];
    let currentZ = 0;

    // 1. Initial Solid Runway (7 segments with 2 blocks of lateral distance between platforms)
    for (let i = 0; i < 7; i++) {
        segments.push({
            z: currentZ,
            length: SEGMENT_LENGTH,
            tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], // Flanks (0,1), 2 blocks void (2,3), center (4,5,6), 2 blocks void (7,8), Flanks (9,10)
            obstacle: null
        });
        currentZ += SEGMENT_LENGTH;
    }

    const patternCount = cfg.patternCount;

    for (let p = 0; p < patternCount; p++) {
        const rand = Math.random();

        if (stageNumber === 1) {
            // ==========================================
            // NIVEL 1: FÁCIL (Saltos cercanos con aros, plataformas de salto con super aros)
            // ==========================================
            if (rand < 0.35) {
                // Salto cercano: 2 bloques de distancia con Aro intermedio (+250)
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({
                    z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null,
                    ring: { x: 0, y: 22, radius: 16, collected: false, points: 250 }
                }); // Vacío 1 con aro
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null }); // Vacío 2
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null }); // Aterrizaje
                currentZ += SEGMENT_LENGTH;
            } else if (rand < 0.70) {
                // Salto lejano: 3 bloques de distancia -> PLATAFORMA DE SALTO (Tile 3) con ARO DORADO (+500)
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 3, 3, 3, 0, 0, 1, 1], obstacle: null }); // Plataforma de Salto
                currentZ += SEGMENT_LENGTH;
                for (let v = 0; v < 3; v++) {
                    const hasRing = (v === 1); // Aro flotante en el centro del abismo
                    segments.push({
                        z: currentZ,
                        length: SEGMENT_LENGTH,
                        tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                        obstacle: null,
                        ring: hasRing ? { x: 0, y: 28, radius: 18, collected: false, points: 500 } : null
                    });
                    currentZ += SEGMENT_LENGTH;
                }
                // Pista de aterrizaje amplia (3 bloques sólidos para maniobrar y preparar el siguiente salto)
                for (let k = 0; k < 3; k++) {
                    segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                    currentZ += SEGMENT_LENGTH;
                }
            } else if (rand < 0.85) {
                // Terrazas laterales continuas
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            } else {
                // Pista continua estándar
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            }
        } else if (stageNumber === 2) {
            // ==========================================
            // NIVEL 2: INTERMEDIO (Huecos cortos con aros, plataformas de salto con super aros)
            // ==========================================
            if (rand < 0.30) {
                // Salto cercano: 2 bloques de distancia con Aro (+250)
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({
                    z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null,
                    ring: { x: 0, y: 22, radius: 16, collected: false, points: 250 }
                });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            } else if (rand < 0.65) {
                // Salto lejano: 3 bloques de distancia -> PLATAFORMA DE SALTO (Tile 3) con ARO DORADO (+500)
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 3, 3, 3, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                for (let v = 0; v < 3; v++) {
                    const hasRing = (v === 1);
                    segments.push({
                        z: currentZ,
                        length: SEGMENT_LENGTH,
                        tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                        obstacle: null,
                        ring: hasRing ? { x: 0, y: 28, radius: 18, collected: false, points: 500 } : null
                    });
                    currentZ += SEGMENT_LENGTH;
                }
                // Pista de aterrizaje amplia (3 bloques sólidos)
                for (let k = 0; k < 3; k++) {
                    segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                    currentZ += SEGMENT_LENGTH;
                }
            } else if (rand < 0.82) {
                // Vacío central de 2 bloques: obliga a circular por los costados
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            } else {
                // Bloque obstáculo en el carril central
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: { lane: 5 } });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            }
        } else if (stageNumber === 3) {
            // ==========================================
            // NIVEL 3: DIFÍCIL (Gran Vacío Central, zig-zag con aros, mega salto con plataforma de salto y aros)
            // ==========================================
            if (rand < 0.30) {
                // Gran vacío central de 3 bloques continuos (flancos normales)
                for (let s = 0; s < 3; s++) {
                    segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1], obstacle: null });
                    currentZ += SEGMENT_LENGTH;
                }
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            } else if (rand < 0.60) {
                // Zig-zag flotante: Flanco izq -> Salto con Aro (+250) -> Flanco der
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({
                    z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null,
                    ring: { x: 0, y: 22, radius: 16, collected: false, points: 250 }
                });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            } else {
                // Super salto sobre vacío lejano de 3 bloques -> PLATAFORMA DE SALTO (Tile 3) con ARO DORADO (+500)
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 3, 3, 3, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                for (let v = 0; v < 3; v++) {
                    const hasRing = (v === 1);
                    segments.push({
                        z: currentZ,
                        length: SEGMENT_LENGTH,
                        tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                        obstacle: null,
                        ring: hasRing ? { x: 0, y: 28, radius: 18, collected: false, points: 500 } : null
                    });
                    currentZ += SEGMENT_LENGTH;
                }
                // Pista de aterrizaje amplia (3 bloques sólidos)
                for (let k = 0; k < 3; k++) {
                    segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                    currentZ += SEGMENT_LENGTH;
                }
            }
        } else {
            // ==========================================
            // NIVEL 4+: EXPERTO (Mega abismos lejanos con Plataforma de Salto y Aros, saltos cercanos)
            // ==========================================
            if (rand < 0.45) {
                // Mega Salto Chasm de 3 bloques de distancia -> PLATAFORMA DE SALTO (Tile 3) con ARO DORADO (+500)
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 3, 3, 3, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                for (let g = 0; g < 3; g++) {
                    const hasRing = (g === 1);
                    segments.push({
                        z: currentZ,
                        length: SEGMENT_LENGTH,
                        tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                        obstacle: null,
                        ring: hasRing ? { x: 0, y: 28, radius: 18, collected: false, points: 500 } : null
                    });
                    currentZ += SEGMENT_LENGTH;
                }
                // Pista de aterrizaje amplia (3 bloques sólidos)
                for (let k = 0; k < 3; k++) {
                    segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: null });
                    currentZ += SEGMENT_LENGTH;
                }
            } else if (rand < 0.75) {
                // Vacío central prolongado de 4 bloques con terrazas estrechas
                for (let s = 0; s < 4; s++) {
                    segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], obstacle: null });
                    currentZ += SEGMENT_LENGTH;
                }
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1], obstacle: { lane: 5 } });
                currentZ += SEGMENT_LENGTH;
            } else {
                // Terrazas alternadas con salto y aro
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0], obstacle: null });
                currentZ += SEGMENT_LENGTH;
                segments.push({
                    z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], obstacle: null,
                    ring: { x: 0, y: 22, radius: 16, collected: false, points: 250 }
                });
                currentZ += SEGMENT_LENGTH;
                segments.push({ z: currentZ, length: SEGMENT_LENGTH, tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1], obstacle: null });
                currentZ += SEGMENT_LENGTH;
            }
        }
    }

    // ==========================================
    // 🌌 Gran Salto Final con ARO antes de llegar al otro nivel
    // ==========================================
    // 1. Pista de aproximación final (2 segmentos sólidos)
    for (let i = 0; i < 2; i++) {
        segments.push({
            z: currentZ,
            length: SEGMENT_LENGTH,
            tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1],
            obstacle: null
        });
        currentZ += SEGMENT_LENGTH;
    }

    // 2. Plataforma de Salto Final obligatoria antes del portal
    segments.push({
        z: currentZ,
        length: SEGMENT_LENGTH,
        tiles: [1, 1, 0, 0, 3, 3, 3, 0, 0, 1, 1],
        obstacle: null
    });
    currentZ += SEGMENT_LENGTH;

    // 3. Abismo final con ARO ESTELAR (+500 PTS) justo antes del portal
    for (let v = 0; v < 3; v++) {
        const isMiddle = (v === 1);
        segments.push({
            z: currentZ,
            length: SEGMENT_LENGTH,
            tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            obstacle: null,
            ring: isMiddle ? { x: 0, y: 28, radius: 18, collected: false, points: 500 } : null
        });
        currentZ += SEGMENT_LENGTH;
    }

    // 4. Pista de aterrizaje final (3 segmentos sólidos antes del portal)
    for (let i = 0; i < 3; i++) {
        segments.push({
            z: currentZ,
            length: SEGMENT_LENGTH,
            tiles: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1],
            obstacle: null
        });
        currentZ += SEGMENT_LENGTH;
    }

    // 5. Finish Gate segment (Wormhole Portal al siguiente nivel)
    segments.push({
        z: currentZ,
        length: SEGMENT_LENGTH,
        tiles: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9],
        isFinish: true
    });
    currentZ += SEGMENT_LENGTH;

    // Aplicar curvatura hacia la derecha a toda la pista
    applyTrackCurvature(segments);

    GameState.track = segments;
    GameState.totalTrackLength = currentZ;
}

// ==========================================
// 🕹️ Game Initialization & Lifecycle
// ==========================================
function startAttractMode() {
    GameState.victory = false;
    if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
    if (GameState._gameOverTimeout) {
        clearTimeout(GameState._gameOverTimeout);
        GameState._gameOverTimeout = null;
    }
    stopAttractMode();
    loadRanking();

    GameState.isDemo = true;
    GameState.adPlaying = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.paused = false;
    GameState.score = 0;
    GameState.stageStartScore = 0;
    GameState.lives = 3;
    GameState.stage = 1;
    GameState.currentNickname = 'DEMO';
    GameState.particles = [];
    GameState.popups = [];
    audio.updateEngineSpeed(0);

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_END' }, '*'); } catch (_) {}
    }

    const env = getStageEnv(GameState.stage);
    initAtmosphericParticles(env.theme);
    generateTrack(GameState.stage);
    resetShip();
    GameState.stageIntroTimer = 0; // Arrancar vuelo inmediatamente en demo

    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('hidden');
    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel) qrPanel.classList.remove('hidden');
    updateUI();
}

function stopAttractMode() {
    GameState.isDemo = false;
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
}

function updateDemoAI(dt) {
    if (!GameState.isDemo || GameState.adPlaying || GameState.paused) return;
    const ship = GameState.ship;
    if (ship.isCrashing || ship.isFalling) return;

    const track = GameState.track;
    if (!track || track.length === 0) return;

    const cfg = getStageConfig(GameState.stage);
    const curIdx = Math.max(0, Math.min(track.length - 1, Math.floor(ship.z / SEGMENT_LENGTH)));
    const curSeg = track[curIdx];
    const nextSeg = track[curIdx + 1] || null;
    const distToEdge = curSeg ? (curSeg.z + curSeg.length - ship.z) : 999;

    const laneCenterX = (l) => -TRACK_WIDTH / 2 + (l + 0.5) * LANE_WIDTH;
    const isSafe = (seg, l) => Boolean(seg && l >= 0 && l < LANES_COUNT && seg.tiles[l] !== 0 && !(seg.obstacle && seg.obstacle.lane === l));

    const curLane = Math.max(0, Math.min(LANES_COUNT - 1, Math.floor((ship.x + TRACK_WIDTH / 2) / LANE_WIDTH)));
    let targetLane = curLane;

    // 1. Verificar si el siguiente segmento es un abismo total (salto obligatorio)
    const nextAllVoid = nextSeg ? nextSeg.tiles.every(t => t === 0) : false;

    if (nextAllVoid) {
        // Buscar la plataforma de aterrizaje más próxima para alinear la trayectoria
        let landSeg = null;
        for (let k = curIdx + 2; k < Math.min(track.length, curIdx + 7); k++) {
            if (track[k] && track[k].tiles.some(t => t !== 0)) {
                landSeg = track[k];
                break;
            }
        }
        // Si hay plataforma de salto (tile 3) en el segmento actual, centrarse en ella
        if (curSeg && curSeg.tiles[5] === 3) {
            targetLane = 5;
        } else if (landSeg) {
            if (isSafe(landSeg, 5) && isSafe(curSeg, 5)) {
                targetLane = 5;
            } else {
                let best = curLane;
                let bestDist = 999;
                for (let l = 0; l < LANES_COUNT; l++) {
                    if (isSafe(landSeg, l) && (isSafe(curSeg, l) || !ship.onGround)) {
                        const d = Math.abs(l - curLane);
                        if (d < bestDist) {
                            bestDist = d;
                            best = l;
                        }
                    }
                }
                targetLane = best;
            }
        }

        // Saltar limpiamente al acercarse al borde del abismo (sin pisar una plataforma de salto Tile 2/3)
        const curTile = curSeg ? curSeg.tiles[curLane] : 0;
        if (ship.onGround && distToEdge <= 16 && curTile !== 2 && curTile !== 3 && isShipOnSolidRoad()) {
            performJump();
        }
    } else if (nextSeg) {
        // 2. Si el siguiente segmento tiene plataforma de salto (tile 3) en el centro, alinearse al centro
        if (nextSeg.tiles[5] === 3 && isSafe(curSeg, 5)) {
            targetLane = 5;
        } else if (isSafe(nextSeg, curLane)) {
            // Preferir el carril central (5) si toda la transición está libre y segura
            if (curLane !== 5 && isSafe(nextSeg, 5) && isSafe(curSeg, 5) &&
                Math.abs(curLane - 5) === 1) {
                targetLane = 5;
            } else {
                targetLane = curLane;
            }
        } else {
            // Buscar carril seguro más cercano en el siguiente segmento que sea transitable
            let best = -1;
            let bestScore = 999;
            for (let l = 0; l < LANES_COUNT; l++) {
                if (!isSafe(nextSeg, l)) continue;
                const reachableOnGround = isSafe(curSeg, l);
                const cost = Math.abs(l - curLane) + (reachableOnGround ? 0 : 12);
                if (cost < bestScore) {
                    bestScore = cost;
                    best = l;
                }
            }
            if (best !== -1) {
                targetLane = best;
                // Si hay vacío entre el carril actual y el destino (ej. salto lateral entre flancos), saltar
                if (!isSafe(curSeg, targetLane) && ship.onGround && distToEdge <= 16 && isShipOnSolidRoad()) {
                    performJump();
                }
            } else if (ship.onGround && distToEdge <= 16 && isShipOnSolidRoad()) {
                performJump();
            }
        }

        // 3. Evitar obstáculos inminentes en el carril actual
        const obsAhead = (curSeg && curSeg.obstacle && curSeg.obstacle.lane === curLane) ||
                         (nextSeg && nextSeg.obstacle && nextSeg.obstacle.lane === curLane);
        if (obsAhead) {
            if (isSafe(nextSeg, curLane - 1) && isSafe(curSeg, curLane - 1)) {
                targetLane = curLane - 1;
            } else if (isSafe(nextSeg, curLane + 1) && isSafe(curSeg, curLane + 1)) {
                targetLane = curLane + 1;
            } else if (ship.onGround && distToEdge <= 20 && isShipOnSolidRoad()) {
                performJump();
            }
        }
    }

    const targetX = laneCenterX(targetLane);
    const diffX = targetX - ship.x;
    ship.targetVx = Math.max(-115, Math.min(115, diffX * 7.5));
    ship.targetSpeed = cfg.baseSpeed;
}

function startNewGame() {
    if (GameState._gameOverTimeout) {
        clearTimeout(GameState._gameOverTimeout);
        GameState._gameOverTimeout = null;
    }
    stopAttractMode();
    GameState.isDemo = false;
    GameState.adPlaying = false;
    GameState.paused = false;
    audio.setMutedForAd(false);

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_START' }, '*'); } catch (_) {}
    }

    GameState.score = 0;
    GameState.stageStartScore = 0;
    GameState.lives = 3;
    GameState.stage = 1;
    GameState.gameOver = false;
    GameState.running = true;
    GameState.particles = [];
    GameState.popups = [];

    const env = getStageEnv(GameState.stage);
    initAtmosphericParticles(env.theme);
    generateTrack(GameState.stage);
    resetShip();
    GameState.stageIntroTimer = 2.4;
    audio.init();

    gameOverOverlay.classList.add('hidden');
    waitingOverlay.classList.add('hidden');
    updateUI();
}

function resetShip() {
    const cfg = getStageConfig(GameState.stage);
    const ship = GameState.ship;
    ship.x = 0;
    ship.y = 0;
    ship.z = 0; // Siempre inicia desde el comienzo de la pista del nivel
    ship.checkpointZ = 0;
    ship.vx = 0;
    ship.targetVx = 0;
    ship.vy = 0;
    ship.speed = cfg.baseSpeed;
    ship.targetSpeed = cfg.baseSpeed;
    ship.roll = 0;
    ship.pitch = 0;
    ship.yaw = 0;
    ship.hoverTimer = 0;
    ship.hoverOffset = 0;
    ship.squash = 1.0;
    ship.onGround = true;
    ship.isFalling = false;
    ship.isCrashing = false;
    ship.crashTimer = 0;
    ship.boostTimer = 0;
    jumpKeyHeld = false;
    jumpConsumedForCurrentPress = false;
}

function handleShipCrash(reason = '¡CAÍDA AL VACÍO!') {
    const ship = GameState.ship;
    if (ship.isCrashing) return;

    ship.isCrashing = true;

    // En modo demostración, reiniciar silenciosamente la pista sin Game Over ni puntaje ni audio
    if (GameState.isDemo) {
        ship.crashTimer = 0.5;
        setTimeout(() => {
            if (!GameState.isDemo || GameState.adPlaying) return;
            GameState.score = 0;
            GameState.particles = [];
            GameState.popups = [];
            generateTrack(GameState.stage);
            resetShip();
            GameState.stageIntroTimer = 0;
            updateUI();
        }, 500);
        return;
    }

    ship.crashTimer = 1.3;
    audio.playCrash();

    const env = getStageEnv(GameState.stage);
    const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;

    // Create explosion debris particles (capped <= MAX_PARTICLES)
    for (let i = 0; i < 28; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 20 + Math.random() * 80;
        pushParticle({
            x: shipWorldX,
            y: ship.y + 4,
            z: ship.z,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd + 30,
            vz: (Math.random() - 0.5) * 50,
            life: 0.6 + Math.random() * 0.5,
            color: Math.random() > 0.5 ? '#ff4d6d' : (Math.random() > 0.5 ? '#ffb703' : env.trackBorder),
            size: 2.5
        });
    }

    addPopup(reason, '#ff4d6d');
    GameState.lives--;
    updateUI();

    if (GameState.lives <= 0) {
        setTimeout(() => {
            if (!GameState.isDemo && !GameState.adPlaying) endGame();
        }, 1200);
    } else {
        setTimeout(() => {
            if (!GameState.running || GameState.gameOver || GameState.isDemo || GameState.adPlaying) return;
            // Reinicia desde el comienzo del nivel actual hasta que logre superarlo
            GameState.score = GameState.stageStartScore;
            generateTrack(GameState.stage);
            resetShip();
            GameState.stageIntroTimer = 2.0;
            const currentEnv = getStageEnv(GameState.stage);
            addPopup(`¡NIVEL ${GameState.stage} - DESDE EL INICIO!`, currentEnv.trackBorder);
            updateUI();
        }, 1300);
    }
}

function nextStage() {
    if (GameState.isDemo) {
        GameState.stage = (GameState.stage % 4) + 1;
        const env = getStageEnv(GameState.stage);
        initAtmosphericParticles(env.theme);
        generateTrack(GameState.stage);
        resetShip();
        GameState.stageIntroTimer = 0;
        updateUI();
        return;
    }

    audio.playStageClear();
    GameState.score += 1000 * GameState.stage;
    GameState.stageStartScore = GameState.score;
    if (GameState.stage >= 4) {
        updateUI();
        endGame(true);
        return;
    }
    GameState.stage++;
    const env = getStageEnv(GameState.stage);
    const cfg = getStageConfig(GameState.stage);
    initAtmosphericParticles(env.theme);
    addPopup(`¡${env.name} - NIVEL ${GameState.stage}!`, env.trackBorder);
    generateTrack(GameState.stage);
    resetShip();
    GameState.stageIntroTimer = 2.6;
    updateUI();
}

function endGame(isVictory = false) {
    if (GameState.isDemo) return;
    GameState.running = false;
    GameState.gameOver = true;
    GameState.victory = !!isVictory;
    const titleEl = document.getElementById('game-over-title') || (gameOverOverlay && gameOverOverlay.querySelector('h2'));
    if (titleEl) {
        titleEl.innerHTML = isVictory ? '¡FELICITACIONES!<br>¡GANASTE!' : 'GAME OVER';
        titleEl.style.color = isVictory ? '#3dff8a' : '';
    }
    if (gameOverOverlay) {
        gameOverOverlay.classList.toggle('victory-mode', !!isVictory);
        gameOverOverlay.classList.remove('hidden');
    }

    saveScore(GameState.currentNickname, GameState.score);

    // Notify mobile controller
    dataChannels.forEach(ch => {
        if (ch && ch.readyState === 'open') {
            try {
                ch.send(JSON.stringify({ type: 'game_over', score: GameState.score, victory: !!isVictory }));
            } catch (e) {}
        }
    });

    // Disconnect controllers so they re-scan
    dataChannels.forEach(ch => { try { ch.close(); } catch (_) {} });
    peerConnections.forEach(pc => { try { pc.close(); } catch (_) {} });
    dataChannels.clear();
    peerConnections.clear();

    const videoOverlay = document.getElementById('video-ranking-overlay');
    if (videoOverlay) {
        videoOverlay.classList.remove('hidden');
        if (typeof fetchAndShowUpcomingGames === 'function') {
            fetchAndShowUpcomingGames();
        }
        setTimeout(() => {
            if (!GameState.running) videoOverlay.classList.add('hidden');
        }, 3000);
    }

    if (GameState._gameOverTimeout) clearTimeout(GameState._gameOverTimeout);
    GameState._gameOverTimeout = setTimeout(() => {
        GameState._gameOverTimeout = null;
        if (GameState.running || GameState.adPlaying) return;
        GameState.victory = false;
        if (gameOverOverlay) {
            gameOverOverlay.classList.remove('victory-mode');
            gameOverOverlay.classList.add('hidden');
        }
        GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
        updateQrCode();
        if (socket && socket.readyState === WebSocket.OPEN) {
            try {
                socket.send(JSON.stringify({
                    type: 'register',
                    role: 'host',
                    roomId: GameState.roomId,
                    maxPlayers: CONFIG.MAX_PLAYERS || 1
                }));
            } catch (_) {}
        }
        startAttractMode();
    }, 3000);
}

// ==========================================
// 🚀 Strict Solid Road Jump Detection
// Rule 1: The ship CANNOT jump over holes or while in the air (strictly on solid track)
// Rule 2: Single-click jumping (no continuous bunnyhopping by holding button down)
// ==========================================
function isShipOnSolidRoad() {
    const ship = GameState.ship;
    // Cannot jump if crashing or already falling into the abyss
    if (ship.isCrashing || ship.isFalling) return false;
    // Must be on the road surface
    if (!ship.onGround && ship.y > 1.2) return false;
    if (ship.y < -1) return false;

    // Find current track segment beneath the ship
    const seg = getSegmentAtZ(ship.z);
    if (!seg) return false;

    const tile = getSupportTile(seg, ship.x);
    // Tile 0 is HUECO (Abismo/Vacío). Cannot jump in a hole!
    if (tile === 0) return false;

    return true;
}

function requestJump() {
    // Prohibido saltar si el juego no está corriendo, si está en Game Over o durante la cuenta regresiva inicial (intro)
    if (!GameState.running || GameState.gameOver || GameState.stageIntroTimer > 0) return;

    // Cannot auto-jump while holding button down: must be a fresh press!
    if (jumpConsumedForCurrentPress) return;

    if (isShipOnSolidRoad()) {
        performJump();
        jumpConsumedForCurrentPress = true; // Mark as consumed for this press
    }
}

function releaseJump() {
    jumpKeyHeld = false;
    jumpConsumedForCurrentPress = false; // Reset so next press can jump
}

function performJump() {
    if (!GameState.running || GameState.gameOver || GameState.adPlaying || GameState.paused || GameState.stageIntroTimer > 0) return;
    if (!GameState.isDemo) audio.init();
    const ship = GameState.ship;
    ship.vy = Math.max(ship.vy, 160);
    ship.y = Math.max(ship.y, 0.5);
    ship.onGround = false;
    ship.squash = 1.25; // Vertical stretch on liftoff
    audio.playJump();
    createJumpSparks();
}

const MAX_PARTICLES = 35;
function pushParticle(p) {
    if (GameState.particles.length >= MAX_PARTICLES) {
        GameState.particles.shift();
    }
    GameState.particles.push(p);
}

function createJumpSparks() {
    const ship = GameState.ship;
    const env = getStageEnv(GameState.stage);
    const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;
    for (let i = 0; i < 12; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 15 + Math.random() * 35;
        pushParticle({
            x: shipWorldX + (Math.random() - 0.5) * 6,
            y: 0.5,
            z: ship.z - 2,
            vx: Math.cos(ang) * spd,
            vy: Math.random() * 25 + 5,
            vz: Math.sin(ang) * spd - 15,
            life: 0.25,
            color: env.trackBorder,
            size: 1.8
        });
    }
}

function getSegmentAtZ(z) {
    const track = GameState.track;
    if (!track || track.length === 0) return null;
    let idx = Math.floor(z / SEGMENT_LENGTH);
    if (idx < 0) idx = 0;
    if (idx >= track.length) idx = track.length - 1;
    let seg = track[idx];
    if (seg && z >= seg.z && z < seg.z + seg.length) return seg;
    if (seg && z < seg.z) {
        while (idx > 0 && z < track[idx].z) idx--;
    } else {
        while (idx < track.length - 1 && z >= track[idx].z + track[idx].length) idx++;
    }
    seg = track[idx];
    return (seg && z >= seg.z && z < seg.z + seg.length) ? seg : null;
}

function getTileAtPos(seg, x) {
    if (!seg) return 0;
    const lane = Math.floor((x + TRACK_WIDTH / 2) / LANE_WIDTH);
    return (lane >= 0 && lane < LANES_COUNT) ? seg.tiles[lane] : 0;
}

// Comprueba el soporte sólido bajo el fuselaje de la nave (centro y bordes del casco ±3.5)
function getSupportTile(seg, x) {
    if (!seg) return 0;
    const centerTile = getTileAtPos(seg, x);
    if (centerTile !== 0) return centerTile;
    const leftTile = getTileAtPos(seg, x - 3.5);
    if (leftTile !== 0) return leftTile;
    const rightTile = getTileAtPos(seg, x + 3.5);
    if (rightTile !== 0) return rightTile;
    return 0;
}

// ==========================================
// 🚀 Physics & Collision Loop
// ==========================================
function update(dt) {
    if (!GameState.running || GameState.gameOver || GameState.adPlaying || GameState.paused) return;

    const ship = GameState.ship;

    if (GameState.stageIntroTimer > 0) {
        GameState.stageIntroTimer -= dt;
        // Garantizar que la nave permanezca firmemente posada sobre la pista sin postura de salto
        ship.y = 0;
        ship.vy = 0;
        ship.onGround = true;
        ship.squash = 1.0;
        ship.isFalling = false;
        ship.isCrashing = false;
        ship.hoverTimer += dt;
        ship.hoverOffset = Math.sin(ship.hoverTimer * 8.0) * 0.35;
        return;
    }

    const cfg = getStageConfig(GameState.stage);

    // Handle Crashing Delay
    if (ship.isCrashing) {
        ship.crashTimer -= dt;
        updateParticles(dt);
        return;
    }

    // Sub-pasos físicos (<= 1/60s) para impedir que la nave traspase plataformas al aterrizar
    // incluso en modo Demo (24 FPS) o ante cualquier caída puntual de FPS en RPi 5.
    const MAX_PHYSICS_STEP = 1 / 60;
    const subSteps = Math.max(1, Math.ceil(dt / MAX_PHYSICS_STEP));
    const subDt = dt / subSteps;
    const GRAVITY = -340;

    for (let step = 0; step < subSteps; step++) {
        if (ship.isCrashing || !GameState.running || GameState.gameOver) break;

        if (GameState.isDemo) {
            updateDemoAI(subDt);
        }

        // Boost timer
        if (ship.boostTimer > 0) {
            ship.boostTimer -= subDt;
            ship.speed = cfg.turboSpeed;
        } else {
            ship.speed += (ship.targetSpeed - ship.speed) * 4 * subDt;
        }

        // 1. Horizontal Movement & Non-Linear Aerodynamics
        ship.vx += (ship.targetVx - ship.vx) * 15 * subDt;
        ship.x += ship.vx * subDt;

        // Boundary clamp with safety margins across 11 lanes (-66 to +66)
        if (ship.x < -68) {
            ship.x = -68;
            ship.vx = 0;
        } else if (ship.x > 68) {
            ship.x = 68;
            ship.vx = 0;
        }

        // Smooth banking roll spring (reacciona al giro del jugador)
        const targetRoll = (ship.vx / 115) * 0.40;
        ship.roll += (targetRoll - ship.roll) * 12 * subDt;

        // Lateral nose yaw tilt
        ship.yaw = (ship.vx / 115) * 0.16;

        // Vertical pitch lean (climb vs descent & turbo pitch)
        const targetPitch = (ship.vy / 220) * 0.28 + (ship.speed > 160 ? -0.06 : 0);
        ship.pitch += (targetPitch - ship.pitch) * 10 * subDt;

        // Antigravity hover breathing bobbing
        ship.hoverTimer += subDt;
        ship.hoverOffset = ship.onGround ? Math.sin(ship.hoverTimer * 8.0) * 0.75 : 0;

        // Squash & Stretch elastic recovery
        ship.squash += (1.0 - ship.squash) * 14 * subDt;

        // 2. Forward Distance Advance
        const prevY = ship.y;
        ship.z += ship.speed * subDt;
        GameState.score += Math.floor(ship.speed * subDt * 0.5);

        // 3. Vertical Physics (Gravity & Jumps)
        ship.vy += GRAVITY * subDt;
        ship.y += ship.vy * subDt;

        // 4. Ground Collision Detection with 11-Lane Track (detección continua sin tunneling)
        const currentSegment = getSegmentAtZ(ship.z);

        if (currentSegment) {
            // Determine lane index (0 to 10) and solid support under ship hull
            const laneIndex = Math.floor((ship.x + TRACK_WIDTH / 2) / LANE_WIDTH);
            let tileType = getSupportTile(currentSegment, ship.x);

            // Al aterrizar desde un salto (prevY > 0 -> y <= 0), verificar también el morro (+4 en Z)
            // para que no traspase el borde frontal de la plataforma de aterrizaje.
            if (tileType === 0 && !ship.isFalling && prevY > 0 && ship.y <= 0) {
                const noseSeg = getSegmentAtZ(ship.z + 4);
                const noseTile = getSupportTile(noseSeg, ship.x);
                if (noseTile !== 0) {
                    tileType = noseTile;
                }
            }

            // Check if reached Finish Wormhole Gate
            if (currentSegment.isFinish || tileType === 9) {
                nextStage();
                return;
            }

            // Check if falling through gap, colliding with platform walls, or safe landing
            if (ship.isFalling) {
                // Ya está cayendo al abismo: la caída es irreversible
                // Si la nave avanza hacia un segmento con plataforma sólida o vira hacia una pista:
                if (tileType !== 0 && ship.y < -1) {
                    handleShipCrash('¡IMPACTO CON PLATAFORMA!');
                    return;
                }
                // Si continúa cayendo en el vacío y supera el umbral visible bajo la pista:
                if (ship.y < -12) {
                    handleShipCrash('¡CAÍSTE AL VACÍO!');
                    return;
                }
            } else if (ship.y <= 0) {
                if (tileType === 0) {
                    // Entró a un HUECO / ABISMO sin saltar o cayó en él: caída irreversible
                    ship.onGround = false;
                    ship.isFalling = true;
                    ship.vy = Math.min(ship.vy, -120); // Impulso vertical hacia abajo
                } else {
                    // ATERRIZAJE EN PISTA SÓLIDA:
                    // Si en el instante anterior venía por encima del nivel de pista (prevY >= -2.5),
                    // aterriza limpiamente en y = 0 sin traspasar jamás la plataforma.
                    if (prevY < -2.5) {
                        handleShipCrash('¡IMPACTO CON PLATAFORMA!');
                        return;
                    }
                    const wasAirborne = !ship.onGround && ship.vy < -50;
                    ship.y = 0;
                    ship.vy = 0;
                    ship.onGround = true;
                    ship.isFalling = false;

                    if (wasAirborne) {
                        ship.squash = 0.80; // Landing squash impact
                        audio.playLand();
                        createLandingSparks();
                        // Al aterrizar, devolver suavemente la velocidad para dar tiempo y control al piloto
                        if (ship.boostTimer <= 0.2) {
                            ship.targetSpeed = cfg.baseSpeed;
                        }
                    }

                    // Interactive Pads: Plataforma de Salto (Tile 3) y Acelerador (Tile 2)
                    if (tileType === 2 || tileType === 3) {
                        ship.vy = 188; // Impulso vertical equilibrado: cruza el aro sin salir disparada al infinito
                        ship.y = 0.5;  // Despegue limpio sobre el nivel de pista
                        ship.onGround = false;
                        ship.squash = 1.35;
                        const jumpSpeed = Math.min(cfg.baseSpeed + 18, cfg.turboSpeed);
                        ship.speed = jumpSpeed; // Impulso frontal exacto para aterrizar con holgura
                        ship.targetSpeed = jumpSpeed;
                        ship.boostTimer = 0.85; // Se disipa al aterrizar en la nueva plataforma
                        audio.playJump();
                        broadcastSFX('boost');
                        addPopup('¡SALTO!', '#00f5d4');
                        createJumpPadSparks(getTrackCenterAtZ(ship.z) + ship.x, ship.y, ship.z);
                    }
                }
            }

            // Check Obstacle Cube Collision
            if (currentSegment.obstacle && currentSegment.obstacle.lane === laneIndex) {
                if (ship.y < 12) {
                    handleShipCrash('¡IMPACTO CON BLOQUE!');
                    return;
                }
            }
        } else if (ship.z > GameState.totalTrackLength) {
            nextStage();
            return;
        } else if (ship.y <= 0) {
            // Fuera de pista / límites del circuito
            ship.isFalling = true;
            if (ship.y < -12) {
                handleShipCrash('¡FUERA DE PISTA!');
                return;
            }
        }
    }

    // Engine sound modulation (once per rendered frame)
    audio.updateEngineSpeed(ship.speed / 220);

    // Check and animate Floating Score Rings
    for (let i = 0; i < GameState.track.length; i++) {
        const seg = GameState.track[i];
        if (!seg.ring) continue;

        // Animate collection shockwave
        if (seg.ring.collectAnim && seg.ring.collectAnim > 0) {
            seg.ring.collectAnim -= dt;
        }

        // Ring collision check (only if active and near the ship in Z)
        if (!seg.ring.collected && !ship.isCrashing) {
            const zMid = seg.z + SEGMENT_LENGTH / 2;
            const dz = Math.abs(ship.z - zMid);

            if (dz < 24) {
                const segCenterX = seg.x !== undefined ? seg.x : ((seg.xNear + seg.xFar) / 2 || 0);
                const ringWorldX = segCenterX + (seg.ring.x || 0);
                const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;
                const ringY = seg.ring.y || 26;
                const shipCenterY = ship.y + 2;
                const dist2D = Math.hypot(shipWorldX - ringWorldX, shipCenterY - ringY);

                if (dist2D <= seg.ring.radius + 14) {
                    seg.ring.collected = true;
                    seg.ring.collectAnim = 0.5;
                    const pts = seg.ring.points || 500;
                    GameState.score += pts;
                    audio.playRing();
                    addPopup(`¡ARO +${pts} PTS!`, '#ffe600');
                    createRingCollectSparks(ringWorldX, ringY, zMid);
                }
            }
        }
    }

    // Engine Exhaust & Wingtip Contrails
    createExhaustParticles();
    createWingtipTrails();
    updateAtmosphericParticles(dt);
    updateParticles(dt);
    updatePopups(dt);
    updateUI();
}

function createExhaustParticles() {
    const ship = GameState.ship;
    if (ship.isCrashing || ship.isFalling) return;
    const env = getStageEnv(GameState.stage);
    const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;

    for (let i = 0; i < 2; i++) {
        pushParticle({
            x: shipWorldX + (Math.random() - 0.5) * 4,
            y: ship.y + 2 + ship.hoverOffset,
            z: ship.z - 4,
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 4,
            vz: -ship.speed * 0.3,
            life: 0.22,
            color: ship.boostTimer > 0 ? '#ffb703' : (env.theme === 'mars' ? '#ff3700' : '#00d2ff'),
            size: ship.boostTimer > 0 ? 2.5 : 1.8
        });
    }
}

function createWingtipTrails() {
    const ship = GameState.ship;
    if (ship.isCrashing || ship.isFalling) return;
    if (Math.abs(ship.vx) > 35) {
        const env = getStageEnv(GameState.stage);
        const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;
        const tipX = ship.vx > 0 ? -12 : 12; // Outer wingtip streamer
        pushParticle({
            x: shipWorldX + tipX,
            y: ship.y + 1 + ship.hoverOffset,
            z: ship.z - 3,
            vx: (Math.random() - 0.5) * 4,
            vy: (Math.random() - 0.5) * 2,
            vz: -ship.speed * 0.25,
            life: 0.16,
            color: env.flankBorder,
            size: 1.2
        });
    }
}

function createLandingSparks() {
    const ship = GameState.ship;
    const env = getStageEnv(GameState.stage);
    const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;
    for (let i = 0; i < 10; i++) {
        const ang = Math.random() * Math.PI * 2;
        pushParticle({
            x: shipWorldX,
            y: 0.5,
            z: ship.z,
            vx: Math.cos(ang) * 35,
            vy: Math.random() * 20 + 10,
            vz: Math.sin(ang) * 35,
            life: 0.28,
            color: env.flankBorder,
            size: 1.5
        });
    }
}

function createJumpPadSparks(x, y, z) {
    for (let i = 0; i < 16; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 20 + Math.random() * 45;
        pushParticle({
            x: x + (Math.random() - 0.5) * 10,
            y: y + 2,
            z: z + (Math.random() - 0.5) * 8,
            vx: Math.cos(ang) * spd,
            vy: 45 + Math.random() * 65,
            vz: (Math.random() - 0.5) * 30,
            life: 0.45 + Math.random() * 0.35,
            color: Math.random() > 0.4 ? '#00f5d4' : '#ffffff',
            size: 2.2
        });
    }
}

function createRingCollectSparks(x, y, z) {
    for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const spd = 25 + Math.random() * 35;
        pushParticle({
            x: x + Math.cos(ang) * 12,
            y: y + Math.sin(ang) * 12,
            z: z,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd + 15,
            vz: (Math.random() - 0.5) * 40,
            life: 0.5 + Math.random() * 0.3,
            color: Math.random() > 0.4 ? '#ffe600' : '#ffffff',
            size: 2.2
        });
    }
}

function updateAtmosphericParticles(dt) {
    atmosphericParticles.forEach(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < 0) {
            p.y = HORIZON_Y;
            p.x = Math.random() * CANVAS_WIDTH;
        }
        if (p.x < 0) p.x = CANVAS_WIDTH;
        if (p.x > CANVAS_WIDTH) p.x = 0;
    });
}

function updateParticles(dt) {
    for (let i = GameState.particles.length - 1; i >= 0; i--) {
        const p = GameState.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.life -= dt;
        if (p.life <= 0) {
            GameState.particles.splice(i, 1);
        }
    }
}

function addPopup(text, color = '#ffea00') {
    GameState.popups.push({
        text,
        color,
        y: 80,
        alpha: 1.0,
        timer: 1.0
    });
}

function updatePopups(dt) {
    for (let i = GameState.popups.length - 1; i >= 0; i--) {
        const pop = GameState.popups[i];
        pop.timer -= dt;
        pop.y -= 8 * dt;
        pop.alpha = Math.max(0, pop.timer);
        if (pop.timer <= 0) {
            GameState.popups.splice(i, 1);
        }
    }
}

// ==========================================
// 🎨 Pseudo-3D Perspective Projection
// ==========================================
function project(x, y, z, cam) {
    const relZ = z - cam.z;
    if (relZ <= 2) return null; // Behind camera

    const scale = FOV / relZ;
    const sx = CANVAS_WIDTH / 2 + (x - cam.x) * scale;
    const sy = HORIZON_Y - (y - cam.y) * scale;

    return { x: sx, y: sy, scale, relZ };
}

// ==========================================
// 🖌️ Render Loop
// ==========================================
function render() {
    const env = getStageEnv(GameState.stage);

    // 1. Sky & Celestial Environment Rendering
    renderSkyAndCelestial(env);

    // 2. Stars & Atmospheric Embers
    renderStarsAndAtmosphere(env);

    // 3. Horizon Cyber Grid Glow
    ctx.strokeStyle = env.horizonGlow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, HORIZON_Y);
    ctx.lineTo(CANVAS_WIDTH, HORIZON_Y);
    ctx.stroke();

    ctx.strokeStyle = env.horizonLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HORIZON_Y);
    ctx.lineTo(CANVAS_WIDTH, HORIZON_Y);
    ctx.stroke();

    // Camera follow calculation with smooth vertical elevation & track curvature tracking
    const ship = GameState.ship;
    const cam = GameState.camera;
    cam.z = ship.z - 45;
    // Anclar el centro de curvatura de la cámara a la nave para que la nave permanezca centrada en su carril
    const camTrackX = getTrackCenterAtZ(ship.z);
    cam.x = camTrackX + ship.x * 0.45;
    cam.y = Math.max(22, (ship.y + ship.hoverOffset) * 0.35 + 28);

    // 4. Render Track Segments (11 Lanes with 2-Block Separation & 3D Cliff Slabs)
    const visibleMaxZ = cam.z + 520;
    const visibleMinZ = cam.z + 4;

    const visibleSegments = GameState.track.filter(seg => seg.z + seg.length >= visibleMinZ && seg.z <= visibleMaxZ);
    visibleSegments.sort((a, b) => b.z - a.z); // Back to front

    const SLAB_DEPTH = -6; // Thickness of the floating 3D platform slab
    const shipBelowTrack = ship.isFalling && ship.y < -0.5;
    let shipDrawnBelow = false;

    visibleSegments.forEach(seg => {
        if (shipBelowTrack && !shipDrawnBelow && seg.z <= ship.z) {
            if (!ship.isCrashing) {
                drawSpaceship(ship, cam);
            }
            shipDrawnBelow = true;
        }
        const zNear = seg.z;
        const zFar = seg.z + seg.length;
        const xNearCenter = seg.xNear !== undefined ? seg.xNear : (seg.x || 0);
        const xFarCenter = seg.xFar !== undefined ? seg.xFar : (seg.x || 0);

        for (let l = 0; l < LANES_COUNT; l++) {
            const tile = seg.tiles[l];
            const laneLeftNearX = xNearCenter - TRACK_WIDTH / 2 + l * LANE_WIDTH;
            const laneRightNearX = laneLeftNearX + LANE_WIDTH;
            const laneLeftFarX = xFarCenter - TRACK_WIDTH / 2 + l * LANE_WIDTH;
            const laneRightFarX = laneLeftFarX + LANE_WIDTH;

            const pNearL = project(laneLeftNearX, 0, zNear, cam);
            const pNearR = project(laneRightNearX, 0, zNear, cam);
            const pFarL = project(laneLeftFarX, 0, zFar, cam);
            const pFarR = project(laneRightFarX, 0, zFar, cam);

            if (!pNearL || !pNearR || !pFarL || !pFarR) continue;

            if (tile === 0) {
                // HUECO / GAP: Render glowing chasm abyss edges
                ctx.strokeStyle = env.abyssEdge;
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.moveTo(pNearL.x, pNearL.y);
                ctx.lineTo(pFarL.x, pFarL.y);
                ctx.stroke();
                continue;
            }

            // Render 3D Slab Drop-Off Walls (Platform Thickness)
            const pNearL_sub = project(laneLeftNearX, SLAB_DEPTH, zNear, cam);
            const pNearR_sub = project(laneRightNearX, SLAB_DEPTH, zNear, cam);
            const pFarL_sub = project(laneLeftFarX, SLAB_DEPTH, zFar, cam);
            const pFarR_sub = project(laneRightFarX, SLAB_DEPTH, zFar, cam);

            // Left drop-off wall if facing a gap or outer flank
            if ((l === 0 || seg.tiles[l - 1] === 0) && pNearL && pFarL && pNearL_sub && pFarL_sub) {
                ctx.fillStyle = env.slabColor;
                ctx.beginPath();
                ctx.moveTo(pNearL.x, pNearL.y);
                ctx.lineTo(pFarL.x, pFarL.y);
                ctx.lineTo(pFarL_sub.x, pFarL_sub.y);
                ctx.lineTo(pNearL_sub.x, pNearL_sub.y);
                ctx.closePath();
                ctx.fill();
            }

            // Right drop-off wall if facing a gap or outer flank
            if ((l === LANES_COUNT - 1 || seg.tiles[l + 1] === 0) && pNearR && pFarR && pNearR_sub && pFarR_sub) {
                ctx.fillStyle = env.slabColor;
                ctx.beginPath();
                ctx.moveTo(pNearR.x, pNearR.y);
                ctx.lineTo(pFarR.x, pFarR.y);
                ctx.lineTo(pFarR_sub.x, pFarR_sub.y);
                ctx.lineTo(pNearR_sub.x, pNearR_sub.y);
                ctx.closePath();
                ctx.fill();
            }

            // Solid Tile Top Surface Colors (High-contrast against environment)
            let fillColor = (Math.floor(seg.z / SEGMENT_LENGTH) + l) % 2 === 0 ? env.trackTile1 : env.trackTile2;
            let edgeColor = env.trackBorder;

            // Highlight outer flank platforms (lanes 0, 1 and 9, 10)
            if (l === 0 || l === 1 || l === LANES_COUNT - 2 || l === LANES_COUNT - 1) {
                edgeColor = env.flankBorder;
            }

            if (tile === 2 || tile === 3) {
                // Plataforma de Salto (Launch Pad)
                fillColor = '#00f5d4';
                edgeColor = '#ffffff';
            } else if (tile === 9) {
                // Finish Wormhole
                fillColor = '#3dff8a';
                edgeColor = '#ffffff';
            }

            // Draw Tile Top Polygon
            ctx.fillStyle = fillColor;
            ctx.beginPath();
            ctx.moveTo(pNearL.x, pNearL.y);
            ctx.lineTo(pNearR.x, pNearR.y);
            ctx.lineTo(pFarR.x, pFarR.y);
            ctx.lineTo(pFarL.x, pFarL.y);
            ctx.closePath();
            ctx.fill();

            // Glowing Tile Border
            ctx.strokeStyle = edgeColor;
            ctx.lineWidth = Math.max(0.7, pNearL.scale * 0.45);
            ctx.stroke();

            // Chevron Patterns on Plataforma de Salto
            if (tile === 2 || tile === 3) {
                const pMidFar = project((laneLeftFarX + laneRightFarX) / 2, 0, zFar - 6, cam);
                if (pMidFar) {
                    ctx.strokeStyle = '#051b17';
                    ctx.lineWidth = Math.max(1.2, pNearL.scale * 0.7);
                    ctx.beginPath();
                    ctx.moveTo(pNearL.x + (pNearR.x - pNearL.x) * 0.2, pNearL.y - 1);
                    ctx.lineTo(pMidFar.x, pMidFar.y);
                    ctx.lineTo(pNearR.x - (pNearR.x - pNearL.x) * 0.2, pNearR.y - 1);
                    ctx.stroke();
                }
            }
        }

        // Draw Obstacle Cubes on this segment
        if (seg.obstacle) {
            drawObstacleCube(seg, cam);
        }

        // Draw Floating Score Ring
        if (seg.ring) {
            drawFloatingRing(seg, cam);
        }

        // Draw Finish Wormhole Portal Ring
        if (seg.isFinish) {
            drawWormholePortal(seg, cam);
        }
    });

    // 5. Draw Projected Drop-Shadow
    drawShipShadow(ship, cam);

    // 6. Draw Spaceship (Delta Interceptor with dynamic roll, fins & thrusters)
    if (!ship.isCrashing && !shipDrawnBelow) {
        drawSpaceship(ship, cam);
    }

    // 7. Draw Particles (Exhaust, Sparks, Contrails)
    drawParticles(cam);

    // 8. HUD & UI Overlays
    renderHUD(env);
}

// Cached static sky & sun gradients (avoid per-frame gradient allocations)
const cachedSkyGradients = {};
let cachedSunGradient = null;

function getSkyGradient(env) {
    if (!cachedSkyGradients[env.theme]) {
        const grad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 15);
        grad.addColorStop(0, env.skyTop);
        grad.addColorStop(0.65, env.skyMid);
        grad.addColorStop(1, env.skyBottom);
        cachedSkyGradients[env.theme] = grad;
    }
    return cachedSkyGradients[env.theme];
}

// Draw Distinct Celestial Objects & Sky by Environment
function renderSkyAndCelestial(env) {
    ctx.fillStyle = getSkyGradient(env);
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const camParallaxX = -((GameState.camera.x || 0) * 0.08);

    if (env.theme === 'lunar') {
        // Level 1: Crescent Moon & Orbital Space Station
        ctx.fillStyle = '#eafff2';
        ctx.beginPath();
        ctx.arc(155 + camParallaxX, 22, 12, 0, Math.PI * 2);
        ctx.fill();
        // Moon Crater shadow
        ctx.fillStyle = env.skyMid;
        ctx.beginPath();
        ctx.arc(151 + camParallaxX, 20, 11, 0, Math.PI * 2);
        ctx.fill();

        // Orbital space station
        ctx.fillStyle = '#00d2ff';
        ctx.fillRect(45 + camParallaxX, 28, 8, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(48 + camParallaxX, 26, 2, 6);
        // Blinking beacon
        if (Math.sin(performance.now() * 0.006) > 0) {
            ctx.fillStyle = '#ff4d6d';
            ctx.fillRect(48 + camParallaxX, 25, 2, 1);
        }
    } else if (env.theme === 'mars') {
        // Level 2: Jagged Volcanic Mountain Ridges & Giant Phobos Moon
        ctx.fillStyle = '#24060d';
        ctx.beginPath();
        ctx.moveTo(0, HORIZON_Y);
        ctx.lineTo(25 + camParallaxX * 0.5, 52);
        ctx.lineTo(55 + camParallaxX * 0.5, HORIZON_Y);
        ctx.lineTo(95 + camParallaxX * 0.5, 48);
        ctx.lineTo(135 + camParallaxX * 0.5, HORIZON_Y);
        ctx.lineTo(170 + camParallaxX * 0.5, 50);
        ctx.lineTo(CANVAS_WIDTH, HORIZON_Y);
        ctx.closePath();
        ctx.fill();

        // Giant Red Moon Phobos
        ctx.fillStyle = '#872418';
        ctx.beginPath();
        ctx.arc(52 + camParallaxX, 26, 16, 0, Math.PI * 2);
        ctx.fill();
        // Phobos craters
        ctx.fillStyle = '#5c130b';
        ctx.beginPath();
        ctx.arc(48 + camParallaxX, 22, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(58 + camParallaxX, 30, 3, 0, Math.PI * 2);
        ctx.fill();

        // Small moon Deimos
        ctx.fillStyle = '#ff8500';
        ctx.beginPath();
        ctx.arc(162 + camParallaxX, 18, 3.5, 0, Math.PI * 2);
        ctx.fill();
    } else if (env.theme === 'jade') {
        // Level 3: Toxic Aurora Clouds & Ringed Planet
        ctx.fillStyle = 'rgba(57, 255, 20, 0.07)';
        ctx.beginPath();
        ctx.ellipse(CANVAS_WIDTH / 2 + camParallaxX * 0.4, 25, 80, 18, -0.1, 0, Math.PI * 2);
        ctx.fill();

        // Ringed Gas Giant
        ctx.fillStyle = '#175432';
        ctx.beginPath();
        ctx.arc(145 + camParallaxX, 26, 14, 0, Math.PI * 2);
        ctx.fill();

        // Planet Neon Rings
        ctx.strokeStyle = '#39ff14';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(145 + camParallaxX, 26, 26, 6, -0.3, 0, Math.PI * 2);
        ctx.stroke();
    } else if (env.theme === 'synthwave') {
        // Level 4: Giant 80s Striped Retro Sun
        const sunX = CANVAS_WIDTH / 2 + camParallaxX;
        const sunY = 48;
        const sunR = 22;

        if (!cachedSunGradient) {
            cachedSunGradient = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
            cachedSunGradient.addColorStop(0, '#ffe600');
            cachedSunGradient.addColorStop(1, '#ff007f');
        }
        ctx.fillStyle = cachedSunGradient;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();

        // Retro scanline blinds across the sun
        ctx.fillStyle = env.skyBottom;
        for (let b = 0; b < 6; b++) {
            const barY = sunY + b * 3.5;
            const barH = 1 + b * 0.4;
            ctx.fillRect(sunX - sunR - 2, barY, (sunR + 2) * 2, barH);
        }
    }
}

function renderStarsAndAtmosphere(env) {
    // Stars
    stars.forEach(s => {
        ctx.fillStyle = env.starsColor[s.colorIndex % env.starsColor.length];
        ctx.fillRect(s.x, s.y, s.size, s.size);
    });

    // Floating Atmospheric Particles (Embers on Mars, Spores on Jade)
    atmosphericParticles.forEach(p => {
        ctx.fillStyle = env.theme === 'mars' ? `rgba(255, 110, 0, ${p.alpha})` : `rgba(57, 255, 20, ${p.alpha})`;
        ctx.fillRect(p.x, p.y, p.size, p.size);
    });
}

// Draw 3D Extruded Obstacle Block
function drawObstacleCube(seg, cam) {
    const segCenterX = seg.x !== undefined ? seg.x : ((seg.xNear + seg.xFar) / 2 || 0);
    const laneX = segCenterX - TRACK_WIDTH / 2 + seg.obstacle.lane * LANE_WIDTH + LANE_WIDTH / 2;
    const zMid = seg.z + SEGMENT_LENGTH / 2;
    const h = 14;
    const hw = 4.8;

    const bNearL = project(laneX - hw, 0, zMid - 4, cam);
    const bNearR = project(laneX + hw, 0, zMid - 4, cam);
    const tNearL = project(laneX - hw, h, zMid - 4, cam);
    const tNearR = project(laneX + hw, h, zMid - 4, cam);

    const tFarL = project(laneX - hw, h, zMid + 4, cam);
    const tFarR = project(laneX + hw, h, zMid + 4, cam);

    if (!bNearL || !bNearR || !tNearL || !tNearR) return;

    // Front Face
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.moveTo(bNearL.x, bNearL.y);
    ctx.lineTo(bNearR.x, bNearR.y);
    ctx.lineTo(tNearR.x, tNearR.y);
    ctx.lineTo(tNearL.x, tNearL.y);
    ctx.closePath();
    ctx.fill();

    // Top Face
    if (tFarL && tFarR) {
        ctx.fillStyle = '#ff758f';
        ctx.beginPath();
        ctx.moveTo(tNearL.x, tNearL.y);
        ctx.lineTo(tNearR.x, tNearR.y);
        ctx.lineTo(tFarR.x, tFarR.y);
        ctx.lineTo(tFarL.x, tFarL.y);
        ctx.closePath();
        ctx.fill();
    }

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
}

// Draw Finish Wormhole Gate
function drawWormholePortal(seg, cam) {
    const zGate = seg.z + SEGMENT_LENGTH / 2;
    const segCenterX = seg.x !== undefined ? seg.x : ((seg.xNear + seg.xFar) / 2 || 0);
    const pCenter = project(segCenterX, 24, zGate, cam);
    if (!pCenter) return;

    const radius = 38 * pCenter.scale;
    const pulse = Math.sin(performance.now() * 0.008) * 4;

    ctx.strokeStyle = '#3dff8a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pCenter.x, pCenter.y, Math.max(6, radius + pulse), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(61, 255, 138, 0.2)';
    ctx.fill();
}

// Draw 3D Floating Score Ring
function drawFloatingRing(seg, cam) {
    const ring = seg.ring;
    if (!ring) return;

    const zMid = seg.z + SEGMENT_LENGTH / 2;
    const segCenterX = seg.x !== undefined ? seg.x : ((seg.xNear + seg.xFar) / 2 || 0);
    const ringY = (ring.y !== undefined) ? ring.y : 26;
    const pCenter = project(segCenterX + (ring.x || 0), ringY, zMid, cam);
    if (!pCenter) return;

    const scale = pCenter.scale;
    const ringRadius = (ring.radius !== undefined) ? ring.radius : 18;
    const r = ringRadius * scale;
    if (r < 2) return;

    const time = performance.now() * 0.005;

    if (ring.collected) {
        // Onda expansiva al recolectar
        if (ring.collectAnim && ring.collectAnim > 0) {
            const expR = r + (1.0 - ring.collectAnim / 0.5) * 25 * scale;
            const alpha = Math.max(0, ring.collectAnim / 0.5);
            ctx.strokeStyle = `rgba(255, 230, 0, ${alpha * 0.8})`;
            ctx.lineWidth = Math.max(1, 3 * scale);
            ctx.beginPath();
            ctx.arc(pCenter.x, pCenter.y, expR, 0, Math.PI * 2);
            ctx.stroke();
        } else {
            // Silueta recolectada translúcida tenue
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.lineWidth = Math.max(0.8, 1.2 * scale);
            ctx.beginPath();
            ctx.arc(pCenter.x, pCenter.y, r, 0, Math.PI * 2);
            ctx.stroke();
        }
        return;
    }

    // ARO ACTIVO NEÓN DORADO
    // 1. Aura resplandeciente exterior
    const pulse = Math.sin(time * 3) * 0.12 + 1.0;
    ctx.strokeStyle = 'rgba(255, 230, 0, 0.35)';
    ctx.lineWidth = Math.max(2.5, 6 * scale * pulse);
    ctx.beginPath();
    ctx.arc(pCenter.x, pCenter.y, r * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Anillo de energía exterior
    ctx.strokeStyle = '#ffe600';
    ctx.lineWidth = Math.max(1.8, 3.8 * scale);
    ctx.beginPath();
    ctx.arc(pCenter.x, pCenter.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Anillo de brillo interior blanco
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.8, 1.6 * scale);
    ctx.beginPath();
    ctx.arc(pCenter.x, pCenter.y, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Cristales giratorios de energía en los 4 polos
    for (let k = 0; k < 4; k++) {
        const theta = time * 2.5 + k * (Math.PI / 2);
        const ox = pCenter.x + Math.cos(theta) * r;
        const oy = pCenter.y + Math.sin(theta) * r;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox, oy, Math.max(1.2, 2.5 * scale), 0, Math.PI * 2);
        ctx.fill();
    }

    // 5. Etiqueta de puntos flotante en el centro del aro (sombra 1px rápida sin shadowBlur)
    if (scale > 0.35 && scale < 2.5) {
        const ptsText = `+${ring.points || 500}`;
        const fontSize = Math.max(5, Math.min(8, Math.round(5 * scale)));
        ctx.font = `${fontSize}px 'Press Start 2P', monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText(ptsText, pCenter.x + 1, pCenter.y + 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ptsText, pCenter.x, pCenter.y);
    }
}

// Projected Drop-Shadow Under Spaceship
function drawShipShadow(ship, cam) {
    if (ship.isFalling || ship.isCrashing) return;

    const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;
    const pShadow = project(shipWorldX, 0, ship.z, cam);
    if (!pShadow) return;

    const shadowW = 14 * pShadow.scale;
    const shadowH = 4.5 * pShadow.scale;
    const alpha = Math.max(0.1, 0.65 - (ship.y / 60));

    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(pShadow.x, pShadow.y, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
}

// Draw Player's Spaceship with Non-Linear Movement, Stabilizers & Asymmetric Thrusters
function drawSpaceship(ship, cam) {
    const shipWorldX = getTrackCenterAtZ(ship.z) + ship.x;
    const p = project(shipWorldX, ship.y + ship.hoverOffset, ship.z, cam);
    if (!p) return;

    const scale = p.scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.roll);

    // Apply squash & stretch
    const squashX = 1 / Math.sqrt(ship.squash || 1.0);
    const squashY = ship.squash || 1.0;
    ctx.scale(squashX, squashY);

    const w = 19 * scale;
    const h = 12 * scale;
    const env = getStageEnv(GameState.stage);

    // 1. Aerodynamic Delta Wings
    ctx.fillStyle = '#162b3d';
    ctx.beginPath();
    ctx.moveTo(ship.yaw * w, -h * 0.65);       // Nose with yaw deflection
    ctx.lineTo(w, h * 0.42);                  // Right wingtip
    ctx.lineTo(w * 0.45, h * 0.22);           // Right inner fold
    ctx.lineTo(0, h * 0.12);                  // Center engine notch
    ctx.lineTo(-w * 0.45, h * 0.22);          // Left inner fold
    ctx.lineTo(-w, h * 0.42);                 // Left wingtip
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = env.trackBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 2. Fuselage Center Hull
    ctx.fillStyle = '#264a66';
    ctx.beginPath();
    ctx.moveTo(ship.yaw * w, -h * 0.88);
    ctx.lineTo(w * 0.32, h * 0.12);
    ctx.lineTo(-w * 0.32, h * 0.12);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#eafff2';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 3. Twin Vertical Stabilizer Fins (tilt dynamically with roll)
    const finTilt = ship.roll * 0.8;
    // Left fin
    ctx.fillStyle = '#10202e';
    ctx.beginPath();
    ctx.moveTo(-w * 0.38, h * 0.15);
    ctx.lineTo(-w * 0.32 - finTilt * 4, -h * 0.15);
    ctx.lineTo(-w * 0.26, h * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = env.trackBorder;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Right fin
    ctx.fillStyle = '#10202e';
    ctx.beginPath();
    ctx.moveTo(w * 0.26, h * 0.15);
    ctx.lineTo(w * 0.32 - finTilt * 4, -h * 0.15);
    ctx.lineTo(w * 0.38, h * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = env.trackBorder;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // 4. Neon Cockpit Canopy with Specular Glint
    ctx.fillStyle = env.trackBorder;
    ctx.beginPath();
    ctx.ellipse(ship.yaw * w * 0.5, -h * 0.25, w * 0.14, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ship.yaw * w * 0.5 - w * 0.05, -h * 0.38, 1.6, 2.5);

    // 5. Twin Asymmetric Plasma Thruster Flames
    const turnFactor = ship.vx / 115; // -1 to +1
    const baseFlame = (ship.boostTimer > 0 ? 14 : 7) + Math.sin(performance.now() * 0.05) * 2;
    const leftFlame = Math.max(3, baseFlame * (1 + turnFactor * 0.55));
    const rightFlame = Math.max(3, baseFlame * (1 - turnFactor * 0.55));
    const flameColor = ship.boostTimer > 0 ? '#ffb703' : (env.theme === 'mars' ? '#ff3700' : '#00d2ff');
    const coreFlameColor = '#ffffff';

    // Left Thruster Flame
    ctx.fillStyle = flameColor;
    ctx.beginPath();
    ctx.moveTo(-w * 0.25, h * 0.15);
    ctx.lineTo(-w * 0.15, h * 0.15);
    ctx.lineTo(-w * 0.2, h * 0.15 + leftFlame);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = coreFlameColor;
    ctx.beginPath();
    ctx.moveTo(-w * 0.23, h * 0.15);
    ctx.lineTo(-w * 0.17, h * 0.15);
    ctx.lineTo(-w * 0.2, h * 0.15 + leftFlame * 0.5);
    ctx.closePath();
    ctx.fill();

    // Right Thruster Flame
    ctx.fillStyle = flameColor;
    ctx.beginPath();
    ctx.moveTo(w * 0.15, h * 0.15);
    ctx.lineTo(w * 0.25, h * 0.15);
    ctx.lineTo(w * 0.2, h * 0.15 + rightFlame);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = coreFlameColor;
    ctx.beginPath();
    ctx.moveTo(w * 0.17, h * 0.15);
    ctx.lineTo(w * 0.23, h * 0.15);
    ctx.lineTo(w * 0.2, h * 0.15 + rightFlame * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
}

function drawParticles(cam) {
    GameState.particles.forEach(p => {
        const proj = project(p.x, p.y, p.z, cam);
        if (proj) {
            ctx.fillStyle = p.color;
            const size = Math.max(1, p.size * proj.scale);
            ctx.fillRect(proj.x - size / 2, proj.y - size / 2, size, size);
        }
    });
}

function renderHUD(env) {
    const cfg = getStageConfig(GameState.stage);

    // Stage Intro Banner with Level & Difficulty
    if (GameState.stageIntroTimer > 0) {
        ctx.font = '9px "Press Start 2P", monospace';
        ctx.fillStyle = env.trackBorder;
        ctx.textAlign = 'center';
        ctx.fillText(`NIVEL ${GameState.stage}`, CANVAS_WIDTH / 2, 58);

        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(env.name, CANVAS_WIDTH / 2, 70);

        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillStyle = cfg.diffColor;
        ctx.fillText(`DIFICULTAD: ${cfg.diffName}`, CANVAS_WIDTH / 2, 82);

        ctx.fillStyle = '#ffea00';
        ctx.font = '6px "Press Start 2P", monospace';
        ctx.fillText(cfg.desc.toUpperCase(), CANVAS_WIDTH / 2, 94);
        ctx.textAlign = 'start';
    }

    // Floating Text Popups
    GameState.popups.forEach(pop => {
        ctx.save();
        ctx.globalAlpha = pop.alpha;
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillStyle = pop.color;
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, CANVAS_WIDTH / 2, pop.y);
        ctx.restore();
    });

    // Runway Distance Progress Bar at Bottom
    const progress = Math.min(1, GameState.ship.z / GameState.totalTrackLength);
    const barW = 100;
    const barX = (CANVAS_WIDTH - barW) / 2;
    const barY = CANVAS_HEIGHT - 6;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(barX, barY, barW, 3);
    ctx.fillStyle = env.trackBorder;
    ctx.fillRect(barX, barY, barW * progress, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(barX + barW * progress - 1, barY - 1, 2, 5);
}

const _hudCache = {
    score: '',
    highScore: '',
    lives: '',
    stage: '',
    speed: '',
    nick: '',
    nickColor: null
};

function updateUI() {
    const scoreText = `SCORE: ${GameState.score.toString().padStart(4, '0')}`;
    if (scoreElement && _hudCache.score !== scoreText) {
        _hudCache.score = scoreText;
        scoreElement.textContent = scoreText;
    }
    const highScoreText = `HI: ${GameState.highScore.toString().padStart(4, '0')}`;
    if (highScoreElement && _hudCache.highScore !== highScoreText) {
        _hudCache.highScore = highScoreText;
        highScoreElement.textContent = highScoreText;
    }
    const livesText = String(GameState.lives);
    if (livesCountElement && _hudCache.lives !== livesText) {
        _hudCache.lives = livesText;
        livesCountElement.textContent = livesText;
    }
    const stageText = String(GameState.stage);
    if (levelCountElement && _hudCache.stage !== stageText) {
        _hudCache.stage = stageText;
        levelCountElement.textContent = stageText;
    }
    const speedText = `KM/H: ${Math.floor(GameState.ship.speed * 1.5)}`;
    if (speedMeterElement && _hudCache.speed !== speedText) {
        _hudCache.speed = speedText;
        speedMeterElement.textContent = speedText;
    }
    if (playerNickElement) {
        const nickText = GameState.isDemo
            ? 'PLAYER: DEMO'
            : `PLAYER: ${(GameState.currentNickname || 'PILOT').toUpperCase().substring(0, 8)}`;
        const nickColor = GameState.isDemo ? 'var(--amber)' : '';
        if (_hudCache.nick !== nickText) {
            _hudCache.nick = nickText;
            playerNickElement.textContent = nickText;
        }
        if (_hudCache.nickColor !== nickColor) {
            _hudCache.nickColor = nickColor;
            playerNickElement.style.color = nickColor;
        }
    }
}

// ==========================================
// 🔁 Game Loop & Lifecycle
// ==========================================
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
    render();
}

// ==========================================
// 🏆 Hall of Fame
// ==========================================
function loadRanking() {
    try {
        const ranking = JSON.parse(localStorage.getItem('skyroads-ranking')) || [];
        const top5 = ranking.slice(0, 5);
        if (top5.length > 0) {
            GameState.highScore = top5[0].score;
            updateUI();
        }
        displayRanking(ranking);

        if (window.parent && window.parent !== window) {
            try {
                window.parent.postMessage({
                    type: 'RANKING_UPDATE',
                    slug: 'skyroads',
                    ranking: top5
                }, '*');
            } catch (_) {}
        }
    } catch (e) {}
}

function saveScore(nickname, score) {
    if (score === 0) return;
    try {
        let ranking = JSON.parse(localStorage.getItem('skyroads-ranking')) || [];
        ranking = ranking.filter(entry => !(entry.name === nickname && entry.score < score));
        if (!ranking.some(entry => entry.name === nickname && entry.score === score)) {
            ranking.push({ name: nickname, score: score, date: new Date().toLocaleDateString() });
        }
        ranking.sort((a, b) => b.score - a.score);
        ranking = ranking.slice(0, 5);
        localStorage.setItem('skyroads-ranking', JSON.stringify(ranking));
        loadRanking();
    } catch (e) {}
}

function displayRanking(ranking) {
    if (rankingList) {
        rankingList.innerHTML = ranking.slice(0, 5).map((entry, idx) => `
            <li>
                <span class="rank">${idx + 1}.</span>
                <span class="nick">${entry.name.toUpperCase().substring(0, 10)}</span>
                <span class="score">${entry.score.toString().padStart(4, '0')}</span>
            </li>
        `).join('');
    }
    if (videoRankingList) {
        videoRankingList.innerHTML = ranking.slice(0, 5).map((entry, idx) => `
            <li>
                <span>${idx + 1}. ${entry.name.toUpperCase()}</span>
                <span>${entry.score.toString().padStart(4, '0')}</span>
            </li>
        `).join('');
    }
}

// ==========================================
// 📡 WebRTC Signaling & Handshake
// ==========================================
const peerConnections = new Map();
const dataChannels = new Map();
let socket = null;

function getControlUrl() {
    const baseUrl = CONFIG.CONTROL_URL || 'https://controllers.myplayad.com/skyroads';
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
    const roomSpan = document.getElementById('room-id');
    if (roomSpan) roomSpan.textContent = `ID: ${GameState.roomId}`;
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

function connectSignaling() {
    updateQrCode();
    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const serverUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
        socket.send(JSON.stringify({
            type: 'register',
            role: 'host',
            roomId: GameState.roomId,
            maxPlayers: CONFIG.MAX_PLAYERS || 1
        }));
        updateQrCode();
    };

    socket.onmessage = async (event) => {
        try {
            const data = JSON.parse(event.data);
            const playerId = data.playerId;

            if (data.type === 'offer') {
                const pc = new RTCPeerConnection(getIceConfig());
                peerConnections.set(playerId, pc);
                pc._pendingCandidates = [];

                pc.ondatachannel = (e) => {
                    const dc = e.channel;
                    dataChannels.set(playerId, dc);
                    setupDataChannel(dc, playerId);
                };

                pc.onicecandidate = (e) => {
                    if (e.candidate && socket && socket.readyState === WebSocket.OPEN) {
                        socket.send(JSON.stringify({
                            type: 'candidate',
                            candidate: e.candidate,
                            playerId: playerId,
                            roomId: GameState.roomId
                        }));
                    }
                };

                pc.oniceconnectionstatechange = () => {
                    const state = pc.iceConnectionState;
                    if (state === 'disconnected' || state === 'failed' || state === 'closed') {
                        handleControllerDisconnect(playerId, true);
                    }
                };

                pc.onconnectionstatechange = () => {
                    const state = pc.connectionState;
                    if (state === 'disconnected' || state === 'failed' || state === 'closed') {
                        handleControllerDisconnect(playerId, true);
                    }
                };

                const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                await pc.setRemoteDescription(new RTCSessionDescription({
                    type: 'offer',
                    sdp: sdp
                }));

                while (pc._pendingCandidates && pc._pendingCandidates.length > 0) {
                    try {
                        await pc.addIceCandidate(new RTCIceCandidate(pc._pendingCandidates.shift()));
                    } catch (_) {}
                }

                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);

                if (socket && socket.readyState === WebSocket.OPEN) {
                    socket.send(JSON.stringify({
                        type: 'answer',
                        sdp: answer.sdp,
                        playerId: playerId,
                        roomId: GameState.roomId
                    }));
                }
            } else if (data.type === 'candidate') {
                const pc = peerConnections.get(playerId);
                if (pc && data.candidate) {
                    if (pc.remoteDescription) {
                        try {
                            await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                        } catch (_) {}
                    } else if (pc._pendingCandidates) {
                        pc._pendingCandidates.push(data.candidate);
                    }
                }
            } else if (data.type === 'controller_connected') {
                waitingOverlay.classList.add('hidden');
            } else if (data.type === 'controller_disconnected') {
                const targetId = data.playerId || playerId;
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
            console.error('Error procesando señalización:', err);
        }
    };

    socket.onclose = () => setTimeout(connectSignaling, 3000);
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

let adVideoPromise = null;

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

    let adAbortedEarly = false;
    window._abortCurrentAd = () => {
        adAbortedEarly = true;
        if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        if (window.parent && window.parent !== window) {
            try { window.parent.postMessage({ type: 'GAME_AD_END' }, '*'); } catch (_) {}
        }
    };

    const startDirectlyWithoutAd = () => {
        if (adAbortedEarly) return;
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

    const startAdPlayback = (videoUrl) => {
        if (adAbortedEarly) return;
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

        // Avisar a la pantalla principal para pausar el reproductor lateral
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

            // Reanudar reproductor lateral
            if (window.parent && window.parent !== window) {
                try { window.parent.postMessage({ type: 'GAME_AD_END' }, '*'); } catch (_) {}
            }

            // Avisar a los celulares que el juego empezó (activar controles)
            broadcastToControllers({ type: 'game_start' });

            // Iniciar la partida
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
        if (adAbortedEarly) return;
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
        if (GameState._gameOverTimeout) {
            clearTimeout(GameState._gameOverTimeout);
            GameState._gameOverTimeout = null;
        }
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
        const videoOverlay = document.getElementById('video-ranking-overlay');
        if (videoOverlay) videoOverlay.classList.add('hidden');

        // Silenciar drone del motor antes de volver al modo atracción
        if (audio && audio.engineGain && audio.ctx) {
            try {
                audio.engineGain.gain.cancelScheduledValues(audio.ctx.currentTime);
                audio.engineGain.gain.setValueAtTime(0, audio.ctx.currentTime);
            } catch (_) {}
        }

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
                    maxPlayers: CONFIG.MAX_PLAYERS || 1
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

function setupDataChannel(dc, senderId) {
    dc.onopen = () => {
        dc._lastSeen = Date.now();
        if (waitingOverlay) waitingOverlay.classList.add('hidden');
    };

    dc.onclose = () => {
        handleControllerDisconnect(senderId, true);
    };

    dc.onmessage = (event) => {
        dc._lastSeen = Date.now();
        try {
            const data = JSON.parse(event.data);
            if (data.type === 'ping' || data.type === 'ad_heartbeat_ack') return;
            if (data.type === 'leave') {
                handleControllerDisconnect(senderId, true);
                return;
            }
            if (data.type === 'join' || data.type === 'nickname') {
                GameState.currentNickname = data.nickname || data.value || 'Pilot';
                updateUI();
                playPreGameAdThenStart(GameState.currentNickname, () => {
                    startNewGame();
                });
                return;
            }
            if (GameState.adPlaying || GameState.paused || GameState.isDemo) return;
            if (data.type === 'input') {
                if (typeof data.x === 'number') {
                    GameState.ship.targetVx = data.x * 115;
                }
            } else if (data.action === 'JUMP') {
                if (GameState.running && !GameState.gameOver && GameState.stageIntroTimer <= 0) {
                    requestJump();
                }
            } else if (data.action === 'JUMP_RELEASE') {
                releaseJump();
            } else if (data.action === 'BOOST') {
                const cfg = getStageConfig(GameState.stage);
                GameState.ship.targetSpeed = cfg.turboSpeed;
            } else if (data.action === 'NORMAL_SPEED') {
                const cfg = getStageConfig(GameState.stage);
                GameState.ship.targetSpeed = cfg.baseSpeed;
            } else if (data.action === 'BRAKE') {
                const cfg = getStageConfig(GameState.stage);
                GameState.ship.targetSpeed = cfg.brakeSpeed;
            }
        } catch (err) {}
    };
}

// ==========================================
// ⌨️ Keyboard Controls (Single-Click Discrete Jump)
// ==========================================
window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();

    // Saltar publicidad durante pruebas de teclado si está activa; bloquear el resto de entradas
    if (GameState.adPlaying) {
        if ([' ', 'enter', 'escape'].includes(key)) {
            if (typeof window._finishCurrentAd === 'function') {
                window._finishCurrentAd();
            }
        }
        return;
    }

    audio.init();

    if (['arrowup', 'w', ' ', 'arrowleft', 'a', 'arrowright', 'd', 'enter'].includes(key)) {
        if (GameState.isDemo || !GameState.running || GameState.gameOver) {
            GameState.currentNickname = 'PILOT';
            playPreGameAdThenStart('PILOT', () => startNewGame());
            return;
        }
    }

    if (key === 'arrowleft' || key === 'a') {
        keys.left = true;
    } else if (key === 'arrowright' || key === 'd') {
        keys.right = true;
    } else if (key === ' ' || key === 'arrowup' || key === 'w') {
        // Ignore native key auto-repeat when held down!
        if (e.repeat) return;
        if (!jumpKeyHeld) {
            jumpKeyHeld = true;
            if (GameState.running && !GameState.gameOver && GameState.stageIntroTimer <= 0) {
                requestJump();
            }
        }
    } else if (key === 'shift' || key === 'e') {
        keys.turbo = true;
    } else if (key === 'arrowdown' || key === 's') {
        keys.down = true;
    }
    updateKeyInputs();
});

window.addEventListener('keyup', (e) => {
    if (GameState.adPlaying || GameState.isDemo) return;
    const key = e.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') {
        keys.left = false;
    } else if (key === 'arrowright' || key === 'd') {
        keys.right = false;
    } else if (key === ' ' || key === 'arrowup' || key === 'w') {
        keys.jump = false;
        releaseJump(); // Reset single-click trigger so next keydown can jump again!
    } else if (key === 'shift' || key === 'e') {
        keys.turbo = false;
    } else if (key === 'arrowdown' || key === 's') {
        keys.down = false;
    }
    updateKeyInputs();
});

mainScreen.addEventListener('click', () => {
    if (GameState.adPlaying) return;
    audio.init();
    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        GameState.currentNickname = 'PILOT';
        playPreGameAdThenStart('PILOT', () => startNewGame());
    }
});

// ==========================================
// 📐 AutoScale Multi-Stage Engine
// ==========================================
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

function initDomAndAttract() {
    updateQrCode();
    autoScale();
    loadRanking();
    if (!GameState.isDemo && !GameState.running && !GameState.adPlaying) {
        startAttractMode();
    }

    const audioToggleBtn = document.getElementById('audio-toggle-btn');
    if (audioToggleBtn && !audioToggleBtn._boundClick) {
        audioToggleBtn._boundClick = true;
        audioToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            if (!audio.ctx) audio.init();
            else audio.resume();
        });
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel && !qrPanel._boundClick) {
        qrPanel._boundClick = true;
        qrPanel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            audio.init();
            GameState.currentNickname = 'PILOT';
            playPreGameAdThenStart('PILOT', () => startNewGame());
        });
    }
}

// ==========================================
// 🚀 Initial Launch
// ==========================================
startAttractMode();
loadRanking();
updateUI();
updateQrCode();
autoScale();
render();
requestAnimationFrame(gameLoop);
connectSignaling();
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
    if (!GameState.running && !GameState.isDemo && !GameState.adPlaying) {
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
    if (e.data.type === 'GET_RANKING') loadRanking();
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
