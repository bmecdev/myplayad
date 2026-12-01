#!/bin/bash
# ==============================================================================
# MyPlayAd — Aplicar resolución 1280x720@60 optimizada para Raspberry Pi 5 (1GB)
# Se ejecuta automáticamente vía OTA (update.sh / disable_sleep.sh) sin usar SSH.
# ==============================================================================

TARGET_RES="${1:-1280x720}"
echo "[RES] $(date '+%Y-%m-%d %H:%M:%S') - Configurando salida HDMI en ${TARGET_RES}@60 para RPi 5 (1GB)..."

# 1. Detectar usuario gráfico y sesión Wayland (labwc)
DESKTOP_USER="${SUDO_USER:-}"
[ -z "$DESKTOP_USER" ] && DESKTOP_USER=$(who | awk '{print $1}' | head -n 1)
[ -z "$DESKTOP_USER" ] && DESKTOP_USER=$(ps aux | grep -E '[l]abwc|[w]ayfire' | awk '{print $1}' | head -n 1)
[ -z "$DESKTOP_USER" ] && DESKTOP_USER=$(id -un 1000 2>/dev/null || echo "pi")

DESKTOP_UID=$(id -u "$DESKTOP_USER" 2>/dev/null || echo 1000)
DESKTOP_HOME=$(getent passwd "$DESKTOP_USER" 2>/dev/null | cut -d: -f6)
[ -z "$DESKTOP_HOME" ] && DESKTOP_HOME="/home/$DESKTOP_USER"

if [ -d "/run/user/$DESKTOP_UID" ]; then
    export XDG_RUNTIME_DIR="/run/user/$DESKTOP_UID"
