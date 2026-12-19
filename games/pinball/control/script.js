// Pinball Arcade Mobile Controller - WebRTC P2P DataChannel & Haptics

const container = document.getElementById('controls-container');
const status = document.getElementById('status');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const thanksScreen = document.getElementById('thanks-screen');
const thanksMessage = document.getElementById('thanks-message');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');

const btnFlipperLeft = document.getElementById('btn-flipper-left');
const btnFlipperRight = document.getElementById('btn-flipper-right');
const btnLaunch = document.getElementById('btn-launch');
const btnNudge = document.getElementById('btn-nudge');

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'Player';
let pendingCandidates = [];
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
            if (document.visibilityState === 'hidden' && (dataChannel || socket || pc)) {
                notifyControllerLeave();
                if (container) container.style.display = 'none';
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

// ==========================================
// 📡 Configuración ICE dinámica con TURN
// ==========================================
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
                `turns:${turnPublicIp}:5349`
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
class MobileAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
    }

    init() {
        if (!this.ctx) {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.ctx = new AudioCtx();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.55, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
            } catch (e) {}
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    ensureContext() {
        if (!this.ctx) this.init();
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    playFlipper() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.exponentialRampToValueAtTime(120, t + 0.05);
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.06);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.06);
        } catch (e) {}
    }

    playBumper() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(650, t);
            osc.frequency.exponentialRampToValueAtTime(1100, t + 0.09);
            gain.gain.setValueAtTime(0.45, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.1);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.1);
        } catch (e) {}
    }

    playSlingshot() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(420, t);
            osc.frequency.exponentialRampToValueAtTime(200, t + 0.06);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.07);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.07);
        } catch (e) {}
    }

    playLaunch() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(180, t);
            osc.frequency.exponentialRampToValueAtTime(720, t + 0.22);
            gain.gain.setValueAtTime(0.5, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.25);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.25);
        } catch (e) {}
    }

    playDrain() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(280, t);
            osc.frequency.exponentialRampToValueAtTime(60, t + 0.4);
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.42);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.42);
        } catch (e) {}
    }

    playWallBounce() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(220, t);
            osc.frequency.exponentialRampToValueAtTime(80, t + 0.04);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.045);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.045);
        } catch (e) {}
    }

    playFlipperHit() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(360, t);
            osc.frequency.exponentialRampToValueAtTime(140, t + 0.05);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.06);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.06);
        } catch (e) {}
    }

    playTarget() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(600, t);
            osc.frequency.exponentialRampToValueAtTime(880, t + 0.06);
            gain.gain.setValueAtTime(0.25, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.07);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.07);
        } catch (e) {}
    }

    playCardFlip() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(700, t);
            osc.frequency.setValueAtTime(950, t + 0.03);
            gain.gain.setValueAtTime(0.3, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.07);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.07);
        } catch (e) {}
    }

    playChute() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(550, t);
            osc.frequency.exponentialRampToValueAtTime(1250, t + 0.12);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.14);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.14);
        } catch (e) {}
    }

    playSave() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, t);
            osc.frequency.exponentialRampToValueAtTime(1100, t + 0.2);
            gain.gain.setValueAtTime(0.4, t);
            gain.gain.linearRampToValueAtTime(0.001, t + 0.22);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.22);
        } catch (e) {}
    }
}
const mobileAudio = new MobileAudio();

