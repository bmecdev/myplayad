const stick = document.getElementById('stick');
const joystickBase = document.getElementById('joystick-base');
const container = document.getElementById('joystick-container');
const playerHudBadge = document.getElementById('player-hud-badge');
const status = document.getElementById('status');
const roomInput = document.getElementById('room-input');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const lobbyScreen = document.getElementById('lobby-screen');
const lobbyPlayerBadge = document.getElementById('lobby-player-badge');
const lobbyCountdownText = document.getElementById('lobby-countdown-text');
const lobbyPlayersList = document.getElementById('lobby-players-list');
const startMatchBtn = document.getElementById('start-match-btn');
const lobbyWaitNote = document.getElementById('lobby-wait-note');
const thanksScreen = document.getElementById('thanks-screen');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');

const PLAYER_COLORS = ['#3dff8a', '#ffb703', '#00e5ff', '#ff4d94'];

// Bloquear gestos del navegador en el joystick
container.style.touchAction = 'none';
stick.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'VIPER';
let mySlot = 0;
let myColor = PLAYER_COLORS[0];
let pendingCandidates = [];
let isAdPlaying = false;
let isInLobby = false;
let hasLeftSession = false;

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function applyPlayerTheme(slot, color) {
    mySlot = typeof slot === 'number' ? slot : mySlot;
    myColor = color || PLAYER_COLORS[mySlot] || PLAYER_COLORS[0];
    if (playerHudBadge) {
        playerHudBadge.textContent = `P${mySlot + 1} • ${nickname.toUpperCase()}`;
        playerHudBadge.style.borderColor = myColor;
        playerHudBadge.style.color = myColor;
        playerHudBadge.style.boxShadow = `0 0 12px ${myColor}55`;
    }
    if (joystickBase) {
        joystickBase.style.borderColor = myColor;
        joystickBase.style.boxShadow = `inset 0 0 20px rgba(0,0,0,0.5), 0 0 14px ${myColor}44`;
    }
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
                isInLobby = false;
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

// Función para obtener configuración ICE dinámica con TURN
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

const configuration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

// Audio Móvil Sintetizado (Web Audio API para Smartphone)
class MobileSnakeAudio {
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
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            this.ctx = new AudioContext();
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
            if (sound === 'eat') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(523.25, t);
                osc.frequency.linearRampToValueAtTime(783.99, t + 0.08);
                gain.gain.setValueAtTime(0.28, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.08);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.08);
            } else if (sound === 'turn') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(420, t);
                gain.gain.setValueAtTime(0.18, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.03);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.03);
            } else if (sound === 'die') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(260, t);
                osc.frequency.linearRampToValueAtTime(55, t + 0.35);
                gain.gain.setValueAtTime(0.32, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.35);
            } else if (sound === 'start') {
                [392, 523.25, 659.25].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(f, t + i * 0.08);
                    gain.gain.setValueAtTime(0.22, t + i * 0.08);
                    gain.gain.linearRampToValueAtTime(0.0001, t + i * 0.08 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + i * 0.08);
                    osc.stop(t + i * 0.08 + 0.13);
                });
            } else if (sound === 'bonus') {
                [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(f, t + i * 0.05);
                    gain.gain.setValueAtTime(0.22, t + i * 0.05);
                    gain.gain.linearRampToValueAtTime(0.0001, t + i * 0.05 + 0.1);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + i * 0.05);
                    osc.stop(t + i * 0.05 + 0.11);
                });
            } else if (sound === 'gameover') {
                [392, 329.63, 261.63, 196].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(f, t + i * 0.14);
                    gain.gain.setValueAtTime(0.24, t + i * 0.14);
                    gain.gain.linearRampToValueAtTime(0.0001, t + i * 0.14 + 0.18);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + i * 0.14);
                    osc.stop(t + i * 0.14 + 0.2);
                });
            }
        } catch (e) {}
    }
}
const mobileAudio = new MobileSnakeAudio();
['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl.toUpperCase();
        if (status) {
            status.textContent = 'INGRESA TU NICKNAME';
            status.style.color = '#7fae94';
        }
        nicknameInput.focus();
    }
    const turnIp = urlParams.get('turn_ip');
    const turnUser = urlParams.get('turn_user');
    const turnPass = urlParams.get('turn_pass');
    if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
    if (turnUser) localStorage.setItem('TURN_USER', turnUser);
    if (turnPass) localStorage.setItem('TURN_PASS', turnPass);

    updateConnectButtonState();
});

function updateConnectButtonState() {
    if (!connectBtn || !nicknameInput) return;
    const valid = nicknameInput.value.trim().length >= 2;
    connectBtn.disabled = !valid;
}

if (nicknameInput) {
    nicknameInput.addEventListener('input', updateConnectButtonState);
}

if (startMatchBtn) {
    startMatchBtn.addEventListener('click', () => {
        if (dataChannel && dataChannel.readyState === 'open') {
            try {
                dataChannel.send(JSON.stringify({ type: 'start_game' }));
                if (navigator.vibrate) navigator.vibrate(35);
            } catch (_) {}
        }
    });
}

