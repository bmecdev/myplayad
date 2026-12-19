// Pacman Clon Retro Arcade - MyPlayAd
// El Comecocos en el Laberinto vs Los 4 Fantasmas (Canvas 200x160)

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const playerNickElement = document.getElementById('player-nick');
const livesCountElement = document.getElementById('lives-count');
const gameOverOverlay = document.getElementById('game-over-overlay');
const waitingOverlay = document.getElementById('waiting-overlay');
const mainScreen = document.getElementById('main-screen');
const rankingList = document.getElementById('ranking-list');
const videoRankingList = document.getElementById('video-ranking-list');
const qrContainer = document.getElementById('qrcode');
const iceRouteElement = document.getElementById('ice-route');
const mpHudBar = document.getElementById('mp-hud-bar');
const lobbyPanel = document.getElementById('lobby-panel');
const lobbySlotsEl = document.getElementById('lobby-slots');
const lobbyCountdownBadge = document.getElementById('lobby-countdown-badge');
const attractBanner = document.getElementById('attract-banner');
const mpPodium = document.getElementById('mp-podium');
const mpPodiumList = document.getElementById('mp-podium-list');
const gameOverTitle = document.getElementById('game-over-title');

const adVideoOverlay = document.getElementById('ad-video-overlay');
const adVideoPlayer = document.getElementById('ad-video-player');
const adCountdown = document.getElementById('ad-countdown');
const adPilotName = document.getElementById('ad-pilot-name');
let cachedAdVideoUrl = null;
let adVideoPromise = null;

// Paleta Oficial 1-4P (Pac-Man Multijugador)
const PLAYER_COLORS = ['#ffdf2b', '#3dff8a', '#00e5ff', '#ff4d94'];
const PLAYER_LABELS = ['P1', 'P2', 'P3', 'P4'];
const PLAYER_SPAWNS = [
    { col: 12, row: 14, dirX: -1, dirY: 0 }, // P1: spawn clásico inferior-centro
    { col: 12, row: 18, dirX: 1, dirY: 0 },  // P2: corredor inferior simétrico
    { col: 5, row: 4, dirX: 1, dirY: 0 },    // P3: corredor superior-izquierdo
    { col: 19, row: 4, dirX: -1, dirY: 0 }   // P4: corredor superior-derecho
];

// WebRTC State (Declarado al inicio para acceso global en broadcastSFX)
const peerConnections = new Map();
const dataChannels = new Map();
const pendingCandidates = new Map();
const lobbyPlayers = new Map();
let socket = null;

const CANVAS_WIDTH = 200;
const CANVAS_HEIGHT = 160;
const TILE_SIZE = 8;
const COLS = 25;
const ROWS = 20;

// ==========================================
// 🔊 Retro Arcade Web Audio API Synthesizer
// ==========================================
class PacmanAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.wakaStep = false;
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
                this.masterGain.gain.setValueAtTime(0.38, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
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
                this.masterGain.gain.setValueAtTime(this.adMuted ? 0 : 0.38, now);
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

    playChomp() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('chomp');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            this.wakaStep = !this.wakaStep;
            const freq = this.wakaStep ? 260 : 340;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.05);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.05);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.05);
        } catch (e) {}
    }

    playPowerChomp() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('powerPellet');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(420, t);
            osc.frequency.exponentialRampToValueAtTime(840, t + 0.12);
            gain.gain.setValueAtTime(0.28, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.12);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.12);
        } catch (e) {}
    }

    playCatchBear() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('catchBear');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            // Crunchy arcade victory tag
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.exponentialRampToValueAtTime(1100, t + 0.16);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.16);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.16);
        } catch (e) {}
    }

    playDrinkSoda() {
        this.playCatchBear();
    }

    playDeath() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('playerDeath');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(600, t);
            osc.frequency.linearRampToValueAtTime(80, t + 0.55);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.55);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.55);
        } catch (e) {}
    }

    playLevelClear() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('levelClear');
        if (!this.ctx) return;
        this.resume();
        const notes = [392, 523.25, 659.25, 783.99, 1046.5];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, t + idx * 0.08);
            gain.gain.setValueAtTime(0.24, t + idx * 0.08);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.08 + 0.12);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.08);
            osc.stop(t + idx * 0.08 + 0.13);
        });
    }

    playIntro() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('intro');
        if (!this.ctx) return;
        this.resume();
        const notes = [261.63, 523.25, 392, 329.63, 523.25, 392, 329.63];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t + idx * 0.1);
            gain.gain.setValueAtTime(0.22, t + idx * 0.1);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.1 + 0.14);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.1);
            osc.stop(t + idx * 0.1 + 0.15);
        });
    }

    playGameOver() {
        if (this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo))) return;
        broadcastSFX('gameover');
        if (!this.ctx) return;
        this.resume();
        const notes = [440, 392, 349.23, 311.13, 261.63];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t + idx * 0.15);
            gain.gain.setValueAtTime(0.25, t + idx * 0.15);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.15 + 0.2);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.15);
            osc.stop(t + idx * 0.15 + 0.22);
        });
    }
}
const audio = new PacmanAudio();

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

['pointerdown', 'click', 'keydown', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, () => {
        if (typeof GameState !== 'undefined' && GameState.adPlaying) return;
        if (!audio.ctx) audio.init();
        else audio.resume();
    }, { passive: true });
});

// ==========================================
// 🗺️ Arctic Glacier Maze Definition
// 0: Empty, 1: Ice Wall, 2: Snow Dot, 3: Mega Ice Cube (Power Pellet), 4: Fridge Door, 5: Fridge Inside
// 25 cols x 20 rows
// ==========================================
const BASE_MAZE = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,3,2,2,2,2,2,2,2,2,2,1,1,1,2,2,2,2,2,2,2,2,2,3,1],
    [1,2,1,1,1,2,1,1,1,1,2,1,1,1,2,1,1,1,1,2,1,1,1,2,1],
    [1,2,1,1,1,2,1,1,1,1,2,2,2,2,2,1,1,1,1,2,1,1,1,2,1],
    [1,2,2,2,2,2,2,2,2,2,2,1,1,1,2,2,2,2,2,2,2,2,2,2,1],
    [1,2,1,1,1,2,1,2,1,1,1,1,1,1,1,1,1,2,1,2,1,1,1,2,1],
    [1,2,2,2,2,2,1,2,2,2,2,1,1,1,2,2,2,2,1,2,2,2,2,2,1],
    [1,1,1,1,1,2,1,1,1,0,0,0,0,0,0,0,1,1,1,2,1,1,1,1,1],
    [1,1,1,1,1,2,1,0,0,0,1,4,4,4,1,0,0,0,1,2,1,1,1,1,1],
    [0,0,0,0,0,2,1,0,1,1,1,5,5,5,1,1,1,0,1,2,0,0,0,0,0], // Wrap tunnel row
    [1,1,1,1,1,2,1,0,1,5,5,5,5,5,5,5,1,0,1,2,1,1,1,1,1],
    [1,1,1,1,1,2,0,0,1,1,1,1,1,1,1,1,1,0,0,2,1,1,1,1,1],
    [1,2,1,1,1,2,1,2,2,2,2,2,0,2,2,2,2,2,1,2,1,1,1,2,1],
    [1,2,1,1,1,2,1,1,1,1,2,1,1,1,2,1,1,1,1,2,1,1,1,2,1],
    [1,2,2,2,1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,2,2,2,1],
    [1,1,2,2,1,2,1,2,1,1,1,1,1,1,1,1,1,2,1,2,1,2,2,1,1],
    [1,2,2,2,2,2,1,2,2,2,2,1,1,1,2,2,2,2,1,2,2,2,2,2,1],
    [1,2,1,1,1,1,1,1,1,1,2,1,1,1,2,1,1,1,1,1,1,1,1,2,1],
    [1,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,3,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
];

// ==========================================
// 🐻 Game State & Entities
// ==========================================
const GameState = {
    running: false,
    isDemo: false,
    inLobby: false,
    lobbyCountdown: 15,
    lobbyTimerId: null,
    activeLobbyRoster: null,
    gameOver: false,
    adPlaying: false,
    paused: false,
    score: 0,
    highScore: 0,
    lives: 3,
    level: 1,
    stageIntroTimer: 0,
    currentNickname: 'PACMAN',
    roomId: Math.random().toString(36).substring(2, 6).toUpperCase(),
    lastTime: 0,
    
    // Maze grid copy for current level
    maze: [],
    dotsRemaining: 0,
    dotsEatenThisLevel: 0,
    
    // Bonus Fruit (spawns at center corridor col 12, row 12)
    fruit: {
        active: false,
        x: 12 * TILE_SIZE + 4,
        y: 12 * TILE_SIZE + 4,
        timer: 0,
        points: 200
    },

    // Active Pac-Man Players (1 to 4 simultaneous)
    players: [],

    // Legacy alias pointing to players[0] for safety
    get bear() {
        return this.players[0] || null;
    },

    // The Ghosts (Osos Pardos)
    cokes: [],

    // Power Pellet Timer
    frightenedTimer: 0,
    cokesEatenInStreak: 0,
    scorePopups: []
};

