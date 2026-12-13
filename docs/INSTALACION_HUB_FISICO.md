# Guía de Instalación de Hub Físico MyPlayAd (Raspberry Pi OS Lite 64-bit)

Este documento describe el procedimiento estándar paso a paso para aprovisionar un **Hub físico MyPlayAd** (Raspberry Pi 4 / Raspberry Pi 5) desde el primer encendido posterior al quemado del sistema operativo **Raspberry Pi OS Lite (64-bit)** en la MicroSD hasta su puesta en marcha y vinculación con el Portal.

---

## Prerrequisito: Obtener el `SCREEN_ID` en el Portal

Antes de terminar la configuración de la MicroSD necesitarás un **`SCREEN_ID`** (UUID único del Hub):

1. Inicia sesión como **Super Admin** en el Portal:
   - **Producción:** `https://portal.myplayad.com`
   - **Staging (pruebas):** `https://dev-portal.myplayad.com`
2. Ve a la sección **Hubs** (`/screens`).
3. **Crea un Hub nuevo** (o toma el `SCREEN_ID` de un Hub ya creado que **no esté asociado** a ningún equipo físico, es decir, cuyo estado sea `HW: Sin vincular`).
4. Copia y ten a la mano ese UUID (ejemplo: `9f872161-0df8-4eb8-9eeb-2701d10c1620`).

---

## Paso 1: Primer encendido y conexión por SSH

1. Inserta la MicroSD recién quemada con **Raspberry Pi OS Lite (64-bit)** (con SSH y usuario/contraseña preconfigurados en Raspberry Pi Imager) en la Raspberry Pi.
2. Conecta cable de red (o Wi-Fi preconfigurado), HDMI y alimentación.
3. Desde tu computador, conéctate por SSH al Hub:

```bash
ssh <usuario_hub>@<nombre_hub>.local
```

> Ejemplo: `ssh hub3@MyPlayAd3.local`  
> Ingresa la contraseña configurada al quemar el sistema operativo.

---

## Paso 2: Conectar la USB de instalación e identificar la partición

1. Inserta la **memoria USB de instalación** (que contiene las carpetas `screen` y `screen-lite`) en un puerto USB de la Raspberry Pi.
2. Lista los discos y particiones para identificar la ruta de la memoria USB:

```bash
lsblk -f
```

3. Busca en la lista la partición con sistema de archivos **`vfat`** / **`FAT32`** correspondiente a tu memoria USB.
   - Por lo general será **`sda1`** (`/dev/sda1`).
   - *Si aparece otro nombre (por ejemplo `sdb1`), reemplaza `sda1` por el que veas en tu salida.*

---

## Paso 3: Montar la memoria USB

Crea el punto de montaje y monta la partición identificada:

```bash
sudo mkdir -p /media/usb
sudo mount -o uid=1000,gid=1000 /dev/sda1 /media/usb
```

*(Ajusta `/dev/sda1` si en el Paso 2 apareció otro dispositivo).*

---

## Paso 4: Copiar `screen` y `screen-lite` al Hub

1. Entra a la memoria USB y verifica su contenido:

```bash
cd /media/usb
ls -la
```

2. Copia ambas carpetas al directorio home (`~`) del usuario del Hub:

```bash
cp -r screen ~/
cp -r screen-lite ~/
```

3. Sal de la USB y desmóntala de forma segura antes de retirarla:

```bash
cd ~
sudo umount /media/usb
```

---

## Paso 5: Ejecutar el instalador (`setup_lite.sh`)

1. Entra a la carpeta `screen-lite`:

```bash
cd ~/screen-lite
```

2. Otorga permisos de ejecución al instalador y ejecútalo con `sudo`:

```bash
chmod +x setup_lite.sh
sudo bash ./setup_lite.sh
```

3. **Espera a que finalice toda la instalación** (instalará Wayland/Cage, Chromium, Node.js, servicios de arranque, Wi-Fi boot, protección OverlayFS, etc.).

---

## Paso 6: Reiniciar y verificar la instalación

1. Reinicia el Hub:

```bash
sudo reboot
```

2. Verifica en el televisor/monitor conectado por HDMI que la instalación fue exitosa:
   - Primero aparecerá el **logo de BMEC** durante el arranque.
   - Luego ingresará automáticamente al sistema **MyPlayAd**.

---

## Paso 7: Configurar `SCREEN_ID` y entorno en `config.txt` (MicroSD)

1. Apaga el Hub (puedes desconectar la corriente o ejecutar `sudo poweroff` por SSH).
2. Retira la **MicroSD** de la Raspberry Pi e insértala en el lector de tarjetas de tu computador.
3. Abre la partición de arranque (`bootfs`) y edita el archivo **`config.txt`** con un editor de texto plano.
4. Al final del archivo, configura el bloque de **MyPlayAd**:

### Para Hub de **Producción** (dejar sin `MYPLAYAD_ENV`):

```ini
# MyPlayAd Config
SCREEN_ID=<uuid-del-hub-en-el-portal>
SCREEN_ROTATE=0
SCREEN_RESOLUTION=1920x1080
```

### Para Hub de **Staging / Pruebas** (agregar `MYPLAYAD_ENV=staging`):

```ini
# MyPlayAd Config
SCREEN_ID=<uuid-del-hub-en-el-portal>
MYPLAYAD_ENV=staging
SCREEN_ROTATE=0
SCREEN_RESOLUTION=1920x1080
```

> **Notas importantes:**
> - **Producción vs Staging:** Solo agrega `MYPLAYAD_ENV=staging` si el Hub es para pruebas. Si es para **Producción**, **no agregues `MYPLAYAD_ENV`** (déjalo en blanco / omitido).
> - **Orientación (`SCREEN_ROTATE`):** `0` = Horizontal · `90` = Vertical estándar · `270` = Vertical invertido.
> - **Sin contraseñas en la SD:** **No** pongas `MQTT_PASS` ni `REMOTE_VIDEO_SERVER_URL` en `config.txt`. El Hub resuelve automáticamente las URLs según el entorno y obtiene sus credenciales MQTT por **Zero-Trust en RAM**.

5. Guarda los cambios en `config.txt` y expulsa la MicroSD de forma segura del computador.

---

## Paso 8: Encendido final, vinculación automática y etiqueta QR

1. Inserta nuevamente la MicroSD en el Hub y enciéndelo con conexión a internet (Ethernet o llave USB Wi-Fi).
2. En este primer encendido con su `SCREEN_ID`:
   - El Hub se autenticará automáticamente por **Zero-Trust MQTT** y **vinculará su serial físico (TOFU)** en el Portal.
   - En la pantalla verás la versión activa (ej. `HUB v1.1.0`) y el contenido programado (videos y/o juego).
   - En el Portal el Hub aparecerá **Online** y con su serial vinculado en el detalle del equipo.
3. *(Recomendado)* Entra en el Portal como **Super Admin** a **Etiquetas QR** (`/serials`), imprime la etiqueta con el código QR (`S/N` + `ID`) y pégala en el chasis del Hub para control de inventario y soporte en campo.