connectBtn.addEventListener('click', () => {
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
        alert('Por favor, ingresa un código de sala');
    }
});

nicknameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectBtn.click();
});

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
    
    status.textContent = `Conectando a ${wsUrl}...`;
    status.style.color = '#666'; // Resetear color
    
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
                        status.style.color = 'orange';
                        alert('Esta sala ya está llena (máximo 4 jugadores).');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    startWebRTC();
                } else if (data.type === 'answer') {
                    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
                    status.textContent = 'Conectado a la sala...';
                    status.style.color = '#3dff8a';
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
                console.error('Err JSON:', e.message);
            }
        };

        socket.onerror = () => {
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isLobbyOpen = lobbyScreen && (lobbyScreen.style.display === 'flex' || lobbyScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isLobbyOpen || isChannelOpen) return;
            status.textContent = 'ERROR: No se pudo conectar';
            status.style.color = 'red';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isLobbyOpen = lobbyScreen && (lobbyScreen.style.display === 'flex' || lobbyScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isLobbyOpen || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                roomSelection.style.display = 'flex';
                container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
            }
        };
    } catch (e) {
        console.error('Excep WS:', e.message);
    }
}

async function startWebRTC() {
    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) ? window.GAME_CONFIG.getIceConfig() : getIceConfig();
    pc = new RTCPeerConnection(rtcConfig);

    if (window.GAME_CONFIG && window.GAME_CONFIG.attachPCDiagnostics) {
        try { window.GAME_CONFIG.attachPCDiagnostics(pc, 'controller-pc'); } catch (e) { console.warn('attachPCDiagnostics failed', e); }
    }

    dataChannel = pc.createDataChannel('control', { ordered: false });
    if (window.GAME_CONFIG && window.GAME_CONFIG.attachDataChannelDiagnostics) {
        try { window.GAME_CONFIG.attachDataChannelDiagnostics(dataChannel, 'controller-dc'); } catch (e) { console.warn('attachDataChannelDiagnostics failed', e); }
    }

    dataChannel.onopen = () => {
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = '¡Listo!';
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

    dataChannel.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.type === 'ad_heartbeat') {
                if (dataChannel && dataChannel.readyState === 'open') {
                    try { dataChannel.send(JSON.stringify({ type: 'ad_heartbeat_ack' })); } catch (_) {}
                }
                return;
            }
            if (data.type === 'lobby_update') {
                isInLobby = true;
                isAdPlaying = false;
                applyPlayerTheme(data.slot, data.color);

                roomSelection.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (container) container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'flex';

                status.textContent = `SALA DE ESPERA (P${(data.slot || 0) + 1})`;
                status.style.color = myColor;

                if (lobbyPlayerBadge) {
                    lobbyPlayerBadge.textContent = `JUGADOR ${(data.slot || 0) + 1}`;
                    lobbyPlayerBadge.style.background = myColor;
                }
                if (lobbyCountdownText) {
                    const cd = typeof data.countdown === 'number' ? data.countdown : 15;
                    lobbyCountdownText.textContent = `INICIANDO EN ${cd}s...`;
                }
                if (lobbyPlayersList && Array.isArray(data.players)) {
                    lobbyPlayersList.innerHTML = data.players.map(p => {
                        const col = p.color || PLAYER_COLORS[p.slot] || '#3dff8a';
                        const tag = p.isHost ? '<span style="color:#ffb703;">★ HOST</span>' : '<span style="color:#3dff8a;">LISTO</span>';
                        return `<div class="lobby-player-item" style="border-color:${col};">
                            <div class="lobby-player-item-left">
                                <span class="lobby-player-dot" style="background:${col};"></span>
                                <span style="color:${col};">P${(p.slot || 0) + 1} ${escapeHtml(p.nickname)}</span>
                            </div>
                            ${tag}
                        </div>`;
                    }).join('');
                }
                if (startMatchBtn) {
                    startMatchBtn.style.display = data.isHost ? 'block' : 'none';
                }
                if (lobbyWaitNote) {
                    lobbyWaitNote.style.display = data.isHost ? 'none' : 'block';
                }
            } else if (data.type === 'ad_playing') {
                isInLobby = false;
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
                isInLobby = false;
                isAdPlaying = false;
                applyPlayerTheme(data.slot, data.color);
                status.textContent = `¡A JUGAR! P${mySlot + 1}`;
                status.style.color = myColor;
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                if (container) container.style.display = 'flex';
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isInLobby = false;
                isAdPlaying = false;
                showThanks(data);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                mobileAudio.play(data.sound);
            }
        } catch (err) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (isAdWaiting) return;
        console.warn('DataChannel cerrado');
        status.textContent = 'Desconectado del juego';
        status.style.color = 'orange';
        if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
            container.style.display = 'none';
            if (lobbyScreen) lobbyScreen.style.display = 'none';
            roomSelection.style.display = 'flex';
        }
    };

    pc.onicecandidate = (event) => {
        if (event.candidate) {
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
            console.warn(`Conexión WebRTC: ${state}`);
            status.textContent = 'Desconectado del juego';
            status.style.color = 'orange';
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
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'offer',
            sdp: offer.sdp,
            roomId: currentRoomId
        }));
    }
}

