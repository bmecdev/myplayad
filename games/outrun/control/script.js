// Controlador Web Móvil para OutRun Retro Arcade
const status = document.getElementById('status');
const roomInput = document.getElementById('room-input');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const thanksScreen = document.getElementById('thanks-screen');
const controllerContainer = document.getElementById('controller-container');
const displayDriver = document.getElementById('display-driver');
const thanksResultText = document.getElementById('thanks-result-text');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');
const rotateScreen = document.getElementById('rotate-screen');

// Elementos de Control Táctil
const steerTrackpad = document.getElementById('steer-trackpad');
const steerIndicator = document.getElementById('steer-indicator');
const btnLeft = document.getElementById('btn-left');
const btnRight = document.getElementById('btn-right');
const btnTurbo = document.getElementById('btn-turbo');
const btnGas = document.getElementById('btn-gas');
const btnBrake = document.getElementById('btn-brake');

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let nickname = 'DRIVER';
let selectedDifficulty = 'normal';
let pendingCandidates = [];
let hasStarted = false;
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
                hasStarted = false;
                if (rotateScreen) rotateScreen.style.display = 'none';
                if (controllerContainer) controllerContainer.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (roomSelection && (!thanksScreen || thanksScreen.style.display === 'none' || thanksScreen.style.display === '')) {
                    roomSelection.style.display = 'block';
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

// Botones de Selector de Dificultad Móvil
const mDiffEasy = document.getElementById('m-diff-easy');
const mDiffNormal = document.getElementById('m-diff-normal');
const mDiffHard = document.getElementById('m-diff-hard');

function setMobileDifficulty(diff) {
    selectedDifficulty = diff;
    [mDiffEasy, mDiffNormal, mDiffHard].forEach(btn => {
        if (!btn) return;
        if (btn.getAttribute('data-diff') === diff) btn.classList.add('active');
        else btn.classList.remove('active');
    });
    vibrate(20);
    if (dataChannel && dataChannel.readyState === 'open') {
        try {
            dataChannel.send(JSON.stringify({ type: 'set_difficulty', difficulty: selectedDifficulty }));
        } catch (_) {}
    }
}

if (mDiffEasy) mDiffEasy.addEventListener('click', () => setMobileDifficulty('easy'));
if (mDiffNormal) mDiffNormal.addEventListener('click', () => setMobileDifficulty('normal'));
if (mDiffHard) mDiffHard.addEventListener('click', () => setMobileDifficulty('hard'));

const currentInput = {
    steer: 0,
    gas: false,
    brake: false,
    turbo: false
};

let lastSendTime = 0;
let lastSentPayload = '';
const SEND_INTERVAL = 25; // 40Hz (fluido y ligero para RPi 5)

// Vibración háptica segura para teléfonos móviles
function vibrate(ms = 20) {
    if (navigator && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(ms); } catch (e) {}
    }
}

