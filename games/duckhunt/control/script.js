// ==============================================================================
// DUCK HUNT - Mobile Controller Script (NES Zapper WebRTC)
// ==============================================================================

const statusEl = document.getElementById('status');
const roomSelection = document.getElementById('room-selection');
const lobbyScreen = document.getElementById('lobby-screen');
const lobbyPlayerBadge = document.getElementById('lobby-player-badge');
const lobbyCountdownEl = document.getElementById('lobby-countdown');
const lobbyPlayersList = document.getElementById('lobby-players-list');
const lobbyStartBtn = document.getElementById('lobby-start-btn');
const lobbyWaitHint = document.getElementById('lobby-wait-hint');
const gameContainer = document.getElementById('game-container');
const controlHud = document.getElementById('control-hud');
const hudPlayerBadge = document.getElementById('hud-player-badge');
const thanksScreen = document.getElementById('thanks-screen');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const hudNick = document.getElementById('hud-nick');
const hudAmmo = document.getElementById('hud-ammo');
const aimPad = document.getElementById('aim-pad');
const reticle = document.getElementById('reticle');
const fireBtn = document.getElementById('fire-btn');
const finalRankBadge = document.getElementById('final-rank-badge');
const finalScoreText = document.getElementById('final-score-text');
const audioBtn = document.getElementById('audio-btn');
const hudLevel = document.getElementById('hud-level');
const hudLives = document.getElementById('hud-lives');
const thanksIcon = document.getElementById('thanks-icon');
const thanksTitle = document.getElementById('thanks-title');
const thanksSubtitle = document.getElementById('thanks-subtitle');

const PLAYER_COLORS = ['#3dff8a', '#ffb703', '#00e5ff', '#ff4d94'];
let mySlot = 0;
let myColor = PLAYER_COLORS[0];

function applyPlayerTheme(slot, color) {
    if (typeof slot === 'number' && slot >= 0 && slot <= 3) {
        mySlot = slot;
    }
    myColor = color || PLAYER_COLORS[mySlot] || '#3dff8a';
    document.documentElement.style.setProperty('--player-color', myColor);
    if (hudPlayerBadge) {
        hudPlayerBadge.textContent = `P${mySlot + 1}`;
        hudPlayerBadge.style.background = myColor;
    }
    if (hudNick) hudNick.style.color = myColor;
    if (controlHud) controlHud.style.borderColor = myColor;
    if (aimPad) aimPad.style.borderColor = myColor;
}

if (lobbyStartBtn) {
    lobbyStartBtn.addEventListener('click', () => {
        mobileAudio.init();
        if (dataChannel && dataChannel.readyState === 'open') {
            try { dataChannel.send(JSON.stringify({ type: 'start_game' })); } catch (_) {}
        }
    });
}

// ==============================================================================
// AUDIO SINTETIZADO WEB AUDIO API PARA SMARTPHONE (NES DUCK HUNT)
// ==============================================================================

class MobileDuckHuntAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.enabled = true;
    }

    init() {
        if (!this.enabled) return;
        if (!this.ctx) {
            try {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (!AudioContext) return;
                this.ctx = new AudioContext();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.7, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);

                // Warm-up dummy buffer para desbloqueo estricto en iOS Safari
                try {
                    const buf = this.ctx.createBuffer(1, 1, 22050);
                    const src = this.ctx.createBufferSource();
                    src.buffer = buf;
                    src.connect(this.ctx.destination);
                    src.start(0);
                } catch (_) {}
            } catch (e) {
                console.warn('Fallo init audio móvil:', e);
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().then(() => this.updateUI()).catch(() => {});
        } else if (this.ctx && this.ctx.state === 'running') {
            this.updateUI();
        }
    }

    toggleMute() {
        if (!this.ctx) this.init();
        this.enabled = !this.enabled;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setValueAtTime(this.enabled ? 0.7 : 0.0001, this.ctx.currentTime);
        }
        this.updateUI();
    }

    updateUI() {
        if (!audioBtn) return;
        if (this.enabled && this.ctx && this.ctx.state === 'running') {
            audioBtn.textContent = '🔊 ON';
            audioBtn.style.opacity = '1';
        } else if (!this.enabled) {
            audioBtn.textContent = '🔇 OFF';
            audioBtn.style.opacity = '0.6';
        } else {
            audioBtn.textContent = '🔊 ON';
            audioBtn.style.opacity = '0.8';
        }
    }

    play(sound, param) {
        if (!this.enabled) return;
        if (!this.ctx) this.init();
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        switch (sound) {
            case 'gunshot': this.playGunshot(); break;
            case 'quack': this.playQuack(); break;
            case 'bark': this.playBark(); break;
            case 'laugh': this.playDogLaugh(); break;
            case 'caught': this.playCaught(); break;
            case 'round_pass': this.playRoundPass(); break;
            case 'intro': this.playIntro(); break;
            case 'fall': this.playFall(); break;
            case 'thud': this.playThud(); break;
            case 'gameover':
            case 'game_over_tune': this.playGameOver(); break;
        }
    }

    // Disparo Zapper instantáneo
    playGunshot() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.005;

            // 1. Punch de recámara grave
            const osc = this.ctx.createOscillator();
            const oscGain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(190, now);
            osc.frequency.linearRampToValueAtTime(35, now + 0.16);
            oscGain.gain.setValueAtTime(0.65, now);
            oscGain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
            osc.connect(oscGain);
            oscGain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.16);

            // 2. Ruido blanco de detonación
            const bufSize = Math.floor(this.ctx.sampleRate * 0.18);
            const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < bufSize; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
            }
            const noise = this.ctx.createBufferSource();
            noise.buffer = buf;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1400, now);
            filter.frequency.linearRampToValueAtTime(260, now + 0.18);

            const noiseGain = this.ctx.createGain();
            noiseGain.gain.setValueAtTime(0.7, now);
            noiseGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);

            noise.connect(filter);
            filter.connect(noiseGain);
            noiseGain.connect(this.masterGain);
            noise.start(now);
        } catch (_) {}
    }

    // Cuac / Graznido de pato impactado
    playQuack() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(460, now);
            osc.frequency.setValueAtTime(590, now + 0.04);
            osc.frequency.linearRampToValueAtTime(230, now + 0.18);
            gain.gain.setValueAtTime(0.5, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.18);
        } catch (_) {}
    }

    // Ladrido del perro cazador
    playBark() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            [0, 0.14].forEach(t => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(360, now + t);
                osc.frequency.linearRampToValueAtTime(140, now + t + 0.10);
                gain.gain.setValueAtTime(0.5, now + t);
                gain.gain.linearRampToValueAtTime(0.0001, now + t + 0.10);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + t);
                osc.stop(now + t + 0.10);
            });
        } catch (_) {}
    }

    // Risa burlona del perro
    playDogLaugh() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            for (let i = 0; i < 7; i++) {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                const f = (i % 2 === 0) ? 620 : 780;
                osc.frequency.setValueAtTime(f, now + i * 0.09);
                gain.gain.setValueAtTime(0.4, now + i * 0.09);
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
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            [440, 554.37, 659.25, 880].forEach((f, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(f, now + idx * 0.08);
                gain.gain.setValueAtTime(0.4, now + idx * 0.08);
                gain.gain.linearRampToValueAtTime(0.0001, now + idx * 0.08 + 0.14);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + idx * 0.08);
                osc.stop(now + idx * 0.08 + 0.14);
            });
        } catch (_) {}
    }

    // Fanfarria de ronda completada
    playRoundPass() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            [523.25, 659.25, 783.99, 1046.50].forEach((f, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(f, now + idx * 0.12);
                gain.gain.setValueAtTime(0.4, now + idx * 0.12);
                gain.gain.linearRampToValueAtTime(0.0001, now + idx * 0.12 + 0.22);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.22);
            });
        } catch (_) {}
    }

    // Intro clásica Duck Hunt
    playIntro() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.02;
            const notes = [
                { f: 523.25, d: 0.12 },
                { f: 659.25, d: 0.12 },
                { f: 783.99, d: 0.12 },
                { f: 1046.50, d: 0.20 },
                { f: 783.99, d: 0.12 },
                { f: 1046.50, d: 0.35 }
            ];
            let offset = 0;
            notes.forEach(n => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(n.f, now + offset);
                gain.gain.setValueAtTime(0.4, now + offset);
                gain.gain.linearRampToValueAtTime(0.0001, now + offset + n.d);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + offset);
                osc.stop(now + offset + n.d);
                offset += n.d + 0.025;
            });
        } catch (_) {}
    }

    // Melodía Game Over
    playGameOver() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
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
                gain.gain.setValueAtTime(0.4, now + offset);
                gain.gain.linearRampToValueAtTime(0.0001, now + offset + n.d);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now + offset);
                osc.stop(now + offset + n.d);
                offset += n.d + 0.04;
            });
        } catch (_) {}
    }

    playFall() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now);
            osc.frequency.linearRampToValueAtTime(140, now + 0.40);
            gain.gain.setValueAtTime(0.35, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.40);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.40);
        } catch (_) {}
    }

    playThud() {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        try {
            const now = Math.max(this.ctx.currentTime, 0.001) + 0.01;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(160, now);
            osc.frequency.linearRampToValueAtTime(35, now + 0.12);
            gain.gain.setValueAtTime(0.45, now);
            gain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.12);
        } catch (_) {}
    }
}

