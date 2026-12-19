/**
 * Servidor local de cache de videos — corre en la PANTALLA (no en el VPS).
 *
 * Responsabilidades:
 *   1. Al recibir GET /api/cache/:screenId  →  sincroniza contra el servidor
 *      remoto (REMOTE_VIDEO_SERVER_URL):
 *        - Descarga los videos que están en el remoto y no existen localmente.
 *        - Elimina los videos locales que ya no existen en el remoto.
 *        - Devuelve la lista local actualizada.
 *   2. Sirve los archivos en GET /videos/:screenId/:filename  →  el navegador
 *      reproduce desde localhost, sin tocar internet.
 *
 * Uso:
 *   REMOTE_VIDEO_SERVER_URL=https://videos.myplayad.com node server.js
 *
 * Variables de entorno:
 *   REMOTE_VIDEO_SERVER_URL  URL base del servidor remoto de videos (requerido)
 *   VIDEOS_DIR               Carpeta local donde se guardan los videos
 *                            (default: ./videos)
 *   PORT                     Puerto local del servidor (default: 8090)
 */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

// ─── Configuración ───────────────────────────────────────────────────────────

const REMOTE = (process.env.REMOTE_VIDEO_SERVER_URL || '').replace(/\/$/, '');
const IS_STAGING_ENV =
    (process.env.MYPLAYAD_ENV || '').toLowerCase() === 'staging' ||
    (process.env.MYPLAYAD_ENV || '').toLowerCase() === 'dev' ||
    REMOTE.includes('dev-');
const PORTAL_BASE = (
    process.env.PORTAL_URL ||
    (IS_STAGING_ENV ? 'https://dev-portal.myplayad.com' : 'https://portal.myplayad.com')
).replace(/\/$/, '');
const VIDEOS_DIR = path.resolve(process.env.VIDEOS_DIR || path.join(__dirname, 'videos'));
const PORT = parseInt(process.env.PORT || '8090', 10);
const SCREEN_ID = process.env.SCREEN_ID;

// Tamaño del buffer para lectura de videos. Por defecto 2MB. Puedes cambiar este valor para ajustarlo a tus necesidades.
const VIDEO_BUFFER_SIZE = 10 * 1024 * 1024;

if (!REMOTE) {
    console.error('[ERROR] Debes definir la variable de entorno REMOTE_VIDEO_SERVER_URL');
    console.error('        Ejemplo: REMOTE_VIDEO_SERVER_URL=https://videos.myplayad.com node server.js');
    process.exit(1);
}

if (!SCREEN_ID) {
    console.warn('[WARN] No se ha definido la variable de entorno SCREEN_ID.');
    console.warn('       El frontend dependerá del parámetro ?screenId=... en la URL.');
}

// ─── Utilidades ──────────────────────────────────────────────────────────────

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIDEO_EXT_RE = /\.(mp4|webm|ogg)$/i;
const MIME = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg' };

function isVideo(filename) {
    return VIDEO_EXT_RE.test(filename || '');
}

async function listLocal(screenId) {
    const dir = path.join(VIDEOS_DIR, screenId);
    try {
        const files = await fs.promises.readdir(dir);
        return files.filter(isVideo).sort();
    } catch (_) {
        return [];
    }
}

// ─── Sincronización ──────────────────────────────────────────────────────────

// Evita que dos peticiones para el mismo screenId disparen dos syncs en paralelo.
const activeSyncs = new Map();