// Audio Arcade Móvil Sintetizado (Web Audio API para Smartphones)
class MobileOutRunAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.engineOsc = null;
        this.engineGain = null;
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

            this.engineOsc = this.ctx.createOscillator();
            this.engineGain = this.ctx.createGain();
            this.engineOsc.type = 'sawtooth';
            this.engineOsc.frequency.setValueAtTime(55, this.ctx.currentTime);
            this.engineGain.gain.setValueAtTime(0, this.ctx.currentTime);

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(320, this.ctx.currentTime);

            this.engineOsc.connect(filter);
            filter.connect(this.engineGain);
            this.engineGain.connect(this.masterGain);
            this.engineOsc.start();
        } catch (e) {}
    }

    setGas(active, turbo = false) {
        if (!this.ctx || !this.engineGain || !this.enabled) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const targetFreq = turbo ? 300 : (active ? 200 : 55);
        const targetGain = active ? (turbo ? 0.22 : 0.14) : 0.03;
        const t = this.ctx.currentTime;
        this.engineOsc.frequency.setTargetAtTime(targetFreq, t, 0.08);
        this.engineGain.gain.setTargetAtTime(targetGain, t, 0.08);
    }

    playScreech() {
        if (!this.ctx || !this.enabled) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(750, t);
            gain.gain.setValueAtTime(0.18, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.16);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.16);
        } catch (e) {}
    }

    play(sound) {
        if (!this.ctx || !this.enabled) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const t = this.ctx.currentTime;
        try {
            if (sound === 'pass') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(1046.50, t);
                osc.frequency.setValueAtTime(1318.51, t + 0.06);
                gain.gain.setValueAtTime(0.22, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.16);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.16);
            } else if (sound === 'checkpoint') {
                [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(f, t + i * 0.07);
                    gain.gain.setValueAtTime(0.2, t + i * 0.07);
                    gain.gain.linearRampToValueAtTime(0.0001, t + i * 0.07 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + i * 0.07);
                    osc.stop(t + i * 0.07 + 0.13);
                });
            } else if (sound === 'crash') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(150, t);
                osc.frequency.linearRampToValueAtTime(35, t + 0.35);
                gain.gain.setValueAtTime(0.35, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.35);
            } else if (sound === 'gameover') {
                [440, 370, 311, 246.94].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(f, t + i * 0.14);
                    gain.gain.setValueAtTime(0.22, t + i * 0.14);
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
const mobileAudio = new MobileOutRunAudio();

['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

// Configuración ICE con TURN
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

window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl.toUpperCase();
        nicknameInput.focus();
    }
    const turnIp = urlParams.get('turn_ip');
    const turnUser = urlParams.get('turn_user');
    const turnPass = urlParams.get('turn_pass');
    if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
    if (turnUser) localStorage.setItem('TURN_USER', turnUser);
    if (turnPass) localStorage.setItem('TURN_PASS', turnPass);

    if (nicknameInput) {
        const validateNick = () => {
            const val = nicknameInput.value.trim();
            if (connectBtn) {
                connectBtn.disabled = val.length < 2;
            }
        };
        nicknameInput.addEventListener('input', validateNick);
        validateNick();
    }
});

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
        hasStarted = true;
        roomSelection.style.display = 'none';
        updateOrientationView();
        startWhenLandscape(() => connectSignaling(roomId));
    } else {
        alert('Por favor, ingresa el código de sala');
    }
});

nicknameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectBtn.click();
});

