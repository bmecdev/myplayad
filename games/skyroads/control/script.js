// Skyroads Mobile Controller - WebRTC P2P DataChannel & Haptics

const container = document.getElementById('joystick-container');
const status = document.getElementById('status');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const rotateScreen = document.getElementById('rotate-screen');
const thanksScreen = document.getElementById('thanks-screen');
const thanksMessage = document.getElementById('thanks-message');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');

const btnJump = document.getElementById('btn-jump');
const btnTurbo = document.getElementById('btn-turbo');
const btnBrake = document.getElementById('btn-brake');
const sliderContainer = document.getElementById('slider-container');
const sliderThumb = document.getElementById('slider-thumb');
const sliderFill = document.getElementById('slider-fill');

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'Pilot';
let pendingCandidates = [];
let hasStarted = false;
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
                hasStarted = false;
                if (rotateScreen) rotateScreen.style.display = 'none';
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

    playJump() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(260, t);
            osc.frequency.exponentialRampToValueAtTime(750, t + 0.16);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.18);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.18);
        } catch (e) {}
    }

    playLand() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(140, t);
            osc.frequency.exponentialRampToValueAtTime(45, t + 0.08);
            gain.gain.setValueAtTime(0.35, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.09);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.09);
        } catch (e) {}
    }

    playBoost() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.exponentialRampToValueAtTime(900, t + 0.22);
            gain.gain.setValueAtTime(0.30, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.24);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.24);
        } catch (e) {}
    }

    playCrash() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(180, t);
            osc.frequency.linearRampToValueAtTime(35, t + 0.35);
            gain.gain.setValueAtTime(0.40, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.35);
        } catch (e) {}
    }

    playRing() {
        this.ensureContext();
        if (!this.ctx) return;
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

            gain.gain.setValueAtTime(0.35, t);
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

    playClear() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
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
        } catch (e) {}
    }

    playClick() {
        this.ensureContext();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(520, t);
            gain.gain.setValueAtTime(0.22, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.05);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.05);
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
            status.textContent = 'Buscando pantalla...';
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
                    status.textContent = 'Pantalla encontrada. Enlazando...';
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
                        status.textContent = 'SALA OCUPADA - RECARGA LA PANTALLA';
                        status.style.color = '#ffb703';
                        alert('La sala actual ya tiene un jugador conectado o la sesión anterior sigue cerrándose. Por favor recarga la pantalla grande (F5) para generar un nuevo código QR limpio.');
                    } else {
                        status.textContent = 'Error: ' + data.message;
                        status.style.color = '#ff4d6d';
                    }
                    roomSelection.style.display = 'block';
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
            roomSelection.style.display = 'block';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                container.style.display = 'none';
                roomSelection.style.display = 'block';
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
                roomSelection.style.display = 'block';
            }
        }
    };

    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        isAdPlaying = false;
        lastSteerSendTime = 0;
        lastSentSteerX = null;
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = '⚡ ENLACE ACTIVO';
        status.style.color = '#3dff8a';
        updateOrientationView();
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
                status.textContent = '⚡ ENLACE ACTIVO';
                status.style.color = '#3dff8a';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                updateOrientationView();
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                showThanks(data.score || 0);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                if (data.sound === 'jump') {
                    mobileAudio.playJump();
                    if (navigator.vibrate) navigator.vibrate(30);
                } else if (data.sound === 'ring') {
                    mobileAudio.playRing();
                    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
                } else if (data.sound === 'land') {
                    mobileAudio.playLand();
                    if (navigator.vibrate) navigator.vibrate(15);
                } else if (data.sound === 'boost') {
                    mobileAudio.playBoost();
                    if (navigator.vibrate) navigator.vibrate(25);
                } else if (data.sound === 'crash') {
                    mobileAudio.playCrash();
                    if (navigator.vibrate) navigator.vibrate(200);
                } else if (data.sound === 'clear') {
                    mobileAudio.playClear();
                    if (navigator.vibrate) navigator.vibrate([50, 100, 50, 100]);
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
            roomSelection.style.display = 'block';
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
    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'skyroads');
    hasStarted = false;
    if (rotateScreen) rotateScreen.style.display = 'none';
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'block';

    if (thanksMessage) {
        thanksMessage.innerHTML = `¡Buen vuelo, Piloto <span style="color: var(--primary);">${nickname.toUpperCase()}</span>!<br>Puntuación:<br><span style="font-size: 40px; color: var(--accent); font-weight: 900; display: block; margin: 12px 0;">${finalScore.toString().padStart(4, '0')}</span>`;
    }

    if (navigator.vibrate) navigator.vibrate([100, 50, 100]);

    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

