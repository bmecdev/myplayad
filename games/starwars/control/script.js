// ==============================================================================
// STAR WARS: FALCON - Mobile Flight Controller Script
// Mando WebRTC en tiempo real para smartphones
// ==============================================================================

const status = document.getElementById('status');
const roomSelection = document.getElementById('room-selection');
const flightContainer = document.getElementById('flight-container');
const rotateScreen = document.getElementById('rotate-screen');
const thanksScreen = document.getElementById('thanks-screen');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');
const nicknameInput = document.getElementById('nickname-input');
const roomInput = document.getElementById('room-input');
const connectBtn = document.getElementById('connect-btn');
const playAgainBtn = document.getElementById('play-again-btn');

// Elementos de la palanca de vuelo y acciones
const joystickBase = document.getElementById('joystick-base');
const joystickKnob = document.getElementById('joystick-knob');
const fireBtn = document.getElementById('fire-btn');
const boostBtn = document.getElementById('boost-btn');

let pc = null;
let dataChannel = null;
let socket = null;
let pendingCandidates = [];
let roomId = '';
let nickname = 'SOLO';
let hasStarted = false;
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
        try { socket.send(JSON.stringify({ type: 'leave', roomId: roomId })); } catch (_) {}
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
                if (flightContainer) flightContainer.style.display = 'none';
                if (rotateScreen) rotateScreen.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (roomSelection && (!thanksScreen || thanksScreen.style.display === 'none' || thanksScreen.style.display === '')) {
                    roomSelection.style.display = 'flex';
                    if (connectBtn) {
                        connectBtn.disabled = false;
                        connectBtn.style.opacity = '1';
                    }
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

// Leer parámetro ?room=XXXX
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');
if (roomParam) {
    roomId = roomParam.trim().toUpperCase();
    if (roomInput) roomInput.value = roomId;
}

// Configuración ICE STUN/TURN dinámica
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
// 🔊 Audio Móvil Sintetizado (Star Wars SFX)
// ==========================================
class StarWarsMobileAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this._unlocked = false;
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
            } catch (_) {}
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        if (this.ctx && !this._unlocked) {
            try {
                const buf = this.ctx.createBuffer(1, 1, 22050);
                const src = this.ctx.createBufferSource();
                src.buffer = buf;
                src.connect(this.ctx.destination);
                src.start(0);
                this._unlocked = true;
            } catch (_) {}
        }
    }

    play(sound) {
        if (isAdPlaying) return;
        this.init();
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        try {
            if (sound === 'laser') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(1750, now);
                osc.frequency.exponentialRampToValueAtTime(170, now + 0.10);
                gain.gain.setValueAtTime(0.32, now);
                gain.gain.exponentialRampToValueAtTime(0.005, now + 0.10);
                osc.connect(gain); gain.connect(this.masterGain);
                osc.start(now); osc.stop(now + 0.10);
            } else if (sound === 'tie_laser') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(1050, now);
                osc.frequency.exponentialRampToValueAtTime(120, now + 0.13);
                gain.gain.setValueAtTime(0.22, now);
                gain.gain.exponentialRampToValueAtTime(0.005, now + 0.13);
                osc.connect(gain); gain.connect(this.masterGain);
                osc.start(now); osc.stop(now + 0.13);
            } else if (sound === 'tie_roar') {
                const osc1 = this.ctx.createOscillator();
                const osc2 = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc1.type = 'sawtooth'; osc2.type = 'sawtooth';
                osc1.frequency.setValueAtTime(340, now);
                osc1.frequency.exponentialRampToValueAtTime(210, now + 0.34);
                osc2.frequency.setValueAtTime(348, now);
                osc2.frequency.exponentialRampToValueAtTime(214, now + 0.34);
                gain.gain.setValueAtTime(0.18, now);
                gain.gain.exponentialRampToValueAtTime(0.008, now + 0.34);
                osc1.connect(gain); osc2.connect(gain); gain.connect(this.masterGain);
                osc1.start(now); osc2.start(now + 0.02);
                osc1.stop(now + 0.34); osc2.stop(now + 0.34);
            } else if (sound === 'explosion' || sound === 'big_explosion') {
                const isBig = sound === 'big_explosion';
                const dur = isBig ? 0.45 : 0.26;
                const bufSize = Math.floor(this.ctx.sampleRate * dur);
                const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
                const data = buf.getChannelData(0);
                for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
                const noise = this.ctx.createBufferSource();
                noise.buffer = buf;
                const filter = this.ctx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(isBig ? 650 : 900, now);
                filter.frequency.exponentialRampToValueAtTime(65, now + dur);
                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(isBig ? 0.50 : 0.36, now);
                gain.gain.exponentialRampToValueAtTime(0.008, now + dur);
                noise.connect(filter); filter.connect(gain); gain.connect(this.masterGain);
                noise.start(now);
            } else if (sound === 'shield_hit') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(290, now);
                osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
                gain.gain.setValueAtTime(0.36, now);
                gain.gain.exponentialRampToValueAtTime(0.008, now + 0.22);
                osc.connect(gain); gain.connect(this.masterGain);
                osc.start(now); osc.stop(now + 0.22);
            } else if (sound === 'powerup') {
                [320, 480, 640, 860].forEach((freq, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, now + i * 0.05);
                    gain.gain.setValueAtTime(0.24, now + i * 0.05);
                    gain.gain.exponentialRampToValueAtTime(0.008, now + i * 0.05 + 0.08);
                    osc.connect(gain); gain.connect(this.masterGain);
                    osc.start(now + i * 0.05); osc.stop(now + i * 0.05 + 0.08);
                });
            } else if (sound === 'boost') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(220, now);
                osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
                gain.gain.setValueAtTime(0.28, now);
                gain.gain.exponentialRampToValueAtTime(0.008, now + 0.26);
                osc.connect(gain); gain.connect(this.masterGain);
                osc.start(now); osc.stop(now + 0.26);
            } else if (sound === 'intro') {
                const notes = [{ f: 293.66, d: 0.14 }, { f: 293.66, d: 0.14 }, { f: 392.00, d: 0.36 }, { f: 587.33, d: 0.40 }];
                let off = 0;
                notes.forEach(n => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(n.f, now + off);
                    gain.gain.setValueAtTime(0.28, now + off);
                    gain.gain.exponentialRampToValueAtTime(0.008, now + off + n.d);
                    osc.connect(gain); gain.connect(this.masterGain);
                    osc.start(now + off); osc.stop(now + off + n.d);
                    off += n.d + 0.02;
                });
            } else if (sound === 'boss_alert') {
                for (let i = 0; i < 4; i++) {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(i % 2 === 0 ? 680 : 490, now + i * 0.18);
                    gain.gain.setValueAtTime(0.28, now + i * 0.18);
                    gain.gain.exponentialRampToValueAtTime(0.008, now + i * 0.18 + 0.15);
                    osc.connect(gain); gain.connect(this.masterGain);
                    osc.start(now + i * 0.18); osc.stop(now + i * 0.18 + 0.15);
                }
            } else if (sound === 'victory') {
                const notes = [293.66, 392.0, 493.88, 587.33, 493.88, 587.33];
                notes.forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(f, now + i * 0.16);
                    gain.gain.setValueAtTime(0.30, now + i * 0.16);
                    gain.gain.exponentialRampToValueAtTime(0.008, now + i * 0.16 + 0.22);
                    osc.connect(gain); gain.connect(this.masterGain);
                    osc.start(now + i * 0.16); osc.stop(now + i * 0.16 + 0.24);
                });
            } else if (sound === 'gameover') {
                [330, 277, 220, 146].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(f, now + i * 0.14);
                    gain.gain.setValueAtTime(0.28, now + i * 0.14);
                    gain.gain.exponentialRampToValueAtTime(0.008, now + i * 0.14 + 0.18);
                    osc.connect(gain); gain.connect(this.masterGain);
                    osc.start(now + i * 0.14); osc.stop(now + i * 0.14 + 0.2);
                });
            }
        } catch (_) {}
    }
}
const mobileAudio = new StarWarsMobileAudio();
['touchstart', 'touchend', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

// ==========================================
// 🔄 Control de Orientación Horizontal (Landscape)
// ==========================================
function isPortraitMode() {
    // 1. Orientación física de hardware (Screen Orientation API moderna)
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.type === 'string') {
        if (window.screen.orientation.type.startsWith('portrait')) return true;
        if (window.screen.orientation.type.startsWith('landscape')) return false;
    }

    // 2. window.orientation tradicional (Safari iOS y WebViews de Android)
    if (typeof window.orientation === 'number') {
        if (window.orientation === 0 || window.orientation === 180) return true;
        if (window.orientation === 90 || window.orientation === -90) return false;
    }

    // 3. MatchMedia CSS en tiempo real
    if (window.matchMedia && window.matchMedia('(orientation: portrait)').matches) {
        return true;
    }

    // 4. Fallback por proporción de dimensiones
    return window.innerHeight > window.innerWidth;
}

