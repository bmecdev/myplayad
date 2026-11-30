// ==============================================================================
// CYBER CANYON: QuestWorld - Mobile Controller Script
// ==============================================================================

const container = document.getElementById('flight-container');
const status = document.getElementById('status');
const nicknameInput = document.getElementById('nickname-input');
const connectBtn = document.getElementById('connect-btn');
const roomSelection = document.getElementById('room-selection');
const thanksScreen = document.getElementById('thanks-screen');
const adWaitingScreen = document.getElementById('ad-waiting-screen');
const adPilotBadge = document.getElementById('ad-pilot-badge');

const joystickBase = document.getElementById('joystick-base');
const joystickKnob = document.getElementById('joystick-knob');
const boostBtn = document.getElementById('boost-btn');
const fireBtn = document.getElementById('fire-btn');

let pc = null;
let dataChannel = null;
let socket = null;
let currentRoomId = null;
let nickname = '';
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
                const isConnected = isAdPlaying || (dataChannel && dataChannel.readyState === 'open') || (socket && socket.readyState === WebSocket.OPEN);
                if (!isConnected) return;
                notifyControllerLeave();
                if (container) container.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (roomSelection && (!thanksScreen || thanksScreen.style.display === 'none' || thanksScreen.style.display === '')) {
                    roomSelection.style.display = 'flex';
                    if (connectBtn) {
                        connectBtn.disabled = false;
                        connectBtn.classList.remove('disabled');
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

// Estado de control
const flightState = {
    x: 0,
    y: 0,
    boost: false,
    fire: false,
    activePointerId: null
};

// Configuración ICE dinámica con TURN
function getIceConfig() {
    const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    const turnPublicIp = localStorage.getItem('TURN_PUBLIC_IP') || '31.97.43.72';
    const turnUser = localStorage.getItem('TURN_USER') || 'game';
    const turnPass = localStorage.getItem('TURN_PASS') || 'changeme';

    if (turnPublicIp) {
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

// Vibración háptica en móvil
function haptic(pattern) {
    if ('vibrate' in navigator) {
        try { navigator.vibrate(pattern); } catch (e) {}
    }
}

// Detección automática del código de sala en URL (?room=XXXX)
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');
if (roomParam) {
    currentRoomId = roomParam.toUpperCase();
}

// Conexión y señalización WebRTC
async function connectToHost() {
    if (!currentRoomId) {
        status.textContent = 'ERROR: CÓDIGO DE SALA INVÁLIDO';
        status.style.color = '#ff4d6d';
        return;
    }

    const rawNick = nicknameInput.value.trim();
    if (!rawNick || rawNick.length < 2) {
        status.textContent = rawNick.length === 0 ? '¡DEBES INGRESAR TU NICKNAME!' : 'MÍNIMO 2 CARACTERES';
        status.style.color = '#ff4d6d';
        nicknameInput.focus();
        nicknameInput.classList.add('input-error');
        setTimeout(() => nicknameInput.classList.remove('input-error'), 600);
        haptic([40, 30, 40]);
        return;
    }

    nickname = rawNick.toUpperCase();
    hasLeftSession = false;
    status.textContent = 'ENLAZANDO CON EL CAÑÓN...';
    connectBtn.disabled = true;
    connectBtn.classList.add('disabled');

    const serverIp = CONFIG.SIGNALING_SERVER_IP || window.location.hostname;
    const serverPort = CONFIG.SIGNALING_SERVER_PORT || '8080';
    const serverUrl = CONFIG.SIGNALING_SERVER_URL || `${serverIp}:${serverPort}`;
    const signalingUrl = serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://')
        ? serverUrl
        : `wss://${serverUrl}`;

    socket = new WebSocket(signalingUrl);

    socket.onopen = async () => {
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
        await initPeerConnection();
    };

    socket.onerror = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
        if (isAdWaiting || isChannelOpen) return;
        status.textContent = 'ERROR DE RED DE SEÑALIZACIÓN';
        connectBtn.disabled = false;
    };

    socket.onclose = () => {
        if (window._sigPingInterval) clearInterval(window._sigPingInterval);
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        const isChannelOpen = dataChannel && dataChannel.readyState === 'open';
        if (isAdWaiting || isChannelOpen) return;
        if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
            if (container) container.style.display = 'none';
            roomSelection.style.display = 'block';
        }
    };

    socket.onmessage = async (message) => {
        try {
            const data = JSON.parse(message.data);
            if (data.type === 'pong') return;
            if (data.type === 'error') {
                if (data.message === 'SALA_OCUPADA' || data.message === 'SALA_LLENA') {
                    status.textContent = 'SALA OCUPADA - INTENTA MÁS TARDE';
                    alert('Esta sala ya tiene un jugador conectado.');
                }
                return;
            }

            if (data.type === 'answer') {
                const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
                await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));

                // Vaciar candidatos pendientes
                for (const candidate of pendingCandidates) {
                    try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {}
                }
                pendingCandidates = [];

                // Transición a pantalla de espera publicitaria
                roomSelection.style.display = 'none';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                status.textContent = '📺 MIRA LA PANTALLA...';
                status.style.color = '#ffb703';
            } else if (data.type === 'candidate') {
                if (pc && pc.remoteDescription) {
                    try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (e) {}
                } else {
                    pendingCandidates.push(data.candidate);
                }
            }
        } catch (e) {
            console.error('Error procesando respuesta:', e);
        }
    };
}

