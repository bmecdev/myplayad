// Galaga Mobile Controller - WebRTC P2P DataChannel & Haptics

const container = document.getElementById('joystick-container');
const fireBtn = document.getElementById('fire-btn');
const status = document.getElementById('status');
const roomInput = document.getElementById('room-input');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const thanksScreen = document.getElementById('thanks-screen');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');
const lobbyScreen = document.getElementById('lobby-screen');
const lobbyPlayerBadge = document.getElementById('lobby-player-badge');
const lobbyCountdown = document.getElementById('lobby-countdown');
const lobbyPlayersList = document.getElementById('lobby-players-list');
const startMatchBtn = document.getElementById('start-match-btn');
const lobbyWaitHint = document.getElementById('lobby-wait-hint');
const playerSlotBadge = document.getElementById('player-slot-badge');

const PLAYER_COLORS = ['#3dff8a', '#ffb703', '#00e5ff', '#ff4d94'];

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'Pilot';
let pendingCandidates = [];
let isAdPlaying = false;
let hasLeftSession = false;
let mySlot = 0;
let myColor = PLAYER_COLORS[0];
let isHost = false;

function applyPlayerColor(slot, color) {
    mySlot = typeof slot === 'number' ? slot : 0;
    myColor = color || PLAYER_COLORS[mySlot % PLAYER_COLORS.length];
    if (playerSlotBadge) {
        playerSlotBadge.textContent = `P${mySlot + 1} • ${nickname.toUpperCase()}`;
        playerSlotBadge.style.background = myColor;
        playerSlotBadge.style.boxShadow = `0 0 14px ${myColor}88`;
        playerSlotBadge.style.display = 'inline-block';
    }
    if (trackpadIndicator) {
        trackpadIndicator.style.borderColor = myColor;
        trackpadIndicator.style.background = `${myColor}33`;
        trackpadIndicator.style.boxShadow = `0 6px 16px ${myColor}66`;
    }
    if (trackpadContainer) {
        trackpadContainer.style.borderColor = `${myColor}88`;
    }
}

if (startMatchBtn) {
    startMatchBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (navigator.vibrate) navigator.vibrate(25);
        if (dataChannel && dataChannel.readyState === 'open') {
            try {
                dataChannel.send(JSON.stringify({ type: 'start_game' }));
            } catch (_) {}
        }
    });
}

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
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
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

// Configuración ICE dinámica con TURN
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
class MobileGalagaAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.enabled = true;
    }

    init() {
        if (!this.enabled) return;
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
            this.masterGain.connect(this.ctx.destination);
        } catch (e) {}
    }

    play(sound) {
        if (!this.ctx || !this.enabled) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const t = this.ctx.currentTime;
        try {
            if (sound === 'laser') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(1400, t);
                osc.frequency.exponentialRampToValueAtTime(260, t + 0.08);
                gain.gain.setValueAtTime(0.24, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.08);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.08);
            } else if (sound === 'alienKilled') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(220, t);
                osc.frequency.linearRampToValueAtTime(30, t + 0.2);
                gain.gain.setValueAtTime(0.3, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.2);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.2);
            } else if (sound === 'playerExplode') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(140, t);
                osc.frequency.linearRampToValueAtTime(20, t + 0.4);
                gain.gain.setValueAtTime(0.35, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.4);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.4);
            } else if (sound === 'waveClear') {
                [440, 554.37, 659.25, 880].forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.08);
                    gain.gain.setValueAtTime(0.22, t + idx * 0.08);
                    gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.08 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + idx * 0.08);
                    osc.stop(t + idx * 0.08 + 0.13);
                });
            } else if (sound === 'gameover') {
                [440, 392, 349.23, 293.66].forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.14);
                    gain.gain.setValueAtTime(0.25, t + idx * 0.14);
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
const mobileAudio = new MobileGalagaAudio();
['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

let lastSendTime = 0;
let lastSentX = null;
let lastSentY = null;
const SEND_INTERVAL = 25; // 40Hz

// ==========================================
// 🔗 Inicialización y Parámetros URL
// ==========================================
window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl.toUpperCase();
        nicknameInput.focus();
        status.textContent = 'INGRESA TU NICKNAME';
        status.style.color = '#ffb703';
    } else {
        status.textContent = 'ESCANEA EL CÓDIGO QR';
        status.style.color = '#ff4d6d';
    }
    const turnIp = urlParams.get('turn_ip');
    const turnUser = urlParams.get('turn_user');
    const turnPass = urlParams.get('turn_pass');
    if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
    if (turnUser) localStorage.setItem('TURN_USER', turnUser);
    if (turnPass) localStorage.setItem('TURN_PASS', turnPass);

    // Validación inicial de Nickname
    connectBtn.disabled = nicknameInput.value.trim().length < 2;
});

