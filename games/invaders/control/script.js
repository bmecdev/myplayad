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
const lobbyCountdownEl = document.getElementById('lobby-countdown');
const lobbyPlayersList = document.getElementById('lobby-players-list');
const startNowBtn = document.getElementById('start-now-btn');
const lobbyWaitHint = document.getElementById('lobby-wait-hint');
const playerHudBadge = document.getElementById('player-hud-badge');

const PLAYER_COLORS = ['#3dff8a', '#ffb703', '#00e5ff', '#ff4d94'];

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'Player';
let mySlot = 0;
let myColor = PLAYER_COLORS[0];
let isHost = false;
let pendingCandidates = [];
let isAdPlaying = false;
let hasLeftSession = false;

function applyPlayerColor(slot, color) {
    if (typeof slot === 'number') mySlot = slot;
    myColor = color || PLAYER_COLORS[mySlot] || PLAYER_COLORS[0];
    document.documentElement.style.setProperty('--player-color', myColor);
    if (playerHudBadge) {
        playerHudBadge.textContent = `P${mySlot + 1} · ${nickname.toUpperCase()}`;
        playerHudBadge.style.color = myColor;
        playerHudBadge.style.borderColor = myColor;
    }
    if (trackpadIndicator) {
        trackpadIndicator.style.borderColor = myColor;
        trackpadIndicator.style.background = myColor;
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
class MobileInvadersAudio {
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
            if (sound === 'laser') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(920, t);
                osc.frequency.linearRampToValueAtTime(140, t + 0.12);
                gain.gain.setValueAtTime(0.26, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.12);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.12);
            } else if (sound === 'alienKilled') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(180, t);
                osc.frequency.linearRampToValueAtTime(35, t + 0.2);
                gain.gain.setValueAtTime(0.32, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.2);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.2);
            } else if (sound === 'shieldHit') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(320, t);
                gain.gain.setValueAtTime(0.2, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.06);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.06);
            } else if (sound === 'playerExplode') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(110, t);
                osc.frequency.linearRampToValueAtTime(25, t + 0.4);
                gain.gain.setValueAtTime(0.35, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.4);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.4);
            } else if (sound === 'waveClear') {
                [392, 523.25, 659.25, 783.99].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(f, t + i * 0.08);
                    gain.gain.setValueAtTime(0.22, t + i * 0.08);
                    gain.gain.linearRampToValueAtTime(0.0001, t + i * 0.08 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + i * 0.08);
                    osc.stop(t + i * 0.08 + 0.13);
                });
            } else if (sound === 'gameover') {
                [330, 293.66, 261.63, 196].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(f, t + i * 0.16);
                    gain.gain.setValueAtTime(0.25, t + i * 0.16);
                    gain.gain.linearRampToValueAtTime(0.0001, t + i * 0.16 + 0.2);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + i * 0.16);
                    osc.stop(t + i * 0.16 + 0.22);
                });
            }
        } catch (e) {}
    }
}
const mobileAudio = new MobileInvadersAudio();
['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

let tapStartTime = 0;
let lastSendTime = 0;
let lastSentX = null;
let lastSentY = null;
let lastSentV = null;
let lastSentSv = null;
const SEND_INTERVAL = 16; // ~60Hz analógico fluido estilo CyberCanyon

function validateNickname() {
    const val = nicknameInput ? nicknameInput.value.trim() : '';
    const valid = val.length >= 2;
    if (connectBtn) connectBtn.disabled = !valid;
    return valid;
}

if (nicknameInput) {
    nicknameInput.addEventListener('input', validateNickname);
}

window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl.toUpperCase();
        status.textContent = 'INGRESA TU NICKNAME';
        status.style.color = '#3dff8a';
        nicknameInput.focus();
    }
    validateNickname();
    // Soporte rápido para pasar TURN por query params: ?turn_ip=1.2.3.4&turn_pass=abc
    const turnIp = urlParams.get('turn_ip');
    const turnUser = urlParams.get('turn_user');
    const turnPass = urlParams.get('turn_pass');
    if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
    if (turnUser) localStorage.setItem('TURN_USER', turnUser);
    if (turnPass) localStorage.setItem('TURN_PASS', turnPass);
});

