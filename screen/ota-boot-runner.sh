#!/bin/bash
# MyPlayAd Hub — Fase 2 de OTA Persistente bajo OverlayFS (myplayad-ota-boot.service)
# Si existe /boot/firmware/.myplayad-pending-ota y estamos en modo RW (sin OverlayFS),
# aplica update.sh directo en la MicroSD real, elimina la bandera, reactiva OverlayFS y reinicia.
set -e

BOOT_DIR="/boot/firmware"
[ ! -d "$BOOT_DIR" ] && BOOT_DIR="/boot"
FLAG_FILE="${BOOT_DIR}/.myplayad-pending-ota"

# Salida instantánea (0ms) en arranques normales sin OTA pendiente
if [ ! -f "$FLAG_FILE" ]; then
    exit 0
fi

# Seguridad: nunca aplicar si OverlayFS sigue montado
if mount | grep -q " /media/root-ro "; then
    echo "[OTA-BOOT] OverlayFS sigue activo; reintentando desactivación..."
    raspi-config nonint do_overlayfs 1 || true
    /usr/sbin/reboot
    exit 0
fi

# Detectar el usuario dueño de /home/*/screen/update.sh
UPDATE_SCRIPT=$(ls /home/*/screen/update.sh 2>/dev/null | head -n 1 || true)
if [ -z "$UPDATE_SCRIPT" ]; then
    echo "[OTA-BOOT] No se encontró /home/*/screen/update.sh; limpiando bandera."
    rm -f "$FLAG_FILE"
    exit 0
fi

HUB_USER=$(stat -c '%U' "$UPDATE_SCRIPT" 2>/dev/null || basename "$(dirname "$(dirname "$UPDATE_SCRIPT")")")
echo "[OTA-BOOT] Aplicando actualización persistente en MicroSD para usuario=$HUB_USER..."

# Esperar salida a internet (hasta 30s tras network-online)
for i in $(seq 1 15); do
    if curl -s --max-time 3 https://github.com >/dev/null 2>&1; then
        break
    fi
    sleep 2
done

# Ejecutar actualización real en MicroSD como el usuario del Hub
sudo -u "$HUB_USER" bash "$UPDATE_SCRIPT" --apply-rw || true

# Sincronizar el propio ota-boot-runner y aplicar arranque silencioso + CEC MyPlayAd como root en modo RW
SCREEN_DIR=$(dirname "$UPDATE_SCRIPT")
if [ -f "$SCREEN_DIR/ota-boot-runner.sh" ]; then
    cp -f "$SCREEN_DIR/ota-boot-runner.sh" /usr/local/bin/myplayad-ota-boot-runner.sh
    chmod +x /usr/local/bin/myplayad-ota-boot-runner.sh
fi
if [ -f "$SCREEN_DIR/apply-silent-boot.sh" ]; then
    bash "$SCREEN_DIR/apply-silent-boot.sh" || true
fi

# Eliminar bandera en /boot/firmware
WAS_RO=false
if mount | grep -q " ${BOOT_DIR} .*ro[,)]"; then
    WAS_RO=true
    mount -o remount,rw "$BOOT_DIR" 2>/dev/null || true
fi
rm -f "$FLAG_FILE"
sync
if [ "$WAS_RO" = "true" ]; then
    mount -o remount,ro "$BOOT_DIR" 2>/dev/null || true
fi

# Reactivar protección OverlayFS y reiniciar limpio
if command -v raspi-config >/dev/null 2>&1; then
    echo "[OTA-BOOT] Reactivando OverlayFS y reiniciando Hub actualizado..."
    raspi-config nonint do_overlayfs 0 || true
fi

sync
/usr/sbin/reboot
exit 0