const mobileAudio = new MobileDuckHuntAudio();

// Activación y desbloqueo de audio en cualquier interacción táctil
['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => {
        if (typeof mobileAudio !== 'undefined' && mobileAudio) mobileAudio.init();
    }, { passive: true });
});

if (audioBtn) {
    audioBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        mobileAudio.toggleMute();
    });
}

let socket = null;
let pc = null;
let dataChannel = null;
let pendingCandidates = [];
let targetRoomId = '';
let playerNickname = '';
let isAdPlaying = false;
let hasLeftSession = false;

function notifyControllerLeave() {
    if (hasLeftSession) return;
    if (!dataChannel && !socket && !pc) return;
    hasLeftSession = true;
    if (window._dcKeepAlive) { clearInterval(window._dcKeepAlive); window._dcKeepAlive = null; }
    if (window._sigPingInterval) { clearInterval(window._sigPingInterval); window._sigPingInterval = null; }
    if (dataChannel && dataChannel.readyState === 'open') {
        try { dataChannel.send(JSON.stringify({ type: 'leave' })); } catch (_) {}
    }
    if (socket && socket.readyState === WebSocket.OPEN) {
        try { socket.send(JSON.stringify({ type: 'leave', roomId: targetRoomId })); } catch (_) {}
    }
    try { if (dataChannel) dataChannel.close(); } catch (_) {}
    try { if (pc) pc.close(); } catch (_) {}
    try { if (socket) socket.close(); } catch (_) {}
}

window.addEventListener('pagehide', notifyControllerLeave);
window.addEventListener('beforeunload', notifyControllerLeave);

let _hiddenLeaveTimer = null;
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        if (_hiddenLeaveTimer) clearTimeout(_hiddenLeaveTimer);
        _hiddenLeaveTimer = setTimeout(() => {
            if (document.visibilityState === 'hidden' && (dataChannel || socket || pc)) {
                notifyControllerLeave();
                if (gameContainer) gameContainer.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (roomSelection && (!thanksScreen || thanksScreen.style.display === 'none' || thanksScreen.style.display === '')) {
                    roomSelection.style.display = 'flex';
                    if (statusEl) {
                        statusEl.textContent = 'Sesión cerrada. Escanea el QR para volver a jugar.';
                        statusEl.style.color = '#ffb703';
                    }
                    checkValidForm();
                }
            }
        }, 3000);
    } else if (_hiddenLeaveTimer) {
        clearTimeout(_hiddenLeaveTimer);
        _hiddenLeaveTimer = null;
    }
});

// Leer parámetro ?room=XXXX y credenciales TURN
const urlParams = new URLSearchParams(window.location.search);
targetRoomId = (urlParams.get('room') || '').toUpperCase().trim();
const roomInput = document.getElementById('room-input');

if (targetRoomId) {
    if (roomInput) {
        roomInput.value = targetRoomId;
        roomInput.style.display = 'none';
    }
} else {
    if (roomInput) {
        roomInput.style.display = 'block';
        roomInput.placeholder = 'CÓDIGO DE SALA';
    }
}

const turnIp = urlParams.get('turn_ip');
const turnUser = urlParams.get('turn_user');
const turnPass = urlParams.get('turn_pass');
if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
if (turnUser) localStorage.setItem('TURN_USER', turnUser);
if (turnPass) localStorage.setItem('TURN_PASS', turnPass);

