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

container.style.touchAction = 'none';

let pc;
let dataChannel;
let socket;
let currentRoomId = null;
let currentScreenId = null;
let nickname = 'Player';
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
            if (document.visibilityState === 'hidden') {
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
class MobileArkanoidAudio {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.enabled = true;
    }

    init() {
        if (!this.enabled) return;
        if (!this.ctx) {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.ctx = new AudioCtx();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
                this.masterGain.connect(this.ctx.destination);

                // Warm-up dummy buffer para desbloqueo estricto en iOS Safari / Chrome Android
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
            this.ctx.resume().catch(() => {});
        }
    }

    play(sound, param) {
        if (!this.enabled) return;
        if (!this.ctx) this.init();
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        try {
            if (sound === 'paddle') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(440, t);
                osc.frequency.linearRampToValueAtTime(880, t + 0.08);
                gain.gain.setValueAtTime(0.5, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.08);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.08);
            } else if (sound === 'brick') {
                const freqs = [880, 784, 659, 587, 523];
                const freq = freqs[param] || 660;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(freq, t);
                osc.frequency.linearRampToValueAtTime(freq * 1.5, t + 0.07);
                gain.gain.setValueAtTime(0.55, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.07);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.07);
            } else if (sound === 'launch' || sound === 'fire') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(320, t);
                osc.frequency.linearRampToValueAtTime(960, t + 0.12);
                gain.gain.setValueAtTime(0.45, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.12);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.12);
            } else if (sound === 'wall') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(280, t);
                gain.gain.setValueAtTime(0.4, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.06);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.06);
            } else if (sound === 'lifeLost') {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(320, t);
                osc.frequency.linearRampToValueAtTime(90, t + 0.35);
                gain.gain.setValueAtTime(0.6, t);
                gain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(t);
                osc.stop(t + 0.35);
            } else if (sound === 'start') {
                const notes = [440, 554.37, 659.25, 880];
                notes.forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.07);
                    gain.gain.setValueAtTime(0.4, t + idx * 0.07);
                    gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.07 + 0.1);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + idx * 0.07);
                    osc.stop(t + idx * 0.07 + 0.11);
                });
            } else if (sound === 'levelClear') {
                const notes = [523.25, 659.25, 783.99, 987.77, 1046.50];
                notes.forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(freq, t + idx * 0.08);
                    gain.gain.setValueAtTime(0.45, t + idx * 0.08);
                    gain.gain.linearRampToValueAtTime(0.0001, t + idx * 0.08 + 0.12);
                    osc.connect(gain);
                    gain.connect(this.masterGain);
                    osc.start(t + idx * 0.08);
                    osc.stop(t + idx * 0.08 + 0.13);
                });
            } else if (sound === 'gameover') {
                [440, 370, 311, 261].forEach((f, i) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(f, t + i * 0.14);
                    gain.gain.setValueAtTime(0.5, t + i * 0.14);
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
const mobileAudio = new MobileArkanoidAudio();
['touchstart', 'pointerdown', 'click'].forEach(evt => {
    window.addEventListener(evt, () => mobileAudio.init(), { passive: true });
});

let tapStartTime = 0;
let lastSendTime = 0;
let lastSentSliderPos = -1;
const SEND_INTERVAL = 25;

window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    currentScreenId = urlParams.get('screenId');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl.toUpperCase();
        nicknameInput.focus();
    }

    nicknameInput.addEventListener('input', () => {
        const val = nicknameInput.value.trim();
        connectBtn.disabled = val.length < 2;
    });

    // Soporte rápido para pasar TURN por query params: ?turn_ip=1.2.3.4&turn_pass=abc
    const turnIp = urlParams.get('turn_ip');
    const turnUser = urlParams.get('turn_user');
    const turnPass = urlParams.get('turn_pass');
    if (turnIp) localStorage.setItem('TURN_PUBLIC_IP', turnIp);
    if (turnUser) localStorage.setItem('TURN_USER', turnUser);
    if (turnPass) localStorage.setItem('TURN_PASS', turnPass);
});