const SEND_INTERVAL = 25;
let lastSteerSendTime = 0;
let lastSentSteerX = null;

function sendAction(action) {
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ action }));
    }
}

function sendSteer(x, force = false) {
    const roundedX = Math.round(x * 100) / 100;
    if (!force && roundedX === lastSentSteerX) return;
    const now = Date.now();
    if (!force && now - lastSteerSendTime < SEND_INTERVAL) return;
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ type: 'input', x: roundedX }));
        lastSentSteerX = roundedX;
        lastSteerSendTime = now;
    }
}

// ==========================================
// 🕹️ Controles Táctiles y Gestos
// ==========================================

// 1. Botón SALTO (JUMP)
if (btnJump) {
    let jumpPressed = false;
    btnJump.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (jumpPressed) return;
        jumpPressed = true;
        mobileAudio.playJump();
        if (navigator.vibrate) navigator.vibrate(30);
        sendAction('JUMP');
    });
    const releaseJumpBtn = (e) => {
        e.preventDefault();
        if (!jumpPressed) return;
        jumpPressed = false;
        sendAction('JUMP_RELEASE');
    };
    btnJump.addEventListener('pointerup', releaseJumpBtn);
    btnJump.addEventListener('pointercancel', releaseJumpBtn);
}

// 2. Botón TURBO (BOOST)
if (btnTurbo) {
    let turboPressed = false;
    btnTurbo.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (turboPressed) return;
        turboPressed = true;
        mobileAudio.playClick();
        if (navigator.vibrate) navigator.vibrate(20);
        sendAction('BOOST');
    });
    const releaseTurboBtn = () => {
        if (!turboPressed) return;
        turboPressed = false;
        sendAction('NORMAL_SPEED');
    };
    btnTurbo.addEventListener('pointerup', releaseTurboBtn);
    btnTurbo.addEventListener('pointercancel', releaseTurboBtn);
}

// 3. Botón FRENO (BRAKE)
if (btnBrake) {
    let brakePressed = false;
    btnBrake.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (brakePressed) return;
        brakePressed = true;
        mobileAudio.playClick();
        if (navigator.vibrate) navigator.vibrate(15);
        sendAction('BRAKE');
    });
    const releaseBrakeBtn = () => {
        if (!brakePressed) return;
        brakePressed = false;
        sendAction('NORMAL_SPEED');
    };
    btnBrake.addEventListener('pointerup', releaseBrakeBtn);
    btnBrake.addEventListener('pointercancel', releaseBrakeBtn);
}

