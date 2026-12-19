// Controlador Móvil WebRTC para Mega Man Arcade
const container = document.getElementById('controls-container');
const status = document.getElementById('status');
const roomInput = document.getElementById('room-input');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const rotateScreen = document.getElementById('rotate-screen');
const thanksScreen = document.getElementById('thanks-screen');
const thanksMessage = document.getElementById('thanks-message');
const playAgainBtn = document.getElementById('play-again-btn');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');

const joystickBase = document.getElementById('joystick-base');
const joystickKnob = document.getElementById('joystick-knob');
const btnJump = document.getElementById('btn-jump');
const btnBuster = document.getElementById('btn-buster');
const btnSlide = document.getElementById('btn-slide');
const chargeGauge = document.getElementById('charge-gauge');

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'MegaMan';
let pendingCandidates = [];
let hasStarted = false;
let isGameConnected = false;
let isAdPlaying = false;
let hasLeftSession = false;

function notifyControllerLeave() {
    if (hasLeftSession) return;
    if (!hasStarted && !dataChannel && !socket) return;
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
            if (document.visibilityState === 'hidden' && (hasStarted || dataChannel || socket)) {
                notifyControllerLeave();
                hasStarted = false;
                isGameConnected = false;
                if (container) container.style.display = 'none';
                if (rotateScreen) rotateScreen.style.display = 'none';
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
                this.masterGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);
            } catch (e) {}
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    play(sound) {
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        const t = this.ctx.currentTime;
        try {
            if (sound === 'jump') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(260, t);
                osc.frequency.linearRampToValueAtTime(620, t + 0.1);
                gain.gain.setValueAtTime(0.25, t);
                gain.gain.linearRampToValueAtTime(0.001, t + 0.1);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.1);
            } else if (sound === 'buster') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(700, t);
                osc.frequency.exponentialRampToValueAtTime(240, t + 0.08);
                gain.gain.setValueAtTime(0.3, t);
                gain.gain.linearRampToValueAtTime(0.001, t + 0.08);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.08);
            } else if (sound === 'charged') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(420, t);
                osc.frequency.exponentialRampToValueAtTime(1400, t + 0.18);
                gain.gain.setValueAtTime(0.4, t);
                gain.gain.linearRampToValueAtTime(0.001, t + 0.2);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.2);
            } else if (sound === 'slide') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(180, t);
                osc.frequency.linearRampToValueAtTime(80, t + 0.12);
                gain.gain.setValueAtTime(0.2, t);
                gain.gain.linearRampToValueAtTime(0.001, t + 0.12);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.12);
            } else if (sound === 'hit') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(120, t);
                osc.frequency.linearRampToValueAtTime(60, t + 0.15);
                gain.gain.setValueAtTime(0.35, t);
                gain.gain.linearRampToValueAtTime(0.001, t + 0.15);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.15);
            }
        } catch (e) {}
    }
}
const mobileAudio = new MobileAudio();
['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

// ==========================================
// 📡 Conexión WebRTC P2P
// ==========================================
async function initConnection() {
    hasLeftSession = false;
    status.textContent = 'CONECTANDO...';

    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const signalingUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = signalingUrl.startsWith('ws://') || signalingUrl.startsWith('wss://')
        ? signalingUrl
        : `wss://${signalingUrl}`;

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            status.textContent = 'BUSCANDO PANTALLA...';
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
                if (data.type === 'error') {
                    if (data.message === 'SALA_OCUPADA' || data.message === 'SALA_LLENA') {
                        status.textContent = 'SALA OCUPADA - INTENTA MÁS TARDE';
                        status.style.color = '#ffb703';
                        alert('Esta partida ya tiene un jugador conectado.');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    status.textContent = 'ENLAZANDO...';
                    pendingCandidates = [];
                    setupWebRTC();
                } else if (data.type === 'answer') {
                    if (pc) {
                        const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                        await pc.setRemoteDescription(new RTCSessionDescription({
                            type: 'answer',
                            sdp: sdp
                        }));
                        isGameConnected = true;
                        status.textContent = '📺 MIRA LA PANTALLA...';
                        status.style.color = '#ffb703';
                        roomSelection.style.display = 'none';
                        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                        if (rotateScreen) rotateScreen.style.display = 'none';
                        if (container) container.style.display = 'none';

                        while (pendingCandidates.length > 0) {
                            try {
                                await pc.addIceCandidate(new RTCIceCandidate(pendingCandidates.shift()));
                            } catch (_) {}
                        }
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
                } else if (data.type === 'error') {
                    status.textContent = 'ERROR: ' + data.message;
                    hasStarted = false;
                    isGameConnected = false;
                    if (rotateScreen) rotateScreen.style.display = 'none';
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
            status.textContent = 'ERROR DE CONEXIÓN';
            roomSelection.style.display = 'flex';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                hasStarted = false;
                isGameConnected = false;
                container.style.display = 'none';
                if (rotateScreen) rotateScreen.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        };
    } catch (e) {
        console.error('WS Exception:', e);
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
            status.textContent = 'DESCONECTADO';
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                hasStarted = false;
                isGameConnected = false;
                container.style.display = 'none';
                if (rotateScreen) rotateScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'flex';
            }
        }
    };

    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = '⚡ CONECTADO';
        status.style.color = '#3dff8a';
        updateOrientationView();
        isGameConnected = true;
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
                if (rotateScreen) rotateScreen.style.display = 'none';
                if (container) container.style.display = 'none';
            } else if (data.type === 'game_start') {
                isAdPlaying = false;
                status.textContent = '⚡ CONECTADO';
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
                if (data.sound === 'hit') {
                    mobileAudio.play('hit');
                    if (navigator.vibrate) navigator.vibrate(60);
                } else if (data.sound === 'charged') {
                    mobileAudio.play('charged');
                    if (navigator.vibrate) navigator.vibrate([30, 40, 50]);
                }
            }
        } catch (_) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (!isAdWaiting) {
            status.textContent = 'DESCONECTADO';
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
    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'megaman');
    hasStarted = false;
    isGameConnected = false;
    if (rotateScreen) rotateScreen.style.display = 'none';
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';

    if (thanksMessage) {
        thanksMessage.innerHTML = `¡Gran combate, <span style="color: var(--primary);">${nickname.toUpperCase()}</span>!<br>PUNTUACIÓN:<br><span style="font-size: 36px; color: var(--accent); font-weight: bold; display: block; margin: 12px 0;">${finalScore.toString().padStart(6, '0')}</span>`;
    }

    if (navigator.vibrate) navigator.vibrate([80, 50, 80]);
}

