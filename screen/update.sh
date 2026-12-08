#!/bin/bash
set -e

# Directorio base del software de la pantalla
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOME_DIR="$(dirname "$SCRIPT_DIR")"
cd "$SCRIPT_DIR"

LOG_FILE="${SCRIPT_DIR}/update.log"
exec > >(tee -a "$LOG_FILE") 2>&1

# Detectar entorno desde /boot/firmware/config.txt (production | staging)
CONFIG_FILE="/boot/firmware/config.txt"
if [ ! -f "$CONFIG_FILE" ] && [ -f "/boot/config.txt" ]; then
    CONFIG_FILE="/boot/config.txt"
fi

if [ -z "${MYPLAYAD_ENV:-}" ] && [ -f "$CONFIG_FILE" ]; then
    PARSED_ENV=$(grep -oP '^MYPLAYAD_ENV=\K.*' "$CONFIG_FILE" 2>/dev/null | tr -d '"' | tr -d "'" | tr '[:upper:]' '[:lower:]' || true)
    if [ -n "$PARSED_ENV" ]; then
        MYPLAYAD_ENV="$PARSED_ENV"
    fi
fi

MYPLAYAD_ENV="${MYPLAYAD_ENV:-production}"
if [ "$MYPLAYAD_ENV" = "staging" ] || [ "$MYPLAYAD_ENV" = "dev" ]; then
    TARGET_BRANCH="staging"
else
    TARGET_BRANCH="main"
fi

echo "=========================================="
echo "[UPDATER] $(date '+%Y-%m-%d %H:%M:%S') - Verificando actualizaciones (entorno: $MYPLAYAD_ENV | rama: $TARGET_BRANCH)..."
echo "=========================================="

# 1. Comprobar salida a internet (timeout rápido de 4s)
if ! curl -s --max-time 4 https://github.com > /dev/null 2>&1; then
    echo "[UPDATER] [OFFLINE] Sin conexión a internet o GitHub no responde. Continuando con software local..."
    exit 0
fi

# Helper para restaurar permisos de scripts y aplicar configuraciones auxiliares
post_update_hooks() {
    chmod +x \
        "$SCRIPT_DIR/rotate.sh" \
        "$SCRIPT_DIR/power.sh" \
        "$SCRIPT_DIR/apply_resolution.sh" \
        "$SCRIPT_DIR/disable_sleep.sh" \
        "$SCRIPT_DIR/update.sh" \
        "$SCRIPT_DIR/usb-wifi-trigger.sh" \
        "$SCRIPT_DIR/install-wifi-key-service.sh" \
        "$SCRIPT_DIR/wifi-key-apply.js" 2>/dev/null || true

    if [ -f "$HOME_DIR/screen-lite/scripts/kiosk-launcher.sh" ]; then
        chmod +x "$HOME_DIR/screen-lite/scripts/kiosk-launcher.sh" 2>/dev/null || true
    fi

    if [ -f "$SCRIPT_DIR/disable_sleep.sh" ]; then
        bash "$SCRIPT_DIR/disable_sleep.sh" || true
    elif [ -f "$SCRIPT_DIR/apply_resolution.sh" ]; then
        bash "$SCRIPT_DIR/apply_resolution.sh" 1280x720 || true
    fi
}

# Helper para persistir en la MicroSD real si OverlayFS (/media/root-ro) está activo
persist_overlay_if_needed() {
    if mount | grep -q " /media/root-ro "; then
        echo "[UPDATER] OverlayFS detectado: persistiendo actualización en /media/root-ro..."
        if sudo mount -o remount,rw /media/root-ro 2>/dev/null; then
            local TARGET_USER_HOME="/media/root-ro${HOME_DIR}"
            if [ -d "$TARGET_USER_HOME" ]; then
                sudo cp -a "$SCRIPT_DIR/." "$TARGET_USER_HOME/screen/" 2>/dev/null || true
                if [ -d "$HOME_DIR/screen-lite" ] && [ -d "$TARGET_USER_HOME/screen-lite" ]; then
                    sudo cp -a "$HOME_DIR/screen-lite/." "$TARGET_USER_HOME/screen-lite/" 2>/dev/null || true
                fi
                sync
            fi
            sudo mount -o remount,ro /media/root-ro 2>/dev/null || true
            echo "[UPDATER] Cambios persistidos en la MicroSD real (OverlayFS seguro)."
        else
            echo "[UPDATER] [WARN] No se pudo remontar /media/root-ro en rw; los cambios aplican en RAM hasta el reinicio."
        fi
    fi
}