function checkValidForm() {
    const nickVal = nicknameInput.value.trim();
    const effectiveRoom = targetRoomId || (roomInput ? roomInput.value.trim() : '');
    connectBtn.disabled = nickVal.length < 2 || !effectiveRoom;
}

// Validación obligatoria de Nickname (mínimo 2 caracteres) y Sala
nicknameInput.addEventListener('input', checkValidForm);
if (roomInput) roomInput.addEventListener('input', checkValidForm);

nicknameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !connectBtn.disabled) {
        connectBtn.click();
    }
});

connectBtn.addEventListener('click', () => {
    mobileAudio.init();
    const val = nicknameInput.value.trim().toUpperCase();
    if (val.length < 2) return;
    if (!targetRoomId && roomInput) {
        targetRoomId = roomInput.value.trim().toUpperCase();
    }
    if (!targetRoomId) {
        alert('Por favor, ingresa o escanea el código de sala.');
        return;
    }
    playerNickname = val.substring(0, 10);
    if (hudNick) hudNick.textContent = playerNickname;

    connectBtn.disabled = true;
    statusEl.textContent = 'CONECTANDO AL SERVIDOR...';
    initSignaling();
});

function initSignaling() {
    hasLeftSession = false;
    const serverUrl = (typeof CONFIG !== 'undefined' && CONFIG.SIGNALING_SERVER_URL) ? CONFIG.SIGNALING_SERVER_URL : 'signaling.myplayad.com';
    const wsUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            statusEl.textContent = 'BUSCANDO SALA...';
            socket.send(JSON.stringify({
                type: 'register',
                role: 'controller',
                roomId: targetRoomId
            }));
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            window._sigPingInterval = setInterval(() => {
                if (socket && socket.readyState === WebSocket.OPEN) {
                    try { socket.send(JSON.stringify({ type: 'ping' })); } catch (_) {}
                }
            }, 5000);
        };

        socket.onmessage = async (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'pong') return;
                if (data.type === 'error') {
                    if (data.message === 'SALA_OCUPADA' || data.message === 'SALA_LLENA') {
                        statusEl.textContent = 'SALA LLENA (MÁX. 4 JUGADORES)';
                        statusEl.style.color = '#ffb703';
                        connectBtn.disabled = false;
                        alert('Esta sala ya está llena (máximo 4 jugadores).');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    statusEl.textContent = 'CONECTANDO CON PANTALLA...';
                    pendingCandidates = [];
                    setupWebRTC();
                } else if (data.type === 'answer') {
                    if (pc) {
                        const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));

                        // Transición a pantalla de espera publicitaria
                        roomSelection.style.display = 'none';
                        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                        statusEl.textContent = '📺 MIRA LA PANTALLA...';
                        statusEl.style.color = '#ffb703';

                        while (pendingCandidates.length > 0) {
                            try {
                                await pc.addIceCandidate(new RTCIceCandidate(pendingCandidates.shift()));
                            } catch (_) {}
                        }
                    }
                } else if (data.type === 'candidate') {
                    if (pc && data.candidate) {
                        if (pc.remoteDescription) {
                            try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (_) {}
                        } else {
                            pendingCandidates.push(data.candidate);
                        }
                    }
                } else if (data.type === 'error') {
                    statusEl.textContent = data.message || 'ERROR DE CONEXIÓN';
                    connectBtn.disabled = false;
                }
            } catch (err) {
                console.error('Error en socket controller:', err);
            }
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (gameContainer.style.display !== 'flex') {
                statusEl.textContent = 'CONEXIÓN CERRADA. REINTENTANDO...';
            }
        };
    } catch (e) {
        console.warn('Fallo WebSocket signaling:', e);
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
        if (isAdWaiting || isChannelOpen) return;
        statusEl.textContent = 'ERROR DE RED';
        connectBtn.disabled = false;
    }
}