function sendCommand(cmd, value = true) {
    if (dataChannel && dataChannel.readyState === 'open') {
        try {
            dataChannel.send(JSON.stringify({
                type: 'control',
                cmd: cmd,
                val: value
            }));
        } catch (_) {}
    }
}

// ==========================================
// 🕹️ Joystick Virtual Analógico y Controles
// ==========================================
const SEND_INTERVAL = 25;
let lastSendTime = 0;
let lastSentJoyX = null;
let lastSentJoyY = null;
let currentDir = { left: false, right: false, up: false, down: false };

function sendMovementData(x, y, force = false) {
    const now = Date.now();
    const roundedX = Math.round(x * 100) / 100;
    const roundedY = Math.round(y * 100) / 100;
    if (!force && roundedX === lastSentJoyX && roundedY === lastSentJoyY) return;
    if (force || now - lastSendTime >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            try {
                dataChannel.send(JSON.stringify({
                    type: 'joystick',
                    x: roundedX,
                    y: roundedY
                }));
                lastSentJoyX = roundedX;
                lastSentJoyY = roundedY;
                lastSendTime = now;
            } catch (_) {}
        }
    }
}

function updateJoystickState(left, right, up, down) {
    if (left !== currentDir.left) {
        currentDir.left = left;
        sendCommand('left', left);
    }
    if (right !== currentDir.right) {
        currentDir.right = right;
        sendCommand('right', right);
    }
    if (up !== currentDir.up) {
        currentDir.up = up;
        sendCommand('up', up);
    }
    if (down !== currentDir.down) {
        currentDir.down = down;
        sendCommand('down', down);
    }
}

