// Pacman Clon Mobile Controller - WebRTC P2P DataChannel & Swipe Gestures

const container = document.getElementById('joystick-container');
const status = document.getElementById('status');
const roomInput = document.getElementById('room-input');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const lobbyScreen = document.getElementById('lobby-screen');
const lobbyPlayerBadge = document.getElementById('lobby-player-badge');
const lobbyCountdown = document.getElementById('lobby-countdown');
const lobbyPlayersList = document.getElementById('lobby-players-list');
const startNowBtn = document.getElementById('start-now-btn');
const playerColorBadge = document.getElementById('player-color-badge');
const thanksScreen = document.getElementById('thanks-screen');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');

const PLAYER_COLORS = ['#ffdf2b', '#3dff8a', '#00e5ff', '#ff4d94'];
const PLAYER_LABELS = ['P1', 'P2', 'P3', 'P4'];

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'Pacman';
let mySlot = 0;
let myColor = PLAYER_COLORS[0];
let pendingCandidates = [];
let isAdPlaying = false;
let hasLeftSession = false;

function notifyControllerLeave() {
    if (hasLeftSession) return;
    if (!currentRoomId && !dataChannel && !socket) return;
    hasLeftSession = true;
    if (window._dcKeepAlive) { clearInterval(window._dcKeepAlive); window._dcKeepAlive = null; }
    if (window._sigPingInterval) { clearInterval(window._sigPingInterval); window._sigPingInterval = null; }
    if (dataChannel && dataChannel.readyState === 'open') {
        try { dataChannel.send(JSON.stringify({ type: 'leave' })); } catch (_) {}
    }
    if (socket && socket.readyState === WebSocket.OPEN) {
        try { socket.send(JSON.stringify({ type: 'leave', roomId: currentRoomId })); } catch (_) {}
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
            if (document.visibilityState === 'hidden' && (currentRoomId || dataChannel || socket)) {
                notifyControllerLeave();
                if (container) container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (roomSelection && (!thanksScreen || thanksScreen.style.display === 'none' || thanksScreen.style.display === '')) {
                    roomSelection.style.display = 'flex';
                    if (status) {
                        status.textContent = 'Sesión cerrada. Escanea el QR para volver a jugar.';
                        status.style.color = '#ffb703';
                    }
                }
            }
        }, 3000);
    } else if (_hiddenLeaveTimer) {
        clearTimeout(_hiddenLeaveTimer);
        _hiddenLeaveTimer = null;
    }
});

function getIceConfig() {
    const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    const turnPublicIp = localStorage.getItem('TURN_PUBLIC_IP') || '31.97.43.72';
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

// ==========================================
// 🔊 Audio Móvil Sintetizado (Web Audio API)
// ==========================================
class MobilePacmanAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.unlocked = false;
        this.enabled = true;
        this.wakaStep = false;
    }

    init() {
        if (!this.enabled) return;
        try {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.ctx = new AudioCtx();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.75, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume();
            }
            // Unlock audio on iOS / Android with a dummy buffer
            if (this.ctx && !this.unlocked) {
                const buffer = this.ctx.createBuffer(1, 1, 22050);
                const source = this.ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(this.ctx.destination);
                source.start(0);
                this.unlocked = true;
            }
        } catch (e) {
            console.warn('Audio init error:', e);
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        if (this.enabled) {
            this.init();
            this.playTest();
        }
        return this.enabled;
    }

    playTest() {
        if (!this.ctx) this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const t = this.ctx.currentTime;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(440, t);
            osc.frequency.exponentialRampToValueAtTime(880, t + 0.1);
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.1);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.1);
        } catch (e) {}
    }

    play(sound, param) {
        if (!this.enabled) return;
        if (!this.ctx) this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const t = this.ctx.currentTime;
        try {
            if (sound === 'chomp') {
                this.wakaStep = !this.wakaStep;
                const freq = this.wakaStep ? 260 : 360;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, t);
                osc.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.06);
                gain.gain.setValueAtTime(0.35, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.06);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.06);
            } else if (sound === 'powerPellet' || sound === 'drinkSoda') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(380, t);
                osc.frequency.exponentialRampToValueAtTime(880, t + 0.15);
                gain.gain.setValueAtTime(0.4, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.15);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.15);
            } else if (sound === 'catchBear') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(320, t);
                osc.frequency.exponentialRampToValueAtTime(1100, t + 0.18);
                gain.gain.setValueAtTime(0.45, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.18);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.18);
            } else if (sound === 'playerDeath') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(580, t);
                osc.frequency.linearRampToValueAtTime(70, t + 0.55);
                gain.gain.setValueAtTime(0.45, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.55);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.55);
            } else if (sound === 'intro') {
                const notes = [261.63, 523.25, 392, 329.63, 523.25, 392, 329.63];
                notes.forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.1);
                    gain.gain.setValueAtTime(0.35, t + idx * 0.1);
                    gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.1 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + idx * 0.1);
                    osc.stop(t + idx * 0.1 + 0.13);
                });
            } else if (sound === 'levelClear') {
                const notes = [392, 523.25, 659.25, 783.99, 1046.5];
                notes.forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.08);
                    gain.gain.setValueAtTime(0.35, t + idx * 0.08);
                    gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.08 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + idx * 0.08);
                    osc.stop(t + idx * 0.08 + 0.13);
                });
            } else if (sound === 'gameover') {
                const notes = [440, 392, 349.23, 311.13, 261.63];
                notes.forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.14);
                    gain.gain.setValueAtTime(0.35, t + idx * 0.14);
                    gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.14 + 0.18);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + idx * 0.14);
                    osc.stop(t + idx * 0.14 + 0.2);
                });
            }
        } catch (e) {}
    }
}
const mobileAudio = new MobilePacmanAudio();