connectBtn.addEventListener('click', () => {
    const val = nicknameInput.value.trim();
    if (val.length < 2) {
        nicknameInput.focus();
        return;
    }
    mobileAudio.init();
    nickname = val.toUpperCase();
    const hudNick = document.getElementById('hud-nickname');
    if (hudNick) hudNick.textContent = nickname;

    const roomId = roomInput.value.trim().toUpperCase();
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
                        status.textContent = 'SALA OCUPADA - INTENTA MÁS TARDE';
                        status.style.color = 'orange';
                        alert('Esta sala ya tiene un jugador activo.');
                    }
                    return;
                }

                if (data.type === 'host_ready') {
                    pendingCandidates = [];
                    startWebRTC();
                } else if (data.type === 'answer') {
                    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
                    status.textContent = 'Enlazado. Esperando video...';
                    roomSelection.style.display = 'none';
                    if (adWaitingScreen) adWaitingScreen.style.display = 'none';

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
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            status.textContent = 'ERROR: No se pudo conectar';
            status.style.color = 'red';
        };

        socket.onclose = () => {
            if (window._sigPingInterval) clearInterval(window._sigPingInterval);
            const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
            const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
            if (isAdWaiting || isChannelOpen) return;
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                roomSelection.style.display = 'flex';
                container.style.display = 'none';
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
        status.textContent = '¡Listo!';
        status.style.color = '#3dff8a';
        container.style.display = 'flex'; updateTrackpadDimensions(); dataChannel.send(JSON.stringify({ pos: currentSliderPos }));
        dataChannel.send(JSON.stringify({ type: 'nickname', value: nickname }));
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
                status.textContent = '¡Listo!';
                status.style.color = '#3dff8a';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                container.style.display = 'flex';
                updateTrackpadDimensions();
                if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                mobileAudio.play('gameover');
                if (navigator.vibrate) navigator.vibrate([100, 50, 150]);
                showThanks(data.score);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                mobileAudio.play(data.sound, data.param);
                if (data.sound === 'paddle' && navigator.vibrate) navigator.vibrate(20);
                else if (data.sound === 'brick' && navigator.vibrate) navigator.vibrate(15);
                else if (data.sound === 'lifeLost' && navigator.vibrate) navigator.vibrate([60, 40, 60]);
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

function showThanks(finalScore) {
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';

    const thanksTitle = thanksScreen.querySelector('h1');
    const thanksText = thanksScreen.querySelector('p');
    const thanksSmall = thanksScreen.querySelector('.small');

    if (thanksTitle) thanksTitle.textContent = '¡FIN DE LA PARTIDA!';
    if (thanksText) {
        thanksText.innerHTML = `¡Felicidades <span style="color: var(--primary);">${nickname.toUpperCase()}</span>!<br>Tu puntaje final fue:<br><span style="font-size: 48px; color: white; font-weight: 900; display: block; margin: 10px 0;">${finalScore.toString().padStart(3, '0')}</span>`;
    }

    if (thanksSmall) {
        thanksSmall.style.display = 'block';
        thanksSmall.style.marginTop = '25px';
        thanksSmall.style.padding = '15px';
        thanksSmall.style.borderTop = '1px solid #444';
        thanksSmall.innerHTML = `<span style="font-size: 14px; color: #aaa; line-height: 1.5; font-style: italic;">Para volver a participar,<br>por favor <strong>escanea el código QR</strong><br>que aparece en la pantalla principal.</span>`;
    }

    status.textContent = 'Sesión finalizada';

    // Verificar si esta pantalla tiene premio activo y el jugador superó el puntaje
    checkAndDisplayReward(finalScore);

    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

let countdownInterval = null;

async function checkAndDisplayReward(finalScore) {
    if (!currentScreenId) return;

    const rewardSection = document.getElementById('reward-section');
    const rewardDescText = document.getElementById('reward-desc-text');
    const rewardClaimForm = document.getElementById('reward-claim-form');
    const rewardCodeBox = document.getElementById('reward-code-box');
    const rewardCodeValue = document.getElementById('reward-code-value');
    const rewardCountdown = document.getElementById('reward-countdown');
    const leadNameInput = document.getElementById('lead-name');

    if (!rewardSection || !rewardClaimForm) return;

    try {
        const isDev = typeof window !== 'undefined' && (
            window.location.hostname.includes('dev') || 
            window.location.hostname.includes('staging') ||
            window.location.hostname.includes('test')
        );
        const portalUrl = isDev ? 'https://dev-portal.myplayad.com' : 'https://portal.myplayad.com';

        const res = await fetch(`${portalUrl}/api/public/screens/${currentScreenId}/current`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.reward && data.reward.enabled && finalScore >= data.reward.minScore) {
            rewardSection.style.display = 'block';
            rewardDescText.innerHTML = `Por alcanzar <strong>${finalScore} pts</strong> (mínimo ${data.reward.minScore} pts), ganaste: <br><span style="color: #ffb703; font-size: 16px;">${data.reward.title}</span>`;
            if (leadNameInput && nickname) {
                leadNameInput.value = nickname !== 'Player' ? nickname : '';
            }

            // Manejar envío del formulario de reclamo
            rewardClaimForm.onsubmit = async (e) => {
                e.preventDefault();
                const submitBtn = document.getElementById('lead-submit-btn');
                const name = document.getElementById('lead-name').value.trim();
                const email = document.getElementById('lead-email').value.trim();
                const whatsapp = document.getElementById('lead-whatsapp').value.trim();
                const terms = document.getElementById('lead-terms').checked;

                if (!terms) {
                    alert('Debes aceptar los términos y tratamiento de datos para continuar.');
                    return;
                }

                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'GENERANDO CÓDIGO...';
                }

                try {
                    const claimRes = await fetch(`${portalUrl}/api/rewards/claim`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            screenId: currentScreenId,
                            gameSlug: 'arkanoid',
                            score: finalScore,
                            name,
                            email,
                            whatsapp,
                            termsAccepted: true
                        })
                    });

                    const claimData = await claimRes.json();
                    if (!claimRes.ok) {
                        alert(claimData.error || 'Error al reclamar el premio');
                        if (submitBtn) {
                            submitBtn.disabled = false;
                            submitBtn.textContent = 'OBTENER CÓDIGO DE RECLAMO';
                        }
                        return;
                    }

                    // Éxito: ocultar formulario y mostrar código con temporizador
                    rewardClaimForm.style.display = 'none';
                    rewardCodeBox.style.display = 'block';
                    rewardCodeValue.textContent = claimData.code;

                    // Iniciar cuenta regresiva en vivo
                    const expiresAt = new Date(claimData.expiresAt).getTime();
                    if (countdownInterval) clearInterval(countdownInterval);

                    countdownInterval = setInterval(() => {
                        const now = Date.now();
                        const distance = expiresAt - now;

                        if (distance <= 0) {
                            clearInterval(countdownInterval);
                            rewardCountdown.textContent = 'EXPIRADO';
                            rewardCountdown.style.color = '#ff4d6d';
                        } else {
                            const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
                            const seconds = Math.floor((distance % (1000 * 60)) / 1000);
                            rewardCountdown.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
                        }
                    }, 1000);

                } catch (err) {
                    console.error('Error reclamando premio:', err);
                    alert('Error de conexión al reclamar el premio');
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'OBTENER CÓDIGO DE RECLAMO';
                    }
                }
            };
        }
    } catch (e) {
        console.warn('No se pudo verificar el premio:', e);
    }
}

