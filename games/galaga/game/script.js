// Galaga Retro Arcade - MyPlayAd
// Canvas base: 200 x 160 px, CRT Scanlines, WebRTC Host, Web Audio API Synthesizer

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
const qrContainer = document.getElementById('qrcode');
const iceRouteElement = document.getElementById('ice-route');

const adVideoOverlay = document.getElementById('ad-video-overlay');
const adVideoPlayer = document.getElementById('ad-video-player');
const adCountdown = document.getElementById('ad-countdown');
const adPilotName = document.getElementById('ad-pilot-name');
const lobbyOverlay = document.getElementById('lobby-overlay');
const lobbyRoster = document.getElementById('lobby-roster');
const lobbyCountdownEl = document.getElementById('lobby-countdown');
const multiplayerHud = document.getElementById('multiplayer-hud');
const podiumContainer = document.getElementById('podium-container');
const podiumList = document.getElementById('podium-list');
let cachedAdVideoUrl = null;
let adVideoPromise = null;

const PLAYER_COLORS = ['#3dff8a', '#ffb703', '#00e5ff', '#ff4d94'];
const LOBBY_COUNTDOWN_SECONDS = 15;

const CANVAS_WIDTH = 200;
const CANVAS_HEIGHT = 160;

// ==========================================
// 🔊 Retro Arcade Web Audio API Synthesizer
// ==========================================
class GalagaAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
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
                this.masterGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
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

    isBlocked() {
        return this.adMuted || (typeof GameState !== 'undefined' && (GameState.adPlaying || GameState.isDemo));
    }

    playLaser() {
        if (this.isBlocked()) return;
        broadcastSFX('laser');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(1400, t);
            osc.frequency.exponentialRampToValueAtTime(260, t + 0.08);
            gain.gain.setValueAtTime(0.28, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.08);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.08);
        } catch (e) {}
    }

    playAlienHit() {
        if (this.isBlocked()) return;
        broadcastSFX('alienHit');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(480, t);
            osc.frequency.linearRampToValueAtTime(160, t + 0.06);
            gain.gain.setValueAtTime(0.22, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.06);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.06);
        } catch (e) {}
    }

    playBossDamage() {
        if (this.isBlocked()) return;
        broadcastSFX('bossHit');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(800, t);
            osc.frequency.linearRampToValueAtTime(1100, t + 0.07);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.07);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.07);
        } catch (e) {}
    }

    playAlienExplosion() {
        if (this.isBlocked()) return;
        broadcastSFX('alienKilled');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(220, t);
            osc.frequency.linearRampToValueAtTime(30, t + 0.22);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.22);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.22);
        } catch (e) {}
    }

    playDiveChirp() {
        if (this.isBlocked()) return;
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(700, t);
            osc.frequency.linearRampToValueAtTime(450, t + 0.1);
            osc.frequency.linearRampToValueAtTime(600, t + 0.2);
            gain.gain.setValueAtTime(0.18, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.2);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.2);
        } catch (e) {}
    }

    playTractorBeam() {
        if (this.isBlocked()) return;
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.linearRampToValueAtTime(540, t + 0.15);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.15);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.15);
        } catch (e) {}
    }

    playPlayerExplosion() {
        if (this.isBlocked()) return;
        broadcastSFX('playerExplode');
        if (!this.ctx) return;
        this.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(140, t);
            osc.frequency.linearRampToValueAtTime(20, t + 0.45);
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.45);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.45);
        } catch (e) {}
    }

    playStageIntro() {
        if (this.isBlocked()) return;
        if (!this.ctx) return;
        this.resume();
        const notes = [293.66, 369.99, 440, 587.33, 523.25, 659.25, 783.99];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, t + idx * 0.09);
            gain.gain.setValueAtTime(0.22, t + idx * 0.09);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.09 + 0.12);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.09);
            osc.stop(t + idx * 0.09 + 0.13);
        });
    }

    playStageClear() {
        if (this.isBlocked()) return;
        broadcastSFX('waveClear');
        if (!this.ctx) return;
        this.resume();
        const notes = [440, 554.37, 659.25, 880, 1108.73];
        const t = this.ctx.currentTime;
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, t + idx * 0.08);
            gain.gain.setValueAtTime(0.25, t + idx * 0.08);
            gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.08 + 0.14);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t + idx * 0.08);
            osc.stop(t + idx * 0.08 + 0.15);
        });
    }

    playGameOver() {
        if (this.isBlocked()) return;
        broadcastSFX('gameover');
        if (!this.ctx) return;
        this.resume();
        const notes = [440, 392, 349.23, 329.63, 293.66, 220];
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
const audio = new GalagaAudio();

function broadcastSFX(sound, param = null) {
    if (typeof GameState !== 'undefined' && (GameState.isDemo || GameState.adPlaying)) return;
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
// 🌌 Galaga Game State & Entities
// ==========================================
const PLAYER_WIDTH = 15;
const PLAYER_HEIGHT = 13;
const PLAYER_SPEED = 240;
const MAX_PLAYER_BULLETS_PER_SHIP = 16; // Permite disparos rápidos continuos por nave

let gameOverRestartTimer = null;
let lobbyTimerInterval = null;
let pendingRoster = null;

function getSpawnX(index, totalCount) {
    if (totalCount <= 1) return (CANVAS_WIDTH - PLAYER_WIDTH) / 2;
    const margin = totalCount === 2 ? 40 : (totalCount === 3 ? 22 : 12);
    const span = CANVAS_WIDTH - margin * 2 - PLAYER_WIDTH;
    return margin + (span / (totalCount - 1)) * index;
}

function createPlayerShip(slot, playerId, nickname, index = 0, totalCount = 1) {
    const spawnX = getSpawnX(index, totalCount);
    return {
        slot: slot,
        playerId: playerId,
        nickname: (nickname || `P${slot + 1}`).toUpperCase().substring(0, 10),
        color: PLAYER_COLORS[slot % PLAYER_COLORS.length],
        spawnX: spawnX,
        x: spawnX,
        y: CANVAS_HEIGHT - 19,
        vx: 0,
        lives: 3,
        score: 0,
        alive: true,
        disconnected: false,
        bankAngle: 0,
        invulnerableTimer: 1.8,
        isCaptured: false,
        captureProgress: 0,
        captureRotation: 0,
        captureContactTimer: 0,
        fireCooldown: 0,
        muzzleFlashTimer: 0,
        input: { moveX: 0, left: false, right: false }
    };
}

const GameState = {
    running: false,
    isDemo: false,
    inLobby: false,
    lobbyCountdown: LOBBY_COUNTDOWN_SECONDS,
    gameOver: false,
    adPlaying: false,
    paused: false,
    isLocalKeyboard: false,
    score: 0,
    highScore: 0,
    lives: 3,
    stage: 1,
    stageIntroTimer: 0,
    stageClearTimer: 0,
    currentNickname: 'Player',
    roomId: Math.random().toString(36).substring(2, 6).toUpperCase(),
    lastTime: 0,
    
    // Players (1 to 4 simultaneous ships)
    players: [createPlayerShip(0, 'local', 'PILOT', 0, 1)],
    
    // Bullets & Objects
    bullets: [],       // Player torpedoes
    alienBullets: [],  // Alien red pulses
    aliens: [],        // Galaga swarm
    explosions: [],    // Particle explosions & shockwaves
    scorePopups: [],   // Floating score indicators (+160, +400, etc.)
    stars: [],         // Multi-depth parallax starfield
    
    // Wave & Visual FX state
    formationSway: 0,
    formationTimer: 0,
    nextDiveTimer: 2.0,
    wingAnimFlip: false,
    animTimer: 0,
    animTimerTotal: 0,
    animFrame: 0,
    screenShake: 0,
    
    // Active Tractor Beam from a Boss
    tractorBeam: null // { boss, x, y, width, timer, state }
};

function getAliveShips() {
    return GameState.players.filter(p => p.alive && p.lives > 0 && !p.isCaptured);
}

function getShipByPlayerId(playerId) {
    return GameState.players.find(p => p.playerId === playerId) || null;
}

function syncAggregateStats() {
    if (!GameState.players || GameState.players.length === 0) return;
    let topScore = 0;
    let totalLives = 0;
    for (let i = 0; i < GameState.players.length; i++) {
        const p = GameState.players[i];
        if (p.score > topScore) topScore = p.score;
        if (p.lives > 0) totalLives += p.lives;
    }
    GameState.score = topScore;
    GameState.lives = GameState.players.length === 1 ? GameState.players[0].lives : totalLives;
    if (!GameState.isDemo && GameState.score > GameState.highScore) {
        GameState.highScore = GameState.score;
    }
}

// 🌌 High-Fidelity 3-Tier Parallax Starfield Generator
function initStarfield(count = 75) {
    const stars = [];
    const colorsTier1 = ['#3a0ca3', '#4361ee', '#7209b7', '#0077b6', '#3f37c9', '#4cc9f0'];
    const colorsTier2 = ['#00f5d4', '#ffb703', '#3dff8a', '#ff4d6d', '#ffffff', '#ffd166'];
    const colorsTier3 = ['#ffffff', '#fff382', '#e0fbfc'];
    
    // Tier 1: Distant Deep Cosmos (35 stars, slow, subtle, tiny)
    for (let i = 0; i < 35; i++) {
        stars.push({
            tier: 1,
            x: Math.random() * CANVAS_WIDTH,
            y: Math.random() * CANVAS_HEIGHT,
            speed: 0.25 + Math.random() * 0.2,
            size: 1,
            color: colorsTier1[Math.floor(Math.random() * colorsTier1.length)],
            alpha: 0.35 + Math.random() * 0.3,
            twinkleSpeed: 1.0 + Math.random() * 2.0
        });
    }
    // Tier 2: Midfield Nebula (25 stars, medium speed, color-twinkle)
    for (let i = 0; i < 25; i++) {
        stars.push({
            tier: 2,
            x: Math.random() * CANVAS_WIDTH,
            y: Math.random() * CANVAS_HEIGHT,
            speed: 0.8 + Math.random() * 0.4,
            size: 1,
            color: colorsTier2[Math.floor(Math.random() * colorsTier2.length)],
            alpha: 0.7 + Math.random() * 0.3,
            twinkleSpeed: 2.0 + Math.random() * 3.0
        });
    }
    // Tier 3: Foreground Hyperspace (15 stars, bright, fast, cross-glimmer)
    for (let i = 0; i < 15; i++) {
        stars.push({
            tier: 3,
            x: Math.random() * CANVAS_WIDTH,
            y: Math.random() * CANVAS_HEIGHT,
            speed: 1.8 + Math.random() * 0.6,
            size: 2,
            color: colorsTier3[Math.floor(Math.random() * colorsTier3.length)],
            alpha: 0.95,
            twinkleSpeed: 3.5 + Math.random() * 3.0
        });
    }
    return stars;
}

// Build Swarm Formation Grid (40 enemies)
function createSwarmFormation(stage = 1) {
    const aliens = [];
    let idCounter = 1;
    
    // Row 0: 4 Boss Galagas (Cols 3, 4, 5, 6)
    for (let c = 3; c <= 6; c++) {
        const colX = 20 + c * 16;
        const rowY = 18;
        aliens.push({
            id: idCounter++,
            type: 'boss',
            col: c,
            row: 0,
            homeX: colX,
            homeY: rowY,
            x: colX,
            y: -20, // starts offscreen for swoop in
            width: 12,
            height: 10,
            hp: 2,
            maxHp: 2,
            pointsFormation: 150,
            pointsDive: 400,
            state: 'entering', // 'entering', 'formation', 'diving', 'returning', 'beaming'
            pathProgress: 0,
            path: generateEntrancePath(c, 0, (c - 3) * 0.18 + 0.6),
            diveSpeed: 90 + stage * 6,
            angle: 0
        });
    }

    // Rows 1 & 2: Red Butterflies (Goei) (Cols 1 to 8, 8 per row = 16)
    for (let r = 1; r <= 2; r++) {
        for (let c = 1; c <= 8; c++) {
            const colX = 20 + c * 16;
            const rowY = 18 + r * 10;
            aliens.push({
                id: idCounter++,
                type: 'butterfly',
                col: c,
                row: r,
                homeX: colX,
                homeY: rowY,
                x: colX,
                y: -20,
                width: 11,
                height: 9,
                hp: 1,
                maxHp: 1,
                pointsFormation: 80,
                pointsDive: 160,
                state: 'entering',
                pathProgress: 0,
                path: generateEntrancePath(c, r, (r === 1 ? c * 0.1 : (9 - c) * 0.1) + 0.3),
                diveSpeed: 95 + stage * 7,
                angle: 0
            });
        }
    }

    // Rows 3 & 4: Blue Bees (Zako) (Cols 0 to 9, 10 per row = 20)
    for (let r = 3; r <= 4; r++) {
        for (let c = 0; c <= 9; c++) {
            const colX = 20 + c * 16;
            const rowY = 18 + r * 10;
            aliens.push({
                id: idCounter++,
                type: 'bee',
                col: c,
                row: r,
                homeX: colX,
                homeY: rowY,
                x: colX,
                y: -20,
                width: 10,
                height: 9,
                hp: 1,
                maxHp: 1,
                pointsFormation: 50,
                pointsDive: 100,
                state: 'entering',
                pathProgress: 0,
                path: generateEntrancePath(c, r, (c % 2 === 0 ? c * 0.08 : (10 - c) * 0.08)),
                diveSpeed: 100 + stage * 8,
                angle: 0
            });
        }
    }

    return aliens;
}

// Generate parametric entrance swoop curves
function generateEntrancePath(col, row, delay = 0) {
    const isLeft = col < 5;
    const startX = isLeft ? -15 : CANVAS_WIDTH + 15;
    const startY = 40 + (row * 15);
    const loopCenterX = isLeft ? 60 : 140;
    const loopCenterY = 90;
    
    return {
        delay: delay,
        startX: startX,
        startY: startY,
        loopX: loopCenterX,
        loopY: loopCenterY,
        duration: 2.2
    };
}

// ==========================================
// 🚀 Game Setup & Reset
// ==========================================
function startNewGame(roster = null) {
    if (gameOverRestartTimer) {
        clearTimeout(gameOverRestartTimer);
        gameOverRestartTimer = null;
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
    GameState.score = 0;
    GameState.lives = 3;
    GameState.stage = 1;
    GameState.gameOver = false;
    GameState.running = true;
    GameState.bullets = [];
    GameState.alienBullets = [];
    GameState.explosions = [];
    GameState.scorePopups = [];
    GameState.tractorBeam = null;

    if (lobbyOverlay) lobbyOverlay.classList.add('hidden');
    if (podiumContainer) podiumContainer.classList.add('hidden');

    const activeRoster = (Array.isArray(roster) && roster.length > 0)
        ? roster
        : (pendingRoster && pendingRoster.length > 0 ? pendingRoster : null);
    pendingRoster = null;

    if (activeRoster && activeRoster.length > 0) {
        GameState.isLocalKeyboard = false;
        const sorted = [...activeRoster].sort((a, b) => a.slot - b.slot).slice(0, 4);
        GameState.players = sorted.map((p, idx) =>
            createPlayerShip(p.slot, p.playerId, p.nickname, idx, sorted.length)
        );
        GameState.currentNickname = GameState.players[0].nickname;
    } else {
        GameState.isLocalKeyboard = true;
        if (!GameState.currentNickname || GameState.currentNickname === 'DEMO') {
            GameState.currentNickname = 'PILOT';
        }
        GameState.players = [
            createPlayerShip(0, 'local', GameState.currentNickname, 0, 1)
        ];
    }

    syncAggregateStats();

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_START' }, '*'); } catch (_) {}
    }

    audio.setMutedForAd(false);
    startStage(1);
    
    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
    updateUI();
}

function startStage(stageNum) {
    GameState.stage = stageNum;
    GameState.stageIntroTimer = 2.0; // 2 seconds "STAGE X" banner
    GameState.stageClearTimer = 0;
    GameState.aliens = createSwarmFormation(stageNum);
    GameState.bullets = [];
    GameState.alienBullets = [];
    GameState.tractorBeam = null;
    GameState.nextDiveTimer = 2.5;
    
    audio.playStageIntro();
}

function resetPlayerPosition(ship) {
    const target = ship || GameState.players[0];
    if (!target) return;
    target.x = target.spawnX !== undefined ? target.spawnX : (CANVAS_WIDTH - PLAYER_WIDTH) / 2;
    target.y = CANVAS_HEIGHT - 19;
    target.vx = 0;
    target.bankAngle = 0;
    target.invulnerableTimer = 1.8;
    target.isCaptured = false;
    target.captureProgress = 0;
    target.captureRotation = 0;
    target.captureContactTimer = 0;
    target.muzzleFlashTimer = 0;
}

// ==========================================
// 🕹️ Input & Update Loop
// ==========================================
function handleInput(dt) {
    if (!GameState.running || GameState.gameOver) return;

    for (let i = 0; i < GameState.players.length; i++) {
        const ship = GameState.players[i];
        if (!ship.alive || ship.lives <= 0) continue;

        if (ship.invulnerableTimer > 0) {
            ship.invulnerableTimer = Math.max(0, ship.invulnerableTimer - dt);
        }
        if (ship.muzzleFlashTimer > 0) {
            ship.muzzleFlashTimer = Math.max(0, ship.muzzleFlashTimer - dt);
        }
        if (ship.fireCooldown > 0) {
            ship.fireCooldown = Math.max(0, ship.fireCooldown - dt);
        }

        if (ship.isCaptured) continue;

        ship.x += ship.vx * dt;
        if (ship.x < 2) ship.x = 2;
        if (ship.x + PLAYER_WIDTH > CANVAS_WIDTH - 2) {
            ship.x = CANVAS_WIDTH - 2 - PLAYER_WIDTH;
        }

        const targetBank = ship.vx < -10 ? -0.16 : (ship.vx > 10 ? 0.16 : 0);
        ship.bankAngle += (targetBank - ship.bankAngle) * Math.min(1, dt * 18);
    }
}

function shootTorpedo(ship = null) {
    const shooter = ship || GameState.players[0];
    if (!GameState.running || GameState.gameOver || !shooter) return;
    if (!shooter.alive || shooter.lives <= 0 || shooter.isCaptured) return;

    let shipBullets = 0;
    for (let i = 0; i < GameState.bullets.length; i++) {
        if (GameState.bullets[i].ownerId === shooter.playerId) shipBullets++;
    }
    if (shipBullets >= MAX_PLAYER_BULLETS_PER_SHIP) return;
    if (shooter.fireCooldown > 0) return;

    // Enfriamiento ultra-rápido (40ms): la nave dispara tan rápido como el usuario toque el botón
    shooter.fireCooldown = 0.04;
    shooter.muzzleFlashTimer = 0.08;
    audio.playLaser();

    // Twin Torpedoes launched from wing cannons
    const pX = shooter.x;
    const pY = shooter.y;
    GameState.bullets.push({
        x: pX + 1,
        y: pY - 2,
        w: 2,
        h: 6,
        speed: 380,
        ownerSlot: shooter.slot,
        ownerId: shooter.playerId,
        color: shooter.color
    });
    GameState.bullets.push({
        x: pX + PLAYER_WIDTH - 3,
        y: pY - 2,
        w: 2,
        h: 6,
        speed: 380,
        ownerSlot: shooter.slot,
        ownerId: shooter.playerId,
        color: shooter.color
    });
}

let demoFireTimer = 0;

function updateDemoAI(dt) {
    const ship = GameState.players[0];
    if (!ship || !GameState.isDemo || !GameState.running || GameState.gameOver || GameState.paused || GameState.adPlaying || ship.isCaptured) return;

    const shipCenterX = ship.x + PLAYER_WIDTH / 2;
    const shipY = ship.y;
    let dodgeDir = 0;

    // 1. Evaluar amenazas inminentes: rayos tractores, balas enemigas y aliens en picada
    if (GameState.tractorBeam && GameState.tractorBeam.state !== 'charging') {
        const tb = GameState.tractorBeam;
        const distBeam = shipCenterX - tb.x;
        if (Math.abs(distBeam) < tb.maxWidth + 14) {
            dodgeDir = distBeam >= 0 ? 1 : -1;
            if (shipCenterX > CANVAS_WIDTH - 24) dodgeDir = -1;
            if (shipCenterX < 24) dodgeDir = 1;
        }
    }

    if (dodgeDir === 0) {
        let urgentThreat = null;
        let urgentScore = Infinity;

        for (let i = 0; i < GameState.alienBullets.length; i++) {
            const ab = GameState.alienBullets[i];
            if (ab.y > shipY - 78 && ab.y < shipY + 12) {
                const dx = Math.abs(ab.x - shipCenterX);
                if (dx < 20) {
                    const urgency = (shipY - ab.y) + dx * 1.5;
                    if (urgency < urgentScore) {
                        urgentScore = urgency;
                        urgentThreat = { x: ab.x };
                    }
                }
            }
        }

        for (let i = 0; i < GameState.aliens.length; i++) {
            const a = GameState.aliens[i];
            if ((a.state === 'diving' || a.state === 'beaming') && a.y > shipY - 72 && a.y < shipY + 14) {
                const acx = a.x + a.width / 2;
                const dx = Math.abs(acx - shipCenterX);
                if (dx < 24) {
                    const urgency = (shipY - a.y) + dx * 1.2;
                    if (urgency < urgentScore) {
                        urgentScore = urgency;
                        urgentThreat = { x: acx };
                    }
                }
            }
        }

        if (urgentThreat) {
            dodgeDir = shipCenterX >= urgentThreat.x ? 1 : -1;
            if (shipCenterX > CANVAS_WIDTH - 22) dodgeDir = -1;
            if (shipCenterX < 22) dodgeDir = 1;
        }
    }

    if (dodgeDir !== 0) {
        ship.vx = dodgeDir * PLAYER_SPEED * 0.85;
    } else if (GameState.aliens.length > 0) {
        // 2. Alinear con el enemigo más peligroso (diving primero, luego el más cercano)
        let target = null;
        let bestMetric = Infinity;
        for (let i = 0; i < GameState.aliens.length; i++) {
            const a = GameState.aliens[i];
            if (a.y < 0) continue;
            const acx = a.x + a.width / 2;
            const isDiving = (a.state === 'diving' || a.state === 'beaming');
            const metric = Math.abs(acx - shipCenterX) - (isDiving ? 45 : 0) - a.y * 0.25;
            if (metric < bestMetric) {
                bestMetric = metric;
                target = a;
            }
        }

        if (target) {
            const targetCenterX = target.x + target.width / 2;
            const diff = targetCenterX - shipCenterX;
            if (Math.abs(diff) > 3) {
                const factor = Math.min(1, Math.abs(diff) / 14);
                ship.vx = Math.sign(diff) * PLAYER_SPEED * 0.65 * factor;
            } else {
                ship.vx = 0;
            }
        }
    } else {
        ship.vx = 0;
    }

    // 3. Disparo láser continuo mientras esté alineado con enemigos
    demoFireTimer -= dt;
    if (demoFireTimer <= 0 && GameState.aliens.length > 0 && GameState.bullets.length < 8) {
        const aligned = GameState.aliens.some(a => a.y > 0 && Math.abs((a.x + a.width / 2) - shipCenterX) < 22);
        if (aligned || Math.random() < 0.35) {
            shootTorpedo(ship);
            demoFireTimer = 0.22 + Math.random() * 0.14;
        }
    }
}

// Update aliens, dives, swoops, bullets, collisions
function updateGame(dt) {
    if (GameState.paused || GameState.adPlaying) return;

    // Parallax Starfield with hyperspace warp during stage intro
    const isWarp = GameState.stageIntroTimer > 0;
    const starSpeedMultiplier = isWarp ? 4.5 : 1.0;
    GameState.stars.forEach(star => {
        star.y += star.speed * starSpeedMultiplier * (dt * 60);
        if (star.y > CANVAS_HEIGHT) {
            star.y = 0;
            star.x = Math.random() * CANVAS_WIDTH;
        }
    });

    if (GameState.stageIntroTimer > 0) {
        GameState.stageIntroTimer -= dt;
    }

    // Screen Shake decay
    if (GameState.screenShake > 0) {
        GameState.screenShake -= dt * 1.6;
        if (GameState.screenShake < 0) GameState.screenShake = 0;
    }

    if (GameState.isDemo) {
        updateDemoAI(dt);
    }

    // 4-phase wing flapping & pulsing animation
    GameState.animTimerTotal += dt;
    GameState.animFrame = Math.floor((GameState.animTimerTotal * 8) % 4);
    GameState.animTimer += dt;
    if (GameState.animTimer > 0.22) {
        GameState.animTimer = 0;
        GameState.wingAnimFlip = !GameState.wingAnimFlip;
    }

    // Formation swaying
    GameState.formationTimer += dt * 2.2;
    GameState.formationSway = Math.sin(GameState.formationTimer) * 10;

    handleInput(dt);

    // Update Player Bullets
    for (let i = GameState.bullets.length - 1; i >= 0; i--) {
        const b = GameState.bullets[i];
        b.y -= b.speed * dt;
        if (b.y < -10) {
            GameState.bullets.splice(i, 1);
        }
    }

    // Update Alien Bullets
    for (let i = GameState.alienBullets.length - 1; i >= 0; i--) {
        const ab = GameState.alienBullets[i];
        ab.x += ab.vx * dt;
        ab.y += ab.vy * dt;

        // Player Collision (any alive non-invulnerable ship)
        let hitShip = false;
        for (let pi = 0; pi < GameState.players.length; pi++) {
            const ship = GameState.players[pi];
            if (!ship.alive || ship.lives <= 0 || ship.isCaptured || ship.invulnerableTimer > 0) continue;
            if (ab.x > ship.x && ab.x < ship.x + PLAYER_WIDTH &&
                ab.y > ship.y && ab.y < ship.y + PLAYER_HEIGHT) {
                killPlayer(ship);
                GameState.alienBullets.splice(i, 1);
                hitShip = true;
                break;
            }
        }
        if (hitShip) continue;

        if (ab.y > CANVAS_HEIGHT + 10 || ab.x < -10 || ab.x > CANVAS_WIDTH + 10) {
            GameState.alienBullets.splice(i, 1);
        }
    }

    // Update Aliens
    let inFormationCount = 0;
    GameState.aliens.forEach(alien => {
        if (alien.state === 'entering') {
            updateAlienEntering(alien, dt);
        } else if (alien.state === 'formation') {
            inFormationCount++;
            alien.x = alien.homeX + GameState.formationSway;
            alien.y = alien.homeY;
        } else if (alien.state === 'diving') {
            updateAlienDiving(alien, dt);
        } else if (alien.state === 'beaming') {
            updateAlienBeaming(alien, dt);
        } else if (alien.state === 'returning') {
            updateAlienReturning(alien, dt);
        }
    });

    // Handle Dive Attacks
    if (GameState.running && !GameState.gameOver && GameState.stageIntroTimer <= 0) {
        GameState.nextDiveTimer -= dt;
        if (GameState.nextDiveTimer <= 0) {
            triggerDiveAttack();
            // Faster dive rate on higher stages
            GameState.nextDiveTimer = Math.max(1.0, 2.8 - GameState.stage * 0.25) + Math.random() * 0.6;
        }
    }

    // Check Tractor Beam
    if (GameState.tractorBeam) {
        updateTractorBeam(dt);
    }

    // Collisions: Player Bullets vs Aliens
    checkBulletAlienCollisions();

    // Collisions: Diving Aliens vs Player Ship
    checkAlienPlayerCollisions();

    // Update Explosions
    for (let i = GameState.explosions.length - 1; i >= 0; i--) {
        const exp = GameState.explosions[i];
        exp.timer += dt;
        exp.particles.forEach(p => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt * 2.5;
        });
        if (exp.timer > 0.45) {
            GameState.explosions.splice(i, 1);
        }
    }

    // Update Floating Score Popups
    for (let i = GameState.scorePopups.length - 1; i >= 0; i--) {
        const sp = GameState.scorePopups[i];
        sp.y -= 18 * dt;
        sp.timer -= dt;
        if (sp.timer <= 0) {
            GameState.scorePopups.splice(i, 1);
        }
    }

    // Check Stage Clear
    if (GameState.aliens.length === 0 && GameState.running && !GameState.gameOver) {
        if (GameState.stageClearTimer === 0) {
            audio.playStageClear();
            GameState.players.forEach(p => {
                if (p.alive && p.lives > 0) p.score += 1000;
            });
            syncAggregateStats();
            updateUI();
        }
        GameState.stageClearTimer += dt;
        if (GameState.stageClearTimer > 2.5) {
            startStage(GameState.stage + 1);
        }
    }
}

// Alien Entrance Animation via Parametric Curves
function updateAlienEntering(alien, dt) {
    alien.path.delay -= dt;
    if (alien.path.delay > 0) return;

    alien.pathProgress += dt / alien.path.duration;
    if (alien.pathProgress >= 1) {
        alien.state = 'formation';
        alien.x = alien.homeX;
        alien.y = alien.homeY;
        alien.angle = 0;
        return;
    }

    const t = alien.pathProgress;
    // Cubic bezier from entry to loop to slot
    const p0 = { x: alien.path.startX, y: alien.path.startY };
    const p1 = { x: alien.path.loopX, y: alien.path.loopY };
    const p2 = { x: alien.homeX + (alien.col < 5 ? -40 : 40), y: 120 };
    const p3 = { x: alien.homeX + GameState.formationSway, y: alien.homeY };

    // Bezier interpolation
    const cx = (1 - t) ** 3 * p0.x + 3 * (1 - t) ** 2 * t * p1.x + 3 * (1 - t) * t ** 2 * p2.x + t ** 3 * p3.x;
    const cy = (1 - t) ** 3 * p0.y + 3 * (1 - t) ** 2 * t * p1.y + 3 * (1 - t) * t ** 2 * p2.y + t ** 3 * p3.y;

    // Calculate rotation angle facing motion path
    const vx = cx - alien.x;
    const vy = cy - alien.y;
    if (Math.hypot(vx, vy) > 0.1) {
        alien.angle = Math.atan2(vx, -vy);
    }

    alien.x = cx;
    alien.y = cy;
}

// Trigger dive attack (single or Boss with escort)
function triggerDiveAttack() {
    const formationAliens = GameState.aliens.filter(a => a.state === 'formation');
    if (formationAliens.length === 0) return;

    // Favor Boss dive with escorts if bosses are available
    const bosses = formationAliens.filter(a => a.type === 'boss');
    const shouldBossDive = bosses.length > 0 && Math.random() < 0.35;

    if (shouldBossDive) {
        const boss = bosses[Math.floor(Math.random() * bosses.length)];
        launchDive(boss, true);
        
        // Find 1-2 butterflies to escort
        const butterflies = formationAliens.filter(a => a.type === 'butterfly');
        const escortCount = Math.min(butterflies.length, Math.random() > 0.5 ? 2 : 1);
        for (let i = 0; i < escortCount; i++) {
            launchDive(butterflies[i], false, boss);
        }
    } else {
        // Normal dive: 1 to 2 bees or butterflies
        const target = formationAliens[Math.floor(Math.random() * formationAliens.length)];
        launchDive(target, false);
    }

    audio.playDiveChirp();
}

function launchDive(alien, isBoss = false, leader = null) {
    alien.state = 'diving';
    alien.diveStartTime = performance.now();
    alien.startX = alien.x;
    alien.startY = alien.y;
    const aliveShips = getAliveShips();
    const targetShip = aliveShips.length > 0
        ? aliveShips[Math.floor(Math.random() * aliveShips.length)]
        : GameState.players[0];
    const baseTargetX = targetShip ? targetShip.x : (CANVAS_WIDTH - PLAYER_WIDTH) / 2;
    alien.targetX = baseTargetX + (leader ? (alien.col % 2 === 0 ? -14 : 14) : 0);
    alien.hasShot = false;
    alien.loopT = 0;
    alien.canBeam = isBoss && Math.random() < 0.45 && !GameState.tractorBeam;
    alien.angle = Math.PI; // Face downward when dive starts
}

function updateAlienDiving(alien, dt) {
    alien.loopT += dt * 0.9;
    
    // Check if Boss decides to activate Tractor Beam mid-dive
    if (alien.canBeam && alien.y > 65 && alien.y < 85 && !GameState.tractorBeam) {
        startTractorBeam(alien);
        return;
    }

    const prevX = alien.x;
    const prevY = alien.y;

    // Curved swoop towards target X and down
    alien.y += alien.diveSpeed * dt;
    const dx = (alien.targetX - alien.x) * dt * 2.5;
    alien.x += dx;

    // 360-degree rotational angle facing flight heading
    const vx = alien.x - prevX;
    const vy = alien.y - prevY;
    if (Math.hypot(vx, vy) > 0.05) {
        alien.angle = Math.atan2(vx, -vy);
    }

    // Alien fire during dive
    if (!alien.hasShot && alien.y > 50 && alien.y < 110) {
        if (Math.random() < 0.75 + GameState.stage * 0.05) {
            fireAlienBullet(alien);
            alien.hasShot = true;
        }
    }

    // Passed bottom: loop back from top
    if (alien.y > CANVAS_HEIGHT + 15) {
        alien.y = -15;
        alien.state = 'returning';
    }
}

function updateAlienReturning(alien, dt) {
    const targetX = alien.homeX + GameState.formationSway;
    const targetY = alien.homeY;
    
    const dx = targetX - alien.x;
    const dy = targetY - alien.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
        alien.x = targetX;
        alien.y = targetY;
        alien.state = 'formation';
        alien.angle = 0;
    } else {
        const stepX = (dx / dist) * (alien.diveSpeed * 0.9) * dt;
        const stepY = (dy / dist) * (alien.diveSpeed * 0.9) * dt;
        alien.x += stepX;
        alien.y += stepY;
        alien.angle = Math.atan2(stepX, -stepY);
    }
}