// Desbloquear audio en cualquier interacción táctil
const unlockAudio = () => {
    mobileAudio.init();
};
['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click'].forEach(evt => {
    window.addEventListener(evt, unlockAudio, { passive: true });
});

// Botón de Toggle Audio
window.addEventListener('DOMContentLoaded', () => {
    const audioBtn = document.getElementById('audio-btn');
    if (audioBtn) {
        audioBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isEnabled = mobileAudio.toggle();
            if (isEnabled) {
                audioBtn.textContent = '🔊';
                audioBtn.classList.remove('muted');
            } else {
                audioBtn.textContent = '🔇';
                audioBtn.classList.add('muted');
            }
        });
    }
});

// ==========================================
// 🔗 Inicialización y Señalización
// ==========================================
window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl.toUpperCase();
        status.textContent = 'INGRESA TU NICKNAME';
        status.style.color = '#ffb703';
        nicknameInput.focus();
    }
});

function syncConnectBtnState() {
    if (!connectBtn || !nicknameInput) return;
    const valid = nicknameInput.value.trim().length >= 2;
    connectBtn.disabled = !valid;
}

if (nicknameInput) {
    nicknameInput.addEventListener('input', syncConnectBtnState);
    syncConnectBtnState();
}

if (startNowBtn) {
    startNowBtn.addEventListener('click', () => {
        unlockAudio();
        if (dataChannel && dataChannel.readyState === 'open') {
            try {
                dataChannel.send(JSON.stringify({ type: 'start_game' }));
            } catch (_) {}
            if (navigator.vibrate) navigator.vibrate(25);
        }
    });
}

function applyPlayerTheme(slot, color) {
    mySlot = typeof slot === 'number' ? slot : 0;
    myColor = color || PLAYER_COLORS[mySlot] || PLAYER_COLORS[0];
    if (container) {
        container.style.setProperty('--player-color', myColor);
    }
    if (playerColorBadge) {
        const label = PLAYER_LABELS[mySlot] || `P${mySlot + 1}`;
        playerColorBadge.textContent = `${label} · ${nickname.toUpperCase()}`;
        playerColorBadge.style.background = myColor;
        playerColorBadge.style.boxShadow = `0 0 14px ${myColor}66`;
    }
}

function renderLobbyScreen(data) {
    applyPlayerTheme(data.slot, data.color);
    isAdPlaying = false;
    roomSelection.style.display = 'none';
    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
    if (container) container.style.display = 'none';
    if (lobbyScreen) lobbyScreen.style.display = 'flex';

    status.textContent = `SALA 1-4P · JUGADOR ${mySlot + 1}`;
    status.style.color = myColor;

    if (lobbyPlayerBadge) {
        lobbyPlayerBadge.textContent = `JUGADOR ${mySlot + 1}`;
        lobbyPlayerBadge.style.background = myColor;
        lobbyPlayerBadge.style.boxShadow = `0 0 16px ${myColor}66`;
    }
    if (lobbyCountdown) {
        const secs = typeof data.countdown === 'number' ? data.countdown : 15;
        lobbyCountdown.textContent = `INICIANDO EN ${secs}s...`;
    }
    if (lobbyPlayersList && Array.isArray(data.players)) {
        lobbyPlayersList.innerHTML = data.players.map(p => `
            <div class="lobby-player-row" style="--row-color: ${p.color || PLAYER_COLORS[p.slot] || '#ffdf2b'};">
                <div class="lobby-row-left">
                    <span class="lobby-row-tag">${p.label || `P${p.slot + 1}`}</span>
                    <span>${(p.nickname || '').toUpperCase()}</span>
                </div>
                <span class="lobby-row-host">${p.isHost ? '★ HOST' : 'LISTO'}</span>
            </div>
        `).join('');
    }
    if (startNowBtn) {
        startNowBtn.style.display = data.isHost ? 'block' : 'none';
    }
}