async function setupWebRTC() {
    const turnPublicIp = localStorage.getItem('TURN_PUBLIC_IP') || '31.97.43.72';
    const turnUser = localStorage.getItem('TURN_USER') || 'game';
    const turnPass = localStorage.getItem('TURN_PASS') || 'changeme';

    const rtcConfig = {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: `turn:${turnPublicIp}:3478?transport=udp`, username: turnUser, credential: turnPass },
            { urls: `turn:${turnPublicIp}:3478?transport=tcp`, username: turnUser, credential: turnPass },
            { urls: `turns:${turnPublicIp}:5349`, username: turnUser, credential: turnPass }
        ]
    };

    pc = new RTCPeerConnection(rtcConfig);

    pc.onicecandidate = (e) => {
        if (e.candidate && socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'candidate',
                candidate: e.candidate,
                roomId: targetRoomId
            }));
        }
    };

    // Crear DataChannel principal (SIN maxRetransmits: 0 para evitar pérdida de join)
    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        statusEl.textContent = 'ZAPPER LISTO';
        statusEl.style.color = '#3dff8a';
        if (gameContainer) gameContainer.style.display = 'flex';
        dataChannel.send(JSON.stringify({ type: 'join', nickname: playerNickname, value: playerNickname }));
        if (window._dcKeepAlive) clearInterval(window._dcKeepAlive);
        window._dcKeepAlive = setInterval(() => {
            if (dataChannel && dataChannel.readyState === 'open') {
                try { dataChannel.send(JSON.stringify({ type: 'ping' })); } catch (_) {}
            }
        }, 2000);
    };

    dataChannel.onmessage = (e) => {
        try {
            const msg = JSON.parse(e.data);
            if (msg.type === 'ad_heartbeat') {
                if (dataChannel && dataChannel.readyState === 'open') {
                    try { dataChannel.send(JSON.stringify({ type: 'ad_heartbeat_ack' })); } catch (_) {}
                }
                return;
            }
            if (msg.type === 'lobby_update') {
                isAdPlaying = false;
                applyPlayerTheme(msg.slot, msg.color);
                roomSelection.style.display = 'none';
                if (gameContainer) gameContainer.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (thanksScreen) thanksScreen.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'flex';

                statusEl.textContent = `SALA DE ESPERA • JUGADOR ${mySlot + 1}`;
                statusEl.style.color = myColor;

                if (lobbyPlayerBadge) {
                    lobbyPlayerBadge.textContent = `JUGADOR ${mySlot + 1}`;
                    lobbyPlayerBadge.style.borderColor = myColor;
                    lobbyPlayerBadge.style.color = myColor;
                }
                if (lobbyCountdownEl && typeof msg.countdown === 'number') {
                    lobbyCountdownEl.textContent = `INICIO AUTOMÁTICO EN ${Math.max(0, msg.countdown)}s`;
                }
                if (lobbyPlayersList && Array.isArray(msg.players)) {
                    lobbyPlayersList.innerHTML = '';
                    msg.players.forEach((p) => {
                        const li = document.createElement('li');
                        li.style.borderColor = p.color || '#3dff8a';
                        li.innerHTML = `<span><span class="p-tag" style="color:${p.color}">${p.label || `P${p.slot + 1}`}</span>${p.nickname}</span>${p.isHost ? '<span class="p-host">HOST</span>' : ''}`;
                        lobbyPlayersList.appendChild(li);
                    });
                }
                if (lobbyStartBtn) {
                    lobbyStartBtn.style.display = msg.isHost ? 'block' : 'none';
                }
                if (lobbyWaitHint) {
                    lobbyWaitHint.textContent = msg.isHost
                        ? 'Puedes iniciar ahora o esperar a más cazadores (máx. 4).'
                        : 'Esperando a que P1 inicie o termine la cuenta regresiva...';
                }
            } else if (msg.type === 'ad_playing') {
                isAdPlaying = true;
                statusEl.textContent = '📺 MIRA LA PANTALLA';
                statusEl.style.color = '#ffb703';
                roomSelection.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) {
                    adWaitingScreen.style.display = 'flex';
                    if (adPilotBadge && (msg.nickname || playerNickname)) {
                        adPilotBadge.textContent = (msg.nickname || playerNickname).toUpperCase();
                    }
                }
                if (gameContainer) gameContainer.style.display = 'none';
            } else if (msg.type === 'game_start') {
                isAdPlaying = false;
                applyPlayerTheme(typeof msg.slot === 'number' ? msg.slot : mySlot, msg.color || myColor);
                statusEl.textContent = `ZAPPER P${mySlot + 1} CONECTADO`;
                statusEl.style.color = myColor;
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                if (gameContainer) gameContainer.style.display = 'flex';
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (msg.type === 'ammo') {
                updateAmmoHUD(msg.count, msg.maxAmmo);
            } else if (msg.type === 'state') {
                if (msg.round) updateLevelHUD(msg.round);
                if (typeof msg.lives !== 'undefined') updateLivesHUD(msg.lives);
            } else if (msg.type === 'sfx') {
                if (isAdPlaying) return;
                if (msg.sound === 'gunshot') {
                    if (performance.now() - lastLocalFireTime > 200) {
                        mobileAudio.playGunshot();
                    }
                } else {
                    mobileAudio.play(msg.sound, msg.param);
                }
            } else if (msg.type === 'game_over') {
                isAdPlaying = false;
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                gameContainer.style.display = 'none';
                thanksScreen.style.display = 'flex';

                const isVictory = Boolean(msg.victory);
                const totalPlayers = msg.totalPlayers || 1;
                const rank = msg.rank || 1;
                const score = msg.score || 0;

                statusEl.textContent = isVictory ? '¡MISIÓN CUMPLIDA!' : 'PARTIDA FINALIZADA';
                if (thanksIcon) {
                    thanksIcon.textContent = (isVictory || (totalPlayers > 1 && rank === 1)) ? '🏆' : '🐕';
                }
                if (thanksTitle) {
                    if (totalPlayers > 1 && rank === 1) {
                        thanksTitle.textContent = '¡GANASTE LA CACERÍA!';
                    } else if (isVictory) {
                        thanksTitle.textContent = '¡HAS GANADO!';
                    } else {
                        thanksTitle.textContent = '¡FIN DEL JUEGO!';
                    }
                }
                if (finalRankBadge) {
                    if (totalPlayers > 1) {
                        finalRankBadge.style.display = 'inline-block';
                        finalRankBadge.textContent = `PUESTO #${rank} DE ${totalPlayers}`;
                    } else {
                        finalRankBadge.style.display = 'none';
                    }
                }
                if (thanksSubtitle) {
                    if (totalPlayers > 1) {
                        thanksSubtitle.textContent = rank === 1
                            ? `¡Eres el #1 entre ${totalPlayers} cazadores! Escanea el QR para otra ronda.`
                            : `Ganador: ${msg.winnerName || 'P1'}. Escanea de nuevo el QR en la pantalla para volver a jugar.`;
                    } else if (isVictory) {
                        thanksSubtitle.textContent = '¡Felicitaciones Cazador! Llegaste al Nivel 4 con éxito. Escanea el código QR para jugar otra partida.';
                    } else {
                        thanksSubtitle.textContent = 'Agotaste tus 3 oportunidades. Escanea de nuevo el código QR en la pantalla arcade para volver a jugar.';
                    }
                }
                if (finalScoreText) {
                    finalScoreText.textContent = `PUNTUACIÓN FINAL: ${score}`;
                }
                if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(score, 'duckhunt');
            } else if (msg.type === 'victory') {
                isAdPlaying = false;
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                gameContainer.style.display = 'none';
                thanksScreen.style.display = 'flex';
                statusEl.textContent = '¡MISIÓN CUMPLIDA!';
                if (thanksIcon) thanksIcon.textContent = '🏆';
                if (thanksTitle) thanksTitle.textContent = '¡HAS GANADO!';
                if (finalRankBadge) finalRankBadge.style.display = 'none';
                if (thanksSubtitle) thanksSubtitle.textContent = '¡Felicitaciones Cazador! Llegaste al Nivel 4 con éxito. Escanea el código QR para jugar otra partida.';
                if (finalScoreText) {
                    finalScoreText.textContent = `¡LLEGASTE AL NIVEL 4! • SCORE: ${msg.score || 0}`;
                }
                if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(msg.score || 0, 'duckhunt');
            } else if (msg.type === 'error') {
                statusEl.textContent = msg.message === 'SALA_LLENA' ? 'SALA LLENA (4/4)' : 'PARTIDA EN CURSO';
                statusEl.style.color = '#ffb703';
                if (gameContainer) gameContainer.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                roomSelection.style.display = 'flex';
                connectBtn.disabled = false;
            }
        } catch (_) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (!isAdWaiting) {
            statusEl.textContent = 'DESCONECTADO';
        }
    };

    pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (state === 'failed' || (state === 'disconnected' && !isAdWaiting)) {
            statusEl.textContent = 'DESCONECTADO';
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                if (gameContainer) gameContainer.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.send(JSON.stringify({
        type: 'offer',
        sdp: offer.sdp,
        roomId: targetRoomId
    }));
}