// 4. Slider Horizontal Táctil (Dirección Suave Izquierda / Derecha)
if (sliderContainer && sliderThumb) {
    let activePointerId = null;

    function updateSliderVisual(normalizedPos) {
        const pct = normalizedPos * 100;
        sliderThumb.style.left = `${pct}%`;

        if (sliderFill) {
            const deltaPct = pct - 50;
            if (deltaPct >= 0) {
                sliderFill.style.left = '50%';
                sliderFill.style.width = `${deltaPct}%`;
            } else {
                sliderFill.style.left = `${pct}%`;
                sliderFill.style.width = `${Math.abs(deltaPct)}%`;
            }
        }
    }

    function handleSliderMove(clientX, force = false) {
        const rect = sliderContainer.getBoundingClientRect();
        const pad = 26;
        const usableWidth = Math.max(1, rect.width - pad * 2);
        const relX = clientX - (rect.left + pad);
        const normalizedPos = Math.max(0, Math.min(1, relX / usableWidth));

        updateSliderVisual(normalizedPos);

        // Normalizar X entre -1.0 (izquierda) y +1.0 (derecha)
        let normX = (normalizedPos - 0.5) * 2;
        // Deadzone suave en el centro para volar recto sin vibración
        if (Math.abs(normX) < 0.05) {
            normX = 0;
        }

        sendSteer(normX, force);
    }

    function resetSlider() {
        activePointerId = null;
        sliderContainer.classList.remove('active');
        updateSliderVisual(0.5);
        sendSteer(0, true);
    }

    sliderContainer.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePointerId = e.pointerId;
        try {
            if (sliderContainer.setPointerCapture) {
                sliderContainer.setPointerCapture(e.pointerId);
            }
        } catch (_) {}
        sliderContainer.classList.add('active');
        if (navigator.vibrate) navigator.vibrate(10);
        handleSliderMove(e.clientX, true);
    });

    sliderContainer.addEventListener('pointermove', (e) => {
        if (activePointerId !== e.pointerId) return;
        handleSliderMove(e.clientX, false);
    });

    const endSlider = (e) => {
        if (activePointerId !== e.pointerId) return;
        try {
            if (e && sliderContainer.hasPointerCapture && sliderContainer.hasPointerCapture(e.pointerId)) {
                sliderContainer.releasePointerCapture(e.pointerId);
            }
        } catch (_) {}
        resetSlider();
    };

    sliderContainer.addEventListener('pointerup', endSlider);
    sliderContainer.addEventListener('pointercancel', endSlider);
}

// 6. Gesto de Deslizar hacia Arriba (Swipe Up = Salto, ignorando el slider y botones)
let touchStartY = null;
let touchStartX = null;

window.addEventListener('touchstart', (e) => {
    if (e.target && e.target.closest && (e.target.closest('#slider-container') || e.target.closest('button'))) {
        touchStartY = null;
        touchStartX = null;
        return;
    }
    if (e.touches.length === 1) {
        touchStartY = e.touches[0].clientY;
        touchStartX = e.touches[0].clientX;
    }
}, { passive: true });

window.addEventListener('touchend', (e) => {
    if (touchStartY === null || touchStartX === null) return;
    const touchEndY = e.changedTouches[0].clientY;
    const diffY = touchEndY - touchStartY;

    // Si deslizó hacia arriba al menos 35px
    if (diffY < -35) {
        mobileAudio.playJump();
        if (navigator.vibrate) navigator.vibrate(30);
        sendAction('JUMP');
    }

    touchStartY = null;
    touchStartX = null;
}, { passive: true });

// ==========================================
// 🔄 Control de Orientación Horizontal (Landscape)
// ==========================================
function isPortraitMode() {
    // 1. Orientación física de hardware (Screen Orientation API moderna)
    if (window.screen && window.screen.orientation) {
        if (typeof window.screen.orientation.type === 'string') {
            return window.screen.orientation.type.startsWith('portrait');
        }
        if (typeof window.screen.orientation.angle === 'number') {
            return window.screen.orientation.angle === 0 || window.screen.orientation.angle === 180;
        }
    }

    // 2. window.orientation tradicional (Safari iOS y WebViews de Android)
    if (typeof window.orientation === 'number') {
        return window.orientation === 0 || window.orientation === 180;
    }

    // 3. Proporción de la pantalla física del dispositivo (screen.width vs screen.height)
    if (window.screen && typeof window.screen.width === 'number' && typeof window.screen.height === 'number') {
        return window.screen.height > window.screen.width;
    }

    // 4. Fallback estándar si nada de lo anterior está disponible
    return window.innerHeight > window.innerWidth;
}

let pendingLandscapeStartFn = null;

