#!/bin/bash
# ==============================================================================
# MyPlayAd — Instalador Automatizado Kiosk Lite (Raspberry Pi 4 y 5 desde 1GB)
# ==============================================================================
# Diseñado para Raspberry Pi OS Lite (64-bit) basado en Debian Bookworm.
# Pila: Cage (Wayland) + Chromium Optimizado (<350MB) + ZRAM (LZ4) + HDMI-CEC
# ==============================================================================

set -e

if [ "$EUID" -ne 0 ]; then
    echo "❌ Error: Este instalador requiere privilegios de administrador."
    echo "   Por favor ejecútalo con: sudo bash $0"
    exit 1
fi

echo "================================================================="
echo "   🚀 Instalando MyPlayAd Kiosk Lite en MyPlayAd Hub (1GB+ RAM)"
echo "================================================================="

# Directorio base del script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
SCREEN_DIR="$REPO_ROOT/screen"

# Detectar usuario real (útil al ejecutar con sudo)
TARGET_USER="${SUDO_USER:-$USER}"
TARGET_HOME=$(getent passwd "$TARGET_USER" 2>/dev/null | cut -d: -f6)
TARGET_HOME="${TARGET_HOME:-/home/$TARGET_USER}"

# Detectar modelo de Raspberry Pi (RPi 4 vs RPi 5)
DETECTED_MODEL=$(tr -d '\0' < /proc/device-tree/model 2>/dev/null || echo "Raspberry Pi 4 Model B")
if echo "$DETECTED_MODEL" | grep -qi "Raspberry Pi 5"; then
    RPI_GEN=5
    GPU_OVERLAY="dtoverlay=vc4-kms-v3d"
    echo "🔍 Hardware detectado: Raspberry Pi 5 ($DETECTED_MODEL)"
else
    RPI_GEN=4
    GPU_OVERLAY="dtoverlay=vc4-kms-v3d,cma-128"
    echo "🔍 Hardware detectado: Raspberry Pi 4 ($DETECTED_MODEL)"
fi

echo "👤 Usuario destino:     $TARGET_USER ($TARGET_HOME)"
echo "📁 Directorio RPi:       $SCRIPT_DIR"
echo "📁 Directorio Screen:    $SCREEN_DIR"
echo ""

# 1. Actualizar repositorios e instalar paquetes base del sistema
echo "[1/8] Instalando dependencias y compositor Wayland..."
apt-get update -qq

apt-get install -y \
    curl \
    wget \
    git \
    labwc \
    kanshi \
    swaybg \
    wlr-randr \
    seatd \
    x11-apps \
    fbi \
    cec-utils \
    zram-tools \
    libnss3 \
    libatk-bridge2.0-0 \
    libdrm2 \
    libgbm1 \
    libgles2-mesa \
    libegl1-mesa \
    mesa-utils \
    || apt-get install -y curl wget git labwc seatd x11-apps fbi cec-utils zram-tools

# Intentar instalar Chromium nativo optimizado
if ! command -v chromium >/dev/null 2>&1 && ! command -v chromium-browser >/dev/null 2>&1; then
    echo "Instalando navegador Chromium..."
    apt-get install -y chromium || apt-get install -y chromium-browser
fi

# Opcional: Intentar instalar Cog y WPE WebKit si están disponibles en los repositorios
apt-get install -y cog wpewebkit-bin 2>/dev/null || true

# 2. Configurar ZRAM Swap (1GB RAM virtual comprimida en RAM con LZ4)
echo ""
echo "[2/8] Configurando ZRAM Swap (Memoria comprimida en RAM)..."
bash "$SCRIPT_DIR/scripts/zram-setup.sh"

# 3. Instalar Node.js 20 LTS si no está presente
echo ""
echo "[3/8] Verificando e instalando Node.js..."
if ! command -v node >/dev/null 2>&1; then
    echo "Instalando Node.js 20 LTS vía NodeSource..."
    if curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null 2>&1; then
        apt-get install -y nodejs
    else
        echo "NodeSource no disponible, instalando paquete del sistema..."
        apt-get install -y nodejs npm
    fi