connectBtn.addEventListener('click', () => {
    unlockAudio();
    const roomId = roomInput.value.trim().toUpperCase();
    const rawNick = nicknameInput.value.trim();
    if (!rawNick || rawNick.length < 2) {
        alert('Por favor ingresa un Nickname de al menos 2 caracteres.');
        nicknameInput.focus();
        return;
    }
    nickname = rawNick.toUpperCase().substring(0, 10);
    if (roomId) {
        currentRoomId = roomId;
        connectSignaling(roomId);
    } else {
        alert('Por favor, escanea el código QR de la pantalla.');
    }
});

nicknameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectBtn.click();
});

function connectSignaling(roomId) {
    hasLeftSession = false;
    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const signalingUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = `wss://${signalingUrl}`;

    status.textContent = 'Conectando a la sala...';
    status.style.color = '#7fae94';

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            socket.send(JSON.stringify({ type: 'register', role: 'controller', roomId: roomId }));
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            window._sigPingInterval = setInterval(() => {
                if (socket && socket.readyState === WebSocket.OPEN) {
                    try { socket.send(JSON.stringify({ type: 'ping' })); } catch (_) {}
                }
            }, 5000);
        };

        socket.onmessage = async (message) => {
            try {
                const data = JSON.parse(message.data);
                if (data.type === 'pong') return;
                if (data.type === 'error') {
                    if (data.message === 'SALA_OCUPADA' || data.message === 'SALA_LLENA') {
                        status.textContent = 'SALA LLENA - ESPERA UN MOMENTO';
                        status.style.color = '#ffb703';
                        alert('Esta sala ya está llena (máx. 4 jugadores).');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    startWebRTC();
                } else if (data.type === 'answer') {
                    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
                    status.textContent = 'CONECTANDO A LA SALA...';
                    status.style.color = '#ffb703';
                    roomSelection.style.display = 'none';
                    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                    while (pendingCandidates.length > 0) {
                        try { await pc.addIceCandidate(new RTCIceCandidate(pendingCandidates.shift())); } catch (_) {}
                    }
                } else if (data.type === 'candidate') {
                    if (pc && data.candidate) {
                        if (pc.remoteDescription) {
                            try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (_) {}
                        } else {
                            pendingCandidates.push(data.candidate);
                        }
                    }
                }
            } catch (e) {
                console.error('Error procesando mensaje signaling:', e);
            }
        };

        socket.onerror = () => {
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            status.textContent = 'ERROR DE CONEXIÓN';
            status.style.color = '#ff4d6d';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                roomSelection.style.display = 'block';
                container.style.display = 'none';
            }
        };
    } catch (e) {
        console.error('Error al conectar WebSocket:', e);
    }
}

async function startWebRTC() {
    pc = new RTCPeerConnection(getIceConfig());
    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        lastSentDir = null;
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = 'PACMAN LISTO';
        status.style.color = '#3dff8a';
        if (container) container.style.display = 'flex';
        dataChannel.send(JSON.stringify({ type: 'join', nickname: nickname, value: nickname }));
        if (window._dcKeepAlive) clearInterval(window._dcKeepAlive);
        window._dcKeepAlive = setInterval(() => {
            if (dataChannel && dataChannel.readyState === 'open') {
                try { dataChannel.send(JSON.stringify({ type: 'ping' })); } catch (_) {}
            }
        }, 2000);
    };

    dataChannel.onmessage = (e) => {
        try {
            const data = JSON.parse(e.data);
            if (data.type === 'ad_heartbeat') {
                if (dataChannel && dataChannel.readyState === 'open') {
                    try { dataChannel.send(JSON.stringify({ type: 'ad_heartbeat_ack' })); } catch (_) {}
                }
                return;
            }
            if (data.type === 'lobby_update') {
                renderLobbyScreen(data);
            } else if (data.type === 'ad_playing') {
                isAdPlaying = true;
                status.textContent = '📺 MIRA LA PANTALLA';
                status.style.color = '#ffb703';
                roomSelection.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) {
                    adWaitingScreen.style.display = 'flex';
                    if (adPilotBadge && (data.nickname || nickname)) {
                        adPilotBadge.textContent = (data.nickname || nickname).toUpperCase();
                    }
                }
                if (container) container.style.display = 'none';
            } else if (data.type === 'game_start') {
                isAdPlaying = false;
                applyPlayerTheme(data.slot, data.color);
                status.textContent = `PACMAN LISTO · ${PLAYER_LABELS[mySlot] || 'P1'}`;
                status.style.color = myColor;
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                if (container) container.style.display = 'flex';
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                if (navigator.vibrate) navigator.vibrate([100, 50, 150]);
                mobileAudio.play('gameover');
                showThanks(data);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                mobileAudio.play(data.sound, data.param);
                if ((data.sound === 'powerPellet' || data.sound === 'drinkSoda') && navigator.vibrate) {
                    navigator.vibrate(40);
                } else if (data.sound === 'catchBear' && navigator.vibrate) {
                    navigator.vibrate([30, 20, 50]);
                } else if (data.sound === 'playerDeath' && navigator.vibrate) {
                    navigator.vibrate([60, 40, 60, 40, 100]);
                } else if (data.sound === 'chomp' && navigator.vibrate) {
                    navigator.vibrate(8);
                }
            }
        } catch (err) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (!isAdWaiting) {
            status.textContent = 'Desconectado del juego';
            status.style.color = '#ffb703';
        }
    };

    pc.onicecandidate = (event) => {
        if (event.candidate && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'candidate',
                candidate: event.candidate,
                roomId: currentRoomId
            }));
        }
    };

    pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (state === 'failed' || (state === 'disconnected' && !isAdWaiting)) {
            status.textContent = 'Desconectado del juego';
            status.style.color = '#ffb703';
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.send(JSON.stringify({
        type: offer.type,
        sdp: offer.sdp,
        roomId: currentRoomId
    }));
}