async function initPeerConnection() {
    pc = new RTCPeerConnection(getIceConfig());
    pendingCandidates = [];

    // DataChannel principal
    dataChannel = pc.createDataChannel('control', { ordered: false });

    dataChannel.onopen = () => {
        roomSelection.style.display = 'none';
        if (adWaitingScreen) adWaitingScreen.style.display = 'none';
        status.textContent = `PILOTO CONECTADO: ${nickname}`;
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
                if (container) container.style.display = 'none';
            } else if (data.type === 'game_start') {
                isAdPlaying = false;
                status.textContent = `⚡ ENLACE ACTIVO: ${nickname}`;
                status.style.color = '#3dff8a';
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                roomSelection.style.display = 'none';
                if (container) container.style.display = 'flex';
                haptic([40, 60, 40]);
            } else if (data.type === 'game_over') {
                isAdPlaying = false;
                showThanks(data.score || 0);
            } else if (data.type === 'sfx') {
                if (isAdPlaying) return;
                if (data.sound === 'hit') haptic([60, 40, 80]);
                else if (data.sound === 'laser') haptic([30, 25, 30]);
                else if (data.sound === 'gate') haptic(35);
                else if (data.sound === 'crash') haptic(250);
            }
        } catch (e) {}
    };

    dataChannel.onclose = () => {
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (isAdWaiting) return;
        status.textContent = 'DESCONECTADO DEL JUEGO';
        status.style.color = 'orange';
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
        const isAdWaiting = adWaitingScreen && (adWaitingScreen.style.display === 'flex' || adWaitingScreen.style.display === 'block');
        if (pc.connectionState === 'failed' || (pc.connectionState === 'disconnected' && !isAdWaiting)) {
            status.textContent = 'DESCONECTADO DEL JUEGO';
            status.style.color = 'orange';
            if (thanksScreen.style.display === 'none' || thanksScreen.style.display === '') {
                if (adWaitingScreen) adWaitingScreen.style.display = 'none';
                if (container) container.style.display = 'none';
                roomSelection.style.display = 'block';
            }
        }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.send(JSON.stringify({
        type: 'offer',
        sdp: offer.sdp,
        roomId: currentRoomId
    }));
}

function showThanks(finalScore) {
    if (typeof checkAndDisplayReward === 'function') checkAndDisplayReward(finalScore, 'cybercanyon');
    container.style.display = 'none';
    roomSelection.style.display = 'none';
    thanksScreen.style.display = 'flex';

    const text = thanksScreen.querySelector('p');
    if (text) {
        text.innerHTML = `¡Gran vuelo, <strong>${nickname}</strong>!<br>Tu puntuación final fue:<br><span style="font-size: 42px; color: #3dff8a; font-weight: bold; display: block; margin: 12px 0;">${finalScore.toString().padStart(4, '0')}</span>`;
    }

    status.textContent = 'MISIÓN CONCLUIDA';
    haptic([100, 50, 150]);

    if (window._dcKeepAlive) { clearInterval(window._dcKeepAlive); window._dcKeepAlive = null; }
    if (window._sigPingInterval) { clearInterval(window._sigPingInterval); window._sigPingInterval = null; }
    if (dataChannel) dataChannel.close();
    if (pc) pc.close();
    if (socket) socket.close();
}

// ==============================================================================
// GESTIÓN DEL JOYSTICK ANALÓGICO VIRTUAL 360°
// ==============================================================================

const MAX_RADIUS = 70; // Rango máximo en píxeles
const SEND_INTERVAL = 25; // 40Hz óptimo para RPi 5
let lastSend = 0;
let lastSentKey = '';