function createPlayerEntity({ playerId, slot, nickname, color }) {
    const safeSlot = Math.max(0, Math.min(3, slot || 0));
    const sp = PLAYER_SPAWNS[safeSlot];
    return {
        playerId: playerId !== undefined ? playerId : 'local',
        slot: safeSlot,
        nickname: (nickname || `P${safeSlot + 1}`).toUpperCase().substring(0, 10),
        color: color || PLAYER_COLORS[safeSlot],
        x: sp.col * TILE_SIZE + 4,
        y: sp.row * TILE_SIZE + 4,
        spawnX: sp.col * TILE_SIZE + 4,
        spawnY: sp.row * TILE_SIZE + 4,
        spawnDirX: sp.dirX,
        spawnDirY: sp.dirY,
        dirX: sp.dirX,
        dirY: sp.dirY,
        nextDirX: sp.dirX,
        nextDirY: sp.dirY,
        speed: 55, // px/s
        lives: 3,
        score: 0,
        alive: true,
        disconnected: false,
        invulnerableTimer: 1.5,
        mouthAngle: 0.2,
        mouthOpening: true
    };
}

function initCokes() {
    return [
        {
            name: 'Bruno',
            color: '#6f3a1b', // Bruno: Oso Pardo Alfa (Marrón Cálido)
            snoutColor: '#d4a373',
            earColor: '#4a250f',
            label: 'BRUNO',
            x: 12 * TILE_SIZE + 4,
            y: 7 * TILE_SIZE + 4,
            homeX: 12 * TILE_SIZE + 4,
            homeY: 9 * TILE_SIZE + 4,
            dirX: -1,
            dirY: 0,
            speed: 50,
            state: 'chase',
            inHouse: false,
            releaseTimer: 0,
            lastTile: '12,7'
        },
        {
            name: 'Kodiak',
            color: '#9e4719', // Kodiak: Oso Pardo Rojizo (Emboscador)
            snoutColor: '#deb887',
            earColor: '#6d2e0d',
            label: 'KODIAK',
            x: 11 * TILE_SIZE + 4,
            y: 9 * TILE_SIZE + 4,
            homeX: 11 * TILE_SIZE + 4,
            homeY: 9 * TILE_SIZE + 4,
            dirX: 0,
            dirY: -1,
            speed: 48,
            state: 'chase',
            inHouse: true,
            releaseTimer: 1.5,
            lastTile: null
        },
        {
            name: 'Boris',
            color: '#42220f', // Boris: Oso Pardo Chocolate (Flanqueador)
            snoutColor: '#bca085',
            earColor: '#251206',
            label: 'BORIS',
            x: 13 * TILE_SIZE + 4,
            y: 9 * TILE_SIZE + 4,
            homeX: 13 * TILE_SIZE + 4,
            homeY: 9 * TILE_SIZE + 4,
            dirX: 0,
            dirY: -1,
            speed: 46,
            state: 'chase',
            inHouse: true,
            releaseTimer: 3.5,
            lastTile: null
        },
        {
            name: 'Barnaby',
            color: '#c47d37', // Barnaby: Oso Pardo Canela / Miel (Glotón / Asustadizo)
            snoutColor: '#f3d3a2',
            earColor: '#8a521e',
            label: 'BARNABY',
            x: 12 * TILE_SIZE + 4,
            y: 10 * TILE_SIZE + 4,
            homeX: 12 * TILE_SIZE + 4,
            homeY: 10 * TILE_SIZE + 4,
            dirX: 0,
            dirY: -1,
            speed: 44,
            state: 'chase',
            inHouse: true,
            releaseTimer: 6.0,
            lastTile: null
        }
    ];
}

function loadMaze() {
    GameState.maze = [];
    GameState.dotsRemaining = 0;
    for (let r = 0; r < ROWS; r++) {
        GameState.maze[r] = [];
        for (let c = 0; c < COLS; c++) {
            const tile = BASE_MAZE[r][c];
            GameState.maze[r][c] = tile;
            if (tile === 2 || tile === 3) {
                GameState.dotsRemaining++;
            }
        }
    }
}

function startNewGame(roster = null) {
    stopAttractMode();
    stopLobbyTimer();
    exitLobbyUI();
    GameState.inLobby = false;
    GameState.isDemo = false;
    GameState.adPlaying = false;
    GameState.paused = false;
    audio.setMutedForAd(false);
    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_START' }, '*'); } catch (_) {}
    }

    let playerConfigs = Array.isArray(roster) && roster.length > 0 ? roster : null;
    if (!playerConfigs && lobbyPlayers.size > 0) {
        playerConfigs = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
    }
    if (!playerConfigs || playerConfigs.length === 0) {
        playerConfigs = [{
            playerId: 'local',
            slot: 0,
            nickname: GameState.currentNickname || 'PACMAN',
            color: PLAYER_COLORS[0]
        }];
    }

    GameState.players = playerConfigs.map(cfg => createPlayerEntity(cfg));
    GameState.currentNickname = GameState.players[0].nickname;
    GameState.score = 0;
    GameState.lives = 3;
    GameState.level = 1;
    GameState.gameOver = false;
    GameState.running = true;
    GameState.scorePopups = [];
    GameState.dotsEatenThisLevel = 0;
    GameState.fruit.active = false;
    GameState.fruit.timer = 0;
    
    loadMaze();
    resetRoundPositions();
    GameState.stageIntroTimer = 1.0;
    audio.playIntro();

    gameOverOverlay.classList.add('hidden');
    waitingOverlay.classList.add('hidden');
    updateUI();
}

function resetPlayerToSpawn(p, invulnSeconds = 1.5) {
    p.x = p.spawnX;
    p.y = p.spawnY;
    p.dirX = p.spawnDirX;
    p.dirY = p.spawnDirY;
    p.nextDirX = p.spawnDirX;
    p.nextDirY = p.spawnDirY;
    p.invulnerableTimer = invulnSeconds;
}

function resetRoundPositions() {
    GameState.players.forEach(p => {
        if (p.alive) {
            resetPlayerToSpawn(p, 1.5);
        }
    });

    GameState.cokes = initCokes();
    GameState.frightenedTimer = 0;
    GameState.cokesEatenInStreak = 0;
}

// ==========================================
// 🕹️ Movement & Collisions
// ==========================================
function isWall(tileX, tileY, isGhost = false, isEaten = false) {
    if (tileY === 9 && (tileX < 0 || tileX >= COLS)) return false; // Tunnel wrap
    if (tileX < 0 || tileX >= COLS || tileY < 0 || tileY >= ROWS) return true;

    const tile = GameState.maze[tileY][tileX];
    if (tile === 1) return true; // Ice wall
    if (tile === 4) {
        // Ghost House Door: Only eaten ghosts returning can pass through
        if (isEaten) return false;
        return true; // Polar Bear and normal ghosts CANNOT enter the door!
    }
    if (tile === 5) {
        // Inside fridge: normal ghosts in maze cannot enter
        if (!isEaten) return true;
        return false;
    }
    return false;
}

function updateSinglePlayer(p, dt) {
    if (!p || !p.alive) return;

    if (p.invulnerableTimer > 0) {
        p.invulnerableTimer -= dt;
    }

    const currentTileX = Math.floor(p.x / TILE_SIZE);
    const currentTileY = Math.floor(p.y / TILE_SIZE);
    const centerX = currentTileX * TILE_SIZE + 4;
    const centerY = currentTileY * TILE_SIZE + 4;

    // Immediate 180 reverse in corridor
    if (p.nextDirX !== 0 && p.nextDirX === -p.dirX) {
        p.dirX = p.nextDirX;
        p.dirY = 0;
        p.nextDirX = 0;
    } else if (p.nextDirY !== 0 && p.nextDirY === -p.dirY) {
        p.dirY = p.nextDirY;
        p.dirX = 0;
        p.nextDirY = 0;
    }

    // If stopped, try queued direction
    if (p.dirX === 0 && p.dirY === 0) {
        const tryX = p.nextDirX;
        const tryY = p.nextDirY;
        if (tryX !== 0 || tryY !== 0) {
            if (!isWall(currentTileX + tryX, currentTileY + tryY)) {
                p.dirX = tryX;
                p.dirY = tryY;
                p.nextDirX = 0;
                p.nextDirY = 0;
            }
        }
    }

    const step = p.speed * dt;

    if (p.dirX !== 0) {
        p.y = centerY;
        const prevX = p.x;
        p.x += p.dirX * step;

        const crossed = (p.dirX > 0 && prevX < centerX && p.x >= centerX) ||
                        (p.dirX < 0 && prevX > centerX && p.x <= centerX);

        if (crossed) {
            if (p.nextDirY !== 0 && !isWall(currentTileX, currentTileY + p.nextDirY)) {
                p.x = centerX;
                p.dirY = p.nextDirY;
                p.dirX = 0;
                p.nextDirX = 0;
            }
        }

        const nextTileX = currentTileX + p.dirX;
        if (isWall(nextTileX, currentTileY)) {
            if ((p.dirX > 0 && p.x >= centerX) || (p.dirX < 0 && p.x <= centerX)) {
                p.x = centerX;
                p.dirX = 0;
            }
        }
    } else if (p.dirY !== 0) {
        p.x = centerX;
        const prevY = p.y;
        p.y += p.dirY * step;

        const crossed = (p.dirY > 0 && prevY < centerY && p.y >= centerY) ||
                        (p.dirY < 0 && prevY > centerY && p.y <= centerY);

        if (crossed) {
            if (p.nextDirX !== 0 && !isWall(currentTileX + p.nextDirX, currentTileY)) {
                p.y = centerY;
                p.dirX = p.nextDirX;
                p.dirY = 0;
                p.nextDirX = 0;
            }
        }

        const nextTileY = currentTileY + p.dirY;
        if (isWall(currentTileX, nextTileY)) {
            if ((p.dirY > 0 && p.y >= centerY) || (p.dirY < 0 && p.y <= centerY)) {
                p.y = centerY;
                p.dirY = 0;
            }
        }
    }

    // Mouth chomp animation
    if (p.dirX !== 0 || p.dirY !== 0) {
        if (p.mouthOpening) {
            p.mouthAngle += dt * 7;
            if (p.mouthAngle >= 0.5) p.mouthOpening = false;
        } else {
            p.mouthAngle -= dt * 7;
            if (p.mouthAngle <= 0.05) p.mouthOpening = true;
        }
    }

    // Side tunnel wrap
    if (p.x < -4) p.x = CANVAS_WIDTH + 2;
    if (p.x > CANVAS_WIDTH + 4) p.x = -2;

    // Eat bonus fruit
    if (GameState.fruit.active && Math.hypot(p.x - GameState.fruit.x, p.y - GameState.fruit.y) < 7) {
        GameState.fruit.active = false;
        p.score += GameState.fruit.points;
        audio.playCatchBear();
        addScorePopup(GameState.fruit.x, GameState.fruit.y, `+${GameState.fruit.points}`, p.color);
        updateUI();
    }

    // Eat dots
    const finalTileX = Math.floor(p.x / TILE_SIZE);
    const finalTileY = Math.floor(p.y / TILE_SIZE);
    if (finalTileX >= 0 && finalTileX < COLS && finalTileY >= 0 && finalTileY < ROWS) {
        const tile = GameState.maze[finalTileY][finalTileX];
        if (tile === 2) {
            GameState.maze[finalTileY][finalTileX] = 0;
            p.score += 10;
            GameState.dotsRemaining--;
            GameState.dotsEatenThisLevel++;
            maybeSpawnFruit();
            audio.playChomp();
            checkStageProgress();
        } else if (tile === 3) {
            GameState.maze[finalTileY][finalTileX] = 0;
            p.score += 50;
            GameState.dotsRemaining--;
            GameState.dotsEatenThisLevel++;
            maybeSpawnFruit();
            GameState.frightenedTimer = 7.0;
            GameState.cokesEatenInStreak = 0;
            GameState.cokes.forEach(c => {
                if (c.state !== 'eaten') {
                    c.state = 'frightened';
                    if (!c.inHouse) {
                        c.dirX = -c.dirX;
                        c.dirY = -c.dirY;
                        c.lastTile = null;
                    }
                }
            });
            audio.playPowerChomp();
            checkStageProgress();
        }
    }
}