let pendingLandscapeStartFn = null;

function startWhenLandscape(fn) {
    if (isPortraitMode()) {
        pendingLandscapeStartFn = fn;
        if (typeof status !== 'undefined' && status) {
            status.textContent = 'GIRA TU CELULAR A HORIZONTAL PARA EMPEZAR';
        }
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
            if (flightContainer) flightContainer.style.display = 'none';
            if (roomSelection) roomSelection.style.display = 'none';
        } else {
            // El usuario puso el celular en horizontal: ocultar aviso y mostrar mandos
            if (rotateScreen) rotateScreen.style.display = 'none';
            if (roomSelection) roomSelection.style.display = 'none';
            if (flightContainer) flightContainer.style.display = 'flex';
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
        if (flightContainer) flightContainer.style.display = 'none';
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
// 📡 Señalización WebSocket y WebRTC
// ==========================================
function initSignaling() {
    hasLeftSession = false;
    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const signalingUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = signalingUrl.startsWith('ws://') || signalingUrl.startsWith('wss://')
        ? signalingUrl
        : `wss://${signalingUrl}`;

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
            status.textContent = 'ENLAZANDO CON LA PANTALLA...';
            socket.send(JSON.stringify({
                type: 'register',
                role: 'controller',
                roomId: roomId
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
                        alert('Esta cabina ya tiene un piloto conectado.');
                    }
                    return;
                }
                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    setupWebRTC();
                } else if (data.type === 'answer') {
                    if (pc) {
                        const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: sdp }));
                        
                        status.textContent = '📺 MIRA LA PANTALLA...';
                        status.style.color = '#ffb703';
                        roomSelection.style.display = 'none';
                        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                        if (rotateScreen) rotateScreen.style.display = 'none';
                        if (flightContainer) flightContainer.style.display = 'none';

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
                    status.textContent = data.message || 'ERROR DE CONEXIÓN';
                    if (connectBtn) {
                        connectBtn.disabled = false;
                        connectBtn.style.opacity = '1';
                    }
                }
            } catch (err) {
                console.error('Error procesando socket controller:', err);
            }
        };

        socket.onerror = () => {
            status.textContent = 'ERROR DE SEÑALIZACIÓN';
            if (connectBtn) {
                connectBtn.disabled = false;
                connectBtn.style.opacity = '1';
            }
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            status.textContent = 'DESCONECTADO';
        };
    } catch (e) {
        status.textContent = 'NO SE PUDO CONECTAR';
        if (connectBtn) {
            connectBtn.disabled = false;
            connectBtn.style.opacity = '1';
        }
    }
}

