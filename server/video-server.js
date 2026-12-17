const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

function verifySignedUploadToken(token, expectedScreenId, secret) {
    if (!token || typeof token !== 'string' || !secret) return false;
    // 1. Compatibilidad directa backend-to-backend (tiempo constante)
    const tokenBuf = Buffer.from(token, 'utf8');
    const secretBuf = Buffer.from(secret, 'utf8');
    if (tokenBuf.length === secretBuf.length && crypto.timingSafeEqual(tokenBuf, secretBuf)) {
        return true;
    }
    // 2. Token efímero HMAC-SHA256 firmado por el Portal: "<screenId>.<expMs>.<hmacHex>"
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [tokenScreenId, expStr, sigHex] = parts;
    if (!tokenScreenId || tokenScreenId !== expectedScreenId) return false;
    const expMs = Number(expStr);
    if (!Number.isFinite(expMs) || Date.now() > expMs) return false;

    const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(`${tokenScreenId}.${expStr}`)
        .digest('hex');
    const sigBuf = Buffer.from(sigHex, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
}

const VIDEOS_DIR = process.env.VIDEOS_DIR || '/videos';
const PORT = process.env.VIDEO_PORT || 8090;
const REMOTE_VIDEO_SERVER_URL = (process.env.REMOTE_VIDEO_SERVER_URL || 'https://videos.myplayad.com').replace(/\/$/, '');

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MIME = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg' };
const pendingSyncByScreen = new Map();

function isVideoFile(filename) {
    return /\.(mp4|webm|ogg)$/i.test(filename || '');
}

function listLocalVideos(screenId) {
    const folderPath = path.join(VIDEOS_DIR, screenId);
    return fs.promises.readdir(folderPath)
        .then(files => files.filter(isVideoFile).sort())
        .catch(() => []);
}

async function fetchRemotePlaylist(screenId) {
    if (!REMOTE_VIDEO_SERVER_URL) {
        throw new Error('REMOTE_VIDEO_SERVER_URL no está configurado');
    }

    const url = `${REMOTE_VIDEO_SERVER_URL}/api/videos/${screenId}`;
    const res = await fetch(url);
    if (!res.ok) {
        throw new Error(`No se pudo obtener playlist remota (${res.status})`);
    }

    const data = await res.json();
    return (data.videos || []).filter(isVideoFile).sort();
}

async function downloadRemoteVideo(screenId, filename) {
    const safeFilename = path.basename(filename);
    const targetDir = path.join(VIDEOS_DIR, screenId);
    const targetPath = path.join(targetDir, safeFilename);
    const tempPath = `${targetPath}.part`;

    try {
        await fs.promises.access(targetPath, fs.constants.F_OK);
        return false;
    } catch (_) {
        // Archivo no existe, se descarga.
    }

    await fs.promises.mkdir(targetDir, { recursive: true });

    const sourceUrl = `${REMOTE_VIDEO_SERVER_URL}/videos/${screenId}/${encodeURIComponent(safeFilename)}`;
    const res = await fetch(sourceUrl);
    if (!res.ok || !res.body) {
        throw new Error(`No se pudo descargar ${safeFilename} (${res.status})`);
    }

    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tempPath));
    await fs.promises.rename(tempPath, targetPath);
    return true;
}

async function removeLocalVideosNotInList(screenId, remoteVideos) {
    const targetDir = path.join(VIDEOS_DIR, screenId);
    const remoteSet = new Set(remoteVideos.map(name => path.basename(name)));
    let removed = 0;

    let localFiles = [];
    try {
        localFiles = await fs.promises.readdir(targetDir);
    } catch (_) {
        return removed;
    }

    for (const filename of localFiles) {
        if (!isVideoFile(filename)) continue;
        if (remoteSet.has(filename)) continue;
        await fs.promises.unlink(path.join(targetDir, filename));
        removed += 1;
    }

    return removed;
}

async function syncScreenVideos(screenId) {
    if (pendingSyncByScreen.has(screenId)) {
        return pendingSyncByScreen.get(screenId);
    }

    const syncPromise = (async () => {
        const remoteVideos = await fetchRemotePlaylist(screenId);
        let downloaded = 0;
        for (const filename of remoteVideos) {
            const wasDownloaded = await downloadRemoteVideo(screenId, filename);
            if (wasDownloaded) downloaded += 1;
        }

        const removed = await removeLocalVideosNotInList(screenId, remoteVideos);

        const videos = await listLocalVideos(screenId);
        return { screenId, videos, downloaded, removed };
    })();

    pendingSyncByScreen.set(screenId, syncPromise);

    try {
        return await syncPromise;
    } finally {
        pendingSyncByScreen.delete(screenId);
    }
}

