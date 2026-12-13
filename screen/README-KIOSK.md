# Configuración de Kiosk Mode para Cartelería Digital en Raspberry Pi 5 (Bookworm/Wayland)

Este documento detalla todos los pasos y configuraciones implementadas en esta Raspberry Pi 5 para convertirla en un reproductor de cartelería digital autónomo a prueba de fallos. El sistema utiliza **labwc** (el compositor Wayland por defecto en RPi OS Bookworm).

## 1. Rotación Vertical Permanente e Indestructible (Kernel KMS / Hotplug-safe)
En la Raspberry Pi 5 (Wayland/labwc), para que la pantalla **arranque vertical y nunca regrese a horizontal** al desconectar el cable HDMI o cambiar de TV:

1. **A nivel de Kernel Linux (`/boot/firmware/cmdline.txt`):**
   Se agrega al final de la línea:
   ```text
   video=HDMI-A-1:1920x1080@60,rotate=90
   ```
   *(O `rotate=270` según la orientación física del televisor).*

2. **A nivel de Entorno Gráfico (`kanshi` + `wlr-randr`):**
   El demonio `kanshi` y la utilidad `wlr-randr` mantienen la rotación vertical dinámica en Wayland sin forzar resoluciones fijas que puedan fallar con televisores 4K o 1080p.

## 2. Lectura Automática de Variables desde la MicroSD
Para permitir la configuración en masa cambiando la memoria MicroSD, añadimos identificadores al final del archivo de hardware base de la Raspberry Pi.

**Archivo:** `/boot/firmware/config.txt`
Se añade al final:
```text
# MyPlayAd Config
SCREEN_ID=bc502bba-859c-461c-a795-f6e4bf2d4931

# Entorno del Hub (opcional):
# Omitir (o usar MYPLAYAD_ENV=production) para Producción.
# Usar MYPLAYAD_ENV=staging para apuntar a Staging (dev-portal / dev-videos / rama staging).
# MYPLAYAD_ENV=staging

# Orientación de la Pantalla:
# SCREEN_ROTATE=90   (Vertical estándar)
# SCREEN_ROTATE=270  (Vertical invertido)
# SCREEN_ROTATE=0    (Horizontal estándar)
SCREEN_ROTATE=90

# Opciones de Resolución de Pantalla (opcional, por defecto toma la nativa de la TV):
# SCREEN_RESOLUTION=1920x1080 (1080p Full HD)
# SCREEN_RESOLUTION=3840x2160 (4K UHD)
# SCREEN_RESOLUTION=1280x720  (720p HD)
SCREEN_RESOLUTION=1920x1080
```
* **Autenticación MQTT Zero-Trust:** NO se guarda ninguna contraseña MQTT en la MicroSD. Al iniciar, `screen/server.js` envía `{ screenId, hardwareSerial }` (serial físico de CPU de la Raspberry Pi) a `POST /api/kiosk/mqtt-auth` y mantiene las credenciales exclusivamente en memoria RAM. Si reemplazas la Raspberry Pi por otra, desvincula el hardware anterior desde el detalle del Hub en el Portal (Super Admin).*

## 3. Fondo de Pantalla Limpio (Sin Iconos ni Barra de Tareas)
Para evitar que se vea el escritorio tradicional de Raspberry Pi y reemplazarlo por un fondo negro con un logotipo:

1. Se instaló `swaybg`: `sudo apt install swaybg`
2. Se colocó el logotipo en `/home/screen/screen/logo.png`.
3. En el script de inicio, se programó la "matanza" de la interfaz por defecto:
   ```bash
   killall pcmanfm wf-panel-pi lwrespawn
   ```
   *(Esto destruye la barra de tareas y el gestor de íconos del escritorio)*.
4. Se ejecuta `swaybg` para dibujar el fondo negro con la imagen centrada.

## 4. Script de Auto-Arranque Maestro
La orquestación de todos estos elementos ocurre automáticamente cada vez que el entorno gráfico inicia, controlando el backend de Node.js y el navegador Chromium.