function maybeSpawnFruit() {
    if (GameState.fruit.active) return;
    if (GameState.dotsEatenThisLevel === 40 || GameState.dotsEatenThisLevel === 110) {
        GameState.fruit.active = true;
        GameState.fruit.x = 12 * TILE_SIZE + 4;
        GameState.fruit.y = 12 * TILE_SIZE + 4;
        GameState.fruit.timer = 10.0;
        GameState.fruit.points = 200 * Math.min(GameState.level, 5);
    }
}

function updatePlayers(dt) {
    if (GameState.fruit.active) {
        GameState.fruit.timer -= dt;
        if (GameState.fruit.timer <= 0) {
            GameState.fruit.active = false;
        }
    }
    for (let i = 0; i < GameState.players.length; i++) {
        updateSinglePlayer(GameState.players[i], dt);
        if (!GameState.running || GameState.gameOver) break;
    }
}

function updateCokes(dt) {
    if (GameState.stageIntroTimer > 0) return;

    if (GameState.frightenedTimer > 0) {
        GameState.frightenedTimer -= dt;
        if (GameState.frightenedTimer <= 0) {
            GameState.cokes.forEach(c => {
                if (c.state === 'frightened') c.state = 'chase';
            });
        }
    }

    GameState.cokes.forEach(coke => {
        let spd = coke.speed;
        if (coke.state === 'frightened') spd *= 0.55;
        if (coke.state === 'eaten') spd *= 1.8;

        // Inside fridge waiting or exiting
        if (coke.inHouse) {
            if (coke.releaseTimer > 0) {
                coke.releaseTimer -= dt;
                coke.y = coke.homeY + Math.sin(performance.now() * 0.008 + coke.homeX) * 2;
                return;
            }

            // Exiting through the door
            const doorX = 12 * TILE_SIZE + 4;
            if (Math.abs(coke.x - doorX) > 1) {
                coke.x += Math.sign(doorX - coke.x) * spd * dt * 0.7;
            } else {
                coke.x = doorX;
                coke.y -= spd * dt * 0.7;
                if (coke.y <= 7 * TILE_SIZE + 4) {
                    coke.inHouse = false;
                    coke.x = doorX;
                    coke.y = 7 * TILE_SIZE + 4;
                    coke.dirX = Math.random() > 0.5 ? 1 : -1;
                    coke.dirY = 0;
                    coke.lastTile = '12,7';
                }
            }
            return;
        }

        // Return to fridge if eaten
        if (coke.state === 'eaten') {
            const doorX = 12 * TILE_SIZE + 4;
            const doorY = 7 * TILE_SIZE + 4;
            if (Math.hypot(coke.x - doorX, coke.y - doorY) < 6) {
                coke.x = coke.homeX;
                coke.y = coke.homeY;
                coke.state = 'chase';
                coke.inHouse = true;
                coke.releaseTimer = 1.0;
                coke.lastTile = null;
                return;
            }
        }

        const currentTileX = Math.floor(coke.x / TILE_SIZE);
        const currentTileY = Math.floor(coke.y / TILE_SIZE);
        const centerX = currentTileX * TILE_SIZE + 4;
        const centerY = currentTileY * TILE_SIZE + 4;
        const currentTileKey = `${currentTileX},${currentTileY}`;
        const step = spd * dt;

        if (coke.dirX !== 0) {
            coke.y = centerY;
            const prevX = coke.x;
            coke.x += coke.dirX * step;

            const crossed = (coke.dirX > 0 && prevX < centerX && coke.x >= centerX) ||
                            (coke.dirX < 0 && prevX > centerX && coke.x <= centerX);

            if (crossed && coke.lastTile !== currentTileKey) {
                coke.x = centerX;
                coke.lastTile = currentTileKey;
                chooseNextCokeDirection(coke);
            } else {
                // Check wall ahead
                const nextTileX = currentTileX + coke.dirX;
                if (isWall(nextTileX, currentTileY, true, coke.state === 'eaten')) {
                    if ((coke.dirX > 0 && coke.x >= centerX) || (coke.dirX < 0 && coke.x <= centerX)) {
                        coke.x = centerX;
                        coke.lastTile = currentTileKey;
                        chooseNextCokeDirection(coke);
                    }
                }
            }
        } else if (coke.dirY !== 0) {
            coke.x = centerX;
            const prevY = coke.y;
            coke.y += coke.dirY * step;

            const crossed = (coke.dirY > 0 && prevY < centerY && coke.y >= centerY) ||
                            (coke.dirY < 0 && prevY > centerY && coke.y <= centerY);

            if (crossed && coke.lastTile !== currentTileKey) {
                coke.y = centerY;
                coke.lastTile = currentTileKey;
                chooseNextCokeDirection(coke);
            } else {
                // Check wall ahead
                const nextTileY = currentTileY + coke.dirY;
                if (isWall(currentTileX, nextTileY, true, coke.state === 'eaten')) {
                    if ((coke.dirY > 0 && coke.y >= centerY) || (coke.dirY < 0 && coke.y <= centerY)) {
                        coke.y = centerY;
                        coke.lastTile = currentTileKey;
                        chooseNextCokeDirection(coke);
                    }
                }
            }
        } else {
            chooseNextCokeDirection(coke);
        }

        // Tunnel wrap
        if (coke.x < -4) {
            coke.x = CANVAS_WIDTH + 2;
            coke.lastTile = null;
        }
        if (coke.x > CANVAS_WIDTH + 4) {
            coke.x = -2;
            coke.lastTile = null;
        }

        checkPlayersCokeCollision(coke);
    });
}

function getNearestAlivePlayer(x, y) {
    let nearest = null;
    let bestDist = Infinity;
    for (let i = 0; i < GameState.players.length; i++) {
        const p = GameState.players[i];
        if (!p.alive) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestDist) {
            bestDist = d;
            nearest = p;
        }
    }
    return nearest;
}

