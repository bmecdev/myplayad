#!/bin/bash
# ==============================================================================
# MyPlayAd - Desactivar reposo, suspensión y salvapantallas en Raspberry Pi 5
# ==============================================================================
# Este script asegura que la Raspberry Pi y su pantalla NUNCA se apaguen ni
# se suspendan por inactividad del sistema operativo, respondiendo ÚNICAMENTE a
# los comandos de encendido y apagado enviados de forma remota desde el Portal.
# ==============================================================================

set -e

echo "=========================================================="
echo "   MyPlayAd - Desactivando Reposo y Blanking en RPi 5"
echo "=========================================================="

TARGET_USER="${SUDO_USER:-$USER}"
TARGET_HOME=$(getent passwd "$TARGET_USER" 2>/dev/null | cut -d: -f6)
TARGET_HOME="${TARGET_HOME:-$HOME}"

# 1. Desactivar salvapantallas del Kernel de Linux (consoleblank=0)
CMDLINE="/boot/firmware/cmdline.txt"
if [ ! -f "$CMDLINE" ] && [ -f "/boot/cmdline.txt" ]; then
    CMDLINE="/boot/cmdline.txt"
fi

if [ -f "$CMDLINE" ]; then
    echo "[1/6] Configurando consoleblank=0 en $CMDLINE..."
    if grep -q "consoleblank=" "$CMDLINE"; then
        sudo sed -i 's/consoleblank=[0-9]*/consoleblank=0/' "$CMDLINE"
    else
        sudo sed -i 's/$/ consoleblank=0/' "$CMDLINE"
    fi
    echo "      ✓ Salvapantallas del Kernel desactivado (consoleblank=0)."
else
    echo "[1/6] ⚠️ No se encontró cmdline.txt en las rutas estándar."
fi

# 2. Desactivar Screen Blanking de Raspberry Pi OS vía raspi-config
echo "[2/6] Desactivando Screen Blanking en Raspberry Pi OS..."
if command -v raspi-config >/dev/null 2>&1; then
    sudo raspi-config nonint do_blanking 1 2>/dev/null || true
    echo "      ✓ Screen Blanking desactivado vía raspi-config."
fi

# 3. Eliminar swayidle de configuraciones de autostart
echo "[3/6] Eliminando procesos y configuraciones de swayidle..."
killall swayidle 2>/dev/null || true
for f in "$TARGET_HOME/.config/labwc/autostart" /etc/xdg/labwc/autostart /etc/xdg/labwc-greeter/autostart; do
    if [ -f "$f" ]; then
        sudo sed -i '/swayidle/d' "$f" 2>/dev/null || sed -i '/swayidle/d' "$f" 2>/dev/null || true
    fi
done
echo "      ✓ swayidle eliminado de las configuraciones de arranque."

# 4. Enmascarar objetivos de suspensión de systemd
echo "[4/6] Enmascarando targets de suspensión en systemd..."
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target 2>/dev/null || true
echo "      ✓ Targets de suspensión (sleep, suspend, hibernate) enmascarados."

# 5. Configurar systemd-logind para ignorar inactividad
echo "[5/6] Configurando /etc/systemd/logind.conf.d/disable-sleep.conf..."
sudo mkdir -p /etc/systemd/logind.conf.d
cat << 'LOGIND_EOF' | sudo tee /etc/systemd/logind.conf.d/disable-sleep.conf >/dev/null
[Login]
IdleAction=ignore
IdleActionSec=0
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleSuspendKey=ignore
HandleHibernateKey=ignore
LOGIND_EOF
sudo systemctl restart systemd-logind 2>/dev/null || true
echo "      ✓ systemd-logind configurado para ignorar eventos de reposo."

# 6. Desactivar ahorro de energía en la tarjeta Wi-Fi y asegurar video activo
echo "[6/6] Desactivando ahorro de energía Wi-Fi y verificando video..."
if command -v iw >/dev/null 2>&1; then
    sudo iw dev wlan0 set power_save off 2>/dev/null || true
fi
if [ -d "/etc/NetworkManager/conf.d" ]; then
    cat << 'NM_EOF' | sudo tee /etc/NetworkManager/conf.d/default-wifi-powersave-disable.conf >/dev/null
[connection]
wifi.powersave = 2
NM_EOF
    sudo systemctl restart NetworkManager 2>/dev/null || true
fi

# Asegurar que labwc o X11 no apaguen la salida de video
if command -v wlopm >/dev/null 2>&1; then
    wlopm --on '*' 2>/dev/null || true
fi
if command -v xset >/dev/null 2>&1; then
    xset s off 2>/dev/null || true
    xset -dpms 2>/dev/null || true
    xset s noblank 2>/dev/null || true
