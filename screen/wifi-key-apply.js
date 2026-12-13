#!/usr/bin/env node
'use strict';

/**
 * MyPlayAd Hub — Aplicador de Llave USB Wi-Fi Cifrada (AES-256-GCM)
 * Compatible con Raspberry Pi OS (NetworkManager/nmcli) y OverlayFS (Read-Only).
 *
 * Modos de uso:
 *   node wifi-key-apply.js --usb /mnt/myplayad-usb-key
 *   node wifi-key-apply.js --boot
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');

const WIFI_KEY_SECRET =
  process.env.MYPLAYAD_WIFI_KEY_SECRET || 'myplayad-hub-wifi-key-secret-2026-v1';
const KEY_FILENAME = 'myplayad-wifi.key';
const PERSIST_BOOT_PATH = '/boot/firmware/myplayad-wifi.key';
const LAST_KEY_MARKER = '/tmp/myplayad-last-wifi-key';
const CONNECTION_NAME = 'myplayad-usb-wifi';

function log(msg) {
  console.log(`[myplayad-wifi-key] ${msg}`);
}

function resolveScreenId() {
  if (process.env.SCREEN_ID && process.env.SCREEN_ID.trim()) {
    return process.env.SCREEN_ID.trim();
  }

  const candidateFiles = [
    '/etc/myplayad-kiosk.env',
    '/boot/firmware/config.txt',
    '/boot/firmware/myplayad.env',
    path.join(__dirname, '.env'),
  ];

  for (const file of candidateFiles) {
    try {
      if (!fs.existsSync(file)) continue;
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^\s*(?:export\s+)?SCREEN_ID\s*=\s*["']?([^"'\s#]+)["']?/);
        if (m && m[1]) return m[1].trim();
      }
    } catch (_) {}
  }

  return null;
}

function decryptWifiKey(rawContent, expectedScreenId) {
  const envelope = JSON.parse(rawContent);
  if (envelope.format !== 'MYPLAYAD-WIFI-KEY-V1') {
    throw new Error(`Formato de llave no soportado: ${envelope.format}`);
  }
  if (!envelope.screenId || envelope.screenId !== expectedScreenId) {
    throw new Error(
      `Esta llave pertenece a otra pantalla (${envelope.screenId}), no a este Hub (${expectedScreenId}).`
    );
  }

  const key = crypto
    .createHash('sha256')
    .update(`${WIFI_KEY_SECRET}:${expectedScreenId}`)
    .digest();

  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ciphertext = Buffer.from(envelope.data, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(expectedScreenId, 'utf8'));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  const payload = JSON.parse(decrypted);

  if (!payload.ssid || typeof payload.ssid !== 'string') {
    throw new Error('Payload de llave inválido: falta SSID');
  }
  return {
    keyId: payload.keyId || envelope.keyId || '',
    ssid: payload.ssid.trim(),
    password: typeof payload.password === 'string' ? payload.password : '',
  };
}

function isBootReadOnly() {
  try {
    const mounts = fs.readFileSync('/proc/mounts', 'utf8');
    const line = mounts.split('\n').find((l) => l.includes(' /boot/firmware '));
    if (!line) return false;
    const opts = line.split(' ')[3] || '';
    return opts.split(',').includes('ro');
  } catch {
    return false;
  }
}

function persistKeyToBoot(rawContent) {
  const wasRo = isBootReadOnly();
  try {
    if (wasRo) {
      execSync('mount -o remount,rw /boot/firmware', { stdio: 'ignore' });
    }
    fs.writeFileSync(PERSIST_BOOT_PATH, rawContent, { mode: 0o600 });
    execSync('sync', { stdio: 'ignore' });
    log(`Llave cifrada persistida en ${PERSIST_BOOT_PATH}`);
  } finally {
    if (wasRo) {
      try {
        execSync('mount -o remount,ro /boot/firmware', { stdio: 'ignore' });
      } catch (_) {}
    }
  }
}

function applyNetworkManagerWifi(ssid, password) {
  log(`Configurando conexión Wi-Fi en NetworkManager para SSID="${ssid}"...`);

  // Asegurar que la radio Wi-Fi esté desbloqueada (rfkill + regdom) y encendida
  try {
    try { execFileSync('rfkill', ['unblock', 'wifi'], { stdio: 'ignore', timeout: 3000 }); } catch (_) {}
    try {
      const country = execFileSync('raspi-config', ['nonint', 'get_wifi_country'], { encoding: 'utf8', timeout: 3000 }).trim();
      if (!country) {
        execFileSync('raspi-config', ['nonint', 'do_wifi_country', 'CO'], { stdio: 'ignore', timeout: 4000 });
      }
    } catch (_) {}
    execFileSync('nmcli', ['radio', 'wifi', 'on'], { stdio: 'ignore', timeout: 5000 });
    // Esperar a que wlan0 deje de estar "unavailable" (hasta 8 segundos)
    for (let i = 0; i < 8; i++) {
      const devOut = execFileSync('nmcli', ['-t', '-f', 'DEVICE,STATE', 'dev'], {
        encoding: 'utf8',
        timeout: 4000,
      });
      const wlanLine = devOut.split('\n').find((l) => l.startsWith('wlan0:'));
      if (wlanLine && !wlanLine.includes('unavailable')) break;
      execSync('sleep 1', { stdio: 'ignore' });
    }
  } catch (_) {}

  // Borrar perfil previo administrado por MyPlayAd si existe
  try {
    execFileSync('nmcli', ['connection', 'delete', CONNECTION_NAME], { stdio: 'ignore' });
  } catch (_) {}

  // Crear perfil persistente en memoria (y disco si no hay OverlayFS)
  const addArgs = [
    'connection',
    'add',
    'type',
    'wifi',
    'ifname',
    'wlan0',
    'con-name',
    CONNECTION_NAME,
    'ssid',
    ssid,
    'connection.autoconnect',
    'yes',
    'connection.autoconnect-priority',
    '50',
  ];

  if (password && password.length > 0) {
    addArgs.push('wifi-sec.key-mgmt', 'wpa-psk', 'wifi-sec.psk', password);
  }

  execFileSync('nmcli', addArgs, { stdio: 'inherit' });

  // Intentar activar la conexión de inmediato
  try {
    execFileSync('nmcli', ['device', 'wifi', 'rescan'], { stdio: 'ignore', timeout: 10000 });
  } catch (_) {}

  try {
    execFileSync('nmcli', ['connection', 'up', CONNECTION_NAME], {
      stdio: 'inherit',
      timeout: 25000,
    });
    log(`Conectado exitosamente a "${ssid}".`);
  } catch (err) {
    log(`Perfil "${ssid}" creado; NetworkManager seguirá intentando conectar automáticamente.`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const mode = args[0];
  const screenId = resolveScreenId();

  if (!screenId) {
    console.error('[myplayad-wifi-key] No se encontró SCREEN_ID en el sistema.');
    process.exit(1);
  }

  if (mode === '--usb') {
    const mountPath = args[1];
    if (!mountPath) {
      console.error('Uso: wifi-key-apply.js --usb <mount_path>');
      process.exit(1);
    }

    const keyPath = path.join(mountPath, KEY_FILENAME);
    if (!fs.existsSync(keyPath)) {
      log(`No se encontró ${KEY_FILENAME} en ${mountPath}; ignorando USB.`);
      process.exit(0);
    }

    const rawContent = fs.readFileSync(keyPath, 'utf8');
    const decoded = decryptWifiKey(rawContent, screenId);

    // Anti-bucle: si ya se aplicó exactamente esta misma keyId en esta sesión, no repetir
    try {
      if (fs.existsSync(LAST_KEY_MARKER)) {
        const lastId = fs.readFileSync(LAST_KEY_MARKER, 'utf8').trim();
        if (lastId && lastId === decoded.keyId) {
          log(`La llave ${decoded.keyId} ya fue aplicada en esta sesión; omitiendo.`);
          process.exit(0);
        }
      }
    } catch (_) {}

    persistKeyToBoot(rawContent);
    applyNetworkManagerWifi(decoded.ssid, decoded.password);

    if (decoded.keyId) {
      try {
        fs.writeFileSync(LAST_KEY_MARKER, decoded.keyId, 'utf8');
      } catch (_) {}
    }
    process.exit(0);
  }

  if (mode === '--file') {
    const keyPath = args[1];
    if (!keyPath || !fs.existsSync(keyPath)) {
      console.error('Uso: wifi-key-apply.js --file <key_file_path>');
      process.exit(1);
    }

    const rawContent = fs.readFileSync(keyPath, 'utf8');
    const decoded = decryptWifiKey(rawContent, screenId);
    persistKeyToBoot(rawContent);
    applyNetworkManagerWifi(decoded.ssid, decoded.password);
    if (decoded.keyId) {
      try {
        fs.writeFileSync(LAST_KEY_MARKER, decoded.keyId, 'utf8');
      } catch (_) {}
    }
    process.exit(0);
  }

  if (mode === '--boot') {
    if (!fs.existsSync(PERSIST_BOOT_PATH)) {
      log('Sin llave Wi-Fi persistida en /boot/firmware; omitiendo.');
      process.exit(0);
    }

    const rawContent = fs.readFileSync(PERSIST_BOOT_PATH, 'utf8');
    const decoded = decryptWifiKey(rawContent, screenId);
    applyNetworkManagerWifi(decoded.ssid, decoded.password);
    if (decoded.keyId) {
      try {
        fs.writeFileSync(LAST_KEY_MARKER, decoded.keyId, 'utf8');
      } catch (_) {}
    }
    process.exit(0);
  }

  console.error('Uso: wifi-key-apply.js [--usb <mount_path> | --boot]');
  process.exit(1);
}

try {
  main();
} catch (err) {
  console.error(`[myplayad-wifi-key] ERROR: ${err.message}`);
  process.exit(1);
}