function sendFlightInput(force = false) {
    const now = performance.now();
    const rx = Math.round(flightState.x * 100) / 100;
    const ry = Math.round(flightState.y * 100) / 100;
    const payloadKey = `${rx},${ry},${flightState.boost ? 1 : 0},${flightState.fire ? 1 : 0}`;
    if (!force && payloadKey === lastSentKey) return;
    if (force || now - lastSend >= SEND_INTERVAL) {
        if (dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify({
                x: rx,
                y: ry,
                boost: flightState.boost,
                fire: flightState.fire
            }));
            lastSentKey = payloadKey;
            lastSend = now;
        }
    }
}

function handleJoystickTouch(e, force = false) {
    const rect = joystickBase.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = e.clientX - centerX;
    const dy = e.clientY - centerY;
    const distance = Math.hypot(dx, dy);

    let normX = 0;
    let normY = 0;

    if (distance > 0) {
        const clampedDist = Math.min(distance, MAX_RADIUS);
        const angle = Math.atan2(dy, dx);

        const knobX = Math.cos(angle) * clampedDist;
        const knobY = Math.sin(angle) * clampedDist;

        joystickKnob.style.transform = `translate(${knobX}px, ${knobY}px)`;

        normX = knobX / MAX_RADIUS;
        normY = knobY / MAX_RADIUS;
    } else {
        joystickKnob.style.transform = 'translate(0px, 0px)';
    }

    flightState.x = normX;
    flightState.y = normY;
    sendFlightInput(force);
}

function resetJoystick() {
    flightState.x = 0;
    flightState.y = 0;
    flightState.activePointerId = null;
    joystickKnob.style.transform = 'translate(0px, 0px)';
    sendFlightInput(true);
}

// Eventos Pointer para el Joystick
joystickBase.addEventListener('pointerdown', (e) => {
    joystickBase.setPointerCapture(e.pointerId);
    flightState.activePointerId = e.pointerId;
    handleJoystickTouch(e, true);
    haptic(15);
});

joystickBase.addEventListener('pointermove', (e) => {
    if (flightState.activePointerId === e.pointerId) {
        handleJoystickTouch(e);
    }
});

joystickBase.addEventListener('pointerup', (e) => {
    if (flightState.activePointerId === e.pointerId) {
        resetJoystick();
    }
});

joystickBase.addEventListener('pointercancel', (e) => {
    if (flightState.activePointerId === e.pointerId) {
        resetJoystick();
    }
});

// Botón de Turbo Boost
boostBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    flightState.boost = true;
    boostBtn.classList.add('active');
    sendFlightInput(true);
    haptic(40);
});

const endBoost = (e) => {
    if (flightState.boost) {
        e.preventDefault();
        flightState.boost = false;
        boostBtn.classList.remove('active');
        sendFlightInput(true);
    }
};

boostBtn.addEventListener('pointerup', endBoost);
boostBtn.addEventListener('pointercancel', endBoost);

// Botón de Disparo
if (fireBtn) {
    fireBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        flightState.fire = true;
        fireBtn.classList.add('active');
        sendFlightInput(true);
        haptic([25, 20]);
    });

    const endFire = (e) => {
        if (flightState.fire) {
            e.preventDefault();
            flightState.fire = false;
            fireBtn.classList.remove('active');
            sendFlightInput(true);
        }
    };

    fireBtn.addEventListener('pointerup', endFire);
    fireBtn.addEventListener('pointercancel', endFire);
}

// Validación y activación del botón de Despegar
function validateNickname() {
    const raw = nicknameInput.value.trim();
    if (raw.length >= 2) {
        connectBtn.disabled = false;
        connectBtn.classList.remove('disabled');
        status.textContent = 'LISTO PARA DESPEGAR';
        status.style.color = '#3dff8a';
        return true;
    } else {
        connectBtn.disabled = true;
        connectBtn.classList.add('disabled');
        if (raw.length === 0) {
            status.textContent = 'INGRESA TU NICKNAME';
            status.style.color = '#b8e2cc';
        } else {
            status.textContent = 'MÍNIMO 2 CARACTERES';
            status.style.color = '#ffb703';
        }
        return false;
    }
}

nicknameInput.addEventListener('input', validateNickname);

connectBtn.addEventListener('click', () => {
    if (validateNickname()) {
        connectToHost();
    } else {
        nicknameInput.focus();
        nicknameInput.classList.add('input-error');
        setTimeout(() => nicknameInput.classList.remove('input-error'), 500);
        haptic([40, 30, 40]);
    }
});

nicknameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        if (validateNickname()) {
            connectToHost();
        } else {
            nicknameInput.classList.add('input-error');
            setTimeout(() => nicknameInput.classList.remove('input-error'), 500);
            haptic([40, 30, 40]);
        }
    }
});

// Inicializar estado deshabilitado
validateNickname();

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