else
    for uid_dir in /run/user/*; do
        if [ -d "$uid_dir" ] && ls "$uid_dir"/wayland-* >/dev/null 2>&1; then
            export XDG_RUNTIME_DIR="$uid_dir"
            break
        fi
    done
fi

if [ -n "${XDG_RUNTIME_DIR:-}" ]; then
    for sock in "$XDG_RUNTIME_DIR"/wayland-*; do
        if [ -S "$sock" ]; then
            export WAYLAND_DISPLAY="$(basename "$sock")"
            break
        fi
    done
fi
export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}"

run_wlr_randr() {
    command -v wlr-randr >/dev/null 2>&1 || return 1
    if [ "$(id -u)" -eq 0 ] && [ "$DESKTOP_USER" != "root" ]; then
        sudo -u "$DESKTOP_USER" XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" WAYLAND_DISPLAY="$WAYLAND_DISPLAY" wlr-randr "$@"
    else
        XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" WAYLAND_DISPLAY="$WAYLAND_DISPLAY" wlr-randr "$@"
    fi
}

# 2. Leer rotación actual desde config.txt para preservarla
ROT_VAL="90"
BOOT_CFG="/boot/firmware/config.txt"
[ ! -f "$BOOT_CFG" ] && BOOT_CFG="/boot/config.txt"
if [ -f "$BOOT_CFG" ]; then
    PARSED_ROT=$(grep -oP '^[ \t]*SCREEN_ROTATE=\K.*' "$BOOT_CFG" 2>/dev/null | tr -d '"' | tr -d "'" | head -n 1 || true)
    [ -n "$PARSED_ROT" ] && ROT_VAL="$PARSED_ROT"
fi

case "$ROT_VAL" in
    0|normal|LANDSCAPE|landscape|horizontal|HORIZONTAL)
        WLR_TRANSFORM="normal"; KERNEL_ROT="0" ;;
    270|inverted|INVERTED)
        WLR_TRANSFORM="270"; KERNEL_ROT="270" ;;
    180)
        WLR_TRANSFORM="180"; KERNEL_ROT="180" ;;
    90|PORTRAIT|portrait|vertical|VERTICAL|*)
        WLR_TRANSFORM="90"; KERNEL_ROT="90" ;;
esac

# 3. Aplicar 1280x720 en caliente vía wlr-randr (soporta 60Hz y 59.94Hz)
WLR_OUTPUTS=$(run_wlr_randr 2>/dev/null | awk '/^[A-Za-z0-9]/ {print $1}' || true)
if [ -n "$WLR_OUTPUTS" ]; then
    for out in $WLR_OUTPUTS; do
        echo "[RES] Aplicando ${TARGET_RES} en caliente a $out (transform=$WLR_TRANSFORM)..."
        run_wlr_randr --output "$out" --mode "${TARGET_RES}@60Hz" --transform "$WLR_TRANSFORM" 2>/dev/null || \
        run_wlr_randr --output "$out" --mode "$TARGET_RES" --transform "$WLR_TRANSFORM" 2>/dev/null || \
        run_wlr_randr --output "$out" --mode "$TARGET_RES" 2>/dev/null || true
    done
else
    run_wlr_randr --output HDMI-A-1 --mode "${TARGET_RES}@60Hz" --transform "$WLR_TRANSFORM" 2>/dev/null || \
    run_wlr_randr --output HDMI-A-1 --mode "$TARGET_RES" --transform "$WLR_TRANSFORM" 2>/dev/null || true
fi

# 4. Actualizar kanshi para mantener 1280x720 ante reconexiones HDMI
if [ -d "$DESKTOP_HOME" ]; then
    KANSHI_DIR="$DESKTOP_HOME/.config/kanshi"
    mkdir -p "$KANSHI_DIR" 2>/dev/null || true
    cat << KANSHI_EOF > "$KANSHI_DIR/config"
profile hdmi1 {
    output HDMI-A-1 mode ${TARGET_RES} transform ${WLR_TRANSFORM}
}
profile hdmi2 {
    output HDMI-A-2 mode ${TARGET_RES} transform ${WLR_TRANSFORM}
}
profile dual {
    output HDMI-A-1 mode ${TARGET_RES} transform ${WLR_TRANSFORM}
    output HDMI-A-2 mode ${TARGET_RES} transform ${WLR_TRANSFORM}
}
profile fallback {
    output * mode ${TARGET_RES} transform ${WLR_TRANSFORM}
}
KANSHI_EOF
    chown -R "$DESKTOP_USER:$DESKTOP_USER" "$KANSHI_DIR" 2>/dev/null || true
    pkill -HUP kanshi 2>/dev/null || true
    echo "[RES] ✓ Kanshi actualizado con mode ${TARGET_RES} transform ${WLR_TRANSFORM}."
fi

# 5. Persistir en /boot/firmware/config.txt y /boot/firmware/cmdline.txt (con soporte FAT32 y remount rw)
if [ "$(id -u)" -eq 0 ]; then
    PY_CMD=(python3)
elif command -v sudo >/dev/null 2>&1; then
    PY_CMD=(sudo -n python3)
else
    PY_CMD=(python3)
fi

"${PY_CMD[@]}" - "$TARGET_RES" "$KERNEL_ROT" 2>/dev/null << 'PY_EOF' || true
import os, re, sys

target_res = sys.argv[1] if len(sys.argv) > 1 else '1280x720'
kernel_rot = sys.argv[2] if len(sys.argv) > 2 else '90'

def with_rw_mount(path, fn):
    if not path or not os.path.exists(path):
        return
    mount_point = '/boot/firmware' if '/boot/firmware' in path else '/boot'
    was_ro = False
    try:
        with open('/proc/mounts', 'r') as mp:
            for line in mp:
                parts = line.split()
                if len(parts) >= 4 and parts[1] == mount_point and 'ro' in parts[3].split(','):
                    was_ro = True
                    break
        if was_ro:
            os.system(f'mount -o remount,rw {mount_point} 2>/dev/null')
        fn(path)
    finally:
        if was_ro:
            os.system(f'mount -o remount,ro {mount_point} 2>/dev/null')

cfg_path = '/boot/firmware/config.txt' if os.path.exists('/boot/firmware/config.txt') else ('/boot/config.txt' if os.path.exists('/boot/config.txt') else None)
def update_cfg(p):
    with open(p, 'r', encoding='utf-8', errors='ignore') as f:
        txt = f.read()
    pat = re.compile(r'^[ \t]*#?[ \t]*SCREEN_RESOLUTION[ \t]*=.*$', re.MULTILINE)
    if pat.search(txt):
        new_txt = pat.sub(f'SCREEN_RESOLUTION={target_res}', txt)
    else:
        new_txt = txt.rstrip() + f'\nSCREEN_RESOLUTION={target_res}\n'
    with open(p, 'w', encoding='utf-8') as f:
        f.write(new_txt)
    print(f'[RES] ✓ {p} actualizado: SCREEN_RESOLUTION={target_res}')

cmd_path = '/boot/firmware/cmdline.txt' if os.path.exists('/boot/firmware/cmdline.txt') else ('/boot/cmdline.txt' if os.path.exists('/boot/cmdline.txt') else None)
def update_cmd(p):
    with open(p, 'r', encoding='utf-8', errors='ignore') as f:
        txt = f.read().strip()
    if 'video=HDMI-A-1:' in txt:
        rot_match = re.search(r'rotate=(\d+)', txt)
        rot = rot_match.group(1) if rot_match else kernel_rot
        new_txt = re.sub(r'video=HDMI-A-1:[^ ]*', f'video=HDMI-A-1:{target_res}@60,rotate={rot}', txt)
    else:
        new_txt = f'{txt} video=HDMI-A-1:{target_res}@60,rotate={kernel_rot}'
    with open(p, 'w', encoding='utf-8') as f:
        f.write(new_txt + '\n')
    print(f'[RES] ✓ {p} actualizado: video=HDMI-A-1:{target_res}@60')

with_rw_mount(cfg_path, update_cfg)
with_rw_mount(cmd_path, update_cmd)
PY_EOF

echo "[RES] ✅ Resolución ${TARGET_RES}@60 aplicada correctamente."
exit 0