function fireAlienBullet(alien) {
    const aliveShips = getAliveShips();
    const targetShip = aliveShips.length > 0
        ? aliveShips[Math.floor(Math.random() * aliveShips.length)]
        : GameState.players[0];
    const tx = targetShip ? targetShip.x + PLAYER_WIDTH / 2 : CANVAS_WIDTH / 2;
    const ty = targetShip ? targetShip.y : CANVAS_HEIGHT - 19;
    const angle = Math.atan2(ty - alien.y, tx - alien.x);
    const speed = 100 + GameState.stage * 10;
    GameState.alienBullets.push({
        x: alien.x + alien.width / 2,
        y: alien.y + alien.height,
        vx: Math.cos(angle) * speed * 0.6,
        vy: Math.sin(angle) * speed,
        w: 2,
        h: 4
    });
}

// ==========================================
// 🌀 Tractor Beam Mechanics
// ==========================================
function startTractorBeam(boss) {
    boss.state = 'beaming';
    boss.canBeam = false; // Evita que el Boss reabra el rayo en bucle infinito al terminar
    GameState.tractorBeam = {
        boss: boss,
        x: boss.x + boss.width / 2,
        y: boss.y + boss.height,
        bottomY: CANVAS_HEIGHT,
        width: 0,
        maxWidth: 16,          // Cono justo (32px en la base en lugar de 56px)
        openProgress: 0,       // Desciende y se abre progresivamente (0 -> 1)
        chargeTimer: 1.2,      // 1.2s de aviso/carga antes de bajar el rayo
        chargeDuration: 1.2,
        timer: 2.2,            // Duración del rayo abierto
        captureContactTimer: 0, // Gracia de 0.22s para permitir esquivar o disparar al borde
        state: 'charging'      // 'charging' -> 'opening' -> 'holding' -> 'closing'
    };
    audio.playTractorBeam();
}