const trackpadContainer = document.getElementById('trackpad-container');
const trackpadIndicator = document.getElementById('trackpad-indicator');
const trackpadTrack = trackpadContainer.querySelector('.trackpad-track');

let trackpadRect = null;
let activePointers = new Map(); // Mapear pointerID -> { type, data }
let currentSliderPos = 0.5; // Posición normalizada de la paleta (0.0 a 1.0)
let fireActive = false;

function updateTrackpadDimensions() {
    trackpadRect = trackpadContainer.getBoundingClientRect();
    updateIndicatorVisual();
}

function updateIndicatorVisual() {
    if (!trackpadRect || trackpadRect.width === 0) return;
    const margin = 24;
    const usableWidth = Math.max(1, trackpadRect.width - margin * 2);
    const leftPx = margin + currentSliderPos * usableWidth;
    trackpadIndicator.style.left = `${leftPx}px`;
}

function sendMovementData(force = false) {
    const now = Date.now();
    const roundedPos = Math.round(currentSliderPos * 200) / 200;
    if (!force && roundedPos === lastSentSliderPos) return;
    if (force || now - lastSendTime >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ pos: roundedPos }));
            lastSentSliderPos = roundedPos;
            lastSendTime = now;
        }
    }
}

window.addEventListener('resize', updateTrackpadDimensions);
setTimeout(updateTrackpadDimensions, 100);

// EVENTOS DEL DESLIZADOR TÁCTIL (SLIDER HORIZONTAL)
function handleTrackpadPointer(e) {
    if (!activePointers.has(e.pointerId)) return;
    if (!trackpadRect || trackpadRect.width === 0) updateTrackpadDimensions();
    if (!trackpadRect || trackpadRect.width === 0) return;

    const touchX = e.clientX - trackpadRect.left;
    const margin = 24;
    const usableWidth = Math.max(1, trackpadRect.width - margin * 2);
    
    // Normalizar a rango exacto de 0.0 (extremo izquierdo) a 1.0 (extremo derecho)
    let normalized = (touchX - margin) / usableWidth;
    normalized = Math.max(0, Math.min(1, normalized));

    currentSliderPos = normalized;
    updateIndicatorVisual();
    
    // Efecto visual activo de brillo al deslizar
    trackpadIndicator.style.boxShadow = '0 6px 20px rgba(61, 255, 138, 0.75)';

    // Enviar posición absoluta al juego en tiempo real
    sendMovementData();
}

trackpadContainer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    mobileAudio.init();
    activePointers.set(e.pointerId, { type: 'trackpad' });
    updateTrackpadDimensions();
    handleTrackpadPointer(e);
});

trackpadContainer.addEventListener('pointermove', (e) => {
    handleTrackpadPointer(e);
});

trackpadContainer.addEventListener('pointerup', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    
    // Al soltar el dedo, la paleta y el indicador se quedan exactamente donde se dejaron
    if (activePointers.size === 0) {
        trackpadIndicator.style.boxShadow = '0 6px 16px rgba(61, 255, 138, 0.3)';
        sendMovementData(true);
    }
});

trackpadContainer.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
        trackpadIndicator.style.boxShadow = '0 6px 16px rgba(61, 255, 138, 0.3)';
        sendMovementData(true);
    }
});

// EVENTOS DEL BOTÓN DE FUEGO (INDEPENDIENTES)
if (fireBtn) {
    fireBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        mobileAudio.init();
        fireActive = true;
        mobileAudio.play('launch');
        if (navigator.vibrate) navigator.vibrate(25);
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({ fire: true }));
        }
    });
    
    fireBtn.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        fireActive = false;
    });
    
    fireBtn.addEventListener('pointercancel', (e) => {
        e.stopPropagation();
        fireActive = false;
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