fi
echo "✓ Node.js $(node -v) instalado."

# 4. Instalar dependencias npm en la carpeta screen/
echo ""
echo "[4/8] Instalando dependencias de Node.js en screen/..."
if [ -f "$SCREEN_DIR/package.json" ]; then
    sudo -u "$TARGET_USER" bash -c "cd '$SCREEN_DIR' && npm install --omit=dev --no-audit --no-fund"
    echo "✓ Dependencias de Node.js instaladas en $SCREEN_DIR."
elif [ -f "$TARGET_HOME/screen/package.json" ]; then
    sudo -u "$TARGET_USER" bash -c "cd '$TARGET_HOME/screen' && npm install --omit=dev --no-audit --no-fund"
    echo "✓ Dependencias instaladas en $TARGET_HOME/screen."
fi

# 5. Configurar permisos de usuario para hardware gráfico y CEC
echo ""
echo "[5/8] Asignando permisos de hardware a $TARGET_USER..."
for grp in video render input tty dialout; do
    if getent group "$grp" >/dev/null; then
        usermod -aG "$grp" "$TARGET_USER" || true
    fi
done

# Habilitar seatd para gestión de sesión DRM sin entorno de escritorio
systemctl enable --now seatd 2>/dev/null || true

# Configurar cursor transparente invisible (empty theme) idéntico a setup_kiosk.sh
echo "Generando puntero de ratón transparente (empty theme)..."
CURSOR_DIR="$TARGET_HOME/.icons/empty/cursors"
SYS_CURSOR_DIR="/usr/share/icons/empty/cursors"
mkdir -p "$CURSOR_DIR" "$SYS_CURSOR_DIR"
cd "$CURSOR_DIR"

echo "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" | base64 -d > empty.png
echo "24 0 0 empty.png" > empty.cursor

if command -v xcursorgen >/dev/null 2>&1; then
    xcursorgen empty.cursor empty
    for c in left_ptr default pointer arrow crosshair text wait hand2 dnd-none dnd-move dnd-copy; do
        cp empty $c
        cp empty "$SYS_CURSOR_DIR/$c"
    done
fi

cat << THEME_EOF > "$TARGET_HOME/.icons/empty/index.theme"
[Icon Theme]
Name=empty
Comment=Empty Cursor Theme
THEME_EOF

cat << THEME_EOF > "/usr/share/icons/empty/index.theme"
[Icon Theme]
Name=empty
Comment=Empty Cursor Theme
THEME_EOF

mkdir -p "$TARGET_HOME/.icons/default" "/usr/share/icons/default"
cat << THEME_EOF > "$TARGET_HOME/.icons/default/index.theme"
[Icon Theme]
Name=default
Inherits=empty
THEME_EOF

cat << THEME_EOF > "/usr/share/icons/default/index.theme"
[Icon Theme]
Name=default
Inherits=empty
THEME_EOF

chown -R "$TARGET_USER:$TARGET_USER" "$TARGET_HOME/.icons"
cd "$SCRIPT_DIR"

# Configurar Labwc (Environment, Autostart y WindowRules Fullscreen)
mkdir -p "$TARGET_HOME/.config/labwc"
cat << 'EOF' > "$TARGET_HOME/.config/labwc/environment"
XKB_DEFAULT_MODEL=pc105
XKB_DEFAULT_LAYOUT=us
XKB_DEFAULT_VARIANT=
XKB_DEFAULT_OPTIONS=
XCURSOR_THEME=empty
XCURSOR_SIZE=24
EOF

cat << 'EOF' > "$TARGET_HOME/.config/labwc/rc.xml"
<?xml version="1.0"?>
<labwc_config>
  <core>
    <gap>0</gap>
  </core>
  <theme>
    <name>empty</name>
    <cornerRadius>0</cornerRadius>
  </theme>
  <windowRules>
    <windowRule identifier="*" serverDecoration="no" maximized="yes"/>
  </windowRules>
</labwc_config>
EOF