function updateAlienBeaming(boss, dt) {
    // Boss hovers in place during tractor beam
    if (!GameState.tractorBeam) {
        boss.state = 'diving';
    }
}

function updateTractorBeam(dt) {
    const tb = GameState.tractorBeam;
    if (!tb.boss || !GameState.aliens.includes(tb.boss)) {
        GameState.tractorBeam = null;
        return;
    }

    tb.x = tb.boss.x + tb.boss.width / 2;
    tb.y = tb.boss.y + tb.boss.height;

    if (tb.state === 'charging') {
        tb.chargeTimer -= dt;
        tb.openProgress = 0;
        tb.width = 0;
        if (tb.chargeTimer <= 0) {
            tb.state = 'opening';
            audio.playTractorBeam();
        }
    } else if (tb.state === 'opening') {
        // Apertura lenta y progresiva de arriba hacia abajo (~1.6s) para dar tiempo a dispararle
        tb.openProgress = Math.min(1, tb.openProgress + dt / 1.6);
        tb.width = tb.maxWidth * tb.openProgress;
        if (tb.openProgress >= 1) {
            tb.openProgress = 1;
            tb.width = tb.maxWidth;
            tb.state = 'holding';
        }
    } else if (tb.state === 'holding') {
        tb.timer -= dt;
        // Solo captura en el núcleo interno del rayo (72% del ancho) y tras 0.22s de contacto continuo
        for (let pi = 0; pi < GameState.players.length; pi++) {
            const ship = GameState.players[pi];
            if (!ship.alive || ship.lives <= 0 || ship.isCaptured || ship.invulnerableTimer > 0) continue;
            const pX = ship.x + PLAYER_WIDTH / 2;
            const pY = ship.y;
            const captureHalfW = (tb.width * 0.72) * ((pY - tb.y) / (CANVAS_HEIGHT - tb.y));
            if (pX >= tb.x - captureHalfW && pX <= tb.x + captureHalfW) {
                ship.captureContactTimer = (ship.captureContactTimer || 0) + dt;
                if (ship.captureContactTimer >= 0.22) {
                    ship.captureContactTimer = 0;
                    capturePlayer(tb.boss, ship);
                    break;
                }
            } else {
                ship.captureContactTimer = Math.max(0, (ship.captureContactTimer || 0) - dt * 2);
            }
        }
        if (tb.timer <= 0) {
            tb.state = 'closing';
        }
    } else if (tb.state === 'closing') {
        tb.openProgress = Math.max(0, tb.openProgress - dt / 0.6);
        tb.width = tb.maxWidth * tb.openProgress;
        if (tb.openProgress <= 0) {
            tb.boss.state = 'diving';
            GameState.tractorBeam = null;
        }
    }
}