function updateAmmoHUD(count, maxAmmo = 3) {
    if (!hudAmmo) return;
    const total = Math.max(count || 0, maxAmmo || 3);
    let bullets = '';
    for (let i = 0; i < (count || 0); i++) {
        bullets += '● ';
    }
    for (let i = (count || 0); i < total; i++) {
        bullets += '○ ';
    }
    hudAmmo.textContent = bullets.trim();
}

function updateLevelHUD(round) {
    if (hudLevel) hudLevel.textContent = `${round}/4`;
}

function updateLivesHUD(count) {
    if (hudLives) {
        let hearts = '';
        for (let i = 0; i < count; i++) hearts += '❤️';
        for (let i = count; i < 3; i++) hearts += '🖤';
        hudLives.textContent = hearts || '---';
    }
}

// ==============================================================================
// GESTIÓN DEL VISOR DE PUNTERÍA (AIM TRACKPAD) Y DISPARO
// ==============================================================================

let lastAimSend = 0;
let lastSentAimX = -1;
let lastSentAimY = -1;
const SEND_INTERVAL = 25; // 40Hz
let currentNormX = 0.5;
let currentNormY = 0.5;

function sendAimData(force = false) {
    const now = performance.now();
    const roundedX = Math.round(currentNormX * 200) / 200;
    const roundedY = Math.round(currentNormY * 200) / 200;
    if (!force && roundedX === lastSentAimX && roundedY === lastSentAimY) return;
    if (force || now - lastAimSend >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({
                type: 'aim',
                x: roundedX,
                y: roundedY
            }));
            lastSentAimX = roundedX;
            lastSentAimY = roundedY;
            lastAimSend = now;
        }
    }
}