cat << EOF > "$TARGET_HOME/.config/labwc/autostart"
#!/bin/bash
/bin/bash "$SCRIPT_DIR/scripts/kiosk-launcher.sh" &
EOF
chmod +x "$TARGET_HOME/.config/labwc/autostart"
chown -R "$TARGET_USER:$TARGET_USER" "$TARGET_HOME/.config/labwc"

# Permisos de udev para el adaptador CEC sin requerir root
cat << 'EOF' > /etc/udev/rules.d/99-cec.rules
KERNEL=="cec[0-9]*", GROUP="video", MODE="0660"
SUBSYSTEM=="cec", GROUP="video", MODE="0660"
EOF

# 6. Configurar flags de Chromium en el directorio del usuario
echo ""
echo "[6/8] Configurando flags de Chromium en el perfil del usuario..."
mkdir -p "$TARGET_HOME/.config"
cp "$SCRIPT_DIR/config/chromium-flags.conf" "$TARGET_HOME/.config/chromium-flags.conf"
chown -R "$TARGET_USER:$TARGET_USER" "$TARGET_HOME/.config"

# 7. Configurar firmware (/boot/firmware/config.txt) y kernel (/boot/firmware/cmdline.txt)
echo ""
echo "[7/8] Optimizando parámetros de arranque en MicroSD..."
CONFIG_FILE="/boot/firmware/config.txt"
if [ ! -f "$CONFIG_FILE" ] && [ -f "/boot/config.txt" ]; then
    CONFIG_FILE="/boot/config.txt"
fi

if [ -f "$CONFIG_FILE" ]; then
    # Verificar si ya tiene configuración MyPlayAd
    if ! grep -q "MyPlayAd Config" "$CONFIG_FILE" && ! grep -q "SCREEN_ID=" "$CONFIG_FILE"; then
        echo "Añadiendo parámetros MyPlayAd a $CONFIG_FILE (RPi $RPI_GEN)..."
        cat << EOF >> "$CONFIG_FILE"

# ==========================================
# MyPlayAd Config (RPi $RPI_GEN Kiosk)
# ==========================================
# Pegar aquí el UUID del Hub creado en el Portal:
SCREEN_ID=
# Descomentar solo para pruebas en Staging (omitir para Producción):
# MYPLAYAD_ENV=staging
SCREEN_ROTATE=90
SCREEN_RESOLUTION=1920x1080
BROWSER_ENGINE=chromium

# HDMI-CEC TV Auto Power On
hdmi_force_hotplug=1
hdmi_force_hotplug:0=1
cec_osd_name=MyPlayAd
hdmi_drive=2

# Aceleración GPU y Memoria DRM/KMS
$GPU_OVERLAY
max_framebuffers=2
disable_splash=1
boot_delay=0
EOF
    fi
    echo "✓ Archivo $CONFIG_FILE configurado."
fi

CMDLINE_FILE="/boot/firmware/cmdline.txt"
if [ ! -f "$CMDLINE_FILE" ] && [ -f "/boot/cmdline.txt" ]; then
    CMDLINE_FILE="/boot/cmdline.txt"
fi

if [ -f "$CMDLINE_FILE" ]; then
    # Mover consola de tty1 -> tty3 y silenciar logs de kernel/systemd/logo RPi en HDMI
    sed -i.bak 's/console=tty1\b/console=tty3/g' "$CMDLINE_FILE"
    for FLAG in "consoleblank=0" "logo.nologo" "vt.global_cursor_default=0" "quiet" "loglevel=3" "rd.systemd.show_status=false" "systemd.show_status=false" "udev.log_level=3"; do
        if ! grep -qE "(^|[[:space:]])${FLAG}([[:space:]]|$)" "$CMDLINE_FILE"; then
            sed -i "s/$/ ${FLAG}/" "$CMDLINE_FILE"
        fi
    done
    # Añadir rotación a nivel de kernel si no existe
    if ! grep -q "video=HDMI" "$CMDLINE_FILE"; then
        sed -i 's/$/ video=HDMI-A-1:1920x1080@60,rotate=90/' "$CMDLINE_FILE"
    fi
    echo "✓ Archivo $CMDLINE_FILE optimizado (arranque 100% silencioso en HDMI)."