async function syncScreen(screenId) {
    if (activeSyncs.has(screenId)) {
        return activeSyncs.get(screenId);
    }

    const promise = (async () => {
        // 1. Obtener lista remota desde el Portal del entorno activo (Staging o Producción).
        // El Portal es la única fuente de verdad (incluye videos compartidos/pool).
        // Si falla la red/DNS hacia el Portal, abortar sync sin tocar el caché local.
        const listRes = await fetch(`${PORTAL_BASE}/api/public/screens/${screenId}/videos`);
        if (!listRes.ok) {
            throw new Error(`El Portal respondió ${listRes.status} al listar videos`);
        }
        const listData = await listRes.json();
        const remoteVideos = (listData.videos || []).filter(isVideo).sort();
        const remoteSet = new Set(remoteVideos.map(v => path.basename(v)));

        const screenDir = path.join(VIDEOS_DIR, screenId);
        await fs.promises.mkdir(screenDir, { recursive: true });

        // 2. Descargar los que faltan localmente
        let downloaded = 0;
        for (const filename of remoteVideos) {
            const safe = path.basename(filename);
            const dest = path.join(screenDir, safe);
            const tmp = `${dest}.part`;

            // Si ya existe, saltar
            try {
                await fs.promises.access(dest, fs.constants.F_OK);
                continue;
            } catch (_) { }

            console.log(`[sync][${screenId}] descargando: ${safe}`);
            const candidateUrls = [];
            if (filename.includes('/')) {
                const encodedRel = filename.split('/').map(encodeURIComponent).join('/');
                candidateUrls.push(`${REMOTE}/videos/${encodedRel}`);
            }
            candidateUrls.push(`${REMOTE}/videos/${screenId}/${encodeURIComponent(safe)}`);
            candidateUrls.push(`${REMOTE}/videos/pool/${encodeURIComponent(safe)}`);

            let fileRes = null;
            for (const url of candidateUrls) {
                const attempt = await fetch(url).catch(() => null);
                if (attempt && attempt.ok && attempt.body) {
                    fileRes = attempt;
                    break;
                }
            }
            if (!fileRes) {
                console.warn(`[sync][${screenId}] no se pudo descargar ${safe} (red/404)`);
                continue;
            }
            await pipeline(Readable.fromWeb(fileRes.body), fs.createWriteStream(tmp));
            
            console.log(`[sync][${screenId}] optimizando video ligero (640p @ 24fps) para RPi 5: ${safe}`);
            try {
                const tmpConverted = `${dest}.converted.part`;
                await execPromise(`ffmpeg -y -i "${tmp}" -vf "scale='min(640,iw)':'min(640,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2" -r 24 -c:v libx264 -preset ultrafast -crf 28 -movflags +faststart -c:a copy -f mp4 "${tmpConverted}"`);
                await fs.promises.rename(tmpConverted, dest);
                await fs.promises.unlink(tmp).catch(() => {});
                console.log(`[sync][${screenId}] transcodificación exitosa: ${safe}`);
            } catch (err) {
                console.error(`[sync][${screenId}] error en ffmpeg para ${safe}:`, err.message);
                // Fallback a renombrar el original si falla ffmpeg
                await fs.promises.rename(tmp, dest);
            }
            downloaded += 1;
        }

        // 3. Eliminar los que ya no están en el remoto (a menos que se indique preservar)
        let removed = 0;
        if (process.env.PRESERVE_LOCAL_VIDEOS !== 'true') {
            const localFiles = await fs.promises.readdir(screenDir).catch(() => []);
            for (const filename of localFiles) {
                if (!isVideo(filename)) continue;
                if (remoteSet.has(filename)) continue;
                await fs.promises.unlink(path.join(screenDir, filename));
                console.log(`[sync][${screenId}] eliminado: ${filename}`);
                removed += 1;
            }
        } else {
            console.log(`[sync][${screenId}] PRESERVE_LOCAL_VIDEOS activo: conservando videos locales`);
        }

        // 4. Devolver lista local (debe coincidir con remota tras sync)
        const videos = await listLocal(screenId);
        return { screenId, videos, downloaded, removed };
    })();

    activeSyncs.set(screenId, promise);
    try {
        return await promise;
    } finally {
        activeSyncs.delete(screenId);
    }
}

// ─── Auto-Sync ───────────────────────────────────────────────────────────────

const mqtt = require('mqtt');

/**
 * Obtiene el serial único de hardware de la Raspberry Pi (CPU / Device Tree).
 * Nunca se guarda ninguna contraseña MQTT en la MicroSD.
 */
function getHardwareSerial() {
    const candidates = [
        () => fs.readFileSync('/sys/firmware/devicetree/base/serial-number', 'utf8').replace(/\0/g, '').trim(),
        () => {
            const cpu = fs.readFileSync('/proc/cpuinfo', 'utf8');
            const m = cpu.match(/^Serial\s*:\s*([0-9a-fA-F]+)/m);
            return m ? m[1].trim() : '';
        },
        () => fs.readFileSync('/etc/machine-id', 'utf8').trim().slice(0, 32),
    ];
    for (const readFn of candidates) {
        try {
            const val = readFn();
            if (val && val.length >= 6) return val;
        } catch (_) {}
    }
    return `dev-${os.hostname().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32) || 'unknown'}`;
}

/**
 * Solicita credenciales MQTT efímeras en RAM al Portal (Zero-Trust).
 * Nunca se escriben en disco ni en /boot/firmware/config.txt.
 */
function getLocalHubVersion() {
    try {
        const vPath = path.join(__dirname, 'version.json');
        if (fs.existsSync(vPath)) {
            const parsed = JSON.parse(fs.readFileSync(vPath, 'utf8'));
            if (parsed && parsed.version) return String(parsed.version).replace(/^v/i, '');
        }
    } catch (_) {}
    return null;
}

