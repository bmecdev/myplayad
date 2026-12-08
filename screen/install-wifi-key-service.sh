#!/usr/bin/env bash
# ==============================================================================
# MyPlayAd Hub — Instalador del Sistema de Llave USB Wi-Fi (udev + systemd)
# Ejecutar con sudo en la Raspberry Pi: sudo bash screen/install-wifi-key-service.sh
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
chmod +x "${SCRIPT_DIR}/wifi-key-apply.js" "${SCRIPT_DIR}/usb-wifi-trigger.sh"

# 1. Servicio systemd template invocado por udev al conectar una USB
cat <<EOF > /etc/systemd/system/myplayad-usb-wifi@.service
[Unit]
Description=MyPlayAd USB Wi-Fi Key Handler (%i)
After=NetworkManager.service

[Service]
Type=oneshot
ExecStart=${SCRIPT_DIR}/usb-wifi-trigger.sh %i
EOF

# 2. Regla udev para detectar particiones USB (sd[a-z][0-9]*)
cat <<'EOF' > /etc/udev/rules.d/99-myplayad-wifi-key.rules
ACTION=="add", SUBSYSTEM=="block", ENV{ID_BUS}=="usb", ENV{DEVTYPE}=="partition", TAG+="systemd", ENV{SYSTEMD_WANTS}="myplayad-usb-wifi@%k.service"
EOF

# 3. Servicio systemd al arranque (carga la llave persistida en /boot/firmware sobre OverlayFS)
cat <<EOF > /etc/systemd/system/myplayad-wifi-boot.service
[Unit]
Description=MyPlayAd Wi-Fi Key Boot Loader (OverlayFS Persistent)
After=NetworkManager.service
Wants=NetworkManager.service

[Service]
Type=oneshot
ExecStart=/usr/bin/node ${SCRIPT_DIR}/wifi-key-apply.js --boot

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable myplayad-wifi-boot.service
udevadm control --reload-rules

echo "✅ Servicio de Llave USB Wi-Fi instalado y habilitado."