# 2A. MODO GIT (si el Hub fue clonado con git)
if command -v git >/dev/null 2>&1 && { [ -d ".git" ] || git rev-parse --is-inside-work-tree >/dev/null 2>&1; }; then
    echo "[UPDATER] Consultando rama origin/${TARGET_BRANCH} vía Git..."
    if ! git fetch origin "$TARGET_BRANCH" --quiet; then
        echo "[UPDATER] [WARN] No se pudo conectar con origin/${TARGET_BRANCH}. Continuando..."
        exit 0
    fi

    LOCAL_HASH=$(git rev-parse HEAD 2>/dev/null || echo "unknown")
    REMOTE_HASH=$(git rev-parse "origin/${TARGET_BRANCH}" 2>/dev/null || echo "unknown")

    if [ "$LOCAL_HASH" != "$REMOTE_HASH" ] && [ "$REMOTE_HASH" != "unknown" ]; then
        echo "[UPDATER] ¡Nueva versión disponible en ${TARGET_BRANCH}!"
        echo "[UPDATER] Commit actual: $LOCAL_HASH -> Nuevo commit: $REMOTE_HASH"
        git reset --hard "origin/${TARGET_BRANCH}"

        if git diff --name-only "$LOCAL_HASH" "$REMOTE_HASH" 2>/dev/null | grep -q "package.json"; then
            echo "[UPDATER] package.json modificado. Actualizando dependencias npm..."
            npm install --omit=dev --no-audit --no-fund
        fi

        post_update_hooks
        persist_overlay_if_needed

        echo "[UPDATER] [EXITO] Pantalla actualizada con éxito al commit $REMOTE_HASH."
        echo "STATUS:UPDATED:$REMOTE_HASH"
        exit 0
    else
        echo "[UPDATER] [AL DÍA] El sistema ya está en la versión más reciente ($LOCAL_HASH)."
        echo "STATUS:UP_TO_DATE:$LOCAL_HASH"
        exit 0
    fi
fi

# 2B. MODO TARBALL (para Hubs ultraligeros sin git instalado)
echo "[UPDATER] Sin repositorio Git local; descargando paquete OTA de rama '${TARGET_BRANCH}' vía HTTPS..."
TMP_DIR="/tmp/myplayad-ota-$$"
TAR_FILE="${TMP_DIR}/repo.tar.gz"
mkdir -p "$TMP_DIR"
trap 'rm -rf "$TMP_DIR"' EXIT

TAR_URL="https://github.com/bmecdev/myplayad/archive/refs/heads/${TARGET_BRANCH}.tar.gz"
if ! curl -fsSL --max-time 30 "$TAR_URL" -o "$TAR_FILE"; then
    echo "[UPDATER] [WARN] No se pudo descargar $TAR_URL. Continuando..."
    exit 0
fi

tar -xzf "$TAR_FILE" -C "$TMP_DIR"
EXTRACTED_DIR=$(find "$TMP_DIR" -maxdepth 1 -mindepth 1 -type d | head -n 1)

if [ -z "$EXTRACTED_DIR" ] || [ ! -d "$EXTRACTED_DIR/screen" ]; then
    echo "[UPDATER] [ERROR] Estructura inválida en paquete OTA descargado."
    exit 1
fi

# Copiar screen/ preservando node_modules y videos locales
cp -rf "$EXTRACTED_DIR/screen/frontend" "$SCRIPT_DIR/"
for item in "$EXTRACTED_DIR/screen/"*; do
    base=$(basename "$item")
    if [ "$base" = "frontend" ] || [ "$base" = "videos" ] || [ "$base" = "node_modules" ]; then
        continue
    fi
    cp -rf "$item" "$SCRIPT_DIR/"
done

# Actualizar también screen-lite/ si existe en el Hub
if [ -d "$HOME_DIR/screen-lite" ] && [ -d "$EXTRACTED_DIR/screen-lite" ]; then
    cp -rf "$EXTRACTED_DIR/screen-lite/." "$HOME_DIR/screen-lite/"
fi

post_update_hooks
persist_overlay_if_needed

STAMP="$(date '+%Y%m%d%H%M%S')"
echo "[UPDATER] [EXITO] Pantalla actualizada vía tarball OTA (${TARGET_BRANCH} @ ${STAMP})."
echo "STATUS:UPDATED:${TARGET_BRANCH}-${STAMP}"
exit 0