function capturePlayer(boss, ship) {
    const target = ship || GameState.players[0];
    if (!target) return;

    if (GameState.isDemo) {
        addExplosion(target.x + PLAYER_WIDTH / 2, target.y + PLAYER_HEIGHT / 2, true);
        GameState.tractorBeam = null;
        if (boss) boss.state = 'diving';
        resetPlayerPosition(target);
        target.lives = 3;
        GameState.lives = 3;
        return;
    }
    target.isCaptured = true;
    audio.playPlayerExplosion();
    addExplosion(target.x + PLAYER_WIDTH / 2, target.y + PLAYER_HEIGHT / 2, true);
    
    setTimeout(() => {
        if (GameState.isDemo || GameState.adPlaying || GameState.gameOver) return;
        target.lives = Math.max(0, target.lives - 1);
        if (target.lives <= 0) {
            target.alive = false;
            target.isCaptured = false;
        } else {
            resetPlayerPosition(target);
        }
        syncAggregateStats();
        updateUI();
        const anyAlive = GameState.players.some(p => p.alive && p.lives > 0);
        if (!anyAlive) {
            endGame();
        }
        if (GameState.tractorBeam) {
            GameState.tractorBeam = null;
            if (boss) boss.state = 'diving';
        }
    }, 1200);
}

// ==========================================
// 💥 Collisions & Score
// ==========================================
function checkBulletAlienCollisions() {
    for (let bi = GameState.bullets.length - 1; bi >= 0; bi--) {
        const b = GameState.bullets[bi];
        let bulletRemoved = false;

        for (let ai = GameState.aliens.length - 1; ai >= 0; ai--) {
            const alien = GameState.aliens[ai];
            const hitPadX = alien.state === 'beaming' ? 2 : 0;

            if (b.x + b.w > alien.x - hitPadX && b.x < alien.x + alien.width + hitPadX &&
                b.y + b.h > alien.y && b.y < alien.y + alien.height) {
                
                bulletRemoved = true;
                alien.hp--;

                if (alien.hp <= 0) {
                    // Destroyed!
                    const isDiving = alien.state === 'diving' || alien.state === 'beaming';
                    let points = isDiving ? alien.pointsDive : alien.pointsFormation;

                    if (alien.state === 'beaming') points = 1000; // Huge bonus for saving from beam!

                    const owner = GameState.players.find(p => p.playerId === b.ownerId)
                        || GameState.players.find(p => p.slot === b.ownerSlot)
                        || GameState.players[0];
                    if (owner) {
                        owner.score += points;
                    }
                    syncAggregateStats();

                    audio.playAlienExplosion();
                    addExplosion(alien.x + alien.width / 2, alien.y + alien.height / 2, alien.type === 'boss');
                    
                    if (isDiving) {
                        const popupColor = (GameState.players.length > 1 && owner) ? owner.color : '#ffea00';
                        addScorePopup(alien.x, alien.y, points, popupColor);
                    }

                    if (GameState.tractorBeam && GameState.tractorBeam.boss === alien) {
                        GameState.tractorBeam = null;
                    }

                    GameState.aliens.splice(ai, 1);
                    updateUI();
                } else {
                    // Damaged Boss Galaga (turns blue)
                    audio.playBossDamage();
                    addExplosion(alien.x + alien.width / 2, alien.y + alien.height / 2, false);
                }
                break;
            }
        }

        if (bulletRemoved) {
            GameState.bullets.splice(bi, 1);
        }
    }
}

function checkAlienPlayerCollisions() {
    if (!GameState.running || GameState.gameOver) return;

    for (let i = GameState.aliens.length - 1; i >= 0; i--) {
        const alien = GameState.aliens[i];
        if (alien.state !== 'diving' && alien.state !== 'beaming') continue;

        for (let pi = 0; pi < GameState.players.length; pi++) {
            const p = GameState.players[pi];
            if (!p.alive || p.lives <= 0 || p.isCaptured || p.invulnerableTimer > 0) continue;

            if (p.x + PLAYER_WIDTH > alien.x && p.x < alien.x + alien.width &&
                p.y + PLAYER_HEIGHT > alien.y && p.y < alien.y + alien.height) {
                // Kamikaze crash!
                addExplosion(alien.x + alien.width / 2, alien.y + alien.height / 2, alien.type === 'boss');
                GameState.aliens.splice(i, 1);
                killPlayer(p);
                break;
            }
        }
    }
}

function killPlayer(ship) {
    const target = ship || GameState.players[0];
    if (!target) return;

    if (GameState.isDemo) {
        addExplosion(target.x + PLAYER_WIDTH / 2, target.y + PLAYER_HEIGHT / 2, true);
        GameState.alienBullets = [];
        target.lives = 3;
        GameState.lives = 3;
        resetPlayerPosition(target);
        return;
    }
    audio.playPlayerExplosion();
    addExplosion(target.x + PLAYER_WIDTH / 2, target.y + PLAYER_HEIGHT / 2, true);
    target.lives = Math.max(0, target.lives - 1);
    if (target.lives <= 0) {
        target.alive = false;
    } else {
        resetPlayerPosition(target);
    }
    syncAggregateStats();
    updateUI();

    const anyAlive = GameState.players.some(p => p.alive && p.lives > 0);
    if (!anyAlive) {
        endGame();
    }
}

const MAX_EXPLOSION_PARTICLES = 40;
const MAX_SCORE_POPUPS = 12;

function addExplosion(x, y, isBoss = false) {
    const colors = isBoss 
        ? ['#ffffff', '#ffea00', '#ff0055', '#00f3ff', '#ff7700'] 
        : ['#ffffff', '#ffea00', '#ff3344', '#ff7700'];
    const pCount = isBoss ? 18 : 10;

    // Mantener el total global de partículas de explosión <= 40 para RPi 5 1GB
    let activeParticles = GameState.explosions.reduce((sum, e) => sum + e.particles.length, 0);
    while (GameState.explosions.length > 0 && activeParticles + pCount > MAX_EXPLOSION_PARTICLES) {
        const removed = GameState.explosions.shift();
        activeParticles -= removed.particles.length;
    }

    const particles = [];

    for (let i = 0; i < pCount; i++) {
        const angle = (Math.PI * 2 / pCount) * i + (Math.random() - 0.5) * 0.3;
        const spd = (isBoss ? 45 : 30) + Math.random() * 55;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            color: colors[i % colors.length],
            life: 1.0,
            size: Math.random() > 0.4 ? 2 : 1
        });
    }

    GameState.explosions.push({
        timer: 0,
        maxTime: isBoss ? 0.55 : 0.42,
        isBoss: isBoss,
        cx: x,
        cy: y,
        particles
    });

    // Screen shake trigger on kill
    GameState.screenShake = isBoss ? 0.22 : 0.08;
}

function drawExplosionFX(exp) {
    const progress = exp.timer / exp.maxTime;

    // Expanding shockwave ring
    if (progress < 0.65) {
        const ringRadius = progress * (exp.isBoss ? 26 : 16);
        ctx.save();
        ctx.beginPath();
        ctx.arc(exp.cx, exp.cy, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = exp.isBoss ? '#00f3ff' : '#ffea00';
        ctx.globalAlpha = 1.0 - progress / 0.65;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }

    // Flash core during first 0.08s
    if (exp.timer < 0.08) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(exp.cx - 3, exp.cy - 3, 6, 6);
    }

    // Particle debris
    exp.particles.forEach(p => {
        if (p.life > 0) {
            ctx.fillStyle = p.color;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
        }
    });
    ctx.globalAlpha = 1.0;
}

function addScorePopup(x, y, points, color = '#ffea00') {
    if (GameState.scorePopups.length >= MAX_SCORE_POPUPS) {
        GameState.scorePopups.shift();
    }
    GameState.scorePopups.push({
        x: x,
        y: y,
        text: `+${points}`,
        color: color,
        timer: 0.85
    });
}