nicknameInput.addEventListener('input', () => {
    const val = nicknameInput.value.trim();
    connectBtn.disabled = val.length < 2;
    nicknameInput.style.borderColor = val.length >= 2 ? 'var(--primary)' : '';
});

connectBtn.addEventListener('click', () => {
    const roomId = roomInput.value.trim().toUpperCase();
    const val = nicknameInput.value.trim();
    if (val.length < 2) {
        nicknameInput.focus();
        nicknameInput.style.borderColor = '#ff4d6d';
        return;
    }
    nickname = val;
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

// ==========================================
// 📡 Señalización WebRTC
// ==========================================
function connectSignaling(roomId) {
    hasLeftSession = false;
    if (typeof CONFIG === 'undefined') {
        console.error('ERR: config.js no cargó');
        return;
    }

    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const signalingUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = `wss://${signalingUrl}`;

    status.textContent = `Conectando...`;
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
                        status.textContent = 'SALA LLENA - INTENTA MÁS TARDE';
                        status.style.color = '#ffb703';
                        alert('Esta partida ya está llena (máximo 4 pilotos).');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    startWebRTC();
                } else if (data.type === 'answer') {
                    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
                    status.textContent = '📺 MIRA LA PANTALLA...';
                    status.style.color = '#ffb703';
                    roomSelection.style.display = 'none';
                    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                    if (container) container.style.display = 'none';

                    while (pendingCandidates.length > 0) {
                        try {
                            await pc.addIceCandidate(new RTCIceCandidate(pendingCandidates.shift()));
                        } catch (_) {}
                    }
                } else if (data.type === 'candidate') {
                    if (pc && data.candidate) {
                        if (pc.remoteDescription) {
                            try {
                                await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                            } catch (_) {}
                        } else {
                            pendingCandidates.push(data.candidate);
                        }
                    }
                }
            } catch (e) {
                console.error('Error JSON en socket:', e);
            }
        };

        socket.onerror = () => {
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isInLobby = lobbyScreen && (lobbyScreen.style.display === 'flex' || lobbyScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isInLobby || isChannelOpen) return;
            status.textContent = 'ERROR DE CONEXIÓN';
            status.style.color = '#ff4d6d';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isInLobby = lobbyScreen && (lobbyScreen.style.display === 'flex' || lobbyScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isInLobby || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                roomSelection.style.display = 'flex';
                container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
            }
        };
    } catch (e) {
        console.error('Error en WebSocket:', e);
    }
}