function connectSignaling(roomId) {
    hasLeftSession = false;
    if (typeof CONFIG === 'undefined') {
        console.error('config.js no cargado');
        return;
    }

    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const serverUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const wsUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    status.textContent = 'CONECTANDO...';
    status.style.color = '#ffb703';

    try {
        socket = new WebSocket(wsUrl);

        socket.onopen = () => {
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

        socket.onmessage = async (message) => {
            try {
                const data = JSON.parse(message.data);
                if (data.type === 'pong') return;
                if (data.type === 'error') {
                    if (data.message === 'SALA_OCUPADA' || data.message === 'SALA_LLENA') {
                        status.textContent = 'SALA OCUPADA';
                        status.style.color = 'orange';
                        alert('Esta carrera ya tiene un piloto al volante.');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    startWebRTC();
                } else if (data.type === 'answer') {
                    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
                    status.textContent = 'CONECTANDO...';
                    status.style.color = '#7fae94';
                    roomSelection.style.display = 'none';
                    if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                    if (controllerContainer) controllerContainer.style.display = 'none';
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
                console.error('Error JSON señalización:', e);
            }
        };

        socket.onerror = () => {
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            status.textContent = 'ERROR DE RED';
            status.style.color = 'red';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                hasStarted = false;
                if (rotateScreen) rotateScreen.style.display = 'none';
                roomSelection.style.display = 'block';
                controllerContainer.style.display = 'none';
            }
        };
    } catch (e) {
        console.error('Error conectando WS:', e);
    }
}

async function startWebRTC() {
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

    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        lastSentPayload = '';
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = 'EN PISTA';
        status.style.color = '#3dff8a';
        updateOrientationView();
        dataChannel.send(JSON.stringify({ 
            type: 'join', 
            nickname: nickname, 
            value: nickname, 
            difficulty: selectedDifficulty 
        }));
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
                status.textContent = '';
                roomSelection.style.display = 'none';
                if (rotateScreen) rotateScreen.style.display = 'none';
                if (adWaitingScreen) {
                    adWaitingScreen.style.display = 'flex';
                    if (adPilotBadge && (data.nickname || nickname)) {
                        adPilotBadge.textContent = (data.nickname || nickname).toUpperCase();
                    }
                }
                if (controllerContainer) controllerContainer.style.display = 'none';
            } else if (data.type === 'game_start') {
                isAdPlaying = false;
                status.textContent = 'EN PISTA';
                status.style.color = '#3dff8a';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                updateOrientationView();
                vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                showThanks(data.score, data.checkpoints, data.won, data.goal);
            } else if (data.type === 'difficulty_changed') {
                if (data.difficulty) {
                    selectedDifficulty = data.difficulty;
                    [mDiffEasy, mDiffNormal, mDiffHard].forEach(btn => {
                        if (!btn) return;
                        if (btn.getAttribute('data-diff') === data.difficulty) btn.classList.add('active');
                        else btn.classList.remove('active');
                    });
                }
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                mobileAudio.play(data.sound, data.param);
            }
        } catch (err) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (isAdWaiting) return;
        hasStarted = false;
        if (rotateScreen) rotateScreen.style.display = 'none';
        status.textContent = 'DESCONECTADO';
        status.style.color = 'orange';
        if (thanksScreen.style.display === 'none') {
            controllerContainer.style.display = 'none';
            roomSelection.style.display = 'block';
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
            hasStarted = false;
            if (rotateScreen) rotateScreen.style.display = 'none';
            status.textContent = 'DESCONECTADO';
            status.style.color = 'orange';
            if (thanksScreen.style.display === 'none') {
                controllerContainer.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'block';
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

function sendInputData(immediate = false) {
    const now = Date.now();
    if (!immediate && (now - lastSendTime < SEND_INTERVAL)) return;
    if (dataChannel && dataChannel.readyState === 'open') {
        const steer = Math.round(currentInput.steer * 100) / 100;
        const payload = JSON.stringify({
            steer,
            gas: currentInput.gas,
            brake: currentInput.brake,
            turbo: currentInput.turbo
        });
        if (!immediate && payload === lastSentPayload) return;
        dataChannel.send(payload);
        lastSentPayload = payload;
        lastSendTime = now;
    }
}

function showThanks(finalScore = 0, checkpoints = 0, won = false, goal = null) {
    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'outrun');
    hasStarted = false;
    if (rotateScreen) rotateScreen.style.display = 'none';
    controllerContainer.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'block';

    const headerTitle = thanksScreen.querySelector('h2');
    if (headerTitle) {
        headerTitle.textContent = won ? '¡VICTORIA!' : '¡CARRERA TERMINADA!';
        headerTitle.style.color = won ? 'var(--accent)' : 'var(--primary)';
    }

    if (thanksResultText) {
        const goalBadge = (won && goal) ? `<div style="color: var(--accent); font-size: 20px; margin: 8px 0; font-weight: bold;">★ META ${goal} ALCANZADA ★</div>` : '';
        thanksResultText.innerHTML = `
            ${won ? '¡Felicidades,' : 'Gran carrera,'} <span style="color: var(--primary);">${nickname}</span>!<br>
            ${goalBadge}
            PUNTAJE FINAL:<br>
            <span style="font-size: 34px; color: white; font-weight: 900; display: block; margin: 10px 0; font-family: 'Press Start 2P', monospace;">${finalScore.toString().padStart(5, '0')}</span>
            CHECKPOINTS SUPERADOS: <strong style="color: var(--accent);">${checkpoints}</strong>
        `;
    }

    status.textContent = won ? 'CURSO COMPLETADO' : 'CARRERA COMPLETADA';
    vibrate(won ? [80, 50, 80, 50, 150] : [40, 60, 40]);

    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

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

    const isAdWaiting = isAdPlaying || (adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block'));
    if (isAdWaiting) {
        if (rotateScreen) rotateScreen.style.display = 'none';
        return;
    }

    const inPortrait = isPortraitMode();

    if (hasStarted) {
        if (inPortrait) {
            // El usuario ya ingresó nombre pero sostiene el celular en vertical:
            // Mostrar ÚNICAMENTE el aviso animado en pantalla completa pidiendo girar
            if (rotateScreen) rotateScreen.style.display = 'flex';
            if (controllerContainer) controllerContainer.style.display = 'none';
            if (roomSelection) roomSelection.style.display = 'none';
        } else {
            // El usuario puso el celular en horizontal: ocultar aviso y mostrar mandos
            if (rotateScreen) rotateScreen.style.display = 'none';
            if (roomSelection) roomSelection.style.display = 'none';
            if (controllerContainer) controllerContainer.style.display = 'flex';
            if (typeof pendingLandscapeStartFn === 'function') {
                const fn = pendingLandscapeStartFn;
                pendingLandscapeStartFn = null;
                fn();
            }
        }
    } else {
        // Pantalla inicial de bienvenida y nickname
        if (rotateScreen) rotateScreen.style.display = 'none';
        if (roomSelection) roomSelection.style.display = 'block';
        if (controllerContainer) controllerContainer.style.display = 'none';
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

// Control del Volante / Trackpad de Dirección
let trackpadRect = null;
let activeTrackpadPointer = null;

function updateTrackpadRect() {
    if (steerTrackpad) trackpadRect = steerTrackpad.getBoundingClientRect();
}
window.addEventListener('resize', updateTrackpadRect);
setTimeout(updateTrackpadRect, 200);

if (steerTrackpad) {
    steerTrackpad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeTrackpadPointer = e.pointerId;
        try { steerTrackpad.setPointerCapture(e.pointerId); } catch (err) {}
        updateTrackpadRect();
        handleTrackpadMove(e.clientX);
    });

    steerTrackpad.addEventListener('pointermove', (e) => {
        if (activeTrackpadPointer === e.pointerId) {
            handleTrackpadMove(e.clientX);
        }
    });

    const resetSteer = (e) => {
        if (activeTrackpadPointer === e.pointerId) {
            activeTrackpadPointer = null;
            currentInput.steer = 0;
            if (steerIndicator) steerIndicator.style.left = '50%';
            sendInputData(true);
        }
    };

    steerTrackpad.addEventListener('pointerup', resetSteer);
    steerTrackpad.addEventListener('pointercancel', resetSteer);
}

function handleTrackpadMove(clientX) {
    if (!trackpadRect) return;
    const relX = clientX - trackpadRect.left;
    const norm = Math.max(0, Math.min(1, relX / trackpadRect.width));
    let steerVal = (norm - 0.5) * 2; // -1 a +1

    // Zona muerta central
    if (Math.abs(steerVal) < 0.08) steerVal = 0;

    currentInput.steer = steerVal;
    if (steerIndicator) {
        steerIndicator.style.left = `${norm * 100}%`;
    }
    sendInputData();
}

// Botones Digitales con Captura de Puntero (evita soltado accidental)
function bindButton(element, onDown, onUp, vibrateMs = 15) {
    if (!element) return;
    let isDown = false;

    const start = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isDown) return;
        isDown = true;
        try { element.setPointerCapture(e.pointerId); } catch (err) {}
        element.classList.add('active');
        vibrate(vibrateMs);
        onDown();
        sendInputData(true);
    };

    const stop = (e) => {
        if (!isDown) return;
        isDown = false;
        element.classList.remove('active');
        onUp();
        sendInputData(true);
    };

    element.addEventListener('pointerdown', start);
    element.addEventListener('pointerup', stop);
    element.addEventListener('pointercancel', stop);
}

// Flecha Izquierda
bindButton(btnLeft, () => {
    currentInput.steer = -1.0;
    if (steerIndicator) steerIndicator.style.left = '15%';
}, () => {
    if (currentInput.steer < 0) {
        currentInput.steer = 0;
        if (steerIndicator) steerIndicator.style.left = '50%';
    }
}, 20);

// Flecha Derecha
bindButton(btnRight, () => {
    currentInput.steer = 1.0;
    if (steerIndicator) steerIndicator.style.left = '85%';
}, () => {
    if (currentInput.steer > 0) {
        currentInput.steer = 0;
        if (steerIndicator) steerIndicator.style.left = '50%';
    }
}, 20);

// Turbo
bindButton(btnTurbo, () => {
    currentInput.turbo = true;
    if (currentInput.gas) mobileAudio.setGas(true, true);
}, () => {
    currentInput.turbo = false;
    if (currentInput.gas) mobileAudio.setGas(true, false);
}, 30);

// Pedal de Gas (Acelerador) - Con captura permanente mientras se presiona
bindButton(btnGas, () => {
    currentInput.gas = true;
    mobileAudio.setGas(true, currentInput.turbo);
}, () => {
    currentInput.gas = false;
    mobileAudio.setGas(false, false);
}, 25);

// Pedal de Freno
bindButton(btnBrake, () => {
    currentInput.brake = true;
    mobileAudio.playScreech();
}, () => {
    currentInput.brake = false;
}, 25);

// Bucle de Envío Continuo (40Hz, omite payloads idénticos sin cambios)
setInterval(() => {
    if (dataChannel && dataChannel.readyState === 'open') {
        sendInputData();
    }
}, SEND_INTERVAL);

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