function showThanks(payload) {
    const data = typeof payload === 'object' && payload !== null ? payload : { score: Number(payload) || 0 };
    const finalScore = Number(data.score) || 0;
    const rank = Number(data.rank) || 1;
    const totalPlayers = Number(data.totalPlayers) || 1;
    const winnerName = data.winnerName ? String(data.winnerName).toUpperCase() : '';

    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'snake');
    container.style.display = 'none';
    if (lobbyScreen) lobbyScreen.style.display = 'none';
    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';
    
    const thanksTitle = thanksScreen.querySelector('h1');
    const thanksText = thanksScreen.querySelector('p');
    const thanksSmall = thanksScreen.querySelector('.small');

    const rankLabels = {
        1: '🏆 ¡1° LUGAR!',
        2: '🥈 2° LUGAR',
        3: '🥉 3° LUGAR',
        4: '4° LUGAR'
    };

    if (thanksTitle) {
        thanksTitle.textContent = totalPlayers > 1 ? (rankLabels[rank] || `${rank}° LUGAR`) : '¡FIN DE LA PARTIDA!';
        thanksTitle.style.color = (totalPlayers > 1 && rank === 1) ? '#ffb703' : myColor;
    }
    if (thanksText) {
        const winnerLine = (totalPlayers > 1 && rank > 1 && winnerName)
            ? `<span style="font-size: 15px; color: #ffb703; display: block; margin-top: 4px;">Ganador: ${escapeHtml(winnerName)}</span>`
            : '';
        thanksText.innerHTML = `¡Bien jugado <span style="color: ${myColor};">${escapeHtml(nickname.toUpperCase())}</span>!${winnerLine}<br>Tu puntaje final fue:<br><span style="font-size: 48px; color: white; font-weight: 900; display: block; margin: 10px 0;">${finalScore.toString().padStart(3, '0')}</span>`;
    }
    
    if (thanksSmall) {
        thanksSmall.style.display = 'block';
        thanksSmall.style.marginTop = '25px';
        thanksSmall.style.padding = '15px';
        thanksSmall.style.borderTop = '1px solid #444';
        thanksSmall.innerHTML = `<span style="font-size: 14px; color: #aaa; line-height: 1.5; font-style: italic;">Para volver a participar,<br>por favor <strong>escanea el código QR</strong><br>que aparece en la pantalla principal.</span>`;
    }
    
    status.textContent = 'Sesión finalizada';
    
    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

// Lógica del Joystick OPTIMIZADA (40Hz + skip payloads idénticos, inmediato en cambio de dirección)
let isDragging = false;
let startX, startY;
const limit = 50;
let lastSendTime = 0;
const SEND_INTERVAL = 25; // 40Hz óptimo para fluidez en RPi 5
let lastSentX = 0;
let lastSentY = 0;
let lastSentDir = '';

function getDiscreteDir(x, y) {
    const threshold = 0.3;
    if (Math.abs(x) > Math.abs(y)) {
        if (x > threshold) return 'R';
        if (x < -threshold) return 'L';
    } else {
        if (y > threshold) return 'D';
        if (y < -threshold) return 'U';
    }
    return '';
}

function sendMovementData(nx, ny, force = false) {
    const rx = Math.round(nx * 100) / 100;
    const ry = Math.round(ny * 100) / 100;
    if (!force && rx === lastSentX && ry === lastSentY) return;
    const dir = getDiscreteDir(rx, ry);
    const dirChanged = dir !== lastSentDir;
    const now = Date.now();
    if (force || dirChanged || now - lastSendTime >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ x: rx, y: ry }));
            lastSentX = rx;
            lastSentY = ry;
            lastSentDir = dir;
            lastSendTime = now;
        }
    }
}

container.addEventListener('pointerdown', (e) => {
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    container.setPointerCapture(e.pointerId);
    mobileAudio.play('turn');
});

window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    
    let dx = e.clientX - startX;
    let dy = e.clientY - startY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > limit) {
        const angle = Math.atan2(dy, dx);
        dx = Math.cos(angle) * limit;
        dy = Math.sin(angle) * limit;
    }
    
    stick.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    sendMovementData(dx / limit, dy / limit);
});

const handleJoystickRelease = () => {
    if (!isDragging) return;
    isDragging = false;
    stick.style.transform = `translate3d(0px, 0px, 0)`;
    if (lastSentX !== 0 || lastSentY !== 0) {
        sendMovementData(0, 0, true);
    }
};

window.addEventListener('pointerup', handleJoystickRelease);
window.addEventListener('pointercancel', handleJoystickRelease);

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
