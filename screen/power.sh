#!/bin/bash
# Script de control de energía y display para pantallas MyPlayAd

ACTION="$1"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WAKE_PID_FILE="/tmp/myplayad-power-wake.pid"

# Asegurar entorno Wayland para que wlr-randr funcione incluso cuando lo invoca server.js en segundo plano
if [ -z "${XDG_RUNTIME_DIR:-}" ]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
fi
if [ -z "${WAYLAND_DISPLAY:-}" ] && [ -d "${XDG_RUNTIME_DIR}" ]; then
    DETECTED_WL=$(ls "${XDG_RUNTIME_DIR}"/wayland-* 2>/dev/null | grep -v '\.lock$' | head -n 1 || true)
    if [ -n "$DETECTED_WL" ]; then
        export WAYLAND_DISPLAY="$(basename "$DETECTED_WL")"
    fi
fi

cancel_pending_wake() {
    if [ -f "$WAKE_PID_FILE" ]; then
        local OLD_PID
        OLD_PID=$(cat "$WAKE_PID_FILE" 2>/dev/null || true)
        if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
            kill "$OLD_PID" 2>/dev/null || true
        fi
        rm -f "$WAKE_PID_FILE" 2>/dev/null || true
    fi
}

echo "[POWER] $(date '+%Y-%m-%d %H:%M:%S') - Ejecutando comando de energia: $ACTION"

# ==============================================================================
# Helper: Detectar dirección física HDMI-CEC real (ej. 1.0.0.0 -> 10:00, 2.0.0.0 -> 20:00)
# Consulta primero cec-ctl y luego lee directamente el bloque CEA-861 EDID del kernel.
# ==============================================================================
detect_cec_phys_addr() {
    local PORT_NUM="${1:-1}"
    local DEV="/dev/cec$((PORT_NUM - 1))"
    local PHYS_DOT=""

    # 1. Intentar con cec-ctl si está disponible
    if command -v cec-ctl >/dev/null 2>&1 && [ -e "$DEV" ]; then
        PHYS_DOT=$(cec-ctl -d "$DEV" 2>/dev/null | grep -i "Physical Address" | grep -oE '[0-9a-fA-F]\.[0-9a-fA-F]\.[0-9a-fA-F]\.[0-9a-fA-F]' | head -n 1 || true)
        if [ "$PHYS_DOT" = "f.f.f.f" ] || [ "$PHYS_DOT" = "F.F.F.F" ]; then
            PHYS_DOT=""
        fi
    fi

    # 2. Leer directamente del EDID del conector DRM HDMI-A-1 / HDMI-A-2 (sin dependencias extra)
    if [ -z "$PHYS_DOT" ] && command -v python3 >/dev/null 2>&1; then
        PHYS_DOT=$(python3 - "$PORT_NUM" 2>/dev/null << 'PY_EDID' || true
import glob, sys

port = sys.argv[1] if len(sys.argv) > 1 else "1"
candidates = sorted(glob.glob(f"/sys/class/drm/card*-HDMI-A-{port}/edid"))
if not candidates:
    candidates = sorted(glob.glob("/sys/class/drm/card*-HDMI-A-*/edid"))

for path in candidates:
    try:
        with open(path, "rb") as f:
            data = f.read()
        if len(data) < 256:
            continue
        # Buscar bloque HDMI Vendor-Specific Data Block (IEEE OUI 03 0C 00) en extensión CEA-861
        ext = data[128:]
        idx = ext.find(b"\x03\x0c\x00")
        if idx != -1 and idx + 4 < len(ext):
            b1 = ext[idx + 3]
            b2 = ext[idx + 4]
            if not (b1 == 0xff and b2 == 0xff) and not (b1 == 0x00 and b2 == 0x00):
                print(f"{b1 >> 4}.{b1 & 0x0f}.{b2 >> 4}.{b2 & 0x0f}")
                sys.exit(0)
    except Exception:
        pass
PY_EDID
        )
    fi

    # 3. Fallback seguro al puerto configurado (HDMI 1 = 1.0.0.0)
    if [ -z "$PHYS_DOT" ]; then
        PHYS_DOT="1.0.0.0"
    fi

    echo "$PHYS_DOT"
}

phys_dot_to_hex() {
    local DOT="${1:-1.0.0.0}"
    IFS='.' read -r A B C D <<< "$DOT"
    echo "${A:-1}${B:-0}:${C:-0}${D:-0}"
}

# Verificar si un puerto DRM HDMI-A-N está conectado (o permitir si sysfs no existe)
is_hdmi_port_active() {
    local PORT_NUM="${1:-1}"
    local STATUS_FILES=(/sys/class/drm/card*-HDMI-A-"${PORT_NUM}"/status)
    if [ ! -e "${STATUS_FILES[0]}" ]; then
        return 0
    fi
    for sf in "${STATUS_FILES[@]}"; do
        if grep -qi "^connected$" "$sf" 2>/dev/null; then
            return 0
        fi
    done
    return 1
}