**Archivo:** `~/.config/labwc/autostart`
```bash
#!/bin/bash

# 1. Leer las variables desde el archivo config.txt de la MicroSD
CONFIG_FILE="/boot/firmware/config.txt"
if [ -f "$CONFIG_FILE" ]; then
    PARSED_ID=$(grep -oP '^SCREEN_ID=\K.*' "$CONFIG_FILE" | tr -d '"' | tr -d "'")
    if [ ! -z "$PARSED_ID" ]; then
        export SCREEN_ID="$PARSED_ID"
    fi
    PARSED_RES=$(grep -oP '^SCREEN_RESOLUTION=\K.*' "$CONFIG_FILE" | tr -d '"' | tr -d "'")
    if [ ! -z "$PARSED_RES" ]; then
        export SCREEN_RESOLUTION="$PARSED_RES"
    fi
fi

# Variables por defecto por si el archivo config.txt no tiene los valores
export SCREEN_ID="${SCREEN_ID:-bc502bba-859c-461c-a795-f6e4bf2d4931}"
export SCREEN_RESOLUTION="${SCREEN_RESOLUTION:-1280x720}"
export REMOTE_VIDEO_SERVER_URL="https://videos.myplayad.com"

# 2. Configurar y lanzar Kanshi (Rotación y Resolución)
mkdir -p ~/.config/kanshi
cat << EOF > ~/.config/kanshi/config
profile default {
    output * mode ${SCREEN_RESOLUTION} transform 90
}
EOF
kanshi &

# 3. Eliminar barra de tareas e íconos de escritorio (Kiosk Mode Puro)
killall pcmanfm wf-panel-pi lwrespawn 2>/dev/null
swaybg -i /home/screen/screen/logo.png -m center -c "#000000" &

# 4. Auto-actualización al encender (Boot-Time Update de producción)
if [ -f "/home/screen/screen/update.sh" ]; then
    echo "[AUTOSTART] Comprobando actualizaciones de produccion en origin/main..."
    bash /home/screen/screen/update.sh || true
fi

# 5. Iniciar el servidor Node en segundo plano
cd /home/screen/screen
SCREEN_ID="${SCREEN_ID:-bc502bba-859c-461c-a795-f6e4bf2d4931}" REMOTE_VIDEO_SERVER_URL="https://videos.myplayad.com" node server.js &

# 6. Darle 3 segundos al servidor para que inicie y abrir Chromium en modo kiosco
sleep 3
chromium --kiosk --noerrdialogs --disable-infobars --no-first-run --enable-features=OverlayScrollbar --disable-features=Translate http://localhost:8090
```

## 5. Encendido Automático del Televisor al Arrancar la Raspberry Pi 5 (HDMI-CEC)
Para que el televisor físico **se encienda solo y cambie a la entrada HDMI de la RPi5** en el momento en que se enchufa o prende la consola:

1. **A nivel de Firmware (`/boot/firmware/config.txt`):**
   ```text
   hdmi_force_hotplug=1
   hdmi_force_hotplug:0=1
   hdmi_force_hotplug:1=1
   cec_osd_name=MyPlayAd
   ```
   *(Esto asegura que la RPi5 genere señal HDMI y active el bus CEC incluso si el TV está apagado al conectarla).*

2. **A nivel de Sistema Operativo (`systemd`):**
   Se ejecuta un servicio inmediato en el arranque del sistema (`myplayad-tv-poweron.service`):
   ```bash
   (echo "on 0"; echo "tx 10:04"; sleep 1; echo "as") | cec-client -s -d 1
   ```
   *(Envía la señal estándar HDMI-CEC `<Image View On>` y activa la entrada HDMI correspondiente).*

3. **A nivel de Kiosko (`labwc/autostart` y `server.js`):**
   Tanto el script de autostart del compositor como el servidor Node.js ejecutan `power.sh on`, reforzando la señal a los 3 segundos para aquellos televisores cuyo panel tarda en completar el encendido.

4. **Configuración en el Menú del Televisor (Muy Importante):**
   Asegúrate de que en el televisor esté habilitado el control HDMI-CEC (los fabricantes le dan nombres comerciales):
   - **Samsung:** Configuración → General → Administrador de dispositivos externos → *Anynet+ (HDMI-CEC)*: **Activado**.
   - **LG:** Ajustes → General → Dispositivos → Ajustes de HDMI → *SIMPLINK (HDMI-CEC)*: **Activado** y *Encendido sincronizado*: **Activado**.
   - **Sony:** Ajustes → Canales y entradas → Entradas externas → *Ajustes de BRAVIA Sync* → *Control de BRAVIA Sync*: **Activado**.
   - **TCL / Hisense / Philips / Panasonic:** Ajustes → Sistema / Entradas → *Control CEC*: **Activado** / *Encendido automático por dispositivo*: **Activado**.

## 6. Prevención del Pop-up de Traducción y Puntero Mouse (CSS)
Para evitar que Chromium sugiera traducir el contenido, se modificó el código fuente web:
- **`index.html`**: Se agregó `<html translate="no">` y `<meta name="google" content="notranslate">`.
- **`style.css`**: Se forzó la invisibilidad del cursor sobre elementos web mediante `* { cursor: none !important; }`.