connectBtn.addEventListener('click', () => {
    if (!validateNickname()) {
        nicknameInput.focus();
        status.textContent = 'INGRESA AL MENOS 2 CARACTERES';
        status.style.color = '#ffb703';
        return;
    }
    const roomId = roomInput.value.trim().toUpperCase();
    nickname = nicknameInput.value.trim();
    if (roomId) {
        currentRoomId = roomId;
        connectSignaling(roomId);
    } else {
        alert('Por favor, ingresa un código de sala');
    }
});

if (startNowBtn) {
    startNowBtn.addEventListener('click', () => {
        if (dataChannel && dataChannel.readyState === 'open') {
            try { dataChannel.send(JSON.stringify({ type: 'start_game' })); } catch (_) {}
            startNowBtn.disabled = true;
            if (navigator.vibrate) navigator.vibrate(30);
        }
    });
}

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
    status.style.color = '#666';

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
                        alert('Esta sala está llena (máximo 4 jugadores).');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    startWebRTC();
                } else if (data.type === 'answer') {
                    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
                    status.textContent = 'CONECTANDO A SALA...';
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
    pendingCandidates = [];
    const rtcConfig = (window.GAME_CONFIG && window.GAME_CONFIG.getIceConfig) ? window.GAME_CONFIG.getIceConfig() : getIceConfig();
    pc = new RTCPeerConnection(rtcConfig);

    // Attach PC diagnostics when possible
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
        status.textContent = '¡Conectado!';
        status.style.color = '#3dff8a';
        if (lobbyScreen) lobbyScreen.style.display = 'flex';
        if (container) container.style.display = 'none';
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
                isAdPlaying = false;
                isHost = Boolean(data.isHost);
                applyPlayerColor(data.slot, data.color);
                roomSelection.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (container) container.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'flex';

                status.textContent = `SALA · JUGADOR ${mySlot + 1}`;
                status.style.color = myColor;

                if (lobbyPlayerBadge) {
                    lobbyPlayerBadge.textContent = `JUGADOR ${mySlot + 1}`;
                    lobbyPlayerBadge.style.color = myColor;
                    lobbyPlayerBadge.style.borderColor = myColor;
                }
                if (lobbyCountdownEl && typeof data.countdown === 'number') {
                    lobbyCountdownEl.textContent = `INICIO AUTOMÁTICO EN ${data.countdown}s`;
                }
                if (lobbyPlayersList && Array.isArray(data.players)) {
                    lobbyPlayersList.innerHTML = data.players.map((p) => {
                        const c = p.color || PLAYER_COLORS[p.slot] || PLAYER_COLORS[0];
                        const hostBadge = p.isHost ? '<span class="lobby-player-host">HOST</span>' : '';
                        return `<div class="lobby-player-item" style="--slot-color:${c};">` +
                            `<span><span class="lobby-player-pill">P${p.slot + 1}</span>${(p.nickname || 'PILOT').toUpperCase()}</span>` +
                            `${hostBadge}</div>`;
                    }).join('');
                }
                if (startNowBtn) {
                    startNowBtn.style.display = isHost ? 'block' : 'none';
                    startNowBtn.disabled = false;
                    startNowBtn.style.background = myColor;
                }
                if (lobbyWaitHint) {
                    lobbyWaitHint.textContent = isHost
                        ? 'Puedes iniciar ahora o esperar más jugadores.'
                        : 'Esperando al Jugador 1 o al conteo automático...';
                }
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
                if (typeof data.slot === 'number' || data.color) {
                    applyPlayerColor(data.slot, data.color);
                }
                status.textContent = `¡EN JUEGO! P${mySlot + 1}`;
                status.style.color = myColor;
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (lobbyScreen) lobbyScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                if (playerHudBadge) playerHudBadge.style.display = 'inline-block';
                if (container) container.style.display = 'flex';
                setTimeout(updateTrackpadDimensions, 50);
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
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
    const finalScore = isObj ? (Number(payload.score) || 0) : (Number(payload) || 0);
    const rank = isObj ? payload.rank : null;
    const totalPlayers = isObj ? (payload.totalPlayers || 1) : 1;
    const winnerName = isObj ? payload.winnerName : null;

    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'invaders');
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    if (lobbyScreen) lobbyScreen.style.display = 'none';
    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
    thanksScreen.style.display = 'flex';

    const thanksTitle = thanksScreen.querySelector('h1');
    const thanksText = thanksScreen.querySelector('p');
    const thanksSmall = thanksScreen.querySelector('.small');

    if (thanksTitle) {
        thanksTitle.textContent = (totalPlayers > 1 && rank === 1) ? '🏆 ¡GANADOR!' : '¡FIN DE LA PARTIDA!';
    }
    if (thanksText) {
        let rankHtml = '';
        if (totalPlayers > 1 && rank) {
            const medals = { 1: '🥇', 2: '🥈', 3: '🥉' };
            const medal = medals[rank] || '🎖️';
            rankHtml = `<span style="display:inline-block; margin-bottom:8px; padding:4px 10px; border-radius:8px; border:1px solid ${myColor}; color:${myColor}; font-family:'Press Start 2P', monospace; font-size:11px;">${medal} ${rank}° DE ${totalPlayers}</span><br>`;
            if (rank !== 1 && winnerName) {
                rankHtml += `<span style="font-size:13px; color:#ffb703;">Ganador: ${winnerName.toUpperCase()}</span><br>`;
            }
        }
        thanksText.innerHTML = `${rankHtml}¡Gracias <span style="color: ${myColor};">${nickname.toUpperCase()}</span>!<br>Tu puntaje final fue:<br><span style="font-size: 48px; color: white; font-weight: 900; display: block; margin: 10px 0;">${finalScore.toString().padStart(3, '0')}</span>`;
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

const trackpadContainer = document.getElementById('trackpad-container');
const trackpadIndicator = document.getElementById('trackpad-indicator');
const trackpadTrack = trackpadContainer.querySelector('.trackpad-track');

let trackpadRect = null;
let activePointers = new Map(); // Mapear pointerID -> { type, data }
let currentMovement = { x: 0, y: 0, v: 0, sv: 0 };
let lastNormalizedPos = null;
let lastPointerMoveTime = 0;
let smoothedSwipeVel = 0;
let fireActive = false;

function updateTrackpadDimensions() {
    trackpadRect = trackpadContainer.getBoundingClientRect();
}

function sendMovementData(force = false) {
    const now = performance.now();
    const roundedX = Math.round(currentMovement.x * 100) / 100;
    const roundedY = Math.round(currentMovement.y * 100) / 100;
    const roundedV = Math.round(currentMovement.v * 100) / 100;
    const roundedSv = Math.round(currentMovement.sv * 100) / 100;
    if (!force && roundedX === lastSentX && roundedY === lastSentY && roundedV === lastSentV && roundedSv === lastSentSv) return;
    if (force || now - lastSendTime >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ x: roundedX, y: roundedY, v: roundedV, sv: roundedSv }));
            lastSentX = roundedX;
            lastSentY = roundedY;
            lastSentV = roundedV;
            lastSentSv = roundedSv;
            lastSendTime = now;
        }
    }
}