async function startWebRTC() {
    pendingCandidates = [];
    const rtcConfig = getIceConfig();
    pc = new RTCPeerConnection(rtcConfig);

    // Crear DataChannel bidireccional
    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = 'CONECTADO AL JUEGO';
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
                isAdPlaying = false;
                mySlot = typeof data.slot === 'number' ? data.slot : 0;
                myColor = data.color || PLAYER_COLORS[mySlot % PLAYER_COLORS.length];
                isHost = Boolean(data.isHost);

                roomSelection.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (container) container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'flex';

                status.textContent = `EN SALA • JUGADOR ${mySlot + 1}`;
                status.style.color = myColor;

                if (lobbyPlayerBadge) {
                    lobbyPlayerBadge.textContent = `JUGADOR ${mySlot + 1}`;
                    lobbyPlayerBadge.style.background = myColor;
                    lobbyPlayerBadge.style.boxShadow = `0 0 14px ${myColor}88`;
                }
                if (lobbyCountdown) {
                    lobbyCountdown.textContent = `${data.countdown != null ? data.countdown : 15}s`;
                }
                if (lobbyPlayersList && Array.isArray(data.players)) {
                    lobbyPlayersList.innerHTML = data.players.map(p => {
                        const col = p.color || PLAYER_COLORS[(p.slot || 0) % PLAYER_COLORS.length];
                        const isMe = p.slot === mySlot;
                        return `<div class="lobby-player-row" style="border-color:${isMe ? col : '#2b4536'};">` +
                            `<div class="lobby-player-row-left">` +
                            `<span class="lobby-dot" style="background:${col};"></span>` +
                            `<span style="color:${col};">P${(p.slot || 0) + 1}</span>` +
                            `<span style="color:#eafff2;">${(p.nickname || 'PILOT').toUpperCase()}</span>` +
                            `</div>` +
                            (p.isHost ? `<span class="lobby-host-pill">HOST</span>` : '') +
                            `</div>`;
                    }).join('');
                }
                if (startMatchBtn) {
                    startMatchBtn.style.display = isHost ? 'block' : 'none';
                    startMatchBtn.style.background = myColor;
                }
                if (lobbyWaitHint) {
                    lobbyWaitHint.textContent = isHost
                        ? 'Otros jugadores pueden escanear el QR o puedes iniciar ahora.'
                        : 'Esperando a que JUGADOR 1 inicie la partida...';
                }
                return;
            }
            if (data.type === 'ad_playing') {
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
                applyPlayerColor(data.slot !== undefined ? data.slot : mySlot, data.color || myColor);
                status.textContent = `CONECTADO • P${mySlot + 1}`;
                status.style.color = myColor;
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                if (container) container.style.display = 'flex';
                setTimeout(updateTrackpadDimensions, 60);
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                mobileAudio.play('gameover');
                if (navigator.vibrate) navigator.vibrate([100, 50, 150]);
                showThanks(data);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                mobileAudio.play(data.sound);
                if (data.sound === 'playerExplode' && navigator.vibrate) {
                    navigator.vibrate([40, 30, 40]);
                }
            }
        } catch (err) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (!isAdWaiting) {
            status.textContent = 'DESCONECTADO DE LA PANTALLA';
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
            status.textContent = 'DESCONECTADO DE LA PANTALLA';
            status.style.color = '#ffb703';
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                container.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'offer',
            sdp: offer.sdp,
            roomId: currentRoomId
        }));
    }
}

function showThanks(payload) {
    const isObj = payload && typeof payload === 'object';
    const finalScore = isObj ? (payload.score || 0) : (payload || 0);
    const rank = isObj ? payload.rank : null;
    const totalPlayers = isObj ? (payload.totalPlayers || 1) : 1;
    const winnerName = isObj ? payload.winnerName : null;

    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'galaga');
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    if (lobbyScreen) lobbyScreen.style.display = 'none';
    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
    thanksScreen.style.display = 'flex';

    const thanksTitle = thanksScreen.querySelector('h1');
    const thanksText = thanksScreen.querySelector('p');
    const thanksSmall = thanksScreen.querySelector('.small');

    if (thanksTitle) {
        thanksTitle.textContent = (totalPlayers > 1 && rank === 1) ? '🏆 ¡GANASTE!' : '¡FIN DE LA MISIÓN!';
    }
    if (thanksText) {
        const rankHtml = (totalPlayers > 1 && rank)
            ? `<div style="font-family: 'Press Start 2P', monospace; font-size: 13px; color: ${myColor}; margin: 8px 0;">PUESTO #${rank} DE ${totalPlayers}</div>` +
              (winnerName && rank > 1 ? `<div style="font-size: 14px; color: #ffb703; margin-bottom: 6px;">GANADOR: ${winnerName.toUpperCase()}</div>` : '')
            : '';
        thanksText.innerHTML = `¡Buen vuelo, Piloto <span style="color: ${myColor};">${nickname.toUpperCase()}</span>!${rankHtml}<br>Puntuación Galáctica:<br><span style="font-size: 46px; color: var(--accent); font-weight: 900; display: block; margin: 10px 0;">${finalScore.toString().padStart(3, '0')}</span>`;
    }

    if (thanksSmall) {
        thanksSmall.style.display = 'block';
        thanksSmall.style.marginTop = '20px';
        thanksSmall.style.padding = '12px';
        thanksSmall.style.borderTop = '1px solid #333';
        thanksSmall.innerHTML = `<span style="font-size: 13px; color: #aaa; line-height: 1.5; font-style: italic;">Para una revancha,<br>vuelve a <strong>escanear el código QR</strong><br>en la pantalla arcade.</span>`;
    }

    status.textContent = 'Misión concluida';

    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