// Desbloquear audio en el primer toque del usuario
['touchstart', 'touchend', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

// ==========================================
// 📡 Conexión WebRTC P2P
// ==========================================
async function initConnection() {
    hasLeftSession = false;
    status.textContent = 'Conectando al servidor...';
    status.style.color = '#7fae94';

    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const signalingUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = signalingUrl.startsWith('ws://') || signalingUrl.startsWith('wss://')
        ? signalingUrl
        : `wss://${signalingUrl}`;

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            status.textContent = 'Buscando mesa arcade...';
            socket.send(JSON.stringify({
                type: 'register',
                role: 'controller',
                roomId: currentRoomId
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

                if (data.type === 'host_ready') {
                    status.textContent = 'Mesa encontrada. Enlazando...';
                    pendingCandidates = [];
                    setupWebRTC();
                } else if (data.type === 'answer') {
                    if (pc) {
                        const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                        await pc.setRemoteDescription(new RTCSessionDescription({
                            type: 'answer',
                            sdp: sdp
                        }));
                        status.textContent = 'Enlazando...';
                        roomSelection.style.display = 'none';
                        if (adWaitingScreen) adWaitingScreen.style.display = 'none';

                        while (pendingCandidates.length > 0) {
                            try {
                                await pc.addIceCandidate(new RTCIceCandidate(pendingCandidates.shift()));
                            } catch (err) {
                                console.warn('Error procesando candidate pendiente:', err);
                            }
                        }
                    }
                } else if (data.type === 'candidate') {
                    if (pc && data.candidate) {
                        if (pc.remoteDescription) {
                            try {
                                await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                            } catch (err) {
                                console.warn('Error candidate:', err);
                            }
                        } else {
                            pendingCandidates.push(data.candidate);
                        }
                    }
                } else if (data.type === 'error') {
                    if (data.message === 'SALA_LLENA' || data.message === 'SALA_OCUPADA') {
                        status.textContent = 'MESA OCUPADA - RECARGA LA PANTALLA';
                        status.style.color = '#ffb703';
                        alert('La mesa de pinball ya tiene un jugador conectado. Recarga la pantalla grande (F5) para generar un nuevo código.');
                    } else {
                        status.textContent = 'Error: ' + data.message;
                        status.style.color = '#ff4d6d';
                    }
                    roomSelection.style.display = 'flex';
                }
            } catch (err) {
                console.error('Error JSON en socket:', err);
            }
        };

        socket.onerror = () => {
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            status.textContent = 'Error de conexión';
            status.style.color = '#ff4d6d';
            roomSelection.style.display = 'flex';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                container.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        };
    } catch (e) {
        console.error('Excep WS:', e);
    }
}

async function setupWebRTC() {
    pc = new RTCPeerConnection(getIceConfig());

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
            status.textContent = 'Desconectado';
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                container.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        }
    };

    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        isAdPlaying = false;
        lastChannelState.leftFlipper = null;
        lastChannelState.rightFlipper = null;
        lastChannelState.plunger = null;
        lastSendTime = 0;
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = '⚡ FLIPPERS ACTIVOS';
        status.style.color = '#3dff8a';
        container.style.display = 'flex';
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
            if (data.type === 'ad_playing') {
                isAdPlaying = true;
                status.textContent = '📺 MIRA LA PANTALLA';
                status.style.color = '#ffb703';
                roomSelection.style.display = 'none';
                if (adWaitingScreen) {
                    adWaitingScreen.style.display = 'flex';
                    if (adPilotBadge && (data.nickname || nickname)) {
                        adPilotBadge.textContent = (data.nickname || nickname).toUpperCase();
                    }
                }
                container.style.display = 'none';
            } else if (data.type === 'game_start') {
                isAdPlaying = false;
                status.textContent = '⚡ FLIPPERS ACTIVOS';
                status.style.color = '#3dff8a';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                container.style.display = 'flex';
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                showThanks(data.score || 0);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                if (data.sound === 'bumper') {
                    mobileAudio.playBumper();
                    if (navigator.vibrate) navigator.vibrate(25);
                } else if (data.sound === 'slingshot') {
                    mobileAudio.playSlingshot();
                    if (navigator.vibrate) navigator.vibrate(20);
                } else if (data.sound === 'bounce') {
                    mobileAudio.playWallBounce();
                    if (navigator.vibrate) navigator.vibrate(10);
                } else if (data.sound === 'flipper_hit') {
                    mobileAudio.playFlipperHit();
                    if (navigator.vibrate) navigator.vibrate(18);
                } else if (data.sound === 'card') {
                    mobileAudio.playCardFlip();
                    if (navigator.vibrate) navigator.vibrate(15);
                } else if (data.sound === 'target') {
                    mobileAudio.playTarget();
                    if (navigator.vibrate) navigator.vibrate(15);
                } else if (data.sound === 'chute') {
                    mobileAudio.playChute();
                    if (navigator.vibrate) navigator.vibrate([15, 20, 25]);
                } else if (data.sound === 'save') {
                    mobileAudio.playSave();
                    if (navigator.vibrate) navigator.vibrate([30, 40, 50]);
                } else if (data.sound === 'flipper') {
                    mobileAudio.playFlipper();
                } else if (data.sound === 'launch') {
                    mobileAudio.playLaunch();
                    if (navigator.vibrate) navigator.vibrate(40);
                } else if (data.sound === 'drain') {
                    mobileAudio.playDrain();
                    if (navigator.vibrate) navigator.vibrate(180);
                } else if (data.sound === 'multiball') {
                    mobileAudio.playLaunch();
                    if (navigator.vibrate) navigator.vibrate([50, 60, 50, 60]);
                }
            }
        } catch (e) {}
    };

    dataChannel.onclose = () => {
        if (window._dcKeepAlive) { clearInterval(window._dcKeepAlive); window._dcKeepAlive = null; }
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (isAdWaiting) return;
        status.textContent = 'Desconectado';
        if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
            container.style.display = 'none';
            roomSelection.style.display = 'flex';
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

function showThanks(finalScore) {
    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'pinball');
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';

    if (thanksMessage) {
        thanksMessage.innerHTML = `¡Gran partida, Jugador <span style="color: var(--primary);">${nickname.toUpperCase()}</span>!<br>Puntuación:<br><span style="font-size: 38px; color: var(--amber); font-weight: 900; display: block; margin: 14px 0;">${finalScore.toString().padStart(6, '0')}</span>`;
    }

    if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
}