function updateTrackpadFromPointer(e, force = false, isInitialTouch = false) {
    if (!trackpadRect || trackpadRect.width <= 0) {
        updateTrackpadDimensions();
    }
    if (!trackpadRect || trackpadRect.width <= 0) return;

    const now = performance.now();

    // Calcular posición analógica continua dentro del trackpad
    const touchX = e.clientX - trackpadRect.left;
    const normalizedPosition = Math.max(0, Math.min(1, touchX / trackpadRect.width));
    const rawX = (normalizedPosition - 0.5) * 2;

    // Medir velocidad real de desplazamiento del dedo sobre el slider (anchos/segundo)
    if (isInitialTouch || lastNormalizedPos === null) {
        smoothedSwipeVel = 0;
    } else {
        const dtSec = Math.max(0.008, (now - lastPointerMoveTime) / 1000);
        const deltaPos = normalizedPosition - lastNormalizedPos;
        const instantVel = deltaPos / dtSec;
        smoothedSwipeVel = smoothedSwipeVel * 0.45 + instantVel * 0.55;
    }
    lastNormalizedPos = normalizedPosition;
    lastPointerMoveTime = now;

    // Normalizar velocidad del slider a [0..1] y con signo [-1..1]
    const VEL_REF = 2.6; // ~2.6 anchos de slider por segundo = aceleración máxima
    const normSpeed = Math.min(1, Math.abs(smoothedSwipeVel) / VEL_REF);
    const normSignedSwipe = Math.max(-1, Math.min(1, smoothedSwipeVel / VEL_REF));

    // Zona muerta suave reescalada (0.05) sin saltos bruscos
    const deadZone = 0.05;
    let normalizedX = 0;
    if (Math.abs(rawX) > deadZone) {
        normalizedX = Math.sign(rawX) * ((Math.abs(rawX) - deadZone) / (1 - deadZone));
    }

    currentMovement.x = normalizedX;
    currentMovement.v = normSpeed;
    currentMovement.sv = normSignedSwipe;

    // Actualizar posición visual del indicador al instante
    trackpadIndicator.style.left = (normalizedPosition * 100) + '%';
    const intensity = Math.min(1, Math.max(Math.abs(normalizedX), normSpeed));
    trackpadIndicator.style.boxShadow = `0 6px ${16 + intensity * 14}px rgba(61, 255, 138, ${0.45 + intensity * 0.45})`;

    sendMovementData(force);
}