async function setupWebRTC() {
    try {
        pc = new RTCPeerConnection(getIceConfig());

        pc.onicecandidate = (event) => {
            if (event.candidate && socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    type: 'candidate',
                    candidate: event.candidate,
                    roomId: roomId
                }));
            }
        };

        pc.onconnectionstatechange = () => {
            const state = pc.connectionState;
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            if (state === 'failed' || (state === 'disconnected' && !isAdWaiting)) {
                status.textContent = 'DESCONECTADO';
                if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                    if (rotateScreen) rotateScreen.style.display = 'none';
                    if (flightContainer) flightContainer.style.display = 'none';
                    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                    if (roomSelection) roomSelection.style.display = 'flex';
                }
            }
        };

        // DataChannel fiable sin maxRetransmits: 0
        dataChannel = pc.createDataChannel('control', { ordered: false });

        dataChannel.onopen = () => {
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = `⚡ HALCÓN LISTO • ${nickname}`;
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
                    if (rotateScreen) rotateScreen.style.display = 'none';
                    if (flightContainer) flightContainer.style.display = 'none';
                } else if (data.type === 'game_start') {
                    isAdPlaying = false;
                    status.textContent = `⚡ HALCÓN LISTO • ${nickname}`;
                    status.style.color = '#3dff8a';
                    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                    roomSelection.style.display = 'none';
                    updateOrientationView();
                    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
                } else if (data.type === 'game_over') {
                    isAdPlaying = false;
                    if (!data.victory) mobileAudio.play('gameover');
                    handleGameOver(data.score);
                } else if (data.type === 'sfx') {
                    if (isAdPlaying) return;
                    mobileAudio.play(data.sound);
                    if (data.sound === 'shield_hit') {
                        if (navigator.vibrate) navigator.vibrate([50, 30, 50]);
                    } else if (data.sound === 'big_explosion') {
                        if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
                    } else if (data.sound === 'explosion' || data.sound === 'powerup') {
                        if (navigator.vibrate) navigator.vibrate(25);
                    }
                }
            } catch (_) {}
        };

        dataChannel.onclose = () => {
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            if (!isAdWaiting) {
                status.textContent = 'CONEXIÓN CERRADA';
            }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socket.send(JSON.stringify({
            type: 'offer',
            sdp: offer.sdp,
            roomId: roomId
        }));
    } catch (err) {
        console.error('Error configurando WebRTC:', err);
        status.textContent = 'FALLO AL CREAR OFERTA';
    }
}

