#!/bin/bash
# MyPlayAd Hub — Fase 1 de OTA Persistente bajo OverlayFS (ejecutado vía sudo mínimo privilegio)
# Crea la bandera en /boot/firmware/.myplayad-pending-ota, desactiva OverlayFS para el próximo boot y reinicia.
set -e

BOOT_DIR="/boot/firmware"
[ ! -d "$BOOT_DIR" ] && BOOT_DIR="/boot"
FLAG_FILE="${BOOT_DIR}/.myplayad-pending-ota"

# Remontar /boot/firmware en rw si está en solo lectura
WAS_RO=false
if mount | grep -q " ${BOOT_DIR} .*ro[,)]"; then
    WAS_RO=true
    mount -o remount,rw "$BOOT_DIR" 2>/dev/null || true
fi

date -Iseconds > "$FLAG_FILE"
sync

if [ "$WAS_RO" = "true" ]; then
    mount -o remount,ro "$BOOT_DIR" 2>/dev/null || true
fi

if command -v raspi-config >/dev/null 2>&1; then
    raspi-config nonint do_overlayfs 1
fi

echo "[OTA-PREPARE] Bandera creada en $FLAG_FILE y OverlayFS desactivado para el próximo arranque. Reiniciando en 2s..."
(sleep 2 && /usr/sbin/reboot) </dev/null >/dev/null 2>&1 &
exit 0
