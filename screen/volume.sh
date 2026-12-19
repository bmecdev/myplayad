#!/bin/bash
# Script de control de volumen TV vía HDMI-CEC + salida de audio HDMI del Hub MyPlayAd
# Uso directo CEC:  bash volume.sh cec <up|down|mute> [steps]
# Uso legado %:     bash volume.sh <target_volume_0_100> [previous_volume_0_100]

MODE="${1:-50}"

# Asegurar entorno de usuario (PipeWire / PulseAudio / XDG)
if [ -z "${XDG_RUNTIME_DIR:-}" ]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
fi

set_system_hdmi_volume() {
    local PCT="${1:-100}"
    if command -v wpctl >/dev/null 2>&1; then
        local VOL_FLOAT
        VOL_FLOAT=$(awk "BEGIN { printf \"%.2f\", ${PCT}/100 }")
        wpctl set-mute @DEFAULT_AUDIO_SINK@ "$([ "$PCT" -eq 0 ] && echo 1 || echo 0)" >/dev/null 2>&1 || true
        wpctl set-volume @DEFAULT_AUDIO_SINK@ "$VOL_FLOAT" >/dev/null 2>&1 || true
    elif command -v pactl >/dev/null 2>&1; then
        pactl set-sink-mute @DEFAULT_SINK@ "$([ "$PCT" -eq 0 ] && echo 1 || echo 0)" >/dev/null 2>&1 || true
        pactl set-sink-volume @DEFAULT_SINK@ "${PCT}%" >/dev/null 2>&1 || true
    elif command -v amixer >/dev/null 2>&1; then
        amixer -q sset Master "${PCT}%" >/dev/null 2>&1 || \
        amixer -q sset PCM "${PCT}%" >/dev/null 2>&1 || \
        amixer -q sset HDMI "${PCT}%" >/dev/null 2>&1 || true
    fi
}

send_cec_volume_pulses() {
    local CEC_CMD="$1"
    local CEC_HEX="$2"
    local STEPS="${3:-1}"

    [ -z "$CEC_CMD" ] && return 0
    [ "$STEPS" -lt 1 ] && STEPS=1
    [ "$STEPS" -gt 15 ] && STEPS=15

    for PORT_NUM in 1 2; do
        local DEV="/dev/cec$((PORT_NUM - 1))"
        [ ! -e "$DEV" ] && continue

        if command -v cec-ctl >/dev/null 2>&1; then
            cec-ctl -d "$DEV" --playback --osd-name "MyPlayAd" >/dev/null 2>&1 || true
            local i=0
            while [ "$i" -lt "$STEPS" ]; do
                cec-ctl -d "$DEV" --to 0 --user-control-pressed "ui-cmd=${CEC_CMD}" >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 0 --user-control-released >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 5 --user-control-pressed "ui-cmd=${CEC_CMD}" >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 5 --user-control-released >/dev/null 2>&1 || true
                sleep 0.08
                i=$((i + 1))
            done
        elif command -v cec-client >/dev/null 2>&1; then
            (
                local i=0
                while [ "$i" -lt "$STEPS" ]; do
                    echo "tx 10:44:${CEC_HEX}"
                    echo "tx 10:45"
                    echo "tx 15:44:${CEC_HEX}"
                    echo "tx 15:45"
                    sleep 0.08
                    i=$((i + 1))
                done
            ) | cec-client -o MyPlayAd -s -d 1 "$DEV" >/dev/null 2>&1 || true
        fi
    done
    echo "[VOLUME] CEC enviado: ${CEC_CMD} x${STEPS}"
}

# ==============================================================================
# Modo 1: Control directo HDMI-CEC (up / down / mute) sin tope artificial
# ==============================================================================
if [ "$MODE" = "cec" ]; then
    ACTION="${2:-up}"
    RAW_STEPS="${3:-1}"
    STEPS=$(printf '%s' "$RAW_STEPS" | tr -cd '0-9')
    [ -z "$STEPS" ] && STEPS=1

    echo "[VOLUME] $(date '+%Y-%m-%d %H:%M:%S') - Comando directo HDMI-CEC: ${ACTION} x${STEPS}"

    # Mantener salida digital HDMI del Hub al 100% para que el TV (0-100%) sea la fuente de verdad
    set_system_hdmi_volume 100

    case "$ACTION" in
        up)
            send_cec_volume_pulses "volume-up" "41" "$STEPS"
            ;;
        down)
            send_cec_volume_pulses "volume-down" "42" "$STEPS"
            ;;
        mute)
            send_cec_volume_pulses "mute" "43" 1
            ;;
        *)
            echo "[VOLUME] Acción CEC desconocida: $ACTION"
            exit 1
            ;;
    esac
    exit 0
fi

# ==============================================================================
# Modo 2 (retrocompatibilidad): Ajuste porcentual 0..100
# ==============================================================================
RAW_TARGET="${1:-50}"
RAW_PREV="${2:-$RAW_TARGET}"

TARGET_VOL=$(printf '%s' "$RAW_TARGET" | tr -cd '0-9')
PREV_VOL=$(printf '%s' "$RAW_PREV" | tr -cd '0-9')
[ -z "$TARGET_VOL" ] && TARGET_VOL=50
[ -z "$PREV_VOL" ] && PREV_VOL="$TARGET_VOL"
[ "$TARGET_VOL" -lt 0 ] && TARGET_VOL=0
[ "$TARGET_VOL" -gt 100 ] && TARGET_VOL=100
[ "$PREV_VOL" -lt 0 ] && PREV_VOL=0
[ "$PREV_VOL" -gt 100 ] && PREV_VOL=100

echo "[VOLUME] $(date '+%Y-%m-%d %H:%M:%S') - Ajustando volumen TV: ${PREV_VOL}% -> ${TARGET_VOL}%"
set_system_hdmi_volume "$TARGET_VOL"

DIFF=$((TARGET_VOL - PREV_VOL))
if [ "$TARGET_VOL" -eq 0 ] && [ "$PREV_VOL" -gt 0 ]; then
    send_cec_volume_pulses "mute" "43" 1
elif [ "$DIFF" -gt 0 ]; then
    STEPS=$(( (DIFF + 2) / 5 ))
    send_cec_volume_pulses "volume-up" "41" "$STEPS"
elif [ "$DIFF" -lt 0 ]; then
    ABS_DIFF=$(( -DIFF ))
    STEPS=$(( (ABS_DIFF + 2) / 5 ))
    send_cec_volume_pulses "volume-down" "42" "$STEPS"
fi