async function fetchZeroTrustMqttCreds(screenId, hardwareSerial) {
    const endpoint = `${PORTAL_BASE}/api/kiosk/mqtt-auth`;
    const hubVersion = getLocalHubVersion();
    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenId, hardwareSerial, hubVersion }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${data.error || 'Error de autenticación MQTT'}`);
    }
    return {
        url: data.url || (REMOTE.replace(/^http/, 'ws') + '/mqtt'),
        username: data.username || '',
        password: data.password || '',
    };
}

if (SCREEN_ID) {
    const hardwareSerial = getHardwareSerial();
    console.log(`[mqtt] Iniciando conexión Zero-Trust (HW: ${hardwareSerial.slice(0, 4)}***${hardwareSerial.slice(-4)})...`);

    const connectMqttClient = (mqttUrl, mqttUser, mqttPass) => {
        const mqttOpts = {
            clientId: `screen_${SCREEN_ID}_${Math.random().toString(16).slice(2, 10)}`,
            will: {
                topic: `screens/${SCREEN_ID}/status`,
                payload: 'offline',
                qos: 1,
                retain: true
            }
        };
        if (mqttUser) {
            mqttOpts.username = mqttUser;
            mqttOpts.password = mqttPass || '';
        }
        const client = mqtt.connect(mqttUrl, mqttOpts);

    client.on('connect', () => {
        console.log('[mqtt] Conectado exitosamente al broker MQTT');
        // Reportar como online con retain: true
        client.publish(`screens/${SCREEN_ID}/status`, 'online', { qos: 1, retain: true });

        // Reportar información de la consola física con retain: true
        try {
            const consoleUser = process.env.USER || (os.userInfo ? os.userInfo().username : 'consola');
            client.publish(`screens/${SCREEN_ID}/info`, JSON.stringify({
                consoleId: consoleUser,
                hostname: os.hostname(),
                arch: os.arch(),
                uptime: os.uptime(),
                hubVersion: getLocalHubVersion()
            }), { qos: 1, retain: true });
        } catch (e) {
            console.warn('[mqtt] No se pudo enviar info de consola:', e.message);
        }

        // Suscribirse al topic de sincronización e identificar
        client.subscribe(`screens/${SCREEN_ID}/sync`, { qos: 1 });
        client.subscribe(`screens/${SCREEN_ID}/identify`, { qos: 1 });
        // Suscribirse a comandos de actualización (individual y broadcast)
        client.subscribe(`screens/${SCREEN_ID}/commands`, { qos: 1 });
        client.subscribe(`screens/${SCREEN_ID}/update`, { qos: 1 });
        client.subscribe(`screens/broadcast/commands`, { qos: 1 });
        client.subscribe(`screens/broadcast/update`, { qos: 1 });
    });

    client.on('message', async (topic, message) => {
        if (topic === `screens/${SCREEN_ID}/sync`) {
            console.log('[mqtt] Recibida alerta de sincronización del portal');
            // Broadcast a los clientes SSE conectados
            sseClients.forEach(client => {
                client.write(`data: sync\n\n`);
            });
            // Opcionalmente forzar una sincronización local inmediata también
            syncScreen(SCREEN_ID).catch(err => console.error('[sync] error on alert:', err.message));
        } else if (topic === `screens/${SCREEN_ID}/identify`) {
            console.log('[mqtt] Recibida alerta de identificación del portal');
            sseClients.forEach(client => {
                client.write(`data: identify\n\n`);
            });
        } else if (
            topic === `screens/${SCREEN_ID}/commands` ||
            topic === `screens/${SCREEN_ID}/update` ||
            topic === `screens/broadcast/commands` ||
            topic === `screens/broadcast/update`
        ) {
            let payload = {};
            try {
                payload = JSON.parse(message.toString());
            } catch (_) {
                payload = { action: 'UPDATE_SOFTWARE' };
            }

            if (payload.action === 'UPDATE_SOFTWARE' || topic.endsWith('/update')) {
                console.log(`[mqtt] [OTA] Comando de actualización recibido desde el portal (${topic})`);

                // Notificar a pantallas conectadas
                sseClients.forEach(c => {
                    c.write(`data: updating\n\n`);
                });

                client.publish(`screens/${SCREEN_ID}/status`, 'updating', { qos: 1 });

                try {
                    const updateScriptPath = path.join(__dirname, 'update.sh');
                    let stdoutResult = '';
                    if (fs.existsSync(updateScriptPath)) {
                        console.log(`[mqtt] [OTA] Ejecutando ${updateScriptPath}...`);
                        const { stdout, stderr } = await execPromise(`bash "${updateScriptPath}"`, { timeout: 90000 });
                        stdoutResult = stdout || '';
                        console.log('[mqtt] [OTA] Resultado update.sh:\n', stdoutResult);
                        if (stderr) console.warn('[mqtt] [OTA] Stderr update.sh:', stderr);
                    } else {
                        console.log('[mqtt] [OTA] update.sh no encontrado, ejecutando git reset directo...');
                        const { stdout } = await execPromise('git fetch origin main && git reset --hard origin/main', { timeout: 45000 });
                        stdoutResult = stdout || '';
                    }

                    // Invalidar caché de versión para que el reload entregue el nuevo commit
                    cachedGitInfo = null;

                    // Reportar éxito al broker MQTT
                    client.publish(`screens/${SCREEN_ID}/status`, 'online', { qos: 1, retain: true });
                    client.publish(`screens/${SCREEN_ID}/update_ack`, JSON.stringify({
                        screenId: SCREEN_ID,
                        status: 'success',
                        output: stdoutResult.slice(-200),
                        timestamp: Date.now()
                    }), { qos: 1 });

                    // Notificar al navegador para refrescar
                    sseClients.forEach(c => {
                        c.write(`data: updated\n\n`);
                    });

                    console.log('[mqtt] [OTA] Actualización completada con éxito.');
                } catch (err) {
                    console.error('[mqtt] [OTA] Error ejecutando actualización:', err.message);
                    client.publish(`screens/${SCREEN_ID}/status`, 'online', { qos: 1, retain: true });
                    client.publish(`screens/${SCREEN_ID}/update_ack`, JSON.stringify({
                        screenId: SCREEN_ID,
                        status: 'error',
                        error: err.message,
                        timestamp: Date.now()
                    }), { qos: 1 });
                }
            } else if (payload.action === 'POWER_OFF' || payload.action === 'DISPLAY_OFF') {
                console.log(`[mqtt] [POWER] Apagando pantalla / TV (${topic})`);
                sseClients.forEach(c => c.write(`data: power_off\n\n`));
                try {
                    const powerScriptPath = path.join(__dirname, 'power.sh');
                    if (fs.existsSync(powerScriptPath)) {
                        await execPromise(`bash "${powerScriptPath}" off`, { timeout: 15000 });
                    }
                    client.publish(`screens/${SCREEN_ID}/display_status`, 'OFF', { qos: 1, retain: true });
                    console.log('[mqtt] [POWER] Pantalla puesta en modo reposo.');
                } catch (err) {
                    console.error('[mqtt] [POWER] Error apagando display:', err.message);
                }
            } else if (payload.action === 'POWER_ON' || payload.action === 'DISPLAY_ON') {
                console.log(`[mqtt] [POWER] Encendiendo pantalla / TV (${topic})`);
                sseClients.forEach(c => c.write(`data: power_on\n\n`));
                try {
                    const powerScriptPath = path.join(__dirname, 'power.sh');
                    if (fs.existsSync(powerScriptPath)) {
                        await execPromise(`bash "${powerScriptPath}" on`, { timeout: 15000 });
                    }
                    client.publish(`screens/${SCREEN_ID}/display_status`, 'ON', { qos: 1, retain: true });
                    console.log('[mqtt] [POWER] Pantalla encendida exitosamente.');
                } catch (err) {
                    console.error('[mqtt] [POWER] Error encendiendo display:', err.message);
                }
            } else if (payload.action === 'REBOOT') {
                console.log(`[mqtt] [POWER] Reiniciando la pantalla (${topic})`);
                try {
                    const powerScriptPath = path.join(__dirname, 'power.sh');
                    if (fs.existsSync(powerScriptPath)) {
                        await execPromise(`bash "${powerScriptPath}" reboot`, { timeout: 10000 });
                    } else {
                        await execPromise('sudo reboot', { timeout: 10000 });
                    }
                } catch (err) {
                    console.error('[mqtt] [POWER] Error reiniciando:', err.message);
                }
            } else if (payload.action === 'SET_ORIENTATION' || payload.action === 'ROTATE') {
                const targetOrientation = payload.orientation || (payload.rotation === 0 ? 'LANDSCAPE' : 'PORTRAIT');
                const { orientation: normOrient } = normalizeOrientationValue(targetOrientation);
                console.log(`[mqtt] [ROTATE] Comando de orientación instantánea recibido: ${normOrient} (${topic})`);

                // 1. Girar INMEDIATAMENTE en el navegador vía SSE (<100ms, sin reiniciar ni depender de sudo)
                for (const res of sseClients) {
                    try { res.write(`data: orientation:${normOrient}\n\n`); } catch (_) {}
                }
                client.publish(`screens/${SCREEN_ID}/orientation_status`, normOrient, { qos: 1, retain: true });
            } else if (payload.action === 'SET_VOLUME') {
                const rawVol = Number(payload.volume);
                const rawPrev = Number(payload.previousVolume);
                const targetVol = Number.isFinite(rawVol) ? Math.max(0, Math.min(100, Math.round(rawVol))) : 50;
                const prevVol = Number.isFinite(rawPrev) ? Math.max(0, Math.min(100, Math.round(rawPrev))) : targetVol;
                console.log(`[mqtt] [VOLUME] Ajustando volumen TV: ${prevVol}% -> ${targetVol}% (${topic})`);

                // 1. Notificar inmediatamente al navegador (video + juego) vía SSE
                for (const res of sseClients) {
                    try { res.write(`data: volume:${targetVol}\n\n`); } catch (_) {}
                }

                // 2. Ejecutar HDMI-CEC + ajuste de volumen digital del sistema en el Hub
                try {
                    const volumeScriptPath = path.join(__dirname, 'volume.sh');
                    if (fs.existsSync(volumeScriptPath)) {
                        await execPromise(`bash "${volumeScriptPath}" ${targetVol} ${prevVol}`, { timeout: 12000 });
                    }
                } catch (err) {
                    console.error('[mqtt] [VOLUME] Error ejecutando volume.sh:', err.message);
                }
            } else if (payload.action === 'CEC_VOLUME') {
                const cecAction = payload.cecAction === 'down' || payload.cecAction === 'mute' ? payload.cecAction : 'up';
                const rawSteps = Number(payload.steps);
                const steps = Number.isFinite(rawSteps) ? Math.max(1, Math.min(15, Math.round(rawSteps))) : 1;
                console.log(`[mqtt] [VOLUME] Comando directo HDMI-CEC: ${cecAction} x${steps} (${topic})`);

                // Mantener navegador al 100% digital para que el TV controle el rango 0-100% real
                for (const res of sseClients) {
                    try { res.write(`data: volume:100\n\n`); } catch (_) {}
                }

                try {
                    const volumeScriptPath = path.join(__dirname, 'volume.sh');
                    if (fs.existsSync(volumeScriptPath)) {
                        await execPromise(`bash "${volumeScriptPath}" cec ${cecAction} ${steps}`, { timeout: 15000 });
                    }
                } catch (err) {
                    console.error('[mqtt] [VOLUME] Error ejecutando volume.sh cec:', err.message);
                }
            } else if (payload.action === 'WIFI_SCAN') {
                console.log(`[mqtt] [WIFI] Solicitud de escaneo Wi-Fi recibida (${topic})`);
                scanAndReportWifi({ rescan: true, mqttClient: client })
                    .then((res) => console.log(`[mqtt] [WIFI] Escaneo completado: ${res.wifiNetworks.length} redes reportadas`))
                    .catch((err) => console.error('[mqtt] [WIFI] Error escaneando redes:', err.message));
            } else if (payload.action === 'APPLY_WIFI_KEY' && payload.keyPayload) {
                console.log(`[mqtt] [WIFI] Llave Wi-Fi cifrada recibida por MQTT (${topic})`);
                const tmpKeyPath = '/tmp/myplayad-wifi-mqtt.key';
                const wifiApplyPath = path.join(__dirname, 'wifi-key-apply.js');
                try {
                    fs.writeFileSync(tmpKeyPath, String(payload.keyPayload), { mode: 0o600 });
                    const cmd = `sudo -n SCREEN_ID="${SCREEN_ID}" node "${wifiApplyPath}" --file "${tmpKeyPath}" 2>&1 || SCREEN_ID="${SCREEN_ID}" node "${wifiApplyPath}" --file "${tmpKeyPath}" 2>&1`;
                    const { stdout } = await execPromise(cmd, { timeout: 35000 });
                    console.log(`[mqtt] [WIFI] Llave aplicada exitosamente:\n${stdout}`);
                    client.publish(
                        `screens/${SCREEN_ID}/wifi_status`,
                        JSON.stringify({ ok: true, appliedVia: 'mqtt', timestamp: Date.now() }),
                        { qos: 1 }
                    );
                    // Reportar de inmediato la nueva red conectada al Portal
                    setTimeout(() => {
                        scanAndReportWifi({ rescan: true, mqttClient: client }).catch(() => {});
                    }, 3000);
                } catch (err) {
                    console.error('[mqtt] [WIFI] Error aplicando llave Wi-Fi:', err.message);
                    client.publish(
                        `screens/${SCREEN_ID}/wifi_status`,
                        JSON.stringify({ ok: false, error: err.message, timestamp: Date.now() }),
                        { qos: 1 }
                    );
                } finally {
                    try { if (fs.existsSync(tmpKeyPath)) fs.unlinkSync(tmpKeyPath); } catch (_) {}
                }
            }
        }
    });

        client.on('error', (err) => {
            console.error('[mqtt] Error de conexión:', err.message);
        });
    };

    const bootstrapZeroTrustMqtt = async (attempt = 1) => {
        // Si se inyectaron por env (pruebas locales), usarlas directamente
        if (process.env.MQTT_USER && process.env.MQTT_PASS) {
            connectMqttClient(REMOTE.replace(/^http/, 'ws') + '/mqtt', process.env.MQTT_USER, process.env.MQTT_PASS);
            return;
        }
        try {
            const creds = await fetchZeroTrustMqttCreds(SCREEN_ID, hardwareSerial);
            console.log('[mqtt] Credenciales Zero-Trust recibidas en RAM correctamente');
            connectMqttClient(creds.url, creds.username, creds.password);
        } catch (err) {
            const delayMs = Math.min(30000, 5000 * attempt);
            console.error(`[mqtt] Error Zero-Trust (intento ${attempt}): ${err.message}. Reintentando en ${delayMs / 1000}s...`);
            setTimeout(() => bootstrapZeroTrustMqtt(attempt + 1), delayMs);
        }
    };

    bootstrapZeroTrustMqtt();

    // Sincronizar automáticamente cada 5 minutos
    const SYNC_INTERVAL = 5 * 60 * 1000;
    setInterval(() => {
        console.log(`[auto-sync] Iniciando sincronización en segundo plano para ${SCREEN_ID}...`);
        syncScreen(SCREEN_ID).catch(err => console.error('[auto-sync] error:', err.message));
    }, SYNC_INTERVAL);

    // Ejecutar una vez al inicio
    setTimeout(() => {
        syncScreen(SCREEN_ID).catch(err => console.error('[auto-sync] error:', err.message));
    }, 2000);
}

// ─── SSE (Server-Sent Events) para el Frontend ───────────────────────────────
const sseClients = new Set();

function normalizeOrientationValue(targetOrientation) {
    const val = String(targetOrientation || '').trim().toUpperCase();
    if (val === 'LANDSCAPE' || val === 'HORIZONTAL' || val === '0' || val === 'NORMAL') {
        return { orientation: 'LANDSCAPE', rotVal: '0' };
    }
    if (val === 'LANDSCAPE_INVERTED' || val === 'HORIZONTAL_INVERTED' || val === '180') {
        return { orientation: 'LANDSCAPE_INVERTED', rotVal: '180' };
    }
    if (val === 'PORTRAIT_INVERTED' || val === 'VERTICAL_INVERTED' || val === '270' || val === 'INVERTED') {
        return { orientation: 'PORTRAIT_INVERTED', rotVal: '270' };
    }
    return { orientation: 'PORTRAIT', rotVal: '90' };
}

/**
 * Aplica rotación de pantalla en caliente y persiste en config.txt y cmdline.txt
 */
async function applyRotation(targetOrientation) {
    const { orientation: normOrientation, rotVal } = normalizeOrientationValue(targetOrientation);

    const rotateScriptPath = path.join(__dirname, 'rotate.sh');
    const pyScriptPath = path.join(__dirname, 'set_rotation.py');
    const logs = [];

    // 1. Ejecutar set_rotation.py con sudo (o python directo) para actualizar config.txt sin problemas de VFAT
    if (fs.existsSync(pyScriptPath)) {
        try {
            const pyRes = await execPromise(`sudo python3 "${pyScriptPath}" "${rotVal}" 2>&1 || python3 "${pyScriptPath}" "${rotVal}" 2>&1`, { timeout: 12000 });
            logs.push(`[set_rotation.py] ${pyRes.stdout || ''}`);
        } catch (pyErr) {
            logs.push(`[set_rotation.py error] ${pyErr.message}`);
        }
    }

    // 2. Ejecutar rotate.sh para aplicar en caliente sobre Wayland (wlr-randr y kanshi)
    if (fs.existsSync(rotateScriptPath)) {
        try {
            const shRes = await execPromise(`sudo bash "${rotateScriptPath}" "${normOrientation}" 2>&1 || bash "${rotateScriptPath}" "${normOrientation}" 2>&1`, { timeout: 25000 });
            logs.push(`[rotate.sh] ${shRes.stdout || ''}`);
        } catch (shErr) {
            logs.push(`[rotate.sh error] ${shErr.message}`);
        }
    } else {
        const rot = isLandscape ? 'normal' : '90';
        try {
            await execPromise(`wlr-randr --output HDMI-A-1 --transform ${rot} 2>/dev/null || true`, { timeout: 10000 });
        } catch (_) {}
    }

    // Notificar a los navegadores locales conectados (SSE)
    sseClients.forEach(c => {
        try { c.write(`data: rotate\n\n`); } catch (_) {}
    });

    return {
        orientation: normOrientation,
        rotation: isLandscape ? 0 : 90,
        output: logs.join('\n')
    };
}

let cachedGitInfo = null;
/**
 * Obtiene la versión actual (secuencia alfanumérica v1.1, v1.2 y commit)
 */
async function getSystemVersionInfo() {
    if (cachedGitInfo && Date.now() - cachedGitInfo.timestamp < 15000) {
        return cachedGitInfo;
    }
    let version = 'v1.1';
    let commit = '';
    let commitDate = '';
    let branch = 'main';

    // 1. Obtener versión legible desde version.json o package.json
    try {
        const vInfo = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8'));
        if (vInfo.version) version = vInfo.version.startsWith('v') ? vInfo.version : `v${vInfo.version}`;
        if (vInfo.commit) commit = vInfo.commit;
        if (vInfo.commitDate) commitDate = vInfo.commitDate;
        if (vInfo.branch) branch = vInfo.branch;
    } catch (_) {
        try {
            const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
            if (pkg.version) version = pkg.version.startsWith('v') ? pkg.version : `v${pkg.version}`;
        } catch (_) {}
    }

    // 2. Complementar con datos de Git si están disponibles
    try {
        let gitCwd = __dirname;
        if (!fs.existsSync(path.join(gitCwd, '.git')) && fs.existsSync(path.join(path.dirname(gitCwd), '.git'))) {
            gitCwd = path.dirname(gitCwd);
        }
        const { stdout: hash } = await execPromise('git rev-parse --short HEAD', { cwd: gitCwd, timeout: 3000 });
        commit = hash.trim();
        const { stdout: date } = await execPromise('git log -1 --format="%cs"', { cwd: gitCwd, timeout: 3000 });
        commitDate = date.trim();
        const { stdout: b } = await execPromise('git rev-parse --abbrev-ref HEAD', { cwd: gitCwd, timeout: 3000 });
        branch = b.trim();
    } catch (_) {}

    cachedGitInfo = {
        version: version || 'v1.1',
        commit,
        commitDate,
        branch,
        versionStr: version || 'v1.1',
        timestamp: Date.now()
    };
    return cachedGitInfo;
}


// ─── HTTP Server ─────────────────────────────────────────────────────────────

const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Access-Control-Request-Private-Network, Range, Accept-Ranges');

    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.method !== 'GET') { res.writeHead(405); res.end('Method Not Allowed'); return; }

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const parts = url.pathname.split('/').filter(Boolean);

    // GET /api/config
    // Devuelve la configuración inicial al frontend (incluyendo orientación leída de config.txt y versión de software)
    if (parts[0] === 'api' && parts[1] === 'config') {
        const bootCfgPath = fs.existsSync('/boot/firmware/config.txt')
            ? '/boot/firmware/config.txt'
            : (fs.existsSync('/boot/config.txt') ? '/boot/config.txt' : null);
        let currentRotate = '90';
        if (bootCfgPath) {
            try {
                const content = fs.readFileSync(bootCfgPath, 'utf8');
                const match = content.match(/^[ \t]*#?[ \t]*SCREEN_ROTATE[ \t]*=[ \t]*([0-9a-zA-Z]+)/m);
                if (match) currentRotate = match[1];
            } catch (_) {}
        }
        const { orientation: currentOrientation, rotVal: currentRotVal } = normalizeOrientationValue(currentRotate);
        const currentRotNum = parseInt(currentRotVal, 10) || 0;

        // Leer rotación física actual del kernel (/proc/cmdline) para que el navegador calcule el ángulo relativo exacto
        let kernelRotation = null;
        try {
            const procCmd = fs.readFileSync('/proc/cmdline', 'utf8');
            const mRot = procCmd.match(/rotate=(\d+)/);
            if (mRot) kernelRotation = parseInt(mRot[1], 10);
        } catch (_) {}

        getSystemVersionInfo().then(versionInfo => {
            if (!res.headersSent) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    screenId: SCREEN_ID || null,
                    orientation: currentOrientation,
                    rotation: currentRotNum,
                    kernelRotation,
                    version: versionInfo.version || 'v1.1',
                    commit: versionInfo.commit,
                    commitDate: versionInfo.commitDate,
                    branch: versionInfo.branch
                }));
            }
        }).catch(() => {
            if (!res.headersSent) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    screenId: SCREEN_ID || null,
                    orientation: currentOrientation,
                    rotation: currentRotNum,
                    kernelRotation,
                    version: 'v1.1'
                }));
            }
        });
        return;
    }

    // GET /api/version
    // Devuelve metadatos del commit y versión instalada
    if (parts[0] === 'api' && parts[1] === 'version') {
        getSystemVersionInfo().then(versionInfo => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(versionInfo));
        }).catch(err => {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
        });
        return;
    }

    // GET /api/rotate?orientation=PORTRAIT|LANDSCAPE
    // Ejecuta la rotación de pantalla en caliente y actualiza config.txt
    if (parts[0] === 'api' && parts[1] === 'rotate') {
        const targetOrientation = url.searchParams.get('orientation') || 'PORTRAIT';
        console.log(`[http] [ROTATE] Solicitud de cambio de orientación: ${targetOrientation}`);
        applyRotation(targetOrientation)
            .then(result => {
                console.log('[http] [ROTATE] Resultado:\n', result.output);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, ...result }));
            })
            .catch(err => {
                console.error('[http] [ROTATE] Error ejecutando applyRotation:', err.message);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: err.message }));
            });
        return;
    }

    // GET /api/sync-stream
    // Server-Sent Events endpoint for real-time notifications
    if (parts[0] === 'api' && parts[1] === 'sync-stream') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*'
        });

        // Enviar evento de conexión inicial (keep-alive)
        res.write(': connected\n\n');

        sseClients.add(res);
        console.log(`[sse] Cliente conectado (Total: ${sseClients.size})`);

        req.on('close', () => {
            sseClients.delete(res);
            console.log(`[sse] Cliente desconectado (Total: ${sseClients.size})`);
        });
        return;
    }

    // GET /api/cache/:screenId
    // Sincroniza contra el remoto y devuelve la playlist local actualizada.
    if (parts[0] === 'api' && parts[1] === 'cache' && parts[2]) {
        const screenId = parts[2];
        if (!GUID_RE.test(screenId)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'screenId inválido' }));
            return;
        }
        syncScreen(screenId)
            .then(result => {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(result));
            })
            .catch(err => {
                console.error(`[cache][${screenId}] error:`, err.message);
                res.writeHead(502, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Error sincronizando videos', detail: err.message, videos: [] }));
            });
        return;
    }

    // GET /api/videos/:screenId
    // Devuelve la playlist local sin sincronizar (para consultas rápidas).
    if (parts[0] === 'api' && parts[1] === 'videos' && parts[2]) {
        const screenId = parts[2];
        if (!GUID_RE.test(screenId)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'screenId inválido' }));
            return;
        }
        listLocal(screenId).then(videos => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ screenId, videos }));
        });
        return;
    }

    // GET /videos/:screenId/:filename
    // Sirve el archivo de video desde disco local con soporte de Range (seek).
    if (parts[0] === 'videos' && parts[1] && parts[2]) {
        const screenId = parts[1];
        const filename = path.basename(parts[2]);
        if (!GUID_RE.test(screenId) || !isVideo(filename)) {
            res.writeHead(400); res.end('Petición inválida'); return;
        }
        const filePath = path.join(VIDEOS_DIR, screenId, filename);
        fs.stat(filePath, (err, stat) => {
            if (err) { res.writeHead(404); res.end('No encontrado'); return; }

            const mime = MIME[path.extname(filename).toLowerCase()] || 'application/octet-stream';
            const range = req.headers.range;

            if (range) {
                const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
                const start = parseInt(startStr, 10);
                const end = endStr ? parseInt(endStr, 10) : stat.size - 1;
                const chunk = end - start + 1;
                res.writeHead(206, {
                    'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                    'Accept-Ranges': 'bytes',
                    'Content-Length': chunk,
                    'Content-Type': mime,
                    'Cache-Control': 'public, max-age=31536000',
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Private-Network': 'true'
                });
                fs.createReadStream(filePath, { start, end, highWaterMark: VIDEO_BUFFER_SIZE }).pipe(res);
            } else {
                res.writeHead(200, {
                    'Content-Length': stat.size,
                    'Content-Type': mime,
                    'Cache-Control': 'public, max-age=31536000',
                    'Accept-Ranges': 'bytes',
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Private-Network': 'true'
                });
                fs.createReadStream(filePath, { highWaterMark: VIDEO_BUFFER_SIZE }).pipe(res);
            }
        });
        return;
    }

    // Serve local game files (e.g. /games/snake/ or /games/snake/index.html, /games/snake/style.css, etc.)
    if (parts[0] === 'games' && parts[1]) {
        const slug = parts[1];
        const subPath = parts.slice(2).join('/') || 'index.html';
        const gamesRoot = path.resolve(__dirname, '..', 'games');
        const filePath = path.resolve(gamesRoot, slug, 'game', subPath);
        
        // Prevent path traversal
        if (!filePath.startsWith(gamesRoot)) {
            res.writeHead(403); res.end('Forbidden'); return;
        }

        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(404); res.end('Game file not found'); return;
            }
            const ext = path.extname(filePath).toLowerCase();
            const mimeType = ext === '.css' ? 'text/css' :
                             ext === '.js' ? 'application/javascript' :
                             ext === '.html' ? 'text/html' :
                             ext === '.png' ? 'image/png' :
                             ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' :
                             ext === '.svg' ? 'image/svg+xml' :
                             ext === '.json' ? 'application/json' : 'application/octet-stream';
            res.writeHead(200, { 'Content-Type': mimeType, 'Cache-Control': 'no-cache, no-store, must-revalidate' });
            res.end(data);
        });
        return;
    }

    // Serve frontend files (index.html, style.css, main.js)
    if (parts.length === 0 || parts[0] === 'index.html' || parts[0] === 'style.css' || parts[0] === 'main.js') {
        const file = parts.length === 0 ? 'index.html' : parts[0];
        const filePath = path.join(__dirname, 'frontend', file);
        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(404);
                res.end('Not found');
                return;
            }
            const mimeType = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html';
            res.writeHead(200, { 'Content-Type': mimeType, 'Cache-Control': 'no-cache, no-store, must-revalidate' });
            res.end(data);
        });
        return;
    }

    res.writeHead(404); res.end('Not found');
});

/**
 * Escanea redes Wi-Fi cercanas con nmcli (habilitando la radio si estaba apagada),
 * las publica por MQTT en screens/<id>/wifi_networks y las reporta al Portal.
 */
async function scanAndReportWifi({ rescan = false, mqttClient = null } = {}) {
    const emptyResult = { wifiCurrentSsid: '', wifiSignal: null, wifiNetworks: [] };
    if (!SCREEN_ID) return emptyResult;

    const isStagingEnv =
        (process.env.MYPLAYAD_ENV || '').toLowerCase() === 'staging' ||
        (process.env.MYPLAYAD_ENV || '').toLowerCase() === 'dev' ||
        REMOTE.includes('dev-');
    const portalBase = (
        process.env.PORTAL_URL ||
        (isStagingEnv ? 'https://dev-portal.myplayad.com' : 'https://portal.myplayad.com')
    ).replace(/\/$/, '');

    // Si el adaptador Wi-Fi está apagado (común cuando el Hub usa cable Ethernet), encender la radio para escanear
    try {
        const { stdout: radioOut } = await execPromise('nmcli radio wifi', { timeout: 5000 });
        if ((radioOut || '').trim().toLowerCase() === 'disabled') {
            await execPromise('sudo -n nmcli radio wifi on', { timeout: 5000 });
            await new Promise((r) => setTimeout(r, 2500));
            rescan = true;
        }
    } catch (_) {
        // Ignorar si no tiene sudo o nmcli radio no responde
    }

    const rescanFlag = rescan ? 'yes' : 'auto';
    let stdout = '';
    try {
        const res = await execPromise(
            `nmcli -t -f ACTIVE,SSID,SIGNAL,SECURITY dev wifi list --rescan ${rescanFlag}`,
            { timeout: 12000 }
        );
        stdout = res.stdout || '';
    } catch (_) {
        // Fallback sin rescan si el driver estaba ocupado escaneando
        const res = await execPromise(
            'nmcli -t -f ACTIVE,SSID,SIGNAL,SECURITY dev wifi list --rescan no',
            { timeout: 8000 }
        );
        stdout = res.stdout || '';
    }

    let wifiCurrentSsid = '';
    let wifiSignal = null;
    const seen = new Map();

    for (const line of stdout.split('\n')) {
        if (!line.trim()) continue;
        // nmcli -t escapa ':' con '\:', separar respetando escapes
        const parts = line.split(/(?<!\\):/).map((p) => p.replace(/\\:/g, ':'));
        const [active, ssid, signalStr, security] = parts;
        const cleanSsid = (ssid || '').trim();
        if (!cleanSsid) continue;
        const sig = parseInt(signalStr || '0', 10) || 0;

        if (active === 'yes') {
            wifiCurrentSsid = cleanSsid;
            wifiSignal = sig;
        }
        const prev = seen.get(cleanSsid);
        if (!prev || sig > prev.signal) {
            seen.set(cleanSsid, {
                ssid: cleanSsid,
                signal: sig,
                security: (security || '').trim(),
            });
        }
    }

    const wifiNetworks = Array.from(seen.values())
        .sort((a, b) => b.signal - a.signal)
        .slice(0, 25);

    const payload = {
        screenId: SCREEN_ID,
        consoleId: os.hostname(),
        wifiCurrentSsid,
        wifiSignal,
        wifiNetworks,
        scannedAt: new Date().toISOString(),
    };

    if (mqttClient && mqttClient.connected) {
        try {
            mqttClient.publish(`screens/${SCREEN_ID}/wifi_networks`, JSON.stringify(payload), {
                qos: 1,
                retain: true,
            });
        } catch (_) {}
    }

    await fetch(`${portalBase}/api/public/screens/${SCREEN_ID}/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    return { wifiCurrentSsid, wifiSignal, wifiNetworks };
}