function startWhenLandscape(fn) {
    if (isPortraitMode()) {
        pendingLandscapeStartFn = fn;
        updateOrientationView();
    } else {
        pendingLandscapeStartFn = null;
        fn();
    }
}

function updateOrientationView() {
    if (thanksScreen && (thanksScreen.style.display === 'block' || thanksScreen.style.display === 'flex')) {
        if (rotateScreen) rotateScreen.style.display = 'none';
        return;
    }

    const inPortrait = isPortraitMode();

    if (hasStarted) {
        if (inPortrait) {
            // El usuario ya ingresó nombre pero sostiene el celular en vertical:
            // Mostrar ÚNICAMENTE el aviso animado en pantalla completa pidiendo girar
            if (rotateScreen) rotateScreen.style.display = 'flex';
            if (container) container.style.display = 'none';
            if (roomSelection) roomSelection.style.display = 'none';
        } else {
            // El usuario puso el celular en horizontal: ocultar aviso y mostrar mandos
            if (rotateScreen) rotateScreen.style.display = 'none';
            if (roomSelection) roomSelection.style.display = 'none';
            if (container) container.style.display = 'flex';
            if (typeof pendingLandscapeStartFn === 'function') {
                const fn = pendingLandscapeStartFn;
                pendingLandscapeStartFn = null;
                fn();
            }
        }
    } else {
        // Pantalla inicial de bienvenida y nickname
        if (rotateScreen) rotateScreen.style.display = 'none';
        if (roomSelection) roomSelection.style.display = 'flex';
        if (container) container.style.display = 'none';
    }
}

window.addEventListener('orientationchange', () => {
    setTimeout(updateOrientationView, 120);
});
if (window.screen && window.screen.orientation) {
    try {
        window.screen.orientation.addEventListener('change', () => {
            setTimeout(updateOrientationView, 100);
        });
    } catch (_) {}
}
window.addEventListener('resize', () => {
    if (hasStarted) {
        setTimeout(updateOrientationView, 150);
    }
});

// ==========================================
// 🚀 Inicio y Configuración de Sala
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');
    if (roomParam) {
        currentRoomId = roomParam.toUpperCase();
        status.textContent = `Sala: ${currentRoomId} - INGRESA TU NICKNAME`;
    }

    if (nicknameInput) {
        // Validación obligatoria de Nickname (mínimo 2 caracteres)
        const validateNick = () => {
            const val = nicknameInput.value.trim();
            if (connectBtn) {
                connectBtn.disabled = val.length < 2;
            }
        };
        nicknameInput.addEventListener('input', validateNick);
        validateNick();

        nicknameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                if (nicknameInput.value.trim().length >= 2) {
                    if (connectBtn) connectBtn.click();
                } else {
                    nicknameInput.style.borderColor = 'var(--danger)';
                    setTimeout(() => { nicknameInput.style.borderColor = ''; }, 1200);
                }
            }
        });
    }

    if (connectBtn) {
        connectBtn.addEventListener('click', (e) => {
            if (e) e.preventDefault();

            // Cerrar teclado virtual explícitamente para que no distorsione el viewport
            if (nicknameInput) nicknameInput.blur();

            mobileAudio.init();

            const nick = nicknameInput ? nicknameInput.value.trim() : '';
            if (!nick || nick.length < 2) {
                if (nicknameInput) {
                    nicknameInput.focus();
                    nicknameInput.style.borderColor = 'var(--danger)';
                    setTimeout(() => { nicknameInput.style.borderColor = ''; }, 1200);
                }
                return;
            }
            nickname = nick.substring(0, 10);
            localStorage.setItem('skyroads_nickname', nickname);

            if (!currentRoomId) {
                currentRoomId = 'TEST';
            }

            hasStarted = true;
            roomSelection.style.display = 'none';
            updateOrientationView();

            // Cerrar conexiones previas antes de crear una nueva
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

            startWhenLandscape(() => initConnection());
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