fi

# 7. Configurar auto-encendido de TV por HDMI-CEC al arrancar la Raspberry Pi 5
echo "[7/7] Configurando encendido automático del televisor (HDMI-CEC)..."

# A. Asegurar parámetros de HDMI activo y CEC en config.txt
CONFIG_TXT="/boot/firmware/config.txt"
if [ ! -f "$CONFIG_TXT" ] && [ -f "/boot/config.txt" ]; then
    CONFIG_TXT="/boot/config.txt"
fi

if [ -f "$CONFIG_TXT" ]; then
    if ! grep -q "hdmi_force_hotplug" "$CONFIG_TXT"; then
        echo "      Añadiendo hdmi_force_hotplug y cec_osd_name a $CONFIG_TXT..."
        cat << 'CFG_EOF' | sudo tee -a "$CONFIG_TXT" >/dev/null

# Forzar salida HDMI y CEC para encendido automático de TV
hdmi_force_hotplug=1
hdmi_force_hotplug:0=1
hdmi_force_hotplug:1=1
cec_osd_name=MyPlayAd
CFG_EOF
        echo "      ✓ Salida HDMI forzada (hdmi_force_hotplug=1) configurada en config.txt."
    fi
fi

# B. Crear servicio systemd para encendido y selección de puerto HDMI via HDMI-CEC en el arranque
POWER_SCRIPT_PATH="$TARGET_HOME/screen/power.sh"
if [ ! -f "$POWER_SCRIPT_PATH" ]; then
    POWER_SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/power.sh"
fi
cat << SERVICE_EOF | sudo tee /etc/systemd/system/myplayad-tv-poweron.service >/dev/null
[Unit]
Description=MyPlayAd Encender TV y seleccionar entrada HDMI via HDMI-CEC al arrancar
After=systemd-modules-load.service local-fs.target
Wants=systemd-modules-load.service

[Service]
Type=oneshot
User=root
RemainAfterExit=yes
ExecStart=/bin/bash -c "if [ -x '${POWER_SCRIPT_PATH}' ] || [ -f '${POWER_SCRIPT_PATH}' ]; then bash '${POWER_SCRIPT_PATH}' on || true; elif command -v cec-client >/dev/null 2>&1; then (echo 'on 0'; echo 'tx 10:04'; echo 'tx 10:0D'; sleep 1.5; echo 'as') | cec-client -o MyPlayAd -s -d 1 2>/dev/null || true; fi"
TimeoutSec=25

[Install]
WantedBy=multi-user.target
SERVICE_EOF

sudo systemctl daemon-reload 2>/dev/null || true
sudo systemctl enable myplayad-tv-poweron.service 2>/dev/null || true
echo "      ✓ Servicio systemd de encendido HDMI-CEC activado (myplayad-tv-poweron.service)."

# C. Actualizar labwc/autostart si existe para invocar power.sh on
AUTOSTART_FILE="$TARGET_HOME/.config/labwc/autostart"
if [ -f "$AUTOSTART_FILE" ]; then
    if ! grep -q "power.sh on" "$AUTOSTART_FILE"; then
        sed -i '/killall pcmanfm/a \
\
# Encender televisor via HDMI-CEC al arrancar\
if [ -f "$HOME/screen/power.sh" ]; then\
    "$HOME/screen/power.sh" on &\
elif [ -f "$SCREEN_APP_DIR/power.sh" ]; then\
    "$SCREEN_APP_DIR/power.sh" on &\
fi' "$AUTOSTART_FILE" 2>/dev/null || true
        echo "      ✓ Invocación de power.sh on añadida a labwc autostart."
    fi
fi

# D. Ejecutar encendido inmediato si el script se está ejecutando manualmente
if [ -f "$TARGET_HOME/screen/power.sh" ]; then
    bash "$TARGET_HOME/screen/power.sh" on >/dev/null 2>&1 &
fi

# E. Aplicar resolución óptima 1280x720@60 para RPi 5 (1GB RAM) automáticamente vía OTA
SCRIPT_SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$SCRIPT_SELF_DIR/apply_resolution.sh" ]; then
    chmod +x "$SCRIPT_SELF_DIR/apply_resolution.sh" 2>/dev/null || true
    bash "$SCRIPT_SELF_DIR/apply_resolution.sh" 1280x720 || true
fi

echo ""
echo "=========================================================="
echo "   ✓ REPOSO AUTOMÁTICO DESACTIVADO EXITOSAMENTE"
echo "   La pantalla SOLO se apagará o encenderá cuando"
echo "   se envíe el comando desde el Portal MyPlayAd."
echo "=========================================================="

