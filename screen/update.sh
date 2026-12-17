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

# 1. Comprobar salida a internet (hasta 3 intentos de 8s para tolerar DNS lento)
GITHUB_OK=false
for _attempt in 1 2 3; do
    if curl -s --max-time 8 https://github.com > /dev/null 2>&1; then
        GITHUB_OK=true
        break
    fi
    sleep 2
done
if [ "$GITHUB_OK" != "true" ]; then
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
        "$SCRIPT_DIR/ota-prepare.sh" \
        "$SCRIPT_DIR/ota-boot-runner.sh" \
        "$SCRIPT_DIR/apply-silent-boot.sh" \
        "$SCRIPT_DIR/usb-wifi-trigger.sh" \
        "$SCRIPT_DIR/install-wifi-key-service.sh" \
        "$SCRIPT_DIR/wifi-key-apply.js" 2>/dev/null || true

    # Mantener sincronizado el runner global de OTA persistente si tenemos permisos
    if [ -f "$SCRIPT_DIR/ota-boot-runner.sh" ] && [ -w "/usr/local/bin/myplayad-ota-boot-runner.sh" ]; then
        cp -f "$SCRIPT_DIR/ota-boot-runner.sh" /usr/local/bin/myplayad-ota-boot-runner.sh
        chmod +x /usr/local/bin/myplayad-ota-boot-runner.sh
    fi

    if [ -f "$HOME_DIR/screen-lite/scripts/kiosk-launcher.sh" ]; then
        chmod +x "$HOME_DIR/screen-lite/scripts/kiosk-launcher.sh" 2>/dev/null || true
    fi

    if [ -f "$SCRIPT_DIR/disable_sleep.sh" ]; then
        bash "$SCRIPT_DIR/disable_sleep.sh" || true
    elif [ -f "$SCRIPT_DIR/apply_resolution.sh" ]; then
        bash "$SCRIPT_DIR/apply_resolution.sh" 1280x720 || true
    fi
}

# OTA Persistente Automático en 2 Fases bajo OverlayFS:
# Si OverlayFS está activo y el Hub tiene myplayad-ota-boot.service instalado (y no viene --apply-rw ni --ram-only),
# prepara la bandera en /boot/firmware, desactiva OverlayFS temporalmente y reinicia para persistir en la MicroSD real.
if [ "${1:-}" != "--apply-rw" ] && [ "${1:-}" != "--ram-only" ] && mount | grep -q " /media/root-ro "; then
    if [ -f "$SCRIPT_DIR/ota-prepare.sh" ] && systemctl is-enabled myplayad-ota-boot.service >/dev/null 2>&1; then
        echo "[UPDATER] OverlayFS activo: iniciando ciclo OTA persistente automático en 2 fases (desactivar OverlayFS -> actualizar MicroSD -> reactivar OverlayFS)..."
        if sudo -n /usr/bin/bash "$SCRIPT_DIR/ota-prepare.sh"; then
            echo "STATUS:REBOOTING_FOR_PERSISTENT_OTA"
            exit 0
        else
            echo "[UPDATER] [WARN] Sin permiso sudo para ota-prepare.sh; aplicando actualización solo en RAM..."
        fi
    fi
fi

# Aviso si OverlayFS está activo (fallback RAM cuando no existe myplayad-ota-boot.service)
persist_overlay_if_needed() {
    if mount | grep -q " /media/root-ro "; then
        echo "[UPDATER] [AVISO] OverlayFS activo: actualización aplicada en memoria (RAM). Para persistir en MicroSD, instala myplayad-ota-boot.service o desactiva OverlayFS temporalmente."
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