// ==========================================
// 🎨 Rendering
// ==========================================
function render() {
    ctx.save();

    // Screen Shake Offset
    if (GameState.screenShake > 0) {
        const shakeMag = GameState.screenShake * 8;
        const sx = (Math.random() - 0.5) * shakeMag;
        const sy = (Math.random() - 0.5) * shakeMag;
        ctx.translate(sx, sy);
    }

    // 0. Space Vacuum Background
    ctx.fillStyle = '#040705';
    ctx.fillRect(-4, -4, CANVAS_WIDTH + 8, CANVAS_HEIGHT + 8);

    // 1. Deep Space Multi-Layer Starfield
    const isWarp = GameState.stageIntroTimer > 0;
    const now = performance.now();
    GameState.stars.forEach(star => {
        const twinkle = Math.sin(now * 0.003 * star.twinkleSpeed) * 0.3;
        const alpha = Math.max(0.15, Math.min(1.0, star.alpha + twinkle));
        ctx.fillStyle = star.color;
        ctx.globalAlpha = alpha;

        if (isWarp) {
            // Warp speed streaks
            const streakLen = star.tier * 4 + 3;
            ctx.fillRect(Math.floor(star.x), Math.floor(star.y), star.size, streakLen);
        } else {
            ctx.fillRect(Math.floor(star.x), Math.floor(star.y), star.size, star.size);
            // 4-point cross-glimmer for bright foreground stars
            if (star.tier === 3 && alpha > 0.8) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
                ctx.fillRect(Math.floor(star.x) - 1, Math.floor(star.y), 3, 1);
                ctx.fillRect(Math.floor(star.x), Math.floor(star.y) - 1, 1, 3);
            }
        }
    });
    ctx.globalAlpha = 1.0;

    // 2. Tractor Beam Visual FX
    if (GameState.tractorBeam) {
        drawTractorBeamFX(GameState.tractorBeam);
    }

    // 3. Swarm Aliens (with rotational banking)
    GameState.aliens.forEach(alien => {
        drawAlien(alien);
    });

    // 4. Player Twin Torpedoes (colored by owner)
    GameState.bullets.forEach(b => {
        const bColor = b.color || '#3dff8a';
        // Colored plasma tail glow
        ctx.save();
        ctx.globalAlpha = 0.38;
        ctx.fillStyle = bColor;
        ctx.fillRect(b.x - 1, b.y + 2, b.w + 2, b.h);
        ctx.restore();

        // Torpedo missile body in player's neon color
        ctx.fillStyle = bColor;
        ctx.fillRect(b.x, b.y + 1, b.w, b.h - 1);

        // White-hot warhead tip
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(b.x, b.y, b.w, 2);
    });

    // 5. Alien Energy Bullets
    GameState.alienBullets.forEach(ab => {
        // Red plasma aura
        ctx.fillStyle = 'rgba(255, 40, 60, 0.35)';
        ctx.fillRect(ab.x - 1, ab.y - 1, ab.w + 2, ab.h + 2);

        // Orange body
        ctx.fillStyle = '#ff3344';
        ctx.fillRect(ab.x, ab.y, ab.w, ab.h);

        // White energy core
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ab.x, ab.y + 1, 1, ab.h - 2);
    });

    // 6. Player Fighters (1 to 4 simultaneous ships)
    if (GameState.running) {
        for (let i = 0; i < GameState.players.length; i++) {
            const ship = GameState.players[i];
            if (ship.alive && ship.lives > 0 && !ship.isCaptured) {
                drawPlayerShip(ship);
            }
        }
    }

    // 7. Explosions & Shockwaves
    GameState.explosions.forEach(exp => {
        drawExplosionFX(exp);
    });

    // 8. Floating Score Popups
    GameState.scorePopups.forEach(sp => {
        ctx.font = '8px "Press Start 2P", monospace';
        // Black drop shadow
        ctx.fillStyle = '#000000';
        ctx.fillText(sp.text, sp.x - 3, sp.y + 1);
        // Retro colored text
        ctx.fillStyle = sp.color || '#ffea00';
        ctx.fillText(sp.text, sp.x - 4, sp.y);
    });

    // 9. Stage Intro Text
    if (GameState.stageIntroTimer > 0) {
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.fillText(`STAGE ${GameState.stage}`, CANVAS_WIDTH / 2 + 1, CANVAS_HEIGHT / 2 - 9);
        ctx.fillStyle = '#3dff8a';
        ctx.fillText(`STAGE ${GameState.stage}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 10);

        ctx.fillStyle = '#000000';
        ctx.fillText('READY', CANVAS_WIDTH / 2 + 1, CANVAS_HEIGHT / 2 + 9);
        ctx.fillStyle = '#ffb703';
        ctx.fillText('READY', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 8);
        ctx.textAlign = 'start';
    }

    // 10. Stage Clear Text
    if (GameState.stageClearTimer > 0) {
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#000000';
        ctx.fillText('STAGE CLEAR!', CANVAS_WIDTH / 2 + 1, CANVAS_HEIGHT / 2 - 5);
        ctx.fillStyle = '#00f3ff';
        ctx.fillText('STAGE CLEAR!', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 6);

        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#000000';
        ctx.fillText('+1000 BONUS', CANVAS_WIDTH / 2 + 1, CANVAS_HEIGHT / 2 + 13);
        ctx.fillStyle = '#ffea00';
        ctx.fillText('+1000 BONUS', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 12);
        ctx.textAlign = 'start';
    }

    ctx.restore();
}

// 🌀 Authentic Galaga Tractor Beam Visual FX (gradiente cacheado por altura)
let cachedTractorBeamGrad = null;
let cachedTractorBeamTopY = null;

function drawTractorBeamFX(tb) {
    ctx.save();
    const topY = tb.y;
    const fullBotY = tb.bottomY;

    // Fase de carga/aviso: anillos pulsantes bajo el Boss antes de abrir el rayo
    if (tb.state === 'charging') {
        const chargeRatio = 1 - Math.max(0, (tb.chargeTimer || 0) / (tb.chargeDuration || 1.2));
        const pulse = 0.5 + Math.sin(performance.now() * 0.025) * 0.5;
        const rX = 4 + chargeRatio * 7;

        ctx.strokeStyle = pulse > 0.5 ? '#ffea00' : '#00f3ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(tb.x, topY + 3, rX, 2.2, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Pequeño halo de aviso apuntando hacia abajo (no captura aún)
        ctx.fillStyle = `rgba(0, 243, 255, ${0.12 + pulse * 0.14})`;
        ctx.fillRect(Math.floor(tb.x - 2), Math.floor(topY), 4, Math.floor(10 + chargeRatio * 14));
        ctx.restore();
        return;
    }

    const progressLen = Math.max(0, Math.min(1, tb.openProgress != null ? tb.openProgress : 1));
    const botY = topY + (fullBotY - topY) * progressLen;
    const halfW = tb.width;
    if (botY <= topY + 1 || halfW <= 0.5) {
        ctx.restore();
        return;
    }

    // Volumetric gradient cone (cacheado mientras el Boss mantiene su altura)
    const roundedTopY = Math.round(topY);
    if (!cachedTractorBeamGrad || cachedTractorBeamTopY !== roundedTopY) {
        cachedTractorBeamGrad = ctx.createLinearGradient(0, roundedTopY, 0, fullBotY);
        cachedTractorBeamGrad.addColorStop(0, 'rgba(0, 243, 255, 0.35)');
        cachedTractorBeamGrad.addColorStop(0.5, 'rgba(61, 255, 138, 0.22)');
        cachedTractorBeamGrad.addColorStop(1, 'rgba(0, 180, 216, 0.12)');
        cachedTractorBeamTopY = roundedTopY;
    }
    ctx.fillStyle = cachedTractorBeamGrad;

    ctx.beginPath();
    ctx.moveTo(tb.x - 3, topY);
    ctx.lineTo(tb.x + 3, topY);
    ctx.lineTo(tb.x + halfW, botY);
    ctx.lineTo(tb.x - halfW, botY);
    ctx.closePath();
    ctx.fill();

    // Glowing border beams
    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tb.x - 3, topY);
    ctx.lineTo(tb.x - halfW, botY);
    ctx.moveTo(tb.x + 3, topY);
    ctx.lineTo(tb.x + halfW, botY);
    ctx.stroke();

    // Cascading downward concentric laser rings
    const ringSpacing = 12;
    const scrollOffset = (performance.now() * 0.04) % ringSpacing;
    for (let ry = topY + 6 + scrollOffset; ry < botY; ry += ringSpacing) {
        const progress = (ry - topY) / Math.max(1, botY - topY);
        const w = Math.max(3, halfW * progress);
        ctx.beginPath();
        ctx.ellipse(tb.x, ry, w, 2.5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(0, 255, 200, ${0.45 + Math.sin(ry * 0.1) * 0.3})`;
        ctx.stroke();
    }

    // Upward rising quantum tractor dust particles
    const beamSpan = Math.max(4, botY - topY);
    const particleTime = performance.now() * 0.05;
    for (let i = 0; i < 6; i++) {
        const py = botY - ((particleTime + i * 22) % beamSpan);
        const progress = (py - topY) / beamSpan;
        const px = tb.x + Math.sin(py * 0.2 + i) * (halfW * progress * 0.6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(px), Math.floor(py), 1.5, 1.5);
    }

    ctx.restore();
}

// 🚀 Pixel Art Drawing: Iconic Galaga Fighter Ship (15x13) tinted by player color
function drawPlayerShip(ship) {
    const x = ship.x;
    const y = ship.y;
    const cx = Math.floor(x + 7.5);
    const cy = Math.floor(y + 6.5);
    const accentColor = ship.color || '#3dff8a';

    // Blinking if invulnerable
    if (ship.invulnerableTimer > 0) {
        if (Math.floor(ship.invulnerableTimer * 12) % 2 === 0) return;
    }

    ctx.save();
    ctx.translate(cx, cy);

    // Banking rotation when dodging left/right
    ctx.rotate(ship.bankAngle || 0);

    // Trailing Engine Thruster Flames (animated & responsive)
    const flameFlicker = Math.sin(performance.now() * 0.04) * 1.5;
    const isAccelerating = Math.abs(ship.vx) > 10;
    const flameLen = isAccelerating ? (3.5 + flameFlicker) : (2.2 + flameFlicker * 0.5);

    // Left Thruster Flame (at x: -3)
    ctx.fillStyle = '#ff3300';
    ctx.fillRect(-3, 6, 2, flameLen + 1);
    ctx.fillStyle = '#ffea00';
    ctx.fillRect(-3, 6, 2, Math.max(1, flameLen - 1));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2, 6, 1, 2);

    // Right Thruster Flame (at x: 2)
    ctx.fillStyle = '#ff3300';
    ctx.fillRect(2, 6, 2, flameLen + 1);
    ctx.fillStyle = '#ffea00';
    ctx.fillRect(2, 6, 2, Math.max(1, flameLen - 1));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 6, 1, 2);

    // Outer Stabilizer Wings (tinted with player neon color)
    ctx.fillStyle = accentColor;
    ctx.fillRect(-7, 0, 2, 6);
    ctx.fillRect(5, 0, 2, 6);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(-6, 3, 2, 3);
    ctx.fillRect(4, 3, 2, 3);

    // Wingtip Missile Tips
    ctx.fillStyle = accentColor;
    ctx.fillRect(-6, -2, 1, 3);
    ctx.fillRect(5, -2, 1, 3);

    // Main White Hull & Swept Wings
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4, 0, 8, 6);
    ctx.fillRect(-2, -4, 4, 5);
    ctx.fillRect(-1, -6, 2, 3);

    // Hull Shading
    ctx.fillStyle = '#b0c4de';
    ctx.fillRect(-4, 4, 8, 2);

    // Fuselage Stripes & Nose Accent (player color)
    ctx.fillStyle = accentColor;
    ctx.fillRect(-3, 1, 1, 4);
    ctx.fillRect(2, 1, 1, 4);
    ctx.fillRect(-1, -6, 2, 1);

    // Cockpit Canopy (Glass with Reflection)
    ctx.fillStyle = accentColor;
    ctx.fillRect(-1, -3, 2, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1, -3, 1, 1); // glint

    // Muzzle Flash Effect (Twin wing cannons)
    if (ship.muzzleFlashTimer > 0) {
        ctx.fillStyle = accentColor;
        ctx.fillRect(-7, -4, 3, 3);
        ctx.fillRect(4, -4, 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -3, 1, 1);
        ctx.fillRect(5, -3, 1, 1);
    }

    ctx.restore();

    // Invulnerability Electric Forcefield Ring
    if (ship.invulnerableTimer > 0) {
        const pulse = 0.5 + Math.sin(performance.now() * 0.02) * 0.3;
        const radiusX = 11;
        const radiusY = 10;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, radiusX, radiusY, 0, 0, Math.PI * 2);
        ctx.strokeStyle = accentColor;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 1;
        ctx.stroke();

        // 3 Orbiting shield spark nodes
        const angleRot = performance.now() * 0.006;
        for (let i = 0; i < 3; i++) {
            const a = angleRot + (i * Math.PI * 2 / 3);
            const sx = cx + Math.cos(a) * radiusX;
            const sy = cy + Math.sin(a) * radiusY;
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#ffea00';
            ctx.fillRect(Math.floor(sx - 0.5), Math.floor(sy - 0.5), 2, 2);
        }
        ctx.restore();
    }

    // Tiny P1..P4 marker underneath ship
    if (!GameState.isDemo) {
        ctx.save();
        ctx.font = '5px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        const label = `P${ship.slot + 1}`;
        const labelY = Math.min(CANVAS_HEIGHT - 1, Math.floor(y + PLAYER_HEIGHT + 5));
        ctx.fillStyle = '#000000';
        ctx.fillText(label, cx + 1, labelY + 1);
        ctx.fillStyle = accentColor;
        ctx.fillText(label, cx, labelY);
        ctx.restore();
    }
}