server.listen(PORT, '127.0.0.1', () => {
    console.log(`[screen-server] escuchando en http://localhost:${PORT}`);
    console.log(`[screen-server] videos dir:    ${VIDEOS_DIR}`);
    console.log(`[screen-server] remote source: ${REMOTE}`);
    console.log(`[screen-server] screen ID:     ${SCREEN_ID || 'No definido (usar URL param)'}`);

    // Asegurar encendido del televisor (HDMI-CEC) al arrancar el servidor Node
    (async () => {
        try {
            const powerScriptPath = path.join(__dirname, 'power.sh');
            if (fs.existsSync(powerScriptPath)) {
                console.log('[power] Asegurando encendido de TV (HDMI-CEC) al arrancar el servidor...');
                await execPromise(`bash "${powerScriptPath}" on`, { timeout: 15000 });
                console.log('[power] TV encendido correctamente en boot.');
            }
        } catch (err) {
            console.warn('[power] Aviso al encender TV en boot:', err.message);
        }
    })();

    // Reportar telemetría Wi-Fi (red actual, señal y redes cercanas) al Portal cada 60s
    if (SCREEN_ID) {
        const runPeriodicWifiTelemetry = () => {
            scanAndReportWifi({ rescan: false }).catch(() => {});
        };
        setTimeout(runPeriodicWifiTelemetry, 5000);
        setInterval(runPeriodicWifiTelemetry, 60000);
    }
});

server.on('error', err => {
    console.error('[screen-server] error fatal:', err.message);
    process.exit(1);
});