const SEND_INTERVAL = 25;
let lastSendTime = 0;
const lastChannelState = {
    leftFlipper: null,
    rightFlipper: null,
    plunger: null
};

// Envío de Acciones al Host (inmediato en press/release; omite estados duplicados)
function sendAction(actionName, channelKey = null) {
    if (channelKey && lastChannelState[channelKey] === actionName) return;
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({
            type: 'action',
            action: actionName
        }));
        if (channelKey) lastChannelState[channelKey] = actionName;
        lastSendTime = Date.now();
    }
}

// ==========================================
// 🕹️ Captura de Eventos Táctiles (Flippers y Botones)
// ==========================================
function bindButtonAction(btn, downAction, upAction, hapticDuration = 12, channelKey = null) {
    if (!btn) return;
    let isPressed = false;

    btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (isPressed) return;
        isPressed = true;
        try {
            if (btn.setPointerCapture) btn.setPointerCapture(e.pointerId);
        } catch (_) {}
        btn.classList.add('active');
        if (navigator.vibrate) navigator.vibrate(hapticDuration);
        sendAction(downAction, channelKey);
    });

    const release = (e) => {
        if (!isPressed) return;
        isPressed = false;
        btn.classList.remove('active');
        try {
            if (e && btn.hasPointerCapture && btn.hasPointerCapture(e.pointerId)) {
                btn.releasePointerCapture(e.pointerId);
            }
        } catch (_) {}
        if (upAction) sendAction(upAction, channelKey);
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
}

// Flippers Izquierdo y Derecho
bindButtonAction(btnFlipperLeft, 'FLIPPER_LEFT_DOWN', 'FLIPPER_LEFT_UP', 15, 'leftFlipper');
bindButtonAction(btnFlipperRight, 'FLIPPER_RIGHT_DOWN', 'FLIPPER_RIGHT_UP', 15, 'rightFlipper');

// Lanzador / Plunger
if (btnLaunch) {
    let launchPressed = false;
    btnLaunch.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (launchPressed) return;
        launchPressed = true;
        mobileAudio.playLaunch();
        if (navigator.vibrate) navigator.vibrate(30);
        sendAction('LAUNCH_CHARGE', 'plunger');
    });
    const releaseLaunch = () => {
        if (!launchPressed) return;
        launchPressed = false;
        sendAction('LAUNCH_RELEASE', 'plunger');
    };
    btnLaunch.addEventListener('pointerup', releaseLaunch);
    btnLaunch.addEventListener('pointercancel', releaseLaunch);
}

// Empujón de Mesa (Nudge / Tilt)
if (btnNudge) {
    btnNudge.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (navigator.vibrate) navigator.vibrate(35);
        sendAction('NUDGE');
    });
}

// ==========================================
// 🚀 Inicialización y Lectura de Parámetros URL
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');
    if (roomParam) {
        currentRoomId = roomParam.toUpperCase();
        status.textContent = `Sala: ${currentRoomId} - INGRESA TU NICKNAME`;
    }

    const savedNick = localStorage.getItem('pinball_nickname');
    if (savedNick && nicknameInput) {
        nicknameInput.value = savedNick;
    }

    if (nicknameInput) {
        nicknameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && connectBtn) connectBtn.click();
        });
    }

    if (connectBtn) {
        connectBtn.addEventListener('click', () => {
            mobileAudio.init();
            if (nicknameInput && nicknameInput.value.trim()) {
                nickname = nicknameInput.value.trim().substring(0, 10);
                localStorage.setItem('pinball_nickname', nickname);
            }
            if (!currentRoomId) {
                currentRoomId = 'TEST';
            }

            if (dataChannel) {
                try { dataChannel.close(); } catch (e) {}
                dataChannel = null;
            }
            if (pc) {
                try { pc.close(); } catch (e) {}
                pc = null;
            }
            if (socket) {
                try { socket.close(); } catch (e) {}
                socket = null;
            }

            initConnection();
        });
    }
});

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