// 👾 Pixel Art Drawing: Galaga Swarm Aliens with 360° Dynamic Rotation
function drawAlien(alien) {
    const cx = Math.floor(alien.x + alien.width / 2);
    const cy = Math.floor(alien.y + alien.height / 2);
    const frame = GameState.animFrame || 0;

    ctx.save();
    ctx.translate(cx, cy);

    // Apply 360-degree rotation when diving, looping or returning
    if (alien.state === 'diving' || alien.state === 'entering' || alien.state === 'returning') {
        ctx.rotate(alien.angle || 0);
    }

    if (alien.type === 'boss') {
        drawBossGalagaSprite(frame, alien.hp, alien.state === 'beaming');
    } else if (alien.type === 'butterfly') {
        drawButterflySprite(frame);
    } else if (alien.type === 'bee') {
        drawBeeSprite(frame);
    }

    ctx.restore();
}

// 👑 Boss Galaga (Commander) - 14x12 matrix
function drawBossGalagaSprite(frame, hp, isBeaming) {
    const isDamaged = hp === 1;
    const cPrimary = isDamaged ? '#00d2ff' : '#22c55e';
    const cDark = isDamaged ? '#0077b6' : '#15803d';
    const cAccent = isDamaged ? '#ffea00' : '#ffd166';
    const cCore = isDamaged ? '#ff3344' : '#ef4444';

    // 4-phase wing flapping cycle
    if (frame === 0) {
        ctx.fillStyle = cPrimary;
        ctx.fillRect(-6, -1, 3, 6);
        ctx.fillRect(3, -1, 3, 6);
    } else if (frame === 1) {
        ctx.fillStyle = cPrimary;
        ctx.fillRect(-7, -2, 4, 7);
        ctx.fillRect(3, -2, 4, 7);
    } else if (frame === 2) {
        ctx.fillStyle = cPrimary;
        ctx.fillRect(-7, -3, 3, 8);
        ctx.fillRect(4, -3, 3, 8);
        ctx.fillStyle = cAccent;
        ctx.fillRect(-7, 3, 2, 2);
        ctx.fillRect(5, 3, 2, 2);
    } else {
        ctx.fillStyle = cPrimary;
        ctx.fillRect(-6, -2, 3, 7);
        ctx.fillRect(3, -2, 3, 7);
    }

    // Head plate & Curved pincers
    ctx.fillStyle = cPrimary;
    ctx.fillRect(-2, -5, 4, 3);
    ctx.fillRect(-4, -6, 2, 3);
    ctx.fillRect(2, -6, 2, 3);

    // Pincer Tips
    ctx.fillStyle = cAccent;
    ctx.fillRect(-4, -7, 1, 2);
    ctx.fillRect(3, -7, 1, 2);

    // Multifaceted Compound Eyes
    ctx.fillStyle = '#ffea00';
    ctx.fillRect(-3, -3, 2, 2);
    ctx.fillRect(1, -3, 2, 2);
    ctx.fillStyle = '#ff0055';
    ctx.fillRect(-2, -3, 1, 1);
    ctx.fillRect(1, -3, 1, 1);

    // Carapace & Abdomen
    ctx.fillStyle = cPrimary;
    ctx.fillRect(-3, -2, 6, 6);
    ctx.fillStyle = cDark;
    ctx.fillRect(-2, 1, 4, 1);
    ctx.fillRect(-1, 3, 2, 1);

    // Central Pulsing Energy Core
    ctx.fillStyle = cCore;
    ctx.fillRect(-1, -1, 2, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, -1, 1, 1);

    // Damaged Electric Sparks
    if (isDamaged && Math.random() < 0.6) {
        ctx.fillStyle = '#00ffff';
        ctx.fillRect(Math.floor((Math.random() - 0.5) * 12), Math.floor((Math.random() - 0.5) * 10), 1, 1);
    }

    // Tractor Beam Emitter Glow
    if (isBeaming) {
        ctx.fillStyle = '#00f3ff';
        ctx.fillRect(-3, 4, 6, 2);
    }
}

// 🦋 Butterfly (Goei - Red Swarm) - 12x10 matrix
function drawButterflySprite(frame) {
    const cRed = '#ff2a4b';
    const cDarkRed = '#991b1b';
    const cGold = '#ffea00';

    // Head & Antennae
    ctx.fillStyle = cRed;
    ctx.fillRect(-2, -4, 4, 2);
    ctx.fillStyle = cGold;
    ctx.fillRect(-3, -5, 1, 2);
    ctx.fillRect(-4, -6, 1, 1);
    ctx.fillRect(2, -5, 1, 2);
    ctx.fillRect(3, -6, 1, 1);

    // Center Sensory Eye
    ctx.fillStyle = '#00f5d4';
    ctx.fillRect(-1, -3, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, -3, 1, 1);

    // Abdomen
    ctx.fillStyle = cRed;
    ctx.fillRect(-2, -1, 4, 5);
    ctx.fillStyle = cGold;
    ctx.fillRect(-1, 0, 2, 1);
    ctx.fillRect(-1, 2, 2, 1);

    // 4-phase wing flapping cycle
    if (frame === 0) {
        ctx.fillStyle = cRed;
        ctx.fillRect(-5, -2, 3, 5);
        ctx.fillRect(2, -2, 3, 5);
        ctx.fillStyle = cGold;
        ctx.fillRect(-6, 0, 1, 2);
        ctx.fillRect(5, 0, 1, 2);
    } else if (frame === 1) {
        ctx.fillStyle = cRed;
        ctx.fillRect(-6, -3, 4, 6);
        ctx.fillRect(2, -3, 4, 6);
        ctx.fillStyle = cGold;
        ctx.fillRect(-6, -4, 2, 2);
        ctx.fillRect(4, -4, 2, 2);
    } else if (frame === 2) {
        ctx.fillStyle = cRed;
        ctx.fillRect(-6, -4, 4, 7);
        ctx.fillRect(2, -4, 4, 7);
        ctx.fillStyle = cGold;
        ctx.fillRect(-6, -4, 2, 2);
        ctx.fillRect(4, -4, 2, 2);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(-6, 1, 1, 2);
        ctx.fillRect(5, 1, 1, 2);
    } else {
        ctx.fillStyle = cRed;
        ctx.fillRect(-5, -3, 3, 6);
        ctx.fillRect(2, -3, 3, 6);
        ctx.fillStyle = cGold;
        ctx.fillRect(-5, -1, 1, 2);
        ctx.fillRect(4, -1, 1, 2);
    }
}

// 🐝 Bee (Zako - Blue Swarm) - 11x10 matrix
function drawBeeSprite(frame) {
    // Eyes & Head
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2, -4, 1, 2);
    ctx.fillRect(1, -4, 1, 2);
    ctx.fillStyle = '#ffea00';
    ctx.fillRect(-3, -5, 1, 1);
    ctx.fillRect(2, -5, 1, 1);

    // Thorax & Stinger
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2, -1, 4, 1);
    ctx.fillRect(-1, 1, 2, 1);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-1, 3, 2, 2); // stinger

    // 4-phase flutter
    if (frame === 0) {
        ctx.fillStyle = '#00d2ff';
        ctx.fillRect(-5, -3, 3, 5);
        ctx.fillRect(2, -3, 3, 5);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(-5, -1, 1, 2);
        ctx.fillRect(4, -1, 1, 2);
    } else if (frame === 1) {
        ctx.fillStyle = '#00b4d8';
        ctx.fillRect(-5, -4, 3, 6);
        ctx.fillRect(2, -4, 3, 6);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(-5, -4, 2, 1);
        ctx.fillRect(3, -4, 2, 1);
    } else if (frame === 2) {
        ctx.fillStyle = '#0077b6';
        ctx.fillRect(-5, -3, 3, 7);
        ctx.fillRect(2, -3, 3, 7);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(-5, 2, 1, 2);
        ctx.fillRect(4, 2, 1, 2);
    } else {
        ctx.fillStyle = '#00d2ff';
        ctx.fillRect(-4, -2, 2, 5);
        ctx.fillRect(2, -2, 2, 5);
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

    try {
        updateGame(dt);
    } catch (err) {
        console.error('[Galaga] update error:', err);
    }

    try {
        render();
    } catch (err) {
        console.error('[Galaga] render error:', err);
    }
}

function startAttractMode() {
    GameState.victory = false;
    if (gameOverOverlay) gameOverOverlay.classList.remove('victory-mode');
    if (podiumContainer) podiumContainer.classList.add('hidden');
    if (lobbyOverlay) lobbyOverlay.classList.add('hidden');
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    stopAttractMode();
    if (gameOverRestartTimer) {
        clearTimeout(gameOverRestartTimer);
        gameOverRestartTimer = null;
    }

    GameState.isDemo = true;
    GameState.inLobby = false;
    GameState.isLocalKeyboard = false;
    GameState.adPlaying = false;
    GameState.running = true;
    GameState.gameOver = false;
    GameState.paused = false;
    GameState.score = 0;
    GameState.lives = 3;
    GameState.stage = 1;
    GameState.stageIntroTimer = 0;
    GameState.stageClearTimer = 0;
    GameState.currentNickname = 'DEMO';
    GameState.bullets = [];
    GameState.alienBullets = [];
    GameState.explosions = [];
    GameState.scorePopups = [];
    GameState.tractorBeam = null;
    GameState.nextDiveTimer = 0.5;
    demoFireTimer = 0.15;

    if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'GAME_PLAY_END' }, '*'); } catch (_) {}
    }

    GameState.players = [createPlayerShip(0, 'demo', 'DEMO', 0, 1)];
    GameState.players[0].invulnerableTimer = 0;

    // Formar la escuadra inmediatamente en posición de combate para lucir vibrante desde el primer frame
    GameState.aliens = createSwarmFormation(1);
    GameState.aliens.forEach(a => {
        a.state = 'formation';
        a.x = a.homeX;
        a.y = a.homeY;
        a.angle = 0;
        a.pathProgress = 1;
    });

    // Lanzar de inmediato un par de atacantes en picada para acción en vivo
    const diveCandidate = GameState.aliens.find(a => a.type === 'butterfly' && a.col === 3);
    if (diveCandidate) launchDive(diveCandidate, false);

    updateUI();

    if (gameOverOverlay) gameOverOverlay.classList.add('hidden');
    if (waitingOverlay) waitingOverlay.classList.remove('hidden');
    const attractBanner = waitingOverlay ? waitingOverlay.querySelector('.attract-banner') : null;
    if (attractBanner) attractBanner.classList.remove('hidden');
    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel) qrPanel.classList.remove('hidden');
}