// ==========================================
// 🕹️ Trackpad & Botón de Disparo
// ==========================================
const trackpadContainer = document.getElementById('trackpad-container');
const trackpadIndicator = document.getElementById('trackpad-indicator');

let trackpadRect = null;
let activePointers = new Map();
let currentMovement = { x: 0, y: 0 };

function updateTrackpadDimensions() {
    trackpadRect = trackpadContainer.getBoundingClientRect();
}

function sendMovementData(force = false) {
    const now = Date.now();
    const roundedX = Math.round(currentMovement.x * 100) / 100;
    const roundedY = Math.round(currentMovement.y * 100) / 100;
    if (!force && roundedX === lastSentX && roundedY === lastSentY) return;
    if (force || now - lastSendTime >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ x: roundedX, y: roundedY }));
            lastSentX = roundedX;
            lastSentY = roundedY;
            lastSendTime = now;
        }
    }
}

window.addEventListener('resize', updateTrackpadDimensions);
setTimeout(updateTrackpadDimensions, 100);

function handleTrackpadTouch(e, force = false) {
    if (!trackpadRect) updateTrackpadDimensions();
    const touchX = e.clientX - trackpadRect.left;
    let normalizedPosition = touchX / trackpadRect.width;
    normalizedPosition = Math.max(0, Math.min(1, normalizedPosition));

    let normalizedX = (normalizedPosition - 0.5) * 2;
    const deadZone = 0.04;
    if (Math.abs(normalizedX) < deadZone) normalizedX = 0;

    currentMovement.x = normalizedX;

    const indicatorPct = normalizedPosition * 100;
    trackpadIndicator.style.left = indicatorPct + '%';

    const intensity = Math.abs(normalizedX);
    trackpadIndicator.style.boxShadow = `0 6px ${16 + intensity * 8}px rgba(61, 255, 138, ${0.4 + intensity * 0.4})`;

    sendMovementData(force);
}

trackpadContainer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activePointers.set(e.pointerId, { type: 'trackpad' });
    updateTrackpadDimensions();
    handleTrackpadTouch(e, true);
});

trackpadContainer.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    handleTrackpadTouch(e, false);
});

trackpadContainer.addEventListener('pointerup', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);

    if (activePointers.size === 0) {
        currentMovement.x = 0;
        trackpadIndicator.style.left = '50%';
        trackpadIndicator.style.boxShadow = '0 6px 16px rgba(61, 255, 138, 0.4)';
        sendMovementData(true);
    }
});

trackpadContainer.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
        currentMovement.x = 0;
        trackpadIndicator.style.left = '50%';
        trackpadIndicator.style.boxShadow = '0 6px 16px rgba(61, 255, 138, 0.4)';
        sendMovementData(true);
    }
});

// Botón de Disparo
if (fireBtn) {
    fireBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (isAdPlaying) return;
        mobileAudio.play('laser');
        if (navigator.vibrate) navigator.vibrate(15);
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ fire: true }));
        }
    });
}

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