function resetTrackpad() {
    currentMovement.x = 0;
    currentMovement.y = 0;
    currentMovement.v = 0;
    currentMovement.sv = 0;
    lastNormalizedPos = null;
    smoothedSwipeVel = 0;
    trackpadIndicator.style.left = '50%';
    trackpadIndicator.style.boxShadow = '0 6px 16px rgba(61, 255, 138, 0.35)';
    sendMovementData(true);
}

window.addEventListener('resize', updateTrackpadDimensions);
setTimeout(updateTrackpadDimensions, 100);

// EVENTOS DEL TRACKPAD (con Pointer Capture estilo CyberCanyon para máxima fluidez)
trackpadContainer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { trackpadContainer.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { type: 'trackpad' });
    updateTrackpadDimensions();
    updateTrackpadFromPointer(e, true, true);
    if (navigator.vibrate) navigator.vibrate(10);
});

trackpadContainer.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    updateTrackpadFromPointer(e, false, false);
});

const releaseTrackpadPointer = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
        resetTrackpad();
    }
};

trackpadContainer.addEventListener('pointerup', releaseTrackpadPointer);
trackpadContainer.addEventListener('pointercancel', releaseTrackpadPointer);
trackpadContainer.addEventListener('lostpointercapture', releaseTrackpadPointer);

// EVENTOS DEL BOTÓN DE FUEGO (INDEPENDIENTES — soporta toque rápido y disparo continuo)
if (fireBtn) {
    fireBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { fireBtn.setPointerCapture(e.pointerId); } catch (_) {}
        fireActive = true;
        fireBtn.classList.add('active');
        mobileAudio.play('laser');
        if (navigator.vibrate) navigator.vibrate(15);
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ fire: true }));
        }
    });

    const releaseFire = (e) => {
        if (!fireActive) return;
        e.stopPropagation();
        fireActive = false;
        fireBtn.classList.remove('active');
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ fire: false }));
        }
    };

    fireBtn.addEventListener('pointerup', releaseFire);
    fireBtn.addEventListener('pointercancel', releaseFire);
    fireBtn.addEventListener('lostpointercapture', releaseFire);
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