# Enviar pulso de encendido y/o conmutación de entrada HDMI-CEC (broadcast Active Source + Set Stream Path)
send_cec_switch_pulse() {
    local INCLUDE_WAKE="${1:-0}"

    for PORT_NUM in 1 2; do
        local DEV="/dev/cec$((PORT_NUM - 1))"
        [ ! -e "$DEV" ] && continue
        if [ "$PORT_NUM" = "2" ] && ! is_hdmi_port_active 2; then
            continue
        fi

        local PHYS_DOT
        PHYS_DOT=$(detect_cec_phys_addr "$PORT_NUM")
        local PHYS_HEX
        PHYS_HEX=$(phys_dot_to_hex "$PHYS_DOT")

        # 1. Vía cec-ctl (nativo DRM/KMS en Raspberry Pi 5 — más confiable para Active Source y OSD Name)
        if command -v cec-ctl >/dev/null 2>&1; then
            cec-ctl -d "$DEV" --playback --osd-name "MyPlayAd" >/dev/null 2>&1 || true
            if [ "$INCLUDE_WAKE" = "1" ]; then
                cec-ctl -d "$DEV" --to 0 --image-view-on >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 0 --text-view-on >/dev/null 2>&1 || true
            fi
            cec-ctl -d "$DEV" --to 0 --set-osd-name "MyPlayAd" >/dev/null 2>&1 || true
            cec-ctl -d "$DEV" --to 15 --active-source "phys-addr=${PHYS_DOT}" >/dev/null 2>&1 || true
            cec-ctl -d "$DEV" --to 15 --set-stream-path "phys-addr=${PHYS_DOT}" >/dev/null 2>&1 || true
        fi

        # 2. Vía cec-client (complementario / fallback si no existe cec-ctl)
        # IMPORTANTE: En cec-client, -p N indica el puerto HDMI DEL TELEVISOR (1..4) y el dispositivo /dev/cecX va al final.
        # Active Source (0x82) y Set Stream Path (0x86) DEBEN ser broadcast (1F:) con la dirección física real del EDID.
        if command -v cec-client >/dev/null 2>&1; then
            local TV_PORT="${PHYS_DOT%%.*}"
            local CEC_ARGS=(-o MyPlayAd -s -d 1)
            case "$TV_PORT" in
                1|2|3|4) CEC_ARGS+=(-p "$TV_PORT") ;;
            esac
            CEC_ARGS+=("$DEV")
            (
                if [ "$INCLUDE_WAKE" = "1" ]; then
                    echo "on 0"
                    echo "tx 10:04"
                    echo "tx 10:0D"
                    sleep 1.2
                fi
                echo "tx 10:47:4D:79:50:6C:61:79:41:64"
                echo "as"
                echo "tx 1F:82:${PHYS_HEX}"
                echo "tx 1F:86:${PHYS_HEX}"
            ) | cec-client "${CEC_ARGS[@]}" >/dev/null 2>&1 || true
        fi
    done
}

if [ "$ACTION" = "off" ] || [ "$ACTION" = "standby" ] || [ "$ACTION" = "POWER_OFF" ]; then
    echo "[POWER] Apagando pantalla / TV..."
    cancel_pending_wake
    rm -f /tmp/myplayad-power-on.ts 2>/dev/null || true

    # 1. Comando HDMI-CEC: poner televisor en Standby
    if command -v cec-ctl >/dev/null 2>&1; then
        [ -e "/dev/cec0" ] && cec-ctl -d /dev/cec0 --to 0 --standby >/dev/null 2>&1 || true
        [ -e "/dev/cec1" ] && cec-ctl -d /dev/cec1 --to 0 --standby >/dev/null 2>&1 || true
    fi
    if command -v cec-client >/dev/null 2>&1; then
        (
            echo "standby 0"
            echo "tx 10:36"
        ) | cec-client -o MyPlayAd -s -d 1 2>/dev/null || true

        if [ -e "/dev/cec1" ]; then
            (
                echo "standby 0"
                echo "tx 10:36"
            ) | cec-client -o MyPlayAd -s -d 1 /dev/cec1 2>/dev/null || true
        fi
    fi

    # 2. Desactivar salida HDMI en Wayland (labwc / wlr-randr)
    if command -v wlr-randr >/dev/null 2>&1; then
        wlr-randr --output HDMI-A-1 --off 2>/dev/null || true
        wlr-randr --output HDMI-A-2 --off 2>/dev/null || true
    fi

    # 3. Control de firmware de display en Raspberry Pi
    if command -v vcgencmd >/dev/null 2>&1; then
        vcgencmd display_power 0 2>/dev/null || true
    fi

    echo "[POWER] Pantalla en modo Standby / Apagada."
    exit 0