function stopAttractMode() {
    GameState.isDemo = false;
    if (waitingOverlay) waitingOverlay.classList.add('hidden');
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
    if (gameOverOverlay) gameOverOverlay.classList.remove('hidden');

    // Rank players by score desc, then slot asc
    const ranked = [...GameState.players].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.slot - b.slot;
    });

    const totalPlayers = ranked.length;
    const winner = ranked[0] || { nickname: GameState.currentNickname, score: GameState.score };
    const winnerName = winner.nickname || 'PILOT';

    if (winner.score > GameState.highScore) {
        GameState.highScore = winner.score;
    }
    saveScore(winnerName, winner.score);
    updateUI();

    // Show ranked podium when >1 player participated
    if (podiumContainer && podiumList) {
        if (totalPlayers > 1) {
            podiumList.innerHTML = ranked.map((p, idx) => `
                <li>
                    <span class="podium-rank">${idx + 1}°</span>
                    <span class="podium-name"><span class="podium-badge" style="background:${p.color};"></span>P${p.slot + 1} ${p.nickname.substring(0, 8)}</span>
                    <span class="podium-score">${p.score.toString().padStart(3, '0')}</span>
                </li>
            `).join('');
            podiumContainer.classList.remove('hidden');
        } else {
            podiumContainer.classList.add('hidden');
        }
    }

    // Notify each connected mobile controller individually with their rank & score
    ranked.forEach((p, idx) => {
        const ch = dataChannels.get(p.playerId);
        if (ch && ch.readyState === 'open') {
            try {
                ch.send(JSON.stringify({
                    type: 'game_over',
                    score: p.score,
                    rank: idx + 1,
                    totalPlayers: totalPlayers,
                    winnerName: winnerName
                }));
            } catch (e) {}
        }
    });

    // Auto-restart countdown (5s for multiplayer podium, 3s for 1P)
    if (gameOverRestartTimer) clearTimeout(gameOverRestartTimer);
    gameOverRestartTimer = setTimeout(() => {
        if (!GameState.running && !GameState.adPlaying) {
            resetSignalingAndRoom();
        }
    }, totalPlayers > 1 ? 5000 : 3000);
}

const _hudCache = {
    score: null,
    highScore: null,
    lives: null,
    nick: null,
    nickColor: null,
    roomId: null,
    mpHtml: null
};

function setHudText(el, key, text) {
    if (!el || _hudCache[key] === text) return;
    _hudCache[key] = text;
    el.textContent = text;
}

function updateUI() {
    syncAggregateStats();
    const isMulti = !GameState.isDemo && GameState.players.length > 1;
    setHudText(scoreElement, 'score', `SCORE: ${GameState.score.toString().padStart(3, '0')}`);
    setHudText(highScoreElement, 'highScore', `HI: ${GameState.highScore.toString().padStart(3, '0')}`);
    setHudText(livesCountElement, 'lives', String(GameState.lives));
    if (playerNickElement) {
        const nickText = GameState.isDemo
            ? 'PLAYER: DEMO'
            : (isMulti
                ? `SQUAD: ${GameState.players.length}P`
                : `PLAYER: ${(GameState.currentNickname || 'PILOT').toUpperCase().substring(0, 8)}`);
        const nickColor = GameState.isDemo ? 'var(--amber)' : '';
        setHudText(playerNickElement, 'nick', nickText);
        if (_hudCache.nickColor !== nickColor) {
            _hudCache.nickColor = nickColor;
            playerNickElement.style.color = nickColor;
        }
    }

    if (multiplayerHud) {
        if (isMulti) {
            multiplayerHud.classList.remove('hidden');
            const mpHtml = GameState.players.map(p => {
                const deadClass = (!p.alive || p.lives <= 0) ? ' dead' : '';
                const hearts = p.lives > 0 ? `♥${p.lives}` : 'KO';
                return `<div class="mp-hud-slot${deadClass}" style="color:${p.color};">` +
                    `<div class="mp-hud-top"><span>P${p.slot + 1}</span><span class="mp-hud-name">${p.nickname.substring(0, 6)}</span></div>` +
                    `<div class="mp-hud-bottom"><span>${hearts}</span><span>${p.score.toString().padStart(3, '0')}</span></div>` +
                    `</div>`;
            }).join('');
            if (_hudCache.mpHtml !== mpHtml) {
                _hudCache.mpHtml = mpHtml;
                multiplayerHud.innerHTML = mpHtml;
            }
        } else {
            multiplayerHud.classList.add('hidden');
            _hudCache.mpHtml = null;
        }
    }
}

// ==========================================
// 🏆 Hall of Fame & Ranking
// ==========================================
function loadRanking() {
    try {
        const ranking = JSON.parse(localStorage.getItem('galaga-ranking')) || [];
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
                    slug: 'galaga',
                    ranking: top5
                }, '*');
            } catch (_) {}
        }
    } catch (e) {
        console.error('Error cargando ranking:', e);
    }
}

function saveScore(nickname, score) {
    if (score === 0) return;
    try {
        let ranking = JSON.parse(localStorage.getItem('galaga-ranking')) || [];
        ranking = ranking.filter(entry => !(entry.name === nickname && entry.score < score));
        if (!ranking.some(entry => entry.name === nickname && entry.score === score)) {
            ranking.push({ name: nickname, score: score, date: new Date().toLocaleDateString() });
        }
        ranking.sort((a, b) => b.score - a.score);
        ranking = ranking.slice(0, 5);
        localStorage.setItem('galaga-ranking', JSON.stringify(ranking));
        displayRanking(ranking);
    } catch (e) {
        console.error('Error guardando score:', e);
    }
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
}

// ==========================================
// 📡 WebRTC Signaling, Lobby & Host Setup (1-4P)
// ==========================================
const peerConnections = new Map();
const dataChannels = new Map();
const pendingCandidates = new Map();
const lobbyPlayers = new Map(); // playerId -> { playerId, slot, nickname, color }
let socket = null;

const signalingState = {
    shouldReconnect: true,
    manualClose: false,
    reconnectTimer: null,
    reconnectAttempts: 0,
    maxAttempts: 10,
    baseDelay: 1000
};

function getControlUrl() {
    const baseUrl = CONFIG.CONTROL_URL || 'https://controllers.myplayad.com/galaga';
    const sId = new URLSearchParams(window.location.search).get('screenId');
    const screenParam = sId ? `&screenId=${encodeURIComponent(sId)}` : '';
    const separator = baseUrl.includes('?') ? '&' : '?';
    return baseUrl.includes('://')
        ? `${baseUrl}${separator}room=${GameState.roomId}${screenParam}`
        : `${window.location.protocol}//${baseUrl}${separator}room=${GameState.roomId}${screenParam}`;
}