function chooseNextCokeDirection(coke) {
    const isEaten = coke.state === 'eaten';
    const cellX = Math.floor(coke.x / TILE_SIZE);
    const cellY = Math.floor(coke.y / TILE_SIZE);

    const dirs = [
        { dx: 0, dy: -1 }, // Up
        { dx: -1, dy: 0 }, // Left
        { dx: 0, dy: 1 },  // Down
        { dx: 1, dy: 0 }   // Right
    ];

    let validDirs = dirs.filter(d => {
        if (coke.dirX !== 0 && d.dx === -coke.dirX) return false;
        if (coke.dirY !== 0 && d.dy === -coke.dirY) return false;
        return !isWall(cellX + d.dx, cellY + d.dy, true, isEaten);
    });

    if (validDirs.length === 0) {
        validDirs = dirs.filter(d => !isWall(cellX + d.dx, cellY + d.dy, true, isEaten));
    }

    if (validDirs.length === 0) {
        return;
    }

    if (coke.state === 'frightened') {
        const pick = validDirs[Math.floor(Math.random() * validDirs.length)];
        coke.dirX = pick.dx;
        coke.dirY = pick.dy;
        return;
    }

    const targetPlayer = getNearestAlivePlayer(coke.x, coke.y);
    let targetX = targetPlayer ? targetPlayer.x : (12 * TILE_SIZE + 4);
    let targetY = targetPlayer ? targetPlayer.y : (14 * TILE_SIZE + 4);

    if (isEaten) {
        targetX = 12 * TILE_SIZE + 4;
        targetY = 7 * TILE_SIZE + 4;
    } else if (targetPlayer && coke.name === 'Kodiak') {
        // Kodiak (Pinky): Emboscada 3 casillas por delante
        targetX += (targetPlayer.dirX || 0) * 24;
        targetY += (targetPlayer.dirY || 0) * 24;
    } else if (targetPlayer && coke.name === 'Boris') {
        // Boris (Inky): Maniobra en pinza usando a Bruno
        const bruno = GameState.cokes.find(c => c.name === 'Bruno');
        if (bruno) {
            const pivotX = targetPlayer.x + (targetPlayer.dirX || 0) * 16;
            const pivotY = targetPlayer.y + (targetPlayer.dirY || 0) * 16;
            targetX = pivotX * 2 - bruno.x;
            targetY = pivotY * 2 - bruno.y;
        }
    } else if (targetPlayer && coke.name === 'Barnaby') {
        // Barnaby (Clyde): Caza lejana, retirada al rincón si está a menos de 40px
        const distToTarget = Math.hypot(coke.x - targetPlayer.x, coke.y - targetPlayer.y);
        if (distToTarget < 40) {
            targetX = 2 * TILE_SIZE + 4;
            targetY = 18 * TILE_SIZE + 4;
        }
    }

    let bestDir = validDirs[0];
    let bestDist = Infinity;

    validDirs.forEach(d => {
        const nextX = (cellX + d.dx) * TILE_SIZE + 4;
        const nextY = (cellY + d.dy) * TILE_SIZE + 4;
        const dist = Math.hypot(nextX - targetX, nextY - targetY);
        if (dist < bestDist) {
            bestDist = dist;
            bestDir = d;
        }
    });

    coke.dirX = bestDir.dx;
    coke.dirY = bestDir.dy;
}

function checkPlayersCokeCollision(coke) {
    if (coke.state === 'eaten') return;
    for (let i = 0; i < GameState.players.length; i++) {
        const p = GameState.players[i];
        if (!p.alive) continue;
        const dist = Math.hypot(p.x - coke.x, p.y - coke.y);

        if (dist < 6) {
            if (coke.state === 'frightened') {
                coke.state = 'eaten';
                GameState.cokesEatenInStreak++;
                const points = 200 * Math.pow(2, GameState.cokesEatenInStreak - 1);
                p.score += points;
                audio.playCatchBear();
                addScorePopup(coke.x, coke.y, `+${points}`, p.color);
                updateUI();
                return;
            } else if (p.invulnerableTimer <= 0) {
                killPlayer(p);
                if (!GameState.running || GameState.gameOver) return;
            }
        }
    }
}

function killPlayer(p) {
    if (GameState.isDemo) {
        startAttractMode();
        return;
    }
    audio.playDeath();
    p.lives = Math.max(0, p.lives - 1);

    if (p.lives <= 0) {
        p.alive = false;
    } else if (GameState.players.length === 1) {
        resetRoundPositions();
        GameState.stageIntroTimer = 1.5;
    } else {
        // Multijugador: reaparece solo este jugador con invulnerabilidad sin congelar a los demás
        resetPlayerToSpawn(p, 2.5);
    }

    updateUI();

    const anyAlive = GameState.players.some(pl => pl.alive);
    if (!anyAlive) {
        endGame();
    }
}

function checkStageProgress() {
    const topScore = GameState.players.reduce((m, p) => Math.max(m, p.score), 0);
    GameState.score = topScore;
    if (!GameState.isDemo && topScore > GameState.highScore) {
        GameState.highScore = topScore;
    }
    updateUI();

    if (GameState.dotsRemaining <= 0) {
        if (GameState.isDemo) {
            startAttractMode();
            return;
        }
        audio.playLevelClear();
        GameState.players.forEach(p => {
            if (p.alive) p.score += (GameState.players.length > 1 ? 500 : 1000);
        });
        GameState.level++;
        GameState.dotsEatenThisLevel = 0;
        GameState.fruit.active = false;
        updateUI();
        loadMaze();
        resetRoundPositions();
        GameState.stageIntroTimer = 2.0;
        audio.playIntro();
    }
}

function addScorePopup(x, y, text, color = '#ffea00') {
    GameState.scorePopups.push({
        x: x,
        y: y,
        text: text,
        color: color,
        timer: 0.9
    });
}

// ==========================================
// 🎨 Pixel-Art Rendering
// ==========================================
function render() {
    // 1. Clear Ice Glacier Background
    ctx.fillStyle = '#060f14';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 2. Draw Maze Ice Walls & Pellets
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const tile = GameState.maze[r][c];
            const px = c * TILE_SIZE;
            const py = r * TILE_SIZE;

            if (tile === 1) {
                // Sleek Icy Glacier Wall
                ctx.fillStyle = '#0a2a3a';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#00d2ff';
                ctx.lineWidth = 1;
                ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
                // Frost corner highlight
                ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
                ctx.fillRect(px + 1, py + 1, 2, 2);
            } else if (tile === 2) {
                // Snow Dot
                ctx.fillStyle = '#e0f7fa';
                ctx.fillRect(px + 3, py + 3, 2, 2);
            } else if (tile === 3) {
                // Mega Ice Cube (Pulsing Power Pellet)
                const pulse = Math.sin(performance.now() * 0.008) * 0.5 + 1.5;
                ctx.fillStyle = '#ffb703';
                ctx.fillRect(px + 4 - pulse, py + 4 - pulse, pulse * 2, pulse * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(px + 3, py + 3, 2, 2);
            } else if (tile === 4) {
                // Bear Cave Wooden Gate
                ctx.fillStyle = 'rgba(212, 163, 115, 0.75)';
                ctx.fillRect(px, py + 3, TILE_SIZE, 2);
            }
        }
    }

    // 2.5. Draw Bonus Fruit if active
    if (GameState.fruit.active) {
        const fx = Math.floor(GameState.fruit.x);
        const fy = Math.floor(GameState.fruit.y);
        ctx.fillStyle = '#ff2a55';
        ctx.beginPath();
        ctx.arc(fx - 1.5, fy + 1, 2.2, 0, Math.PI * 2);
        ctx.arc(fx + 1.8, fy + 1.4, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3dff8a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fx - 1.5, fy - 1);
        ctx.lineTo(fx + 0.5, fy - 3.5);
        ctx.lineTo(fx + 1.8, fy - 0.6);
        ctx.stroke();
    }

    // 3. Draw The Ghosts (Osos Pardos)
    GameState.cokes.forEach(bear => {
        drawBrownBear(bear);
    });

    // 4. Draw Pac-Man Players (1 to 4 simultaneous)
    if (GameState.running) {
        const showTag = GameState.players.length > 1 && !GameState.isDemo;
        GameState.players.forEach(p => {
            if (!p.alive) return;
            if (p.invulnerableTimer <= 0 || Math.floor(p.invulnerableTimer * 10) % 2 === 0) {
                drawPacman(p, showTag);
            }
        });
    }

    // 5. Draw Floating Score Popups
    ctx.font = '8px "Press Start 2P", monospace';
    for (let i = GameState.scorePopups.length - 1; i >= 0; i--) {
        const sp = GameState.scorePopups[i];
        ctx.fillStyle = sp.color || '#ffea00';
        ctx.fillText(sp.text, sp.x - 6, sp.y);
        sp.y -= 0.3;
        sp.timer -= 0.016;
        if (sp.timer <= 0) GameState.scorePopups.splice(i, 1);
    }

    // 6. Stage Intro Banner
    if (GameState.stageIntroTimer > 0) {
        ctx.font = '9px "Press Start 2P", monospace';
        ctx.fillStyle = '#3dff8a';
        ctx.textAlign = 'center';
        ctx.fillText(`LEVEL ${GameState.level}`, CANVAS_WIDTH / 2, 85);
        ctx.fillStyle = '#ffb703';
        ctx.fillText('READY!', CANVAS_WIDTH / 2, 98);
        ctx.textAlign = 'start';
    }
}

// Draw Neon Pac-Man with animated chomp jaws and optional P1..P4 tag
function drawPacman(p, showTag = false) {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    const radius = 4.4;
    const bodyColor = p.color || PLAYER_COLORS[p.slot || 0] || '#ffdf2b';

    ctx.save();
    ctx.translate(x, y);

    // Rotate towards movement direction
    let angle = 0;
    if (p.dirX === 1) angle = 0;
    else if (p.dirX === -1) angle = Math.PI;
    else if (p.dirY === -1) angle = -Math.PI / 2;
    else if (p.dirY === 1) angle = Math.PI / 2;
    ctx.rotate(angle);

    // Pac-Man Body with chomp wedge
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0, radius, p.mouthAngle, Math.PI * 2 - p.mouthAngle);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp Eye
    ctx.fillStyle = '#060b08';
    ctx.beginPath();
    ctx.arc(0.8, -2.1, 0.95, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Tiny P1..P4 Tag in Multiplayer
    if (showTag) {
        const tag = PLAYER_LABELS[p.slot] || `P${(p.slot || 0) + 1}`;
        ctx.save();
        ctx.font = 'bold 5px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#060b08';
        ctx.fillRect(x - 6, y - 11, 12, 6);
        ctx.fillStyle = bodyColor;
        ctx.fillText(tag, x, y - 6.2);
        ctx.restore();
    }
}

