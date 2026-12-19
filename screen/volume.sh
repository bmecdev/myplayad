#!/bin/bash
# Script de control de volumen TV vía HDMI-CEC + salida de audio HDMI del Hub MyPlayAd
# Uso: bash volume.sh <target_volume_0_100> [previous_volume_0_100]

RAW_TARGET="${1:-50}"
RAW_PREV="${2:-$RAW_TARGET}"

# Validar enteros 0..100
TARGET_VOL=$(printf '%s' "$RAW_TARGET" | tr -cd '0-9')
PREV_VOL=$(printf '%s' "$RAW_PREV" | tr -cd '0-9')
[ -z "$TARGET_VOL" ] && TARGET_VOL=50
[ -z "$PREV_VOL" ] && PREV_VOL="$TARGET_VOL"
[ "$TARGET_VOL" -lt 0 ] && TARGET_VOL=0
[ "$TARGET_VOL" -gt 100 ] && TARGET_VOL=100
[ "$PREV_VOL" -lt 0 ] && PREV_VOL=0
[ "$PREV_VOL" -gt 100 ] && PREV_VOL=100

# Asegurar entorno de usuario (PipeWire / PulseAudio / XDG)
if [ -z "${XDG_RUNTIME_DIR:-}" ]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
fi

echo "[VOLUME] $(date '+%Y-%m-%d %H:%M:%S') - Ajustando volumen TV: ${PREV_VOL}% -> ${TARGET_VOL}%"

# ==============================================================================
# 1. Volumen exacto en salida digital HDMI del sistema (PipeWire / Pulse / ALSA)
#    Garantiza control 0-100% preciso incluso en TVs que no soportan CEC volumen.
# ==============================================================================
if command -v wpctl >/dev/null 2>&1; then
    VOL_FLOAT=$(awk "BEGIN { printf \"%.2f\", ${TARGET_VOL}/100 }")
    wpctl set-mute @DEFAULT_AUDIO_SINK@ "$([ "$TARGET_VOL" -eq 0 ] && echo 1 || echo 0)" >/dev/null 2>&1 || true
    wpctl set-volume @DEFAULT_AUDIO_SINK@ "$VOL_FLOAT" >/dev/null 2>&1 || true
elif command -v pactl >/dev/null 2>&1; then
    pactl set-sink-mute @DEFAULT_SINK@ "$([ "$TARGET_VOL" -eq 0 ] && echo 1 || echo 0)" >/dev/null 2>&1 || true
    pactl set-sink-volume @DEFAULT_SINK@ "${TARGET_VOL}%" >/dev/null 2>&1 || true
elif command -v amixer >/dev/null 2>&1; then
    amixer -q sset Master "${TARGET_VOL}%" >/dev/null 2>&1 || \
    amixer -q sset PCM "${TARGET_VOL}%" >/dev/null 2>&1 || \
    amixer -q sset HDMI "${TARGET_VOL}%" >/dev/null 2>&1 || true
fi

# ==============================================================================
# 2. Comandos HDMI-CEC hacia el Televisor (TV logical addr 0 / Audio System 5)
#    User Control Pressed (0x44): 0x41=Volume Up, 0x42=Volume Down, 0x43=Mute
#    User Control Released (0x45)
# ==============================================================================
DIFF=$((TARGET_VOL - PREV_VOL))
CEC_CMD=""
CEC_HEX=""
STEPS=0

if [ "$TARGET_VOL" -eq 0 ] && [ "$PREV_VOL" -gt 0 ]; then
    CEC_CMD="mute"
    CEC_HEX="43"
    STEPS=1
elif [ "$DIFF" -gt 0 ]; then
    CEC_CMD="volume-up"
    CEC_HEX="41"
    STEPS=$(( (DIFF + 2) / 5 ))
    [ "$STEPS" -lt 1 ] && STEPS=1
    [ "$STEPS" -gt 10 ] && STEPS=10
elif [ "$DIFF" -lt 0 ]; then
    ABS_DIFF=$(( -DIFF ))
    CEC_CMD="volume-down"
    CEC_HEX="42"
    STEPS=$(( (ABS_DIFF + 2) / 5 ))
    [ "$STEPS" -lt 1 ] && STEPS=1
    [ "$STEPS" -gt 10 ] && STEPS=10
fi

if [ -n "$CEC_CMD" ] && [ "$STEPS" -gt 0 ]; then
    for PORT_NUM in 1 2; do
        DEV="/dev/cec$((PORT_NUM - 1))"
        [ ! -e "$DEV" ] && continue

        if command -v cec-ctl >/dev/null 2>&1; then
            cec-ctl -d "$DEV" --playback --osd-name "MyPlayAd" >/dev/null 2>&1 || true
            i=0
            while [ "$i" -lt "$STEPS" ]; do
                # Enviar al TV (logical address 0) y al Audio System (5) si existe
                cec-ctl -d "$DEV" --to 0 --user-control-pressed "ui-cmd=${CEC_CMD}" >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 0 --user-control-released >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 5 --user-control-pressed "ui-cmd=${CEC_CMD}" >/dev/null 2>&1 || true
                cec-ctl -d "$DEV" --to 5 --user-control-released >/dev/null 2>&1 || true
                sleep 0.08
                i=$((i + 1))
            done
        elif command -v cec-client >/dev/null 2>&1; then
            (
                i=0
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
fi