fi

# Deshabilitar getty@tty1 y vaciar banners /etc/issue y /etc/motd para no exponer login ni IP en HDMI
systemctl disable getty@tty1.service >/dev/null 2>&1 || true
systemctl mask getty@tty1.service >/dev/null 2>&1 || true
truncate -s 0 /etc/issue /etc/motd 2>/dev/null || true
rm -f /etc/issue.d/* 2>/dev/null || true
[ -n "$TARGET_HOME" ] && touch "$TARGET_HOME/.hushlogin" 2>/dev/null || true

# 7B. Asegurar Wi-Fi desbloqueado (rfkill + país regulatorio CO por defecto)
if command -v rfkill >/dev/null 2>&1; then
    rfkill unblock wifi >/dev/null 2>&1 || true
fi
if command -v raspi-config >/dev/null 2>&1; then
    CURRENT_COUNTRY=$(raspi-config nonint get_wifi_country 2>/dev/null || true)
    if [ -z "$CURRENT_COUNTRY" ]; then
        raspi-config nonint do_wifi_country CO >/dev/null 2>&1 || true
    fi
fi
if command -v nmcli >/dev/null 2>&1; then
    nmcli radio wifi on >/dev/null 2>&1 || true
fi

# 8. Instalar y habilitar servicios systemd
echo ""
echo "[8/8] Instalando servicios de arranque automático (systemd)..."
chmod +x "$SCRIPT_DIR/scripts/"*.sh

# Permitir sudo sin contraseña (mínimo privilegio) SOLO para comandos operativos del Hub
if [ -n "$TARGET_USER" ] && [ "$TARGET_USER" != "root" ]; then
    SUDOERS_FILE="/etc/sudoers.d/myplayad-hub"
    cat > "$SUDOERS_FILE" <<SUDOEOF
# MyPlayAd Hub — Mínimo privilegio (rotación, energía, Wi-Fi, OTA persistente y reinicio)
$TARGET_USER ALL=(root) NOPASSWD: /usr/bin/python3 $TARGET_HOME/screen/set_rotation.py *, /usr/bin/bash $TARGET_HOME/screen/rotate.sh *, /usr/bin/bash $TARGET_HOME/screen/power.sh *, /usr/bin/bash $TARGET_HOME/screen/ota-prepare.sh, /usr/bin/node $TARGET_HOME/screen/wifi-key-apply.js *, /usr/sbin/reboot, /usr/sbin/poweroff, /usr/bin/nmcli *, /usr/sbin/rfkill *
SUDOEOF
    chmod 440 "$SUDOERS_FILE"
    if command -v visudo >/dev/null 2>&1; then
        visudo -cf "$SUDOERS_FILE" >/dev/null 2>&1 || rm -f "$SUDOERS_FILE"
    fi
    echo "✓ Permisos sudoers de mínimo privilegio configurados para $TARGET_USER."
fi

# Instalar servicio OTA persistente en 2 fases (compatible con OverlayFS)
if [ -f "$TARGET_HOME/screen/ota-boot-runner.sh" ] && [ -f "$SCRIPT_DIR/services/myplayad-ota-boot.service" ]; then
    cp -f "$TARGET_HOME/screen/ota-boot-runner.sh" /usr/local/bin/myplayad-ota-boot-runner.sh
    chmod +x /usr/local/bin/myplayad-ota-boot-runner.sh
    chmod +x "$TARGET_HOME/screen/ota-prepare.sh" "$TARGET_HOME/screen/ota-boot-runner.sh" 2>/dev/null || true
    cp -f "$SCRIPT_DIR/services/myplayad-ota-boot.service" /etc/systemd/system/myplayad-ota-boot.service
    systemctl daemon-reload
    systemctl enable myplayad-ota-boot.service
    echo "✓ Servicio myplayad-ota-boot.service (OTA persistente bajo OverlayFS) habilitado."
fi

# Servicio HDMI-CEC inmediato
cp "$SCRIPT_DIR/systemd/myplayad-cec-boot.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable myplayad-cec-boot.service

# Ajustar rutas en myplayad-kiosk.service
LAUNCHER_PATH="$SCRIPT_DIR/scripts/kiosk-launcher.sh"
cat << EOF > /etc/systemd/system/myplayad-kiosk.service
[Unit]
Description=MyPlayAd Kiosk Service (Labwc Wayland)
After=network-online.target time-sync.target zramswap.service seatd.service
Wants=network-online.target time-sync.target seatd.service

[Service]
Type=simple
User=$TARGET_USER
Group=$TARGET_USER
PAMName=login
TTYPath=/dev/tty1
TTYReset=yes
TTYVHangup=yes
TTYVTDisallocate=yes
StandardInput=tty
StandardOutput=journal
StandardError=journal
Environment=WLR_LIBINPUT_NO_DEVICES=1
Environment=LIBSEAT_BACKEND=seatd
Environment=XCURSOR_THEME=empty
Environment=XCURSOR_SIZE=24
Environment=XDG_RUNTIME_DIR=/run/user/$(id -u "$TARGET_USER")
ExecStart=/usr/bin/labwc -s $LAUNCHER_PATH
Restart=always
RestartSec=3
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF

# Servicio de Splash Screen opcional con logo
LOGO_PATH="$SCREEN_DIR/logo.png"
if [ ! -f "$LOGO_PATH" ] && [ -f "$TARGET_HOME/screen/logo.png" ]; then
    LOGO_PATH="$TARGET_HOME/screen/logo.png"
fi

if [ -f "$LOGO_PATH" ] && command -v fbi >/dev/null 2>&1; then
    cat << EOF > /etc/systemd/system/myplayad-splash.service
[Unit]
Description=MyPlayAd Splash Screen
DefaultDependencies=no
After=local-fs.target
Before=myplayad-kiosk.service

[Service]
Type=simple
ExecStart=/usr/bin/fbi -T 1 -d /dev/fb0 --noverbose -a -t 8 --once $LOGO_PATH
StandardInput=null
StandardOutput=null
StandardError=null

[Install]
WantedBy=sysinit.target
EOF
    systemctl enable myplayad-splash.service 2>/dev/null || true
fi

systemctl daemon-reload
systemctl enable myplayad-kiosk.service

echo ""
echo "================================================================="
# Instalar servicio de Llave USB Wi-Fi (udev + persistencia OverlayFS) si existe
if [ -f "$REPO_ROOT/screen/install-wifi-key-service.sh" ]; then
    echo "🔑 Instalando servicio de Llave USB Wi-Fi..."
    bash "$REPO_ROOT/screen/install-wifi-key-service.sh" || true
fi

echo "   🎉 ¡INSTALACIÓN COMPLETADA EXITOSAMENTE!                     "
echo "================================================================="
echo "El MyPlayAd Hub ($DETECTED_MODEL) está listo para operar en modo Kiosk Lite."
echo ""
echo "📌 Resumen de optimizaciones aplicadas:"
echo "   1. Compositor Wayland ultraligero Cage (~18MB RAM)."
echo "   2. ZRAM Swap LZ4 configurado (Virtualiza ~1.6GB de RAM total)."
echo "   3. Flags de Chromium de baja huella de memoria (<350MB RAM)."
echo "   4. Encendido automático de televisor por HDMI-CEC."
echo "   5. Rotación de pantalla permanente vía Kernel KMS."
echo ""
echo "🛡️  PROTECCIÓN ANTI-CORTES DE ENERGÍA (Opcional recomendado):"
echo "   Para blindar la tarjeta MicroSD contra apagones accidentales,"
echo "   ejecuta una vez probado el sistema:"
echo "   👉 sudo bash $SCRIPT_DIR/scripts/enable-readonly.sh"
echo ""
echo "Para arrancar el sistema ahora:"
echo "   👉 sudo reboot"
echo "================================================================="