function handleGameOver(score) {
    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(score, 'starwars');
    if (rotateScreen) rotateScreen.style.display = 'none';
    if (flightContainer) flightContainer.style.display = 'none';
    if (roomSelection) roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';
    status.textContent = 'MISIÓN FINALIZADA';
    const thanksMsg = document.getElementById('thanks-message');
    if (thanksMsg) {
        thanksMsg.innerHTML = `¡Gran combate, <span style="color: var(--amber);">${nickname.toUpperCase()}</span>!<br>PUNTUACIÓN:<br><span style="font-size: 32px; color: var(--cyan); font-weight: bold; display: block; margin: 12px 0;">${(score || 0).toString().padStart(6, '0')}</span>`;
    }
    if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
}

if (playAgainBtn) {
    playAgainBtn.addEventListener('click', () => {
        window.location.reload();
    });
}

// ==============================================================================
// 🕹️ JOYSTICK ANALÓGICO VIRTUAL 360°
// ==============================================================================

const SEND_INTERVAL = 25; // 40Hz óptimo para fluidez en RPi 5
let lastMoveTime = 0;
let lastSentX = 0;
let lastSentY = 0;
let lastSentDirKey = '0,0';

function sendMove(x, y, force = false) {
    const rx = Math.round(x * 100) / 100;
    const ry = Math.round(y * 100) / 100;
    if (!force && rx === lastSentX && ry === lastSentY) return;
    const dirKey = `${Math.sign(rx)},${Math.sign(ry)}`;
    const dirChanged = dirKey !== lastSentDirKey;
    const now = Date.now();
    if (force || dirChanged || now - lastMoveTime >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            try {
                dataChannel.send(JSON.stringify({
                    type: 'move',
                    x: rx,
                    y: ry
                }));
                lastSentX = rx;
                lastSentY = ry;
                lastSentDirKey = dirKey;
                lastMoveTime = now;
            } catch (_) {}
        }
    }
}