if (joystickBase && joystickKnob) {
    const MAX_RADIUS = 50; // Límite de desplazamiento del pomo en px
    let activePointerId = null;
    let joystickRect = null;

    function handleJoystickMove(clientX, clientY, force = false) {
        const rect = joystickRect || joystickBase.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = clientX - centerX;
        const dy = clientY - centerY;
        const distance = Math.hypot(dx, dy);

        let knobX = 0;
        let knobY = 0;

        if (distance > 0) {
            const clampedDist = Math.min(distance, MAX_RADIUS);
            const angle = Math.atan2(dy, dx);
            knobX = Math.cos(angle) * clampedDist;
            knobY = Math.sin(angle) * clampedDist;
        }

        joystickKnob.style.transform = `translate(${knobX}px, ${knobY}px)`;

        // Normalizar valores entre -1.0 y +1.0
        const normX = knobX / MAX_RADIUS;
        const normY = knobY / MAX_RADIUS;

        // Umbrales para activar movimientos
        const DEADZONE = 0.22;
        const isLeft = normX < -DEADZONE;
        const isRight = normX > DEADZONE;
        const isUp = normY < -DEADZONE;
        const isDown = normY > DEADZONE;

        updateJoystickState(isLeft, isRight, isUp, isDown);

        // Envío regulado (40Hz) y deduplicado del vector joystick para el host
        sendMovementData(normX, normY, force);
    }

    function resetJoystick() {
        activePointerId = null;
        joystickRect = null;
        joystickBase.classList.remove('active');
        joystickKnob.style.transform = 'translate(0px, 0px)';
        updateJoystickState(false, false, false, false);
        sendMovementData(0, 0, true);
    }

    joystickBase.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePointerId = e.pointerId;
        joystickRect = joystickBase.getBoundingClientRect();
        try {
            if (joystickBase.setPointerCapture) {
                joystickBase.setPointerCapture(e.pointerId);
            }
        } catch (_) {}
        joystickBase.classList.add('active');
        if (navigator.vibrate) navigator.vibrate(10);
        handleJoystickMove(e.clientX, e.clientY, true);
    });

    joystickBase.addEventListener('pointermove', (e) => {
        if (activePointerId !== e.pointerId) return;
        handleJoystickMove(e.clientX, e.clientY);
    });

    const endJoystick = (e) => {
        if (activePointerId !== e.pointerId) return;
        try {
            if (e && joystickBase.hasPointerCapture && joystickBase.hasPointerCapture(e.pointerId)) {
                joystickBase.releasePointerCapture(e.pointerId);
            }
        } catch (_) {}
        resetJoystick();
    };

    joystickBase.addEventListener('pointerup', endJoystick);
    joystickBase.addEventListener('pointercancel', endJoystick);
}

// Botón A: Salto
if (btnJump) {
    let isJumpPressed = false;
    const startJump = (e) => {
        e.preventDefault();
        if (isJumpPressed) return;
        isJumpPressed = true;
        btnJump.classList.add('pressed');
        sendCommand('jump', true);
        mobileAudio.play('jump');
        if (navigator.vibrate) navigator.vibrate(18);
    };

    const endJump = (e) => {
        e.preventDefault();
        if (!isJumpPressed) return;
        isJumpPressed = false;
        btnJump.classList.remove('pressed');
        sendCommand('jump', false);
    };

    btnJump.addEventListener('pointerdown', startJump);
    btnJump.addEventListener('touchstart', startJump, { passive: false });
    btnJump.addEventListener('pointerup', endJump);
    btnJump.addEventListener('touchend', endJump, { passive: false });
    btnJump.addEventListener('pointercancel', endJump);
    btnJump.addEventListener('touchcancel', endJump, { passive: false });
}

