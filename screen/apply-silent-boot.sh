#!/bin/bash
# MyPlayAd Hub — Arranque 100% silencioso (sin pantalla RPi ni logs en tty1) + Nombre HDMI-CEC "MyPlayAd"
# Idempotente: puede ejecutarse desde setup_lite.sh o desde myplayad-ota-boot.service como root en modo RW.
set -e

BOOT_DIR="/boot/firmware"
[ ! -d "$BOOT_DIR" ] && BOOT_DIR="/boot"

CMDLINE_FILE="${BOOT_DIR}/cmdline.txt"
CONFIG_FILE="${BOOT_DIR}/config.txt"

# Remontar partición de arranque en escritura si estuviera en ro
WAS_RO=false
if mount | grep -q " ${BOOT_DIR} .*ro[,)]"; then
    WAS_RO=true
    mount -o remount,rw "$BOOT_DIR" 2>/dev/null || true
fi

# 1. Silenciar logs de kernel y systemd en tty1 (redirigir consola a tty3)
if [ -f "$CMDLINE_FILE" ]; then
    CMDLINE=$(tr -d '\n' < "$CMDLINE_FILE")
    # Mover console=tty1 -> console=tty3 para no imprimir texto sobre HDMI
    CMDLINE=$(echo "$CMDLINE" | sed 's/console=tty1\b/console=tty3/g')

    for FLAG in \
        "consoleblank=0" \
        "logo.nologo" \
        "vt.global_cursor_default=0" \
        "quiet" \
        "loglevel=3" \
        "rd.systemd.show_status=false" \
        "systemd.show_status=false" \
        "udev.log_level=3"; do
        if ! echo "$CMDLINE" | grep -qE "(^|[[:space:]])${FLAG}([[:space:]]|$)"; then
            CMDLINE="${CMDLINE} ${FLAG}"
        fi
    done

    printf '%s\n' "$CMDLINE" > "$CMDLINE_FILE"
    echo "[SILENT-BOOT] ✓ $CMDLINE_FILE actualizado (console=tty3, sin logs ni logo RPi)."
fi

# 2. Desactivar splash arcoíris de GPU y retardo de arranque en config.txt
if [ -f "$CONFIG_FILE" ]; then
    grep -q "^disable_splash=1" "$CONFIG_FILE" || echo "disable_splash=1" >> "$CONFIG_FILE"
    grep -q "^boot_delay=0" "$CONFIG_FILE" || echo "boot_delay=0" >> "$CONFIG_FILE"
    grep -q "^cec_osd_name=MyPlayAd" "$CONFIG_FILE" || echo "cec_osd_name=MyPlayAd" >> "$CONFIG_FILE"
    echo "[SILENT-BOOT] ✓ $CONFIG_FILE verificado (disable_splash=1, cec_osd_name=MyPlayAd)."
fi

sync
if [ "$WAS_RO" = "true" ]; then
    mount -o remount,ro "$BOOT_DIR" 2>/dev/null || true
fi

# 3. Silenciar getty@tty1 (evita flash del prompt de login e IP antes de labwc), limpiar /etc/issue y crear .hushlogin
if command -v systemctl >/dev/null 2>&1; then
    systemctl disable getty@tty1.service >/dev/null 2>&1 || true
    systemctl mask getty@tty1.service >/dev/null 2>&1 || true
fi

# Vaciar banners de login/IP/SO para evitar fuga de información física en pantalla
truncate -s 0 /etc/issue /etc/motd 2>/dev/null || true
rm -f /etc/issue.d/* 2>/dev/null || true

for HOME_DIR in /home/*; do
    if [ -d "$HOME_DIR" ]; then
        touch "${HOME_DIR}/.hushlogin" 2>/dev/null || true
    fi
done

# 4. Asegurar que myplayad-cec-boot.service use el nombre OSD "MyPlayAd" + opcode 0x47 (nunca "CECTester" ni "Playback 1")
if [ -f "/etc/systemd/system/myplayad-cec-boot.service" ]; then
    if ! grep -q "tx 10:47:4D:79:50:6C:61:79:41:64" "/etc/systemd/system/myplayad-cec-boot.service"; then
        sed -i 's|^ExecStart=.*|ExecStart=/bin/bash -c '\''(echo "tx 10:04"; sleep 0.5; echo "on 0"; sleep 0.5; echo "tx 10:47:4D:79:50:6C:61:79:41:64"; echo "as") \| cec-client -o MyPlayAd -s -d 1 >/dev/null 2>&1 \|\| true'\''|' /etc/systemd/system/myplayad-cec-boot.service
        systemctl daemon-reload >/dev/null 2>&1 || true
        echo "[SILENT-BOOT] ✓ myplayad-cec-boot.service actualizado con OSD MyPlayAd (opcode 0x47)."
    fi
fi

# 5. Asegurar que myplayad-splash.service NO bloquee a myplayad-kiosk.service (Type=simple + auto-salida -t 8 --once)
if [ -f "/etc/systemd/system/myplayad-splash.service" ]; then
    sed -i 's/^Type=oneshot$/Type=simple/' /etc/systemd/system/myplayad-splash.service
    sed -i 's/^StandardInput=tty$/StandardInput=null/' /etc/systemd/system/myplayad-splash.service
    if grep -q "/usr/bin/fbi" /etc/systemd/system/myplayad-splash.service && ! grep -q -- "--once" /etc/systemd/system/myplayad-splash.service; then
        sed -i 's|/usr/bin/fbi -d /dev/fb0 --noverbose -a|/usr/bin/fbi -T 1 -d /dev/fb0 --noverbose -a -t 8 --once|' /etc/systemd/system/myplayad-splash.service
    fi
    systemctl daemon-reload >/dev/null 2>&1 || true
    echo "[SILENT-BOOT] ✓ myplayad-splash.service convertido a Type=simple no bloqueante."
fi

echo "[SILENT-BOOT] Configuración de arranque silencioso y CEC MyPlayAd completada."