// Draw Brown Bears (Osos Pardos) - Retro Pixel Art
function drawBrownBear(bear) {
    const x = Math.floor(bear.x);
    const y = Math.floor(bear.y);

    ctx.save();
    ctx.translate(x, y);

    // Eaten State: Cartoon frightened bear eyes racing back to cave
    if (bear.state === 'eaten') {
        const eyeDx = bear.dirX * 1.5;
        const eyeDy = bear.dirY * 1.5;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -2, 2.5, 3.5);
        ctx.fillRect(1, -2, 2.5, 3.5);
        ctx.fillStyle = '#0055ff';
        ctx.fillRect(-2.5 + eyeDx * 0.6, -1 + eyeDy * 0.6, 1.5, 1.5);
        ctx.fillRect(1.5 + eyeDx * 0.6, -1 + eyeDy * 0.6, 1.5, 1.5);
        ctx.restore();
        return;
    }

    // Frightened State: Shivering frozen ice-blue bear with panic eyes
    if (bear.state === 'frightened') {
        const blink = GameState.frightenedTimer < 2.0 && Math.floor(performance.now() * 0.008) % 2 === 0;
        const shiver = Math.sin(performance.now() * 0.05 + bear.homeX) * 0.6;
        ctx.translate(shiver, 0);

        const bodyColor = blink ? '#ffffff' : '#00b4d8';
        const innerColor = blink ? '#ff4d6d' : '#90e0ef';

        // 1. Shivering Bear Ears
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.arc(-3.2, -3.8, 1.8, 0, Math.PI * 2);
        ctx.arc(3.2, -3.8, 1.8, 0, Math.PI * 2);
        ctx.fill();

        // 2. Round Bear Body / Head
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // 3. Icy Snout
        ctx.fillStyle = innerColor;
        ctx.beginPath();
        ctx.ellipse(0, 1.2, 2.5, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();

        // 4. Panic Eyes (wide white circles with tiny dots)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2.8, -1.8, 2, 2);
        ctx.fillRect(0.8, -1.8, 2, 2);
        ctx.fillStyle = blink ? '#000000' : '#03045e';
        ctx.fillRect(-2, -1.2, 1, 1);
        ctx.fillRect(1.5, -1.2, 1, 1);

        // 5. Wavy Scared Mouth
        ctx.fillStyle = blink ? '#000000' : '#03045e';
        ctx.fillRect(-1.5, 2.2, 3, 0.8);

        ctx.restore();
        return;
    }

    // ==========================================
    // Normal Brown Bear (Oso Pardo)
    // ==========================================
    const walkCycle = Math.sin(performance.now() * 0.015 + bear.homeX);

    // 1. Round Furry Bear Ears
    ctx.fillStyle = bear.color;
    ctx.beginPath();
    ctx.arc(-3.2, -3.8, 2, 0, Math.PI * 2);
    ctx.arc(3.2, -3.8, 2, 0, Math.PI * 2);
    ctx.fill();

    // Inner Ears
    ctx.fillStyle = bear.earColor || '#4a250f';
    ctx.beginPath();
    ctx.arc(-3.2, -3.8, 1.1, 0, Math.PI * 2);
    ctx.arc(3.2, -3.8, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // 2. Plump Bear Body / Head
    ctx.fillStyle = bear.color;
    ctx.beginPath();
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();

    // 3. Bear Muzzle / Snout (Lighter Tan Fur)
    ctx.fillStyle = bear.snoutColor || '#d4a373';
    ctx.beginPath();
    ctx.ellipse(0, 1.2, 2.7, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Black Button Nose
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(0, 0.4, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // 5. Cute Bear Mouth Line
    ctx.fillRect(-0.4, 1.1, 0.8, 0.9);
    ctx.fillRect(-1.2, 1.8, 2.4, 0.6);

    // 6. Expressive Eyes Looking in Direction
    const eyeOffsetX = bear.dirX * 1.0;
    const eyeOffsetY = bear.dirY * 1.0;

    // Sclera (White)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2.7, -1.8, 2, 2);
    ctx.fillRect(0.7, -1.8, 2, 2);

    // Pupils (Black)
    ctx.fillStyle = '#000000';
    ctx.fillRect(-2.3 + eyeOffsetX * 0.6, -1.5 + eyeOffsetY * 0.6, 1.2, 1.2);
    ctx.fillRect(1.1 + eyeOffsetX * 0.6, -1.5 + eyeOffsetY * 0.6, 1.2, 1.2);

    // 7. Little Trotting Paws at Bottom
    ctx.fillStyle = bear.earColor || '#4a250f';
    const leftPawY = 4.2 + (walkCycle > 0 ? 0.6 : -0.4);
    const rightPawY = 4.2 + (walkCycle > 0 ? -0.4 : 0.6);
    ctx.fillRect(-3, leftPawY, 2, 1.2);
    ctx.fillRect(1, rightPawY, 2, 1.2);

    ctx.restore();
}
const drawCocaCola = drawBrownBear;

// ==========================================
// 🤖 Live AI Demo / Attract Mode
// ==========================================
let _demoLastDecisionTile = null;

function findNearestPelletDistance(startX, startY) {
    const visited = new Uint8Array(COLS * ROWS);
    const queue = [{ x: startX, y: startY, dist: 0 }];
    if (startX >= 0 && startX < COLS && startY >= 0 && startY < ROWS) {
        visited[startY * COLS + startX] = 1;
    }
    const dirs = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 }
    ];
    let head = 0;
    while (head < queue.length && head < 45) {
        const cur = queue[head++];
        if (cur.x >= 0 && cur.x < COLS && cur.y >= 0 && cur.y < ROWS) {
            const tile = GameState.maze[cur.y][cur.x];
            if (tile === 2 || tile === 3) {
                return { dist: cur.dist, isPower: tile === 3 };
            }
        }
        for (let i = 0; i < 4; i++) {
            let nx = cur.x + dirs[i].dx;
            const ny = cur.y + dirs[i].dy;
            if (ny === 9 && nx < 0) nx = COLS - 1;
            else if (ny === 9 && nx >= COLS) nx = 0;
            if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
            const idx = ny * COLS + nx;
            if (visited[idx]) continue;
            if (isWall(nx, ny)) continue;
            visited[idx] = 1;
            queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
        }
    }
    return { dist: 30, isPower: false };
}

function updateDemoPacmanAI() {
    if (!GameState.isDemo) return;
    const bear = GameState.players[0];
    if (!bear || !bear.alive) return;
    const tileX = Math.floor(bear.x / TILE_SIZE);
    const tileY = Math.floor(bear.y / TILE_SIZE);
    const centerX = tileX * TILE_SIZE + 4;
    const centerY = tileY * TILE_SIZE + 4;
    const isStopped = (bear.dirX === 0 && bear.dirY === 0);
    const nearCenter = Math.abs(bear.x - centerX) <= 2.5 && Math.abs(bear.y - centerY) <= 2.5;
    const tileKey = `${tileX},${tileY}`;

    if (!isStopped && (!nearCenter || _demoLastDecisionTile === tileKey)) return;
    _demoLastDecisionTile = tileKey;

    const dirs = [
        { dx: 0, dy: -1 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 1, dy: 0 }
    ];

    const validDirs = dirs.filter(d => !isWall(tileX + d.dx, tileY + d.dy));
    if (validDirs.length === 0) return;

    // Check if any dangerous ghost is close
    let nearestThreatDist = Infinity;
    GameState.cokes.forEach(c => {
        if (!c.inHouse && c.state !== 'eaten' && c.state !== 'frightened') {
            const d = Math.hypot(c.x - bear.x, c.y - bear.y);
            if (d < nearestThreatDist) nearestThreatDist = d;
        }
    });

    let bestDir = validDirs[0];
    let bestScore = -Infinity;

    validDirs.forEach(d => {
        let nx = tileX + d.dx;
        const ny = tileY + d.dy;
        if (ny === 9 && nx < 0) nx = COLS - 1;
        else if (ny === 9 && nx >= COLS) nx = 0;

        const nextPx = nx * TILE_SIZE + 4;
        const nextPy = ny * TILE_SIZE + 4;

        let score = 0;

        // 1. Evaluate ghosts (avoid chase ghosts, hunt frightened ghosts)
        GameState.cokes.forEach(c => {
            if (c.inHouse || c.state === 'eaten') return;
            const distNow = Math.hypot(c.x - bear.x, c.y - bear.y);
            const distNext = Math.hypot(c.x - nextPx, c.y - nextPy);
            if (c.state === 'frightened') {
                if (distNext < 120) {
                    score += (120 - distNext) * 2.2;
                }
            } else {
                if (distNext < 16) score -= 2000;
                else if (distNext < 34) score -= 500 / Math.max(4, distNext) * 14;
                else if (distNext < 60 && distNext < distNow) score -= 85;
            }
        });

        // 2. Seek pellets & power pellets
        const pelletInfo = findNearestPelletDistance(nx, ny);
        score += 140 / (pelletInfo.dist + 1);
        if (pelletInfo.isPower && nearestThreatDist < 75) {
            score += 90 / (pelletInfo.dist + 1);
        }

        // 3. Avoid unnecessary 180-degree jitter unless escaping a nearby ghost
        const isReverse = (bear.dirX !== 0 && d.dx === -bear.dirX) || (bear.dirY !== 0 && d.dy === -bear.dirY);
        if (isReverse && nearestThreatDist > 36 && validDirs.length > 1) {
            score -= 35;
        }

        // Tiny tie-breaker
        score += Math.random() * 0.5;

        if (score > bestScore) {
            bestScore = score;
            bestDir = d;
        }
    });

    bear.nextDirX = bestDir.dx;
    bear.nextDirY = bestDir.dy;
}

function startAttractMode() {
    GameState.victory = false;
    if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
    stopAttractMode();
    stopLobbyTimer();
    exitLobbyUI();
    GameState.inLobby = false;
    GameState.activeLobbyRoster = null;
    _demoLastDecisionTile = null;
    loadRanking();

    GameState.isDemo = true;
    GameState.adPlaying = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.paused = false;

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_END' }, '*'); } catch (_) {}
    }

    GameState.players = [createPlayerEntity({
        playerId: 'demo',
        slot: 0,
        nickname: 'DEMO',
        color: PLAYER_COLORS[0]
    })];
    GameState.score = 0;
    GameState.lives = 3;
    GameState.level = 1;
    GameState.scorePopups = [];
    GameState.dotsEatenThisLevel = 0;
    GameState.fruit.active = false;
    GameState.currentNickname = 'DEMO';

    loadMaze();
    resetRoundPositions();
    GameState.stageIntroTimer = 0;
    if (GameState.players[0]) GameState.players[0].invulnerableTimer = 0;

    updateUI();

    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('hidden');
    if (attractBanner) attractBanner.classList.remove('hidden');
    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel) qrPanel.classList.remove('hidden');
}