let _lastQrUrl = null;
function updateQrCode() {
    const roomIdEl = document.getElementById('room-id');
    setHudText(roomIdEl, 'roomId', `ID: ${GameState.roomId}`);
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
                throw new Error('QRCode library not loaded');
            }
        } catch (e) {
            console.warn('QRCode local error, using fallback API:', e);
            qrContainer.innerHTML = `<img id="qr-code-img" src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(controlUrl)}&margin=4" alt="QR" style="width: 100px; height: 100px; display: block;">`;
        }
    } else {
        const qrCodeImg = document.getElementById('qr-code-img');
        if (qrCodeImg) {
            qrCodeImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(controlUrl)}&margin=4`;
        }
    }
}

function resetSignalingAndRoom() {
    if (gameOverRestartTimer) {
        clearTimeout(gameOverRestartTimer);
        gameOverRestartTimer = null;
    }
    cancelLobby();
    pendingRoster = null;
    dataChannels.forEach(ch => { try { ch.close(); } catch (_) {} });
    peerConnections.forEach(pc => { try { pc.close(); } catch (_) {} });
    dataChannels.clear();
    peerConnections.clear();
    pendingCandidates.clear();
    lobbyPlayers.clear();

    GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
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
            signalingState.reconnectAttempts = 0;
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
                    const playerId = data.playerId || 'controller';
                    const pc = peerConnections.get(playerId);
                    if (data.candidate) {
                        if (pc && pc.remoteDescription) {
                            try {
                                await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                            } catch (_) {}
                        } else {
                            if (!pendingCandidates.has(playerId)) pendingCandidates.set(playerId, []);
                            pendingCandidates.get(playerId).push(data.candidate);
                        }
                    }
                } else if (data.type === 'controller_connected') {
                    console.log('Controlador conectado:', data.playerId);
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
                    console.log('Controlador desconectado:', targetId);
                    handleControllerDisconnect(targetId, true);
                }
            } catch (err) {
                console.error('Error procesando mensaje de señalización:', err);
            }
        };

        socket.onclose = () => {
            if (signalingState.shouldReconnect && !signalingState.manualClose) {
                setTimeout(connectSignaling, 2000);
            }
        };

        socket.onerror = (e) => {
            console.warn('WebSocket error en Host:', e);
        };
    } catch (e) {
        console.error('Error conectando a WS:', e);
    }
}

async function handleOffer(data) {
    const targetPlayerId = data.playerId || 'controller';
    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) 
        ? window.GAME_CONFIG.getIceConfig() 
        : { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
    const pc = new RTCPeerConnection(rtcConfig);
    if (!pendingCandidates.has(targetPlayerId)) pendingCandidates.set(targetPlayerId, []);
    peerConnections.set(targetPlayerId, pc);

    if (window.GAME_CONFIG && window.GAME_CONFIG.attachPCDiagnostics) {
        try { window.GAME_CONFIG.attachPCDiagnostics(pc, `host-${targetPlayerId}`); } catch (e) {}
    }

    pc.onicecandidate = (e) => {
        if (e.candidate && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'candidate',
                candidate: e.candidate,
                roomId: GameState.roomId,
                playerId: targetPlayerId
            }));
        }
    };

    pc.ondatachannel = (e) => {
        const dc = e.channel;
        dataChannels.set(targetPlayerId, dc);
        if (window.GAME_CONFIG && window.GAME_CONFIG.attachDataChannelDiagnostics) {
            try { window.GAME_CONFIG.attachDataChannelDiagnostics(dc, `dc-${targetPlayerId}`); } catch (e) {}
        }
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

    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }));
    const queued = pendingCandidates.get(targetPlayerId) || [];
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
        playerId: targetPlayerId
    }));
}

// ==========================================
// 👥 Lobby Multijugador (1-4P)
// ==========================================
function getLowestAvailableSlot() {
    const used = new Set();
    lobbyPlayers.forEach(p => used.add(p.slot));
    const maxP = (typeof CONFIG !== 'undefined' && CONFIG.MAX_PLAYERS) ? CONFIG.MAX_PLAYERS : 4;
    for (let s = 0; s < maxP; s++) {
        if (!used.has(s)) return s;
    }
    return -1;
}

function getLobbyPlayersList() {
    return Array.from(lobbyPlayers.values())
        .sort((a, b) => a.slot - b.slot)
        .map(p => ({
            slot: p.slot,
            nickname: p.nickname,
            color: p.color,
            isHost: p.slot === 0
        }));
}

function renderLobbyUI() {
    if (!lobbyOverlay || !lobbyRoster) return;
    if (lobbyCountdownEl) {
        lobbyCountdownEl.textContent = `${GameState.lobbyCountdown}s`;
    }
    const bySlot = new Map();
    lobbyPlayers.forEach(p => bySlot.set(p.slot, p));

    let html = '';
    for (let s = 0; s < 4; s++) {
        const p = bySlot.get(s);
        const col = PLAYER_COLORS[s];
        if (p) {
            html += `<div class="lobby-slot occupied" style="border-color:${col};">` +
                `<div class="lobby-slot-left">` +
                `<span class="lobby-badge" style="background:${col};">P${s + 1}</span>` +
                `<span class="lobby-nick">${p.nickname}</span>` +
                `</div>` +
                (s === 0 ? `<span class="lobby-host-tag">HOST</span>` : `<span style="color:${col};font-size:7px;">LISTO</span>`) +
                `</div>`;
        } else {
            html += `<div class="lobby-slot empty">` +
                `<div class="lobby-slot-left">` +
                `<span class="lobby-badge" style="background:${col};">P${s + 1}</span>` +
                `<span class="lobby-nick">ESPERANDO...</span>` +
                `</div>` +
                `</div>`;
        }
    }
    lobbyRoster.innerHTML = html;
}

function broadcastLobbyUpdate() {
    const playersList = getLobbyPlayersList();
    lobbyPlayers.forEach((info, pid) => {
        const dc = dataChannels.get(pid);
        if (dc && dc.readyState === 'open') {
            try {
                dc.send(JSON.stringify({
                    type: 'lobby_update',
                    slot: info.slot,
                    color: info.color,
                    isHost: info.slot === 0,
                    players: playersList,
                    countdown: GameState.lobbyCountdown
                }));
            } catch (_) {}
        }
    });
}

function cancelLobby() {
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    GameState.inLobby = false;
    GameState.lobbyCountdown = LOBBY_COUNTDOWN_SECONDS;
    if (lobbyOverlay) lobbyOverlay.classList.add('hidden');
}

function enterOrUpdateLobby(playerId, rawNick) {
    const cleanNick = (rawNick || 'PILOT').toUpperCase().substring(0, 10);
    let info = lobbyPlayers.get(playerId);
    if (!info) {
        const slot = getLowestAvailableSlot();
        if (slot === -1) return; // Sala llena (4/4)
        info = {
            playerId: playerId,
            slot: slot,
            nickname: cleanNick,
            color: PLAYER_COLORS[slot % PLAYER_COLORS.length]
        };
        lobbyPlayers.set(playerId, info);
    } else {
        info.nickname = cleanNick;
    }

    if (!GameState.inLobby) {
        GameState.inLobby = true;
        GameState.lobbyCountdown = LOBBY_COUNTDOWN_SECONDS;
        if (waitingOverlay) waitingOverlay.classList.remove('hidden');
        const attractBanner = waitingOverlay ? waitingOverlay.querySelector('.attract-banner') : null;
        if (attractBanner) attractBanner.classList.add('hidden');
        if (lobbyOverlay) lobbyOverlay.classList.remove('hidden');

        if (lobbyTimerInterval) clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = setInterval(() => {
            if (!GameState.inLobby) {
                clearInterval(lobbyTimerInterval);
                lobbyTimerInterval = null;
                return;
            }
            GameState.lobbyCountdown--;
            renderLobbyUI();
            broadcastLobbyUpdate();
            if (GameState.lobbyCountdown <= 0) {
                startLobbyMatch();
            }
        }, 1000);
    }

    renderLobbyUI();
    broadcastLobbyUpdate();

    const maxP = (typeof CONFIG !== 'undefined' && CONFIG.MAX_PLAYERS) ? CONFIG.MAX_PLAYERS : 4;
    if (lobbyPlayers.size >= maxP) {
        setTimeout(() => {
            if (GameState.inLobby && lobbyPlayers.size >= maxP) {
                startLobbyMatch();
            }
        }, 350);
    }
}

function startLobbyMatch() {
    if (!GameState.inLobby || GameState.adPlaying) return;
    if (lobbyTimerInterval) {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = null;
    }
    GameState.inLobby = false;
    if (lobbyOverlay) lobbyOverlay.classList.add('hidden');

    const roster = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
    if (roster.length === 0) {
        startAttractMode();
        return;
    }
    pendingRoster = roster;
    const leadNick = roster.length > 1 ? `ESCUADRÓN (${roster.length}P)` : roster[0].nickname;
    GameState.currentNickname = roster[0].nickname;

    playPreGameAdThenStart(leadNick, () => {
        startNewGame(roster);
    });
}

function sendGameStartToControllers() {
    const activeList = (GameState.players && GameState.players.length > 0 && !GameState.isDemo)
        ? GameState.players
        : (pendingRoster || Array.from(lobbyPlayers.values()));
    const byPid = new Map();
    activeList.forEach(p => byPid.set(p.playerId, p));

    dataChannels.forEach((dc, pid) => {
        if (dc && dc.readyState === 'open') {
            const info = byPid.get(pid) || lobbyPlayers.get(pid) || { slot: 0, color: PLAYER_COLORS[0] };
            try {
                dc.send(JSON.stringify({
                    type: 'game_start',
                    slot: info.slot,
                    color: info.color,
                    totalPlayers: Math.max(1, activeList.length)
                }));
            } catch (_) {}
        }
    });
}

function sendAdPlayingToControllers(fallbackNick) {
    const activeList = pendingRoster || Array.from(lobbyPlayers.values());
    const byPid = new Map();
    activeList.forEach(p => byPid.set(p.playerId, p));

    dataChannels.forEach((dc, pid) => {
        if (dc && dc.readyState === 'open') {
            const info = byPid.get(pid) || lobbyPlayers.get(pid);
            try {
                dc.send(JSON.stringify({
                    type: 'ad_playing',
                    nickname: info ? info.nickname : fallbackNick,
                    slot: info ? info.slot : 0,
                    color: info ? info.color : PLAYER_COLORS[0]
                }));
            } catch (_) {}
        }
    });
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
        startGameCallback();
        sendGameStartToControllers();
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
        sendAdPlayingToControllers(nickname);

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

            startGameCallback();
            sendGameStartToControllers();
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
        console.log('WebRTC DataChannel abierto con el controlador:', playerId);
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
                const rawNick = msg.nickname || msg.value || 'PILOT';
                if (GameState.inLobby || GameState.isDemo || (!GameState.running && !GameState.adPlaying && !GameState.gameOver)) {
                    enterOrUpdateLobby(playerId, rawNick);
                }
                return;
            }
            if (msg.type === 'start_game') {
                const info = lobbyPlayers.get(playerId);
                if (GameState.inLobby && info && info.slot === 0) {
                    startLobbyMatch();
                }
                return;
            }
            if (GameState.adPlaying || GameState.isDemo || GameState.inLobby) return;

            const ship = getShipByPlayerId(playerId);
            if (ship && ship.alive && ship.lives > 0) {
                if (msg.x !== undefined) {
                    const rawX = msg.x || 0;
                    const expX = Math.sign(rawX) * Math.pow(Math.abs(rawX), 1.15);
                    ship.vx = expX * PLAYER_SPEED;
                }
                if (msg.fire || msg.type === 'fire') {
                    shootTorpedo(ship);
                }
            }
            if (msg.type === 'restart' && GameState.gameOver) {
                startNewGame();
            }
        } catch (err) {}
    };

    channel.onclose = () => {
        console.log('WebRTC DataChannel cerrado:', playerId);
        handleControllerDisconnect(playerId, true);
    };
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

    // Preservar la transición de GAME OVER / Victoria hasta que termine su temporizador
    if (GameState.gameOver || GameState.victory) {
        return;
    }

    // Si estaba en Lobby: actualizar roster o volver a QR si quedó vacío
    if (GameState.inLobby) {
        const wasHost = lobbyPlayers.get(playerId)?.slot === 0;
        lobbyPlayers.delete(playerId);
        if (lobbyPlayers.size === 0) {
            cancelLobby();
            startAttractMode();
            return;
        }
        if (wasHost) {
            const remaining = Array.from(lobbyPlayers.values()).sort((a, b) => a.slot - b.slot);
            if (remaining.length > 0) {
                remaining[0].slot = 0;
                remaining[0].color = PLAYER_COLORS[0];
            }
        }
        renderLobbyUI();
        broadcastLobbyUpdate();
        return;
    }

    // Si estaba en partida activa multijugador: dar de baja solo a esa nave
    if (GameState.running && !GameState.isDemo && !GameState.isLocalKeyboard) {
        const ship = getShipByPlayerId(playerId);
        if (ship && ship.alive) {
            ship.alive = false;
            ship.lives = 0;
            ship.disconnected = true;
            ship.vx = 0;
            addExplosion(ship.x + PLAYER_WIDTH / 2, ship.y + PLAYER_HEIGHT / 2, false);
            updateUI();
        }
        const anyAlive = GameState.players.some(p => p.alive && p.lives > 0);
        if (anyAlive && peerConnections.size > 0) {
            return;
        }
        if (!anyAlive && GameState.players.some(p => p.score > 0)) {
            endGame();
            return;
        }
    }

    if (peerConnections.size === 0 && !GameState.isDemo && !GameState.isLocalKeyboard) {
        lobbyPlayers.clear();
        pendingRoster = null;
        // Cancelar cualquier publicidad pre-juego en curso y restaurar estado inicial con nuevo QR
        if (typeof window._abortCurrentAd === 'function') {
            window._abortCurrentAd();
        } else if (GameState.adPlaying) {
            if (adVideoOverlay) adVideoOverlay.classList.add('hidden');
            GameState.adPlaying = false;
            GameState.paused = false;
            audio.setMutedForAd(false);
        }
        if (gameOverRestartTimer) {
            clearTimeout(gameOverRestartTimer);
            gameOverRestartTimer = null;
        }
        if (gameOverOverlay) gameOverOverlay.classList.add('hidden');

        // Generar nueva sala y código QR listo para el siguiente jugador
        GameState.roomId = Math.random().toString(36).substring(2, 6).toUpperCase();
        const roomEl = document.getElementById('room-id');
        setHudText(roomEl, 'roomId', `ID: ${GameState.roomId}`);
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
    } else if (peerConnections.size === 0 && waitingOverlay && GameState.isDemo) {
        waitingOverlay.classList.remove('hidden');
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

// ==========================================
// 📐 AutoScale Responsive Multi-Stage Engine
// ==========================================
const ARCADE_NATURAL_W = 534;
const ARCADE_NATURAL_H = 488;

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

// Keyboard controls fallback for browser testing (controls P1)
window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();

    // Saltar publicidad durante pruebas de teclado si está activa y bloquear cualquier otra tecla
    if (GameState.adPlaying) {
        if ([' ', 'enter', 'escape'].includes(key) || e.code === 'Space') {
            if (typeof window._finishCurrentAd === 'function') {
                window._finishCurrentAd();
            }
        }
        return;
    }

    audio.init();

    // Si está en lobby y se presiona Enter/Space en teclado, iniciar la partida del lobby
    if (GameState.inLobby) {
        if (key === ' ' || key === 'enter' || e.code === 'Space') {
            startLobbyMatch();
        }
        return;
    }

    // Inicio local 1P con Space/Enter/Flechas desde la pantalla QR / Demo
    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        if (key === ' ' || key === 'enter' || e.code === 'Space' ||
            key === 'arrowleft' || key === 'arrowright' || key === 'arrowup' || key === 'arrowdown') {
            playPreGameAdThenStart('PILOT', () => startNewGame());
        }
        return;
    }

    const p1 = GameState.players[0];
    if (!p1 || !p1.alive || p1.lives <= 0) return;

    if (key === 'arrowleft' || key === 'a') p1.vx = -PLAYER_SPEED;
    if (key === 'arrowright' || key === 'd') p1.vx = PLAYER_SPEED;
    if (key === ' ' || key === 'w' || key === 'arrowup' || key === 'z' || key === 'x' || e.code === 'Space') {
        shootTorpedo(p1);
    }
});

window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    const p1 = GameState.players[0];
    if (!p1) return;
    if ((key === 'arrowleft' || key === 'a') && p1.vx < 0) p1.vx = 0;
    if ((key === 'arrowright' || key === 'd') && p1.vx > 0) p1.vx = 0;
});

mainScreen.addEventListener('click', () => {
    if (GameState.adPlaying || GameState.inLobby) return;
    audio.init();
    if (GameState.isDemo || !GameState.running || GameState.gameOver) {
        playPreGameAdThenStart('PILOT', () => startNewGame());
    }
});

function initDomAndAttract() {
    updateQrCode();
    autoScale();
    loadRanking();
    if (!GameState.isDemo && !GameState.running) {
        startAttractMode();
    }

    const audioToggleBtn = document.getElementById('audio-toggle-btn');
    if (audioToggleBtn && !audioToggleBtn._bound) {
        audioToggleBtn._bound = true;
        audioToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying) return;
            if (!audio.ctx) audio.init();
            else audio.resume();
        });
    }

    const qrPanel = document.getElementById('waiting-qr-panel');
    if (qrPanel && !qrPanel._bound) {
        qrPanel._bound = true;
        qrPanel.addEventListener('click', (e) => {
            e.stopPropagation();
            if (GameState.adPlaying || GameState.inLobby) return;
            audio.init();
            playPreGameAdThenStart('PILOT', () => startNewGame());
        });
    }
}

// ==========================================
// 🚀 Initialization
// ==========================================
GameState.stars = initStarfield(75);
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
