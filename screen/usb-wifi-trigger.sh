#!/usr/bin/env bash
# ==============================================================================
# MyPlayAd Hub — Disparador USB para Llave Wi-Fi (myplayad-wifi.key)
# Invocado por systemd (myplayad-usb-wifi@.service) desde udev al conectar USB.
# ==============================================================================
set -euo pipefail

DEV_NAME="${1:-}"
if [ -z "$DEV_NAME" ]; then
  exit 0
fi

DEV_PATH="/dev/${DEV_NAME}"
MOUNT_POINT="/mnt/myplayad-usb-key"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -b "$DEV_PATH" ]; then
  exit 0
fi

mkdir -p "$MOUNT_POINT"

cleanup() {
  umount "$MOUNT_POINT" 2>/dev/null || true
}
trap cleanup EXIT

# Montar la partición USB en solo lectura de forma segura
if mount -o ro,nosuid,nodev,noexec "$DEV_PATH" "$MOUNT_POINT" 2>/dev/null; then
  if [ -f "${MOUNT_POINT}/myplayad-wifi.key" ]; then
    /usr/bin/node "${SCRIPT_DIR}/wifi-key-apply.js" --usb "$MOUNT_POINT" || true
  fi
fi