// Botón B: Mega Buster (Tap = Disparo normal, Hold = Carga de Mega Buster)
let busterChargeTimer = null;
let busterStartTime = 0;
let isFullCharged = false;

if (btnBuster) {
    btnBuster.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btnBuster.classList.add('pressed');
        busterStartTime = Date.now();
        isFullCharged = false;
        
        sendCommand('buster_down', true);
        mobileAudio.play('buster');
        if (navigator.vibrate) navigator.vibrate(12);

        if (chargeGauge) {
            chargeGauge.className = 'charge-gauge charging';
        }

        clearInterval(busterChargeTimer);
        busterChargeTimer = setInterval(() => {
            const elapsed = Date.now() - busterStartTime;
            if (elapsed >= 1000 && !isFullCharged) {
                isFullCharged = true;
                if (chargeGauge) chargeGauge.className = 'charge-gauge charged';
                if (navigator.vibrate) navigator.vibrate([25, 40, 25]);
            }
        }, 100);
    });

    const endBuster = (e) => {
        e.preventDefault();
        btnBuster.classList.remove('pressed');
        clearInterval(busterChargeTimer);

        const elapsed = Date.now() - busterStartTime;
        sendCommand('buster_up', { chargeMs: elapsed, fullCharged: isFullCharged });

        if (chargeGauge) {
            chargeGauge.className = 'charge-gauge';
        }

        if (isFullCharged) {
            mobileAudio.play('charged');
            if (navigator.vibrate) navigator.vibrate(35);
        }
        isFullCharged = false;
    };

    btnBuster.addEventListener('pointerup', endBuster);
    btnBuster.addEventListener('pointercancel', endBuster);
}

// Botón Slide: Deslizamiento
if (btnSlide) {
    btnSlide.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btnSlide.classList.add('pressed');
        sendCommand('slide', true);
        mobileAudio.play('slide');
        if (navigator.vibrate) navigator.vibrate(18);
    });

    const endSlide = (e) => {
        e.preventDefault();
        btnSlide.classList.remove('pressed');
        sendCommand('slide', false);
    };
    btnSlide.addEventListener('pointerup', endSlide);
    btnSlide.addEventListener('pointercancel', endSlide);
}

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
    // En smartphones, screen.height es la resolución física fija y no se encoge al abrir el teclado
    if (window.screen && typeof window.screen.width === 'number' && typeof window.screen.height === 'number') {
        return window.screen.height > window.screen.width;
    }

    // 4. Fallback si nada de lo anterior está disponible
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
    if (adWaitingScreen && adWaitingScreen.style.display === 'flex') {
        if (rotateScreen) rotateScreen.style.display = 'none';
        return;
    }

    if (thanksScreen && thanksScreen.style.display === 'flex') {
        if (rotateScreen) rotateScreen.style.display = 'none';
        return;
    }

    const inPortrait = isPortraitMode();

    if (hasStarted) {
        if (inPortrait) {
            // El usuario ya colocó su nombre pero tiene el celular en vertical:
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
// 🚀 Inicialización al Cargar
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');

    if (roomParam) {
        currentRoomId = roomParam.trim().toUpperCase();
        if (roomInput) roomInput.value = currentRoomId;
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

        nicknameInput.addEventListener('keypress', (e) => {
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
            nickname = nick;

            if (!currentRoomId && roomInput) {
                currentRoomId = roomInput.value.trim().toUpperCase();
            }

            hasStarted = true;
            roomSelection.style.display = 'none';
            updateOrientationView();

            startWhenLandscape(() => initConnection());
        });
    }

    if (playAgainBtn) {
        playAgainBtn.addEventListener('click', () => {
            try {
                if (dataChannel) dataChannel.close();
                if (pc) pc.close();
                if (socket) socket.close();
            } catch (_) {}
            window.location.href = window.location.pathname;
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