function stopAttractMode() {
    GameState.isDemo = false;
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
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

    if (GameState.running && !GameState.gameOver && !GameState.paused) {
        if (GameState.stageIntroTimer > 0) {
            GameState.stageIntroTimer -= dt;
        } else {
            if (GameState.isDemo) {
                updateDemoPacmanAI();
            }
            updatePlayers(dt);
            updateCokes(dt);
        }
    }
    render();
}

function endGame() {
    if (GameState.isDemo) {
        startAttractMode();
        return;
    }
    if (GameState.gameOver) return;
    audio.playGameOver();
    GameState.gameOver = true;
    GameState.running = false;
    gameOverOverlay.classList.remove('hidden');

    const ranked = [...GameState.players].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.lives !== a.lives) return b.lives - a.lives;
        return a.slot - b.slot;
    });

    const totalPlayers = ranked.length;
    const winner = ranked[0] || { nickname: GameState.currentNickname || 'PACMAN', score: GameState.score };

    // Save top score to Hall of Fame
    saveScore(winner.nickname, winner.score);

    // Render Multiplayer Podium if >1 player
    if (totalPlayers > 1) {
        if (gameOverTitle) {
            gameOverTitle.textContent = `🏆 ${winner.nickname.toUpperCase()} GANA!`;
        }
        if (mpPodium && mpPodiumList) {
            const medals = ['🥇 1°', '🥈 2°', '🥉 3°', '4°'];
            mpPodiumList.innerHTML = ranked.map((p, idx) => `
                <li style="border-left: 3px solid ${p.color};">
                    <span class="podium-rank">${medals[idx] || `${idx + 1}°`}</span>
                    <span class="podium-badge" style="background: ${p.color};">${PLAYER_LABELS[p.slot] || `P${p.slot + 1}`}</span>
                    <span class="podium-name" style="color: ${p.color};">${p.nickname.toUpperCase().substring(0, 10)}</span>
                    <span class="podium-score">${p.score.toString().padStart(3, '0')}</span>
                </li>
            `).join('');
            mpPodium.classList.remove('hidden');
        }
    } else {
        if (gameOverTitle) gameOverTitle.textContent = 'GAME OVER';
        if (mpPodium) mpPodium.classList.add('hidden');
    }

    // Send individualized game_over payload to each player's DataChannel
    const notifiedIds = new Set();
    ranked.forEach((p, idx) => {
        const ch = dataChannels.get(p.playerId);
        if (ch && ch.readyState === 'open') {
            notifiedIds.add(p.playerId);
            try {
                ch.send(JSON.stringify({
                    type: 'game_over',
                    score: p.score,
                    rank: idx + 1,
                    totalPlayers: totalPlayers,
                    winnerName: winner.nickname
                }));
            } catch (e) {}
        }
    });
    // Fallback for any other connected channel
    dataChannels.forEach((ch, pid) => {
        if (!notifiedIds.has(pid) && ch && ch.readyState === 'open') {
            try {
                ch.send(JSON.stringify({
                    type: 'game_over',
                    score: GameState.score,
                    rank: totalPlayers,
                    totalPlayers: totalPlayers,
                    winnerName: winner.nickname
                }));
            } catch (e) {}
        }
    });

    const resetDelayMs = totalPlayers > 1 ? 6000 : 3000;

    const videoOverlay = document.getElementById('video-ranking-overlay');
    if (videoOverlay) {
        videoOverlay.classList.remove('hidden');
        if (typeof fetchAndShowUpcomingGames === 'function') {
            fetchAndShowUpcomingGames();
        }
        setTimeout(() => {
            if (!GameState.running) videoOverlay.classList.add('hidden');
        }, resetDelayMs);
    }

    if (GameState._gameOverTimeout) clearTimeout(GameState._gameOverTimeout);
    GameState._gameOverTimeout = setTimeout(() => {
        GameState._gameOverTimeout = null;
        if (!GameState.running && !GameState.adPlaying && !GameState.inLobby) {
            resetSignalingAndRoom();
        }
    }, resetDelayMs);
}