elif [ "$ACTION" = "on" ] || [ "$ACTION" = "wake" ] || [ "$ACTION" = "POWER_ON" ]; then
    echo "[POWER] Encendiendo pantalla / TV..."

    # Helper: verificar si una salida HDMI ya está habilitada en DRM (evita parpadeos/re-sync al arrancar)
    is_hdmi_enabled() {
        local PORT_NUM="${1:-1}"
        for ef in /sys/class/drm/card*-HDMI-A-"${PORT_NUM}"/enabled; do
            [ -f "$ef" ] || continue
            if grep -qi "^enabled$" "$ef" 2>/dev/null; then
                return 0
            fi
        done
        return 1
    }

    # Deduplicar llamadas consecutivas en <15s durante el boot si HDMI ya está activo
    POWER_ON_TS_FILE="/tmp/myplayad-power-on.ts"
    NOW_EPOCH=$(date +%s)
    if is_hdmi_enabled 1 && [ -f "$POWER_ON_TS_FILE" ]; then
        LAST_EPOCH=$(cat "$POWER_ON_TS_FILE" 2>/dev/null || echo 0)
        if [ $((NOW_EPOCH - LAST_EPOCH)) -lt 15 ]; then
            echo "[POWER] HDMI-A-1 ya encendido hace $((NOW_EPOCH - LAST_EPOCH))s; omitiendo re-encendido redundante."
            exit 0
        fi
    fi
    echo "$NOW_EPOCH" > "$POWER_ON_TS_FILE" 2>/dev/null || true

    # 1. Reactivar salida HDMI en Wayland (labwc / wlr-randr) SOLO si estaba apagada (evita parpadeo negro en boot)
    if command -v wlr-randr >/dev/null 2>&1; then
        # Obtener rotacion desde config.txt si existe y normalizar para Wayland
        ROT_VAL="90"
        if [ -f "/boot/firmware/config.txt" ]; then
            PARSED_ROT=$(grep -oP '^SCREEN_ROTATE=\K.*' "/boot/firmware/config.txt" | tr -d '"' | tr -d "'" || true)
            [ -n "$PARSED_ROT" ] && ROT_VAL="$PARSED_ROT"
        elif [ -f "/boot/config.txt" ]; then
            PARSED_ROT=$(grep -oP '^SCREEN_ROTATE=\K.*' "/boot/config.txt" | tr -d '"' | tr -d "'" || true)
            [ -n "$PARSED_ROT" ] && ROT_VAL="$PARSED_ROT"
        fi

        case "$ROT_VAL" in
            0|normal|LANDSCAPE|landscape|horizontal|HORIZONTAL)
                ROTATION="normal"
                ;;
            270|inverted|INVERTED)
                ROTATION="270"
                ;;
            180)
                ROTATION="180"
                ;;
            90|PORTRAIT|portrait|vertical|VERTICAL|*)
                ROTATION="90"
                ;;
        esac

        if ! is_hdmi_enabled 1; then
            wlr-randr --output HDMI-A-1 --on --mode 1280x720 --transform "$ROTATION" 2>/dev/null || wlr-randr --output HDMI-A-1 --on --transform "$ROTATION" 2>/dev/null || wlr-randr --output HDMI-A-1 --on 2>/dev/null || true
        fi
        if is_hdmi_port_active 2 && ! is_hdmi_enabled 2; then
            wlr-randr --output HDMI-A-2 --on --mode 1280x720 --transform "$ROTATION" 2>/dev/null || wlr-randr --output HDMI-A-2 --on --transform "$ROTATION" 2>/dev/null || wlr-randr --output HDMI-A-2 --on 2>/dev/null || true
        fi
    fi

    # 2. Control de firmware de display en Raspberry Pi
    if command -v vcgencmd >/dev/null 2>&1; then
        vcgencmd display_power 1 2>/dev/null || true
    fi

    # 3. Comando HDMI-CEC: encender TV y conmutar al puerto HDMI exacto de la Raspberry Pi
    if command -v cec-ctl >/dev/null 2>&1 || command -v cec-client >/dev/null 2>&1; then
        DETECTED_PHYS=$(detect_cec_phys_addr 1)
        echo "[POWER] Enviando HDMI-CEC (wake + Active Source/Set Stream Path -> phys=${DETECTED_PHYS})..."
        send_cec_switch_pulse 1

        # Refuerzos escalonados a +3s, +6s y +10s en segundo plano (FDs cerrados para no bloquear Node.js)
        # Necesario para Smart TVs (Samsung, LG, Android/Google TV, TCL, Hisense) que tardan en despertar su selector HDMI.
        cancel_pending_wake
        (
            sleep 3
            send_cec_switch_pulse 0
            sleep 3
            send_cec_switch_pulse 1
            sleep 4
            send_cec_switch_pulse 0
            rm -f "$WAKE_PID_FILE" 2>/dev/null || true
        ) </dev/null >/dev/null 2>&1 &
        echo "$!" > "$WAKE_PID_FILE" 2>/dev/null || true
    fi

    echo "[POWER] Pantalla encendida exitosamente."
    exit 0

elif [ "$ACTION" = "reboot" ] || [ "$ACTION" = "REBOOT" ]; then
    echo "[POWER] Reiniciando la Raspberry Pi..."
    sudo reboot 2>/dev/null || reboot 2>/dev/null || true
    exit 0
else
    echo "[POWER] Accion no reconocida: $ACTION. Usa: on, off, reboot."
    exit 1
fi