function updateAim(clientX, clientY, shouldSend = true, force = false) {
    const rect = aimPad.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

    currentNormX = x / rect.width;
    currentNormY = y / rect.height;

    // Actualizar retícula en pantalla móvil
    reticle.style.left = `${currentNormX * 100}%`;
    reticle.style.top = `${currentNormY * 100}%`;

    // Enviar a la pantalla arcade a 40Hz sin duplicados
    if (shouldSend) {
        sendAimData(force);
    }
}

let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;
let isDragging = false;

// Touch / Pointer en Aim Pad
aimPad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    aimPad.setPointerCapture(e.pointerId);
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    touchStartTime = performance.now();
    isDragging = false;
    updateAim(e.clientX, e.clientY, true, true);
});

aimPad.addEventListener('pointermove', (e) => {
    e.preventDefault();
    if (e.buttons > 0 || e.pointerType === 'touch') {
        const dist = Math.hypot(e.clientX - touchStartX, e.clientY - touchStartY);
        if (dist > 8) isDragging = true;
        updateAim(e.clientX, e.clientY, true, false);
    }
});

aimPad.addEventListener('pointerup', (e) => {
    e.preventDefault();
    try { aimPad.releasePointerCapture(e.pointerId); } catch (_) {}
    const duration = performance.now() - touchStartTime;
    // Si fue un toque rápido sin arrastrar mucho, disparar en la posición tocada
    if (!isDragging && duration < 240) {
        triggerFire();
    } else {
        sendAimData(true);
    }
});

let lastLocalFireTime = 0;

// Botón de Disparo / Gatillo Zapper
function triggerFire() {
    if (isAdPlaying) return;
    lastLocalFireTime = performance.now();
    mobileAudio.playGunshot();

    if (navigator.vibrate) {
        try { navigator.vibrate(35); } catch (_) {}
    }

    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({
            type: 'fire',
            x: currentNormX,
            y: currentNormY
        }));
    }
}

fireBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerFire();
});

// Inicializar retícula centrada
reticle.style.left = '50%';
reticle.style.top = '50%';