function updateUI() {
    const isMulti = !GameState.isDemo && GameState.players.length > 1;
    const p0 = GameState.players[0];
    const topScore = GameState.players.reduce((m, p) => Math.max(m, p.score), 0);
    GameState.score = topScore;
    if (p0) GameState.lives = p0.lives;

    scoreElement.textContent = `SCORE: ${GameState.score.toString().padStart(3, '0')}`;
    highScoreElement.textContent = `HI: ${GameState.highScore.toString().padStart(3, '0')}`;

    if (isMulti) {
        const aliveCount = GameState.players.filter(p => p.alive).length;
        livesCountElement.textContent = `${aliveCount}/${GameState.players.length}`;
        if (playerNickElement) {
            playerNickElement.textContent = `MULTI: ${GameState.players.length}P`;
            playerNickElement.style.color = '#00e5ff';
        }
        if (mpHudBar) {
            mpHudBar.classList.remove('hidden');
            mpHudBar.innerHTML = GameState.players.map(p => {
                const hearts = p.alive ? '♥'.repeat(Math.max(0, p.lives)) : 'KO';
                return `
                    <div class="mp-hud-card ${p.alive ? '' : 'dead'}" style="--p-color: ${p.color};">
                        <div class="mp-hud-top">
                            <span class="mp-hud-tag">${PLAYER_LABELS[p.slot] || `P${p.slot + 1}`}</span>
                            <span class="mp-hud-nick">${p.nickname.substring(0, 6)}</span>
                        </div>
                        <div class="mp-hud-bottom">
                            <span>${p.score.toString().padStart(3, '0')}</span>
                            <span class="mp-hud-lives">${hearts}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    } else {
        livesCountElement.textContent = GameState.lives;
        if (mpHudBar) {
            mpHudBar.classList.add('hidden');
            mpHudBar.innerHTML = '';
        }
        if (playerNickElement) {
            if (GameState.isDemo) {
                playerNickElement.textContent = 'PLAYER: DEMO';
                playerNickElement.style.color = 'var(--amber)';
            } else {
                const nick = (p0 ? p0.nickname : GameState.currentNickname) || 'PACMAN';
                playerNickElement.textContent = `PLAYER: ${nick.toUpperCase().substring(0, 8)}`;
                playerNickElement.style.color = '';
            }
        }
    }
}

// ==========================================
// 🏆 Hall of Fame
// ==========================================
const DEFAULT_PACMAN_RANKING = [
    { name: 'PACMAN', score: 4500 },
    { name: 'BLINKY', score: 3200 },
    { name: 'PINKY', score: 2400 },
    { name: 'INKY', score: 1600 },
    { name: 'CLYDE', score: 1000 }
];

function loadRanking() {
    try {
        let ranking = JSON.parse(localStorage.getItem('pacman-ranking')) || [];
        if (!Array.isArray(ranking) || ranking.length === 0) {
            ranking = DEFAULT_PACMAN_RANKING;
        }
        const top5 = ranking.slice(0, 5);
        if (top5.length > 0 && GameState.highScore < top5[0].score) {
            GameState.highScore = top5[0].score;
            updateUI();
        }
        displayRanking(ranking);

        if (window.parent && window.parent !== window) {
            try {
                window.parent.postMessage({
                    type: 'RANKING_UPDATE',
                    slug: 'pacman',
                    ranking: top5
                }, '*');
            } catch (_) {}
        }
    } catch (e) {}
}

function saveScore(nickname, score) {
    if (score === 0) return;
    try {
        let ranking = JSON.parse(localStorage.getItem('pacman-ranking')) || [];
        ranking = ranking.filter(entry => !(entry.name === nickname && entry.score < score));
        if (!ranking.some(entry => entry.name === nickname && entry.score === score)) {
            ranking.push({ name: nickname, score: score, date: new Date().toLocaleDateString() });
        }
        ranking.sort((a, b) => b.score - a.score);
        ranking = ranking.slice(0, 5);
        localStorage.setItem('pacman-ranking', JSON.stringify(ranking));
        loadRanking();
    } catch (e) {}
}

function displayRanking(ranking) {
    if (rankingList) {
        rankingList.innerHTML = ranking.slice(0, 5).map((entry, idx) => `
            <li>
                <span class="rank">${idx + 1}.</span>
                <span class="nick">${entry.name.toUpperCase().substring(0, 10)}</span>
                <span class="score">${entry.score.toString().padStart(3, '0')}</span>
            </li>
        `).join('');
    }
    if (videoRankingList) {
        videoRankingList.innerHTML = ranking.slice(0, 5).map((entry, idx) => `
            <li>
                <span>${idx + 1}. ${entry.name.toUpperCase()}</span>
                <span>${entry.score.toString().padStart(3, '0')}</span>
            </li>
        `).join('');
    }
}

// ==========================================
// 📡 WebRTC Signaling & Handshake
// ==========================================
function getControlUrl() {
    const baseUrl = CONFIG.CONTROL_URL || 'https://controllers.myplayad.com/pacman';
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
    const roomIdEl = document.getElementById('room-id');
    if (roomIdEl) roomIdEl.textContent = `ID: ${GameState.roomId}`;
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

function setIceRouteText(text) {
    if (iceRouteElement) {
        iceRouteElement.textContent = `ICE: ${text}`;
    }
}

function getIceRouteType(stats) {
    let selectedPair = null;
    let localCandidate = null;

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
        });
        if (localCandidate) {
            return localCandidate.candidateType === 'relay' ? 'TURN' : 'STUN';
        }
    }
    return null;
}

function refreshIceRoute(pc) {
    if (!pc || !pc.getStats) return;
    pc.getStats().then(stats => {
        const routeType = getIceRouteType(stats);
        if (routeType) {
            setIceRouteText(routeType);
        } else {
            setIceRouteText('P2P');
        }
    }).catch(err => {
        setIceRouteText('P2P');
    });
}

// ==========================================
// 👥 Multiplayer 1-4P Lobby System
// ==========================================
function getNextFreeSlot() {
    const used = new Set();
    lobbyPlayers.forEach(p => used.add(p.slot));
    const maxP = CONFIG.MAX_PLAYERS || 4;
    for (let s = 0; s < maxP; s++) {
        if (!used.has(s)) return s;
    }
    return -1;
}

function getLobbyHostPlayerId() {
    let best = null;
    lobbyPlayers.forEach(p => {
        if (!best || p.slot < best.slot) best = p;
    });
    return best ? best.playerId : null;
}

function stopLobbyTimer() {
    if (GameState.lobbyTimerId) {
        clearInterval(GameState.lobbyTimerId);
        GameState.lobbyTimerId = null;
    }
}

function exitLobbyUI() {
    if (lobbyPanel) lobbyPanel.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('lobby-active');
    if (attractBanner) attractBanner.classList.remove('hidden');
}

function renderLobbyUI() {
    if (!lobbyPanel || !lobbySlotsEl) return;
    if (lobbyCountdownBadge) {
        lobbyCountdownBadge.textContent = `INICIA EN ${GameState.lobbyCountdown}s`;
    }
    const bySlot = new Map();
    lobbyPlayers.forEach(p => bySlot.set(p.slot, p));
    const hostId = getLobbyHostPlayerId();
    const maxP = CONFIG.MAX_PLAYERS || 4;

    let html = '';
    for (let s = 0; s < maxP; s++) {
        const p = bySlot.get(s);
        const color = PLAYER_COLORS[s];
        if (p) {
            const isHost = p.playerId === hostId;
            html += `
                <div class="lobby-slot-row occupied" style="--slot-color: ${color};">
                    <div class="lobby-slot-left">
                        <span class="lobby-slot-badge">${PLAYER_LABELS[s]}</span>
                        <span class="lobby-slot-name">${p.nickname}</span>
                    </div>
                    <span class="lobby-slot-host">${isHost ? '★ HOST' : 'LISTO'}</span>
                </div>
            `;
        } else {
            html += `
                <div class="lobby-slot-row" style="--slot-color: ${color};">
                    <div class="lobby-slot-left">
                        <span class="lobby-slot-badge" style="opacity:0.45;">${PLAYER_LABELS[s]}</span>
                        <span class="lobby-slot-empty">ESPERANDO JUGADOR...</span>
                    </div>
                </div>
            `;
        }
    }
    lobbySlotsEl.innerHTML = html;
}

function broadcastLobbyUpdate() {
    const sorted = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
    const hostId = getLobbyHostPlayerId();
    const playersPayload = sorted.map(p => ({
        slot: p.slot,
        label: PLAYER_LABELS[p.slot],
        nickname: p.nickname,
        color: p.color,
        isHost: p.playerId === hostId
    }));

    sorted.forEach(p => {
        const dc = dataChannels.get(p.playerId);
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'lobby_update',
                    slot: p.slot,
                    color: p.color,
                    isHost: p.playerId === hostId,
                    players: playersPayload,
                    countdown: GameState.lobbyCountdown
                }));
            } catch (_) {}
        }
    });
}

function enterOrUpdateLobby(playerId, rawNick) {
    // If game is already actively playing (not demo, not lobby, not game over), ignore late joins
    if ((GameState.running && !GameState.isDemo) || GameState.adPlaying) {
        return;
    }

    const cleanNick = (rawNick || 'PACMAN').toString().trim().toUpperCase().substring(0, 10) || 'PACMAN';
    let entry = lobbyPlayers.get(playerId);
    if (!entry) {
        const slot = getNextFreeSlot();
        if (slot === -1) return; // Room full
        entry = {
            playerId,
            slot,
            nickname: cleanNick,
            color: PLAYER_COLORS[slot]
        };
        lobbyPlayers.set(playerId, entry);
    } else {
        entry.nickname = cleanNick;
    }

    if (GameState._gameOverTimeout) {
        clearTimeout(GameState._gameOverTimeout);
        GameState._gameOverTimeout = null;
    }
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

    if (!GameState.inLobby) {
        GameState.inLobby = true;
        GameState.lobbyCountdown = 15;
        if (waitingOverlay) {
            waitingOverlay.classList.remove('hidden');
            waitingOverlay.classList.add('lobby-active');
        }
        if (attractBanner) attractBanner.classList.add('hidden');
        if (lobbyPanel) lobbyPanel.classList.remove('hidden');
        const qrPanel = document.getElementById('waiting-qr-panel');
        if (qrPanel) qrPanel.classList.remove('hidden');

        stopLobbyTimer();
        GameState.lobbyTimerId = setInterval(() => {
            if (!GameState.inLobby) {
                stopLobbyTimer();
                return;
            }
            GameState.lobbyCountdown--;
            if (GameState.lobbyCountdown <= 0) {
                startLobbyGame();
            } else {
                renderLobbyUI();
                broadcastLobbyUpdate();
            }
        }, 1000);
    }

    renderLobbyUI();
    broadcastLobbyUpdate();

    // Auto-start immediately when all 4 players join
    if (lobbyPlayers.size >= (CONFIG.MAX_PLAYERS || 4)) {
        startLobbyGame();
    }
}

function startLobbyGame() {
    if (!GameState.inLobby || lobbyPlayers.size === 0) return;
    stopLobbyTimer();
    exitLobbyUI();
    GameState.inLobby = false;

    const sortedRoster = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
    GameState.activeLobbyRoster = sortedRoster;
    const hostNick = sortedRoster[0]?.nickname || 'PACMAN';
    GameState.currentNickname = hostNick;

    playPreGameAdThenStart(hostNick, () => {
        startNewGame(GameState.activeLobbyRoster);
    });
}

function sendGameStartToControllers() {
    const roster = (GameState.activeLobbyRoster && GameState.activeLobbyRoster.length > 0)
        ? GameState.activeLobbyRoster
        : Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);

    const sentIds = new Set();
    roster.forEach(p => {
        const dc = dataChannels.get(p.playerId);
        if (dc && dc.readyState === 'open') {
            sentIds.add(p.playerId);
            try {
                dc.send(JSON.stringify({
                    type: 'game_start',
                    slot: p.slot,
                    color: p.color,
                    nickname: p.nickname
                }));
            } catch (_) {}
        }
    });

    dataChannels.forEach((dc, pid) => {
        if (!sentIds.has(pid) && dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'game_start',
                    slot: 0,
                    color: PLAYER_COLORS[0]
                }));
            } catch (_) {}
        }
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

    const wasInLobby = lobbyPlayers.delete(playerId);

    // Preservar la transición de GAME OVER / Victoria hasta que termine su temporizador
    if (GameState.gameOver || GameState.victory) {
        return;
    }

    // Si estamos en lobby y aún quedan jugadores, actualizar lobby
    if (GameState.inLobby && lobbyPlayers.size > 0) {
        renderLobbyUI();
        broadcastLobbyUpdate();
        return;
    }

    // Si estamos en partida activa, marcar solo al jugador desconectado como eliminado
    if (GameState.running && !GameState.isDemo && !GameState.inLobby) {
        const activePlayer = GameState.players.find(p => p.playerId === playerId);
        if (activePlayer) {
            activePlayer.alive = false;
            activePlayer.lives = 0;
            activePlayer.disconnected = true;
            updateUI();
        }
        const anyAlive = GameState.players.some(p => p.alive);
        if (peerConnections.size > 0) {
            if (!anyAlive) endGame();
            return;
        }
        // Si todos los celulares se desconectaron pero era partida multijugador y todos quedaron KO:
        if (!anyAlive && GameState.players.some(p => p.playerId !== 'local')) {
            // Fall through to reset room below
        } else if (GameState.players.some(p => p.playerId === 'local' && p.alive)) {
            return;
        }
    }

    if (peerConnections.size === 0 && (!GameState.isDemo || GameState.inLobby || wasInLobby)) {
        stopLobbyTimer();
        exitLobbyUI();
        GameState.inLobby = false;
        GameState.activeLobbyRoster = null;

        // Cancelar cualquier publicidad pre-juego en curso y restaurar estado inicial con nuevo QR
        if (typeof window._abortCurrentAd === 'function') {
            window._abortCurrentAd();
        } else if (GameState.adPlaying) {
            if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);
        }
        audio.stopBGM?.();
        audio.stopEngine?.();
        if (GameState._gameOverTimeout) {
            clearTimeout(GameState._gameOverTimeout);
            GameState._gameOverTimeout = null;
        }
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
        const videoOverlay = document.getElementById('video-ranking-overlay');
        if (videoOverlay) videoOverlay.classList.add('hidden');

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
                    maxPlayers: CONFIG.MAX_PLAYERS || 4
                }));
            } catch (_) {}
        }
        startAttractMode();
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
            console.log(`[watchdog] Controlador ${playerId} inactivo >9s, desconectando`);
            handleControllerDisconnect(playerId, true);
        }
    }
}, 2000);

async function handleOffer(data) {
    const { playerId, type } = data;
    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) ? window.GAME_CONFIG.getIceConfig() : getIceConfig();
    const pc = new RTCPeerConnection(rtcConfig);
    if (!pendingCandidates.has(playerId)) {
        pendingCandidates.set(playerId, []);
    }
    
    if (window.GAME_CONFIG && window.GAME_CONFIG.attachPCDiagnostics) {
        try { window.GAME_CONFIG.attachPCDiagnostics(pc, `pc-${playerId}`); } catch (e) {}
    }
    peerConnections.set(playerId, pc);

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
            try { window.GAME_CONFIG.attachDataChannelDiagnostics(receiveChannel, `dc-${playerId}`); } catch (e) {}
        }

        setupDataChannel(receiveChannel, playerId);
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

    await pc.setRemoteDescription(new RTCSessionDescription({ type: type || 'offer', sdp }));
    const queued = pendingCandidates.get(playerId) || [];
    while (queued.length > 0) {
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

function resetSignalingAndRoom() {
    stopLobbyTimer();
    exitLobbyUI();
    GameState.inLobby = false;
    GameState.activeLobbyRoster = null;

    dataChannels.forEach(ch => { try { ch.close(); } catch (_) {} });
    peerConnections.forEach(pc => { try { pc.close(); } catch (_) {} });
    dataChannels.clear();
    peerConnections.clear();
    pendingCandidates.clear();
    lobbyPlayers.clear();

    GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
    gameOverOverlay.classList.add('hidden');
    updateQrCode();
    startAttractMode();
    
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'register',
            role: 'host',
            roomId: GameState.roomId,
            maxPlayers: CONFIG.MAX_PLAYERS || 4
        }));
    } else {
        connectSignaling();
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

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            updateQrCode();
            socket.send(JSON.stringify({
                type: 'register',
                role: 'host',
                roomId: GameState.roomId,
                maxPlayers: CONFIG.MAX_PLAYERS || 4
            }));
        };

        socket.onmessage = async (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.type === 'offer') {
                    await handleOffer(data);
                } else if (data.type === 'candidate') {
                    const pc = peerConnections.get(data.playerId);
                    if (data.candidate) {
                        if (pc && pc.remoteDescription) {
                            try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (_) {}
                        } else {
                            if (!pendingCandidates.has(data.playerId)) {
                                pendingCandidates.set(data.playerId, []);
                            }
                            pendingCandidates.get(data.playerId).push(data.candidate);
                        }
                    }
                } else if (data.type === 'controller_connected') {
                    // Mantener QR visible en lobby para que puedan unirse jugadores 2-4
                    console.log(`[signaling] Controlador conectado (playerId=${data.playerId})`);
                } else if (data.type === 'controller_disconnected') {
                    const targetId = data.playerId;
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
                console.error('Error procesando mensaje signaling:', err);
            }
        };

        socket.onclose = () => {
            setTimeout(connectSignaling, 2000);
        };
    } catch (e) {
        console.error('Error conectando signaling:', e);
    }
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

    const startDirectlyWithoutAd = () => {
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
        sendGameStartToControllers();
        startGameCallback();
    };

    if (!adVideoOverlay || !adVideoPlayer) {
        startDirectlyWithoutAd();
        return;
    }

    let adAbortedBeforePlayback = false;
    window._abortCurrentAd = () => {
        adAbortedBeforePlayback = true;
        if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
        GameState.adPlaying = false;
        GameState.paused = false;
        audio.setMutedForAd(false);
    };

    const startAdPlayback = (videoUrl) => {
        if (adAbortedBeforePlayback || !GameState.adPlaying) return;
        if (!videoUrl) {
            console.log('[ad] No hay video publicitario configurado. Arrancando partida de una.');
            startDirectlyWithoutAd();
            return;
        }

        // SOLO avisar al celular si REALMENTE hay un video publicitario válido para reproducir
        broadcastToControllers({ type: 'ad_playing', nickname: nickname });

        GameState.adPlaying = true;
        if (adPilotName) adPilotName.textContent = `PILOTO: ${(nickname || 'PACMAN').toUpperCase()}`;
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

            sendGameStartToControllers();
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

function setupDataChannel(channel, playerId) {
    channel.onopen = () => {
        channel._lastSeen = Date.now();
        console.log(`WebRTC DataChannel conectado con Pacman (Player ${playerId})`);
        refreshIceRoute(peerConnections.get(playerId));
    };

    channel.onclose = () => {
        handleControllerDisconnect(playerId, true);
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
                enterOrUpdateLobby(playerId, msg.nickname || msg.value || 'PACMAN');
            } else if (msg.type === 'start_game') {
                if (GameState.inLobby && playerId === getLobbyHostPlayerId()) {
                    startLobbyGame();
                }
            } else if (msg.dir) {
                // Discrete Directional Swipe / D-Pad routed ONLY to this playerId
                handleDirection(msg.dir, playerId);
            } else if (msg.type === 'input' || (msg.x !== undefined && msg.y !== undefined)) {
                // Joystick angle to discrete direction routed ONLY to this playerId
                const x = msg.x || 0;
                const y = msg.y || 0;
                if (Math.abs(x) > 0.4 || Math.abs(y) > 0.4) {
                    if (Math.abs(x) > Math.abs(y)) {
                        handleDirection(x > 0 ? 'RIGHT' : 'LEFT', playerId);
                    } else {
                        handleDirection(y > 0 ? 'DOWN' : 'UP', playerId);
                    }
                }
            } else if (msg.type === 'restart' && GameState.gameOver) {
                startNewGame();
            }
        } catch (err) {}
    };
}

function handleDirection(dir, playerId = null) {
    if (GameState.adPlaying || GameState.isDemo || GameState.inLobby) return;
    if (!GameState.running || GameState.gameOver) {
        if (playerId === null) startNewGame();
        return;
    }

    const target = playerId !== null
        ? GameState.players.find(p => p.playerId === playerId)
        : GameState.players[0];

    if (!target || !target.alive) return;

    if (dir === 'UP') {
        target.nextDirX = 0;
        target.nextDirY = -1;
    } else if (dir === 'DOWN') {
        target.nextDirX = 0;
        target.nextDirY = 1;
    } else if (dir === 'LEFT') {
        target.nextDirX = -1;
        target.nextDirY = 0;
    } else if (dir === 'RIGHT') {
        target.nextDirX = 1;
        target.nextDirY = 0;
    }
}

// Keyboard controls fallback for desktop browser testing (1P local & P1 control)
window.addEventListener('keydown', (e) => {
    if (GameState.adPlaying) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
            if (typeof window._finishCurrentAd === 'function') {
                window._finishCurrentAd();
            }
        }
        return;
    }

    audio.init();
    const key = e.key.toLowerCase();

    if (GameState.inLobby) {
        if (key === 'enter' || key === ' ') {
            startLobbyGame();
        }
        return;
    }
    
    // Auto-iniciar partida real local 1P al presionar cualquier tecla direccional, espacio o enter
    if (['arrowup', 'w', 'arrowdown', 's', 'arrowleft', 'a', 'arrowright', 'd', 'enter', ' '].includes(key)) {
        if (GameState.isDemo || !GameState.running || GameState.gameOver) {
            GameState.activeLobbyRoster = null;
            lobbyPlayers.clear();
            playPreGameAdThenStart('PACMAN', () => startNewGame());
            return;
        }
    }

    if (key === 'arrowup' || key === 'w') handleDirection('UP', null);
    if (key === 'arrowdown' || key === 's') handleDirection('DOWN', null);
    if (key === 'arrowleft' || key === 'a') handleDirection('LEFT', null);
    if (key === 'arrowright' || key === 'd') handleDirection('RIGHT', null);
});

mainScreen.addEventListener('click', () => {
    if (GameState.adPlaying) return;
    audio.init();
    if (GameState.inLobby) {
        startLobbyGame();
        return;
    }
    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        GameState.activeLobbyRoster = null;
        lobbyPlayers.clear();
        playPreGameAdThenStart('PACMAN', () => startNewGame());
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

// ==========================================
// 🚀 Initial Launch
// ==========================================
loadMaze();
startAttractMode();
loadRanking();
updateUI();
updateQrCode();
autoScale();
render();
setInterval(loadRanking, 30000);
requestAnimationFrame(gameLoop);
connectSignaling();

function initDomAndAttract() {
    updateQrCode();
    autoScale();
    loadRanking();
    if (!GameState.isDemo && !GameState.running && !GameState.adPlaying) {
        startAttractMode();
    }

    const audioToggleBtn = document.getElementById('audio-toggle-btn');
    if (audioToggleBtn) {
        audioToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!audio.ctx) audio.init();
            else audio.resume();
        });
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel) {
        qrPanel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            audio.init();
            if (GameState.inLobby) {
                startLobbyGame();
                return;
            }
            GameState.activeLobbyRoster = null;
            lobbyPlayers.clear();
            playPreGameAdThenStart('PACMAN', () => startNewGame());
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