## 6. Ocultamiento Extremo del Ratón
Ya que Wayland y los iFrames complican el ocultamiento del mouse, se implementaron 3 capas de seguridad:
1. **Instalación de dependencias y creación del cursor transparente:**
   Para ocultar físicamente el cursor a nivel de compositor Wayland, creamos un tema de cursor vacío con las siguientes instrucciones en terminal:
   ```bash
   sudo apt-get install -y x11-apps
   mkdir -p ~/.icons/empty/cursors
   cd ~/.icons/empty/cursors
   # Crear un PNG 1x1 transparente desde base64
   echo "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" | base64 -d > empty.png
   # Archivo de configuración del cursor
   echo "24 0 0 empty.png" > empty.cursor
   # Generar archivo binario de cursor
   xcursorgen empty.cursor empty
   # Copiar para cubrir todos los estados del ratón
   for c in left_ptr default pointer arrow crosshair text; do cp empty $c; done
   # Crear el índice del tema
   mkdir -p ../
   echo -e "[Icon Theme]\nName=empty\nComment=Empty Cursor Theme" > ../index.theme
   ```
2. **Asignación a nivel sistema en labwc:**
   En el archivo de variables de entorno de labwc (`~/.config/labwc/environment`), se añadió:
   ```text
   XCURSOR_THEME=empty
   XCURSOR_SIZE=24
   ```
3. **Refuerzo con CSS:**
   Se aplicó la regla global `* { cursor: none !important; }` en la aplicación web (`style.css`).

---
*Para modificar cualquier configuración, usa SSH o conecta un teclado físico y presiona `Alt+F4` para cerrar el modo kiosco y acceder a la terminal.*

## 7. Solución de Problemas (Troubleshooting)
- **El Kiosko arranca pero la página no carga (Node se cierra):** 
  Si Node.js falla silenciosamente, es posible que la carpeta `node_modules` esté corrupta por una actualización del sistema.
  **Solución:** Conéctate por SSH y reconstruye los paquetes:
  ```bash
  cd /home/screen/screen
  rm -rf node_modules package-lock.json
  npm install
  sudo reboot
  ```


---

## 6. Novedades del Hub (Entorno Staging, Wi-Fi Cifrado, Rotación Kanshi y Modos Centrados)

### Entorno Staging vs Producción (`MYPLAYAD_ENV`)
En `/boot/firmware/config.txt` se puede definir el entorno al que apunta el Hub:
```text
SCREEN_ID=<UUID-DE-LA-PANTALLA>
MYPLAYAD_ENV=staging   # Omitir o usar "production" para Producción
```
- En `staging`: el Hub consulta la API de `https://dev-portal.myplayad.com`, abre los juegos de Staging y las actualizaciones OTA (`update.sh`) descargan de la rama `staging` (con fallback automático vía tarball HTTPS de GitHub si `git` no está instalado).
- En `production`: apunta a `https://portal.myplayad.com` y rama `main`.
- **Importante (OverlayFS):** `update.sh` nunca sobreescribe `/media/root-ro` en caliente mientras OverlayFS está montado (evita corrupción de inodos en `node_modules`). Para persistir cambios en la microSD, desactivar OverlayFS, sincronizar y reactivar.

### Conexión Wi-Fi Cifrada (MQTT en Vivo + Llave USB + Persistencia OverlayFS)
- **Escaneo en vivo (`WIFI_SCAN`):** al abrir el configurador Wi-Fi en el Portal, el Hub enciende `wlan0` si estaba apagado (`nmcli radio wifi on`), escanea redes cercanas y las reporta por MQTT + heartbeat.
- **Aplicación directa por MQTT (`APPLY_WIFI_KEY`):** recibe el payload cifrado AES-256-GCM, lo aplica con `wifi-key-apply.js --file`, guarda `/boot/firmware/myplayad-wifi.key` y conecta inmediatamente.
- **Arranque persistente (`myplayad-wifi-boot.service`):** instalado mediante `sudo bash screen/install-wifi-key-service.sh`; en cada reinicio bajo OverlayFS lee `/boot/firmware/myplayad-wifi.key`, espera a que `wlan0` esté listo y reconecta automáticamente.

### Rotación en Caliente sin `wlr-randr` (`rotate.sh`)
- `rotate.sh` aplica la rotación en Wayland (`labwc`) usando **`kanshi`** automáticamente cuando `wlr-randr` no está instalado, además de persistir `SCREEN_ROTATE` en `/boot/firmware/config.txt` y `rotate=` en `/boot/firmware/cmdline.txt`.

### Modos Centrados Automáticos (`.game-only` y `.video-only`)
- Si el Hub **no tiene videos** asignados, el juego se centra ocupando toda la pantalla (`.game-only`).
- Si el Hub **solo tiene videos** y ningún juego activo, el reproductor de video se centra ocupando toda la pantalla (`.video-only`).