// ==============================================================================
// 🚫 Restricciones Móviles: Prohibir Zoom (Pellizco / Doble Toque) y Selección
// ==============================================================================
(function preventZoomAndSelection() {
    // 1. Prevenir gestos de zoom en iOS Safari (pinch/gesture)
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

    // 2. Prevenir zoom por pellizco multitáctil en Android y navegadores web
    document.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length > 1) {
            e.preventDefault();
        }
    }, { passive: false });

    // 3. Prevenir doble toque para zoom (Double-tap zoom)
    let lastTouchEndTime = 0;
    document.addEventListener('touchend', (e) => {
        const now = Date.now();
        if (now - lastTouchEndTime <= 300) {
            if (!e.target || (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA')) {
                e.preventDefault();
            }
        }
        lastTouchEndTime = now;
    }, { passive: false });

    // 4. Prevenir selección de texto accidental al tocar o arrastrar
    document.addEventListener('selectstart', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
    });

    // 5. Prevenir menú contextual de pulsación larga (Copy / Select All / Callout)
    document.addEventListener('contextmenu', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
    });
})();

// === Desbloqueo Persistente de Audio Móvil (iOS Safari / Android Chrome) ===
// Garantiza que al pulsar JUGAR el AudioContext quede activo incluso tras el video
// publicitario o al girar el celular, sin requerir un segundo tap para sonar.
(function setupMobileAudioInstantUnlock() {
    if (window.__myPlayAdMobileAudioUnlockInstalled) return;
    window.__myPlayAdMobileAudioUnlockInstalled = true;

    const unlockAndKeepWarm = () => {
        try {
            if (typeof mobileAudio === 'undefined' || !mobileAudio) return;
            if (typeof mobileAudio.init === 'function') {
                mobileAudio.init();
            }
            const ctx = mobileAudio.ctx;
            if (!ctx) return;

            // iOS Safari puede pasar el contexto a 'suspended' o 'interrupted'
            if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
                ctx.resume().catch(() => {});
            }

            // Reproducir buffer silencioso de 1 sample dentro del gesto de usuario
            try {
                const buf = ctx.createBuffer(1, 1, 22050);
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.connect(ctx.destination);
                src.start(0);
            } catch (_) {}

            // Keep-alive silencioso (ganancia 0) mientras la pestaña esté visible
            // para evitar que iOS/Android suspendan el AudioContext durante el anuncio de 15-30s
            if (!mobileAudio.__keepAliveTimer) {
                mobileAudio.__keepAliveTimer = setInterval(() => {
                    try {
                        if (document.hidden) return;
                        const c = mobileAudio.ctx;
                        if (!c) return;
                        if (c.state !== 'running' && typeof c.resume === 'function') {
                            c.resume().catch(() => {});
                        }
                        if (c.state === 'running') {
                            const b = c.createBuffer(1, 1, 22050);
                            const s = c.createBufferSource();
                            s.buffer = b;
                            s.connect(c.destination);
                            s.start(0);
                        }
                    } catch (_) {}
                }, 3500);
            }
        } catch (_) {}
    };

    // Envolver mobileAudio.play para reactivar 'interrupted'/'suspended' antes de cada SFX
    const hookPlay = () => {
        try {
            if (typeof mobileAudio === 'undefined' || !mobileAudio || mobileAudio.__playHooked) return;
            if (typeof mobileAudio.play === 'function') {
                mobileAudio.__playHooked = true;
                const origPlay = mobileAudio.play.bind(mobileAudio);
                mobileAudio.play = function(...args) {
                    try {
                        if (mobileAudio.ctx && mobileAudio.ctx.state !== 'running' && typeof mobileAudio.ctx.resume === 'function') {
                            mobileAudio.ctx.resume().catch(() => {});
                        }
                    } catch (_) {}
                    return origPlay(...args);
                };
            }
        } catch (_) {}
    };

    // Fase de captura en document para ejecutarse ANTES de cualquier stopPropagation()
    ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach((evt) => {
        document.addEventListener(evt, () => {
            hookPlay();
            unlockAndKeepWarm();
        }, { capture: true, passive: true });
    });

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) unlockAndKeepWarm();
    });
    window.addEventListener('orientationchange', () => {
        setTimeout(unlockAndKeepWarm, 150);
    });

    hookPlay();
})();