if (joystickBase && joystickKnob) {
    const MAX_RADIUS = 50; // Límite de desplazamiento del pomo en px
    let activePointerId = null;

    function handleJoystickMove(clientX, clientY) {
        const rect = joystickBase.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = clientX - centerX;
        const dy = clientY - centerY;
        const dist = Math.hypot(dx, dy);

        let knobX = 0;
        let knobY = 0;

        if (dist > 0) {
            const clampedDist = Math.min(dist, MAX_RADIUS);
            const angle = Math.atan2(dy, dx);
            knobX = Math.cos(angle) * clampedDist;
            knobY = Math.sin(angle) * clampedDist;
        }

        joystickKnob.style.transform = `translate(${knobX}px, ${knobY}px)`;

        // Normalizar valores entre -1.0 y +1.0
        let normX = knobX / MAX_RADIUS;
        let normY = knobY / MAX_RADIUS;

        // Deadzone para estabilidad en vuelo recto
        if (Math.abs(normX) < 0.08) normX = 0;
        if (Math.abs(normY) < 0.08) normY = 0;

        sendMove(normX, normY);
    }

    function resetJoystick() {
        activePointerId = null;
        joystickBase.classList.remove('active');
        joystickKnob.style.transform = 'translate(0px, 0px)';
        if (lastSentX !== 0 || lastSentY !== 0) {
            sendMove(0, 0, true);
        }
    }

    joystickBase.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePointerId = e.pointerId;
        try {
            if (joystickBase.setPointerCapture) {
                joystickBase.setPointerCapture(e.pointerId);
            }
        } catch (_) {}
        joystickBase.classList.add('active');
        if (navigator.vibrate) navigator.vibrate(10);
        handleJoystickMove(e.clientX, e.clientY);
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

// ==============================================================================
// 🔫 BOTONES DE DISPARO LÁSER Y HIPERESPACIO
// ==============================================================================

let lastFireState = false;
function setFire(active) {
    const nextActive = Boolean(active);
    if (nextActive) {
        fireBtn.classList.add('active');
        if (!lastFireState && navigator.vibrate) navigator.vibrate(18);
    } else {
        fireBtn.classList.remove('active');
    }

    if (nextActive === lastFireState) return;
    lastFireState = nextActive;

    if (dataChannel && dataChannel.readyState === 'open') {
        try {
            dataChannel.send(JSON.stringify({
                type: 'fire',
                active: nextActive
            }));
        } catch (_) {}
    }
}

if (fireBtn) {
    fireBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); setFire(true); });
    fireBtn.addEventListener('pointerup', (e) => { e.preventDefault(); setFire(false); });
    fireBtn.addEventListener('pointercancel', (e) => { e.preventDefault(); setFire(false); });
}

function triggerBoost() {
    if (!boostBtn) return;
    boostBtn.classList.add('active');
    mobileAudio.play('boost');
    if (navigator.vibrate) navigator.vibrate(45);
    setTimeout(() => boostBtn.classList.remove('active'), 250);

    if (dataChannel && dataChannel.readyState === 'open') {
        try {
            dataChannel.send(JSON.stringify({
                type: 'boost'
            }));
        } catch (_) {}
    }
}

if (boostBtn) {
    boostBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerBoost(); });
}

// ==========================================
// 🚀 Inicialización y Validación al Cargar
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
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
                    nicknameInput.style.borderColor = 'var(--red)';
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

            const nick = nicknameInput ? nicknameInput.value.trim() : '';
            if (!nick || nick.length < 2) {
                if (nicknameInput) {
                    nicknameInput.focus();
                    nicknameInput.style.borderColor = 'var(--red)';
                    setTimeout(() => { nicknameInput.style.borderColor = ''; }, 1200);
                }
                return;
            }
            nickname = nick.toUpperCase();

            if (!roomId && roomInput) {
                roomId = roomInput.value.trim().toUpperCase();
            }

            if (!roomId) {
                alert('Por favor escanea el código QR de la pantalla grande.');
                return;
            }

            status.textContent = 'CONECTANDO AL HALCÓN...';
            connectBtn.disabled = true;
            connectBtn.style.opacity = '0.6';

            hasStarted = true;
            roomSelection.style.display = 'none';
            updateOrientationView();

            startWhenLandscape(() => initSignaling());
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