function showThanks(payload) {
    const data = typeof payload === 'object' && payload !== null ? payload : { score: Number(payload) || 0 };
    const finalScore = data.score || 0;
    const rank = data.rank || 1;
    const totalPlayers = data.totalPlayers || 1;
    const winnerName = data.winnerName || '';

    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'pacman');
    container.style.display = 'none';
    if (lobbyScreen) lobbyScreen.style.display = 'none';
    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';

    const thanksText = thanksScreen.querySelector('p');
    if (thanksText) {
        const rankHtml = totalPlayers > 1
            ? `<div style="margin: 8px 0; font-family: 'Press Start 2P', monospace; font-size: 13px; color: ${rank === 1 ? '#ffdf2b' : myColor};">${rank === 1 ? '🏆 ¡1° LUGAR — GANADOR!' : `PUESTO #${rank} DE ${totalPlayers}`}</div>` +
              (rank > 1 && winnerName ? `<div style="font-size: 13px; color: #aaa; margin-bottom: 4px;">Ganador: ${winnerName.toUpperCase()}</div>` : '')
            : '';
        thanksText.innerHTML = `¡Bien jugado, <span style="color: ${myColor};">${nickname.toUpperCase()}</span>!${rankHtml}<br>Puntuación:<br><span style="font-size: 46px; color: var(--accent); font-weight: 900; display: block; margin: 10px 0;">${finalScore.toString().padStart(3, '0')}</span>`;
    }

    status.textContent = 'Partida terminada';
    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

// ==========================================
// 🕹️ D-Pad Buttons & Swipe Gestures
// ==========================================
const SEND_INTERVAL = 25; // 40Hz (fluido y ligero para RPi 5)
let lastSendTime = 0;
let lastSentDir = null;

function sendDirection(dir, force = false) {
    const now = Date.now();
    if (!force && dir === lastSentDir) return;
    if (!force && (now - lastSendTime < SEND_INTERVAL)) return;
    unlockAudio();
    if (navigator.vibrate) navigator.vibrate(10);
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ dir: dir }));
        lastSentDir = dir;
        lastSendTime = now;
    }
}

// Directional Buttons
document.querySelectorAll('.dpad-btn').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        unlockAudio();
        const dir = btn.getAttribute('data-dir');
        btn.classList.add('active');
        sendDirection(dir, true);
    });

    ['pointerup', 'pointercancel', 'pointerleave'].forEach(evt => {
        btn.addEventListener(evt, () => btn.classList.remove('active'));
    });
});

// Fullscreen Swipes
let touchStartX = 0;
let touchStartY = 0;
let lastSwipeTime = 0;

window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
    }
}, { passive: true });

window.addEventListener('touchend', () => {
    lastSentDir = null;
}, { passive: true });

window.addEventListener('touchmove', (e) => {
    if (e.touches.length === 0) return;
    const now = Date.now();
    if (now - lastSwipeTime < 80) return; // throttle

    const touchX = e.touches[0].clientX;
    const touchY = e.touches[0].clientY;
    const dx = touchX - touchStartX;
    const dy = touchY - touchStartY;
    const threshold = 22; // px

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
        if (Math.abs(dx) > Math.abs(dy)) {
            sendDirection(dx > 0 ? 'RIGHT' : 'LEFT');
        } else {
            sendDirection(dy > 0 ? 'DOWN' : 'UP');
        }
        touchStartX = touchX;
        touchStartY = touchY;
        lastSwipeTime = now;
    }
}, { passive: true });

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