const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'x-file-name, x-upload-token, content-type, range');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST') { res.writeHead(405); res.end(); return; }

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const parts = url.pathname.split('/').filter(Boolean);

    // POST /api/upload/:screenId  → recibe stream de video directamente (con límite de tamaño y extensión)
    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'upload' && parts[2]) {
        const screenId = parts[2];
        const expectedSecret = process.env.VIDEO_UPLOAD_SECRET;
        if (expectedSecret && !verifySignedUploadToken(req.headers['x-upload-token'], screenId, expectedSecret)) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Token de carga no autorizado' }));
            return;
        }

        if (screenId !== 'pool' && !GUID_RE.test(screenId)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'screenId inválido' }));
            return;
        }

        const encodedFilename = req.headers['x-file-name'] || 'video.mp4';
        const safeOriginalName = path.basename(decodeURIComponent(encodedFilename)).replace(/[^a-zA-Z0-9.-]/g, '_');
        if (!isVideoFile(safeOriginalName)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Formato no permitido. Solo se aceptan videos .mp4, .webm u .ogg.' }));
            return;
        }

        const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES) || 250 * 1024 * 1024; // 250 MB
        const contentLength = Number(req.headers['content-length'] || 0);
        if (contentLength > MAX_UPLOAD_BYTES) {
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'El archivo excede el tamaño máximo permitido (250 MB).' }));
            return;
        }

        const filename = `${Date.now()}-${safeOriginalName}`;
        
        // TODOS los videos subidos ahora van a la piscina
        const targetDir = path.join(VIDEOS_DIR, 'pool');

        try {
            if (!fs.existsSync(targetDir)) {
                fs.mkdirSync(targetDir, { recursive: true });
            }
            const targetPath = path.join(targetDir, filename);
            const writeStream = fs.createWriteStream(targetPath);
            let receivedBytes = 0;
            let aborted = false;

            req.on('data', (chunk) => {
                if (aborted) return;
                receivedBytes += chunk.length;
                if (receivedBytes > MAX_UPLOAD_BYTES) {
                    aborted = true;
                    req.unpipe(writeStream);
                    writeStream.destroy();
                    fs.promises.unlink(targetPath).catch(() => {});
                    if (!res.headersSent) {
                        res.writeHead(413, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: 'El archivo excede el tamaño máximo permitido (250 MB).' }));
                    }
                }
            });

            req.pipe(writeStream);

            req.on('end', () => {
                if (aborted || res.headersSent) return;
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, filename: `${screenId}/${filename}` }));
            });

            req.on('error', () => {
                if (aborted || res.headersSent) return;
                fs.promises.unlink(targetPath).catch(() => {});
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Error recibiendo archivo' }));
            });
            
            writeStream.on('error', () => {
                if (aborted || res.headersSent) return;
                fs.promises.unlink(targetPath).catch(() => {});
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Error guardando archivo' }));
            });
        } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Error interno al guardar archivo' }));
        }
        return;
    }

    // GET /api/cache/:screenId  → sincroniza remoto -> local y devuelve playlist local
    if (parts[0] === 'api' && parts[1] === 'cache' && parts[2]) {
        const screenId = parts[2];
        if (!GUID_RE.test(screenId)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'screenId inválido' }));
            return;
        }

        if (!REMOTE_VIDEO_SERVER_URL) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'REMOTE_VIDEO_SERVER_URL no configurado', videos: [] }));
            return;
        }

        syncScreenVideos(screenId)
            .then(result => {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(result));
            })
            .catch(err => {
                res.writeHead(502, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Error sincronizando videos', detail: err.message, videos: [] }));
            });
        return;
    }

    // GET /api/videos/:screenId  →  lista de videos de esa pantalla desde el portal
    if (parts[0] === 'api' && parts[1] === 'videos' && parts[2]) {
        const screenId = parts[2];
        if (!GUID_RE.test(screenId)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'screenId inválido' }));
            return;
        }
        
        // Consultar el Portal para obtener la lista de videos de la pantalla
        const portalUrl = process.env.PORTAL_URL || 'http://portal:3000';
        fetch(`${portalUrl}/api/public/screens/${screenId}/videos`)
            .then(portalRes => portalRes.json())
            .then(data => {
                const videos = data.videos || [];
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ screenId, videos }));
            })
            .catch(err => {
                console.error(`Error fetching videos for screen ${screenId} from portal:`, err);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Error interno obteniendo videos', videos: [] }));
            });
        
        return;
    }

    // GET / HEAD /videos/:screenId/:filename o /videos/pool/:filename o /pool/:filename o /videos/:filename
    if ((parts[0] === 'videos' && parts[1]) || (parts[0] === 'pool' && parts[1])) {
        let rawFilename = '';
        if (parts[0] === 'pool') {
            rawFilename = parts.slice(1).join('/');
        } else if (parts[2]) {
            rawFilename = parts.slice(2).join('/');
        } else {
            rawFilename = parts[1];
        }

        try { rawFilename = decodeURIComponent(rawFilename); } catch (_) {}
        const filename = path.basename(rawFilename); // basename evita path traversal

        // TODOS los videos ahora están en la carpeta 'pool'
        const filePath = path.join(VIDEOS_DIR, 'pool', filename);
        fs.stat(filePath, (err, stat) => {
            if (err) { res.writeHead(404); res.end('No encontrado'); return; }
            const ext = path.extname(filename).toLowerCase();
            const mime = MIME[ext] || 'application/octet-stream';
            res.setHeader('Content-Type', mime);
            res.setHeader('Accept-Ranges', 'bytes');

            if (req.method === 'HEAD') {
                res.setHeader('Content-Length', stat.size);
                res.writeHead(200);
                res.end();
                return;
            }

            const range = req.headers.range;
            if (range) {
                const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
                const start = parseInt(startStr, 10);
                const end = endStr ? parseInt(endStr, 10) : stat.size - 1;
                res.writeHead(206, {
                    'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                    'Accept-Ranges': 'bytes',
                    'Content-Length': end - start + 1,
                    'Content-Type': mime
                });
                fs.createReadStream(filePath, { start, end }).pipe(res);
            } else {
                res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': mime, 'Accept-Ranges': 'bytes' });
                fs.createReadStream(filePath).pipe(res);
            }
        });
        return;
    }

    res.writeHead(404); res.end('Not found');
});

server.listen(PORT, () => {
    console.log(`Servidor de videos iniciado en el puerto ${PORT}`);
    console.log(`Videos dir: ${VIDEOS_DIR}`);
    console.log(`Remote video source: ${REMOTE_VIDEO_SERVER_URL || 'deshabilitado'}`);
});
