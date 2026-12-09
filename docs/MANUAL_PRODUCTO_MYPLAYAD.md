# Manual de Producto y Arquitectura de Sistema — MyPlayAd

---

## 1. Resumen Ejecutivo y Visión del Producto

**MyPlayAd** es una plataforma tecnológica publicitaria de cartelería digital interactiva (*Digital Out-of-Home / Phygital*) que transforma televisores y pantallas comerciales en estaciones de entretenimiento y publicidad de alto impacto.

A diferencia de la cartelería digital pasiva tradicional, MyPlayAd implementa un **Layout Dual Responsivo**:
1. **Zona Arcade Interactiva:** Minijuegos retro (Arkanoid, Snake, Space Invaders, Cyber Canyon, etc.) renderizados a 60 fps con estética CRT. Los espectadores en el punto de venta pueden escanear un código QR local con su teléfono móvil y jugar al instante como control remoto, **sin necesidad de descargar aplicaciones** (WebRTC P2P en el navegador).
2. **Zona Publicitaria de Video (MyPlayAd Media):** Espacio de alta visibilidad donde rotan spots de video corporativos y comerciales, sincronizados y cacheados localmente en el dispositivo para garantizar reproducción continua e ininterrumpida incluso ante caídas de conexión a Internet.

---

## 2. Nomenclatura Oficial del Ecosistema MyPlayAd

La plataforma se organiza en cuatro pilares tecnológicos de producto claramente definidos:

* **🕹️ MyPlayAd Hub:** Es el dispositivo y hardware físico edge (la "consola" o microcomputador en punto de venta, basado en **Raspberry Pi 4 o Raspberry Pi 5 desde 1GB RAM**, módem industrial 4G LTE y almacenamiento blindado).
* **🖥️ MyPlayAd Kiosk:** Es la pantalla interactiva y el entorno de visualización (tótems verticales de centros comerciales, pantallas portables en negocios, o el Kiosco Virtual en navegador `/demo`). Cuenta con dos perfiles de software: **Kiosk Estándar** (`screen/`) y **Kiosk Lite Embebido** (`screen-lite/`).
* **🎬 MyPlayAd Media:** Es el subsistema de distribución publicitaria y pauta multimedia (gestión de videos comerciales, almacenamiento cloud, sincronización local con FFmpeg, control estricto de cuotas por plan y pausas publicitarias obligatorias pre-juego).
* **🌐 MyPlayAd Portal:** Es la plataforma web centralizada (`portal/`) en la nube para administración de clientes, asignación de pauta, monitoreo de pantallas, control de energía HDMI-CEC y analítica.

```mermaid
flowchart TD
    subgraph Cloud["Nube MyPlayAd (VPS / Docker)"]
        Portal["MyPlayAd Portal<br/>(Next.js 16 + Prisma + PostgreSQL)"]
        VideosServer["MyPlayAd Media Server<br/>(Nginx / Storage / FFmpeg)"]
        MQTTBroker["Broker MQTT Mosquitto<br/>(Comandos en Tiempo Real)"]
        SignalingServer["Servidor Señalización WebRTC<br/>(WebSocket Node.js)"]
    end

    subgraph Hub["MyPlayAd Hub (Punto de Venta)"]
        RPi["Raspberry Pi 4 / 5 (1GB a 8GB RAM)<br/>+ Módem 4G LTE Plug & Play"]
        Compositor["Compositor Wayland<br/>• Cage (Lite / 1GB)<br/>• labwc (Estándar / Desktop)"]
        NodeServer["Servidor Node.js Local (:8090)<br/>• Sincronizador MyPlayAd Media<br/>• Cliente MQTT CEC/Sync<br/>• Servidor Web Local"]
        Chromium["Chromium Kiosk (Wayland Nativo)<br/>• Canvas Dual Layout (Juego + Media)"]
        
        RPi --> Compositor
        Compositor --> NodeServer
        Compositor --> Chromium
    end

    subgraph KioskDisplay["MyPlayAd Kiosk (Pantalla)"]
        Display["Tótem Vertical / Display Comercial 1080p / 4K<br/>(HDMI con soporte HDMI-CEC)"]
        Chromium --> Display
    end

    subgraph Users["Audiencia / Jugadores"]
        Phone["Smartphone (iOS / Android)<br/>Navegador Móvil (WebRTC DataChannel 60fps)"]
    end

    %% Conexiones
    Portal -.->|Publica Comandos| MQTTBroker
    Portal -.->|Registra y Asigna Pauta| VideosServer
    MQTTBroker ==>|Comandos POWER / SYNC| NodeServer
    VideosServer ==>|Descarga de Videos .mp4| NodeServer
    SignalingServer <==>|Handshake SDP / ICE| Chromium
    SignalingServer <==>|Handshake SDP / ICE| Phone
    Phone <==>|Canal de Datos P2P Directo (0ms)| Chromium
```

---

## 3. Modalidades Físicas de Pantallas & Conectividad 4G (Plug & Play)

MyPlayAd dispone de dos formatos de hardware diseñados específicamente para satisfacer las necesidades de visibilidad comercial y movilidad:

```mermaid
flowchart LR
    subgraph ModGrande["🏢 Pantalla Grande Fija"]
        direction TB
        G1["Tótem Vertical 43\" - 65\"+ (4K)"]
        G2["Chasis Fijo Antivandálico"]
        G3["Centros Comerciales / Malls"]
    end

    subgraph ModPortable["🏪 Pantalla Mediana Portable"]
        direction TB
        P1["Display Compacto 32\" - 43\" (1080p)"]
        P2["Atril Portable / Soporte Rápido"]
        P3["Negocios, Ferias y Stands"]
    end

    subgraph Conectividad["📶 Conexión 4G LTE Incluida"]
        C1["Módem Celular Industrial Integrado"]
        C2["SIM de Datos Multi-Operador"]
        C3["⚡ Solo requiere electricidad (Plug & Play)"]
    end

    ModGrande --> Conectividad
    ModPortable --> Conectividad
```

### 3.1. Pantalla Grande Fija (Para Centros Comerciales / CC y Malls)
* **Entorno Objetivo:** Pasillos principales, plazas de eventos, accesos peatonales y plazoletas de comidas en Centros Comerciales (CC / Malls) de alto tránsito.
* **Formato Físico:** Tótem vertical estilizado de 43", 55" o 65"+ con panel LCD/LED de alto brillo y resolución Full HD o 4K.
* **Instalación y Operación:** Estructura fija con base firme para anclaje al suelo y diseño optimizado para proteger los componentes internos en operación comercial continua.
* **Objetivo Comercial:** Máximo impacto visual publicitario, entretenimiento masivo y permanencia prolongada del cliente frente a las marcas pautantes.

### 3.2. Pantalla Mediana Portable (Para Negocios Locales, Ferias y Stands)
* **Entorno Objetivo:** Locales comerciales independientes (retail, bares, restaurantes, gimnasios), ferias de exposición, stands comerciales temporales y eventos corporativos.
* **Formato Físico:** Pantalla compacta de 32" a 43" en orientación vertical montada sobre base portable ligera o atril ajustable.
* **Facilidad de Transporte:** Pesa significativamente menos y permite ser trasladada e instalada en menos de 5 minutos por una sola persona.
* **Objetivo Comercial:** Flexibilidad para activar promociones temporales, capturar la atención en pasillos de ferias y ambientar puntos de venta con espacio moderado.

### 3.3. Módulo de Conectividad 4G LTE Incluido: "¡Lo único que necesitas es electricidad!"
Tradicionalmente, instalar cartelería digital en un centro comercial o en un stand de feria requería trámites burocráticos con el departamento de TI, solicitar permisos de apertura de puertos en firewalls o pagar costosos puntos de red cableados.

MyPlayAd elimina completamente esta fricción:
* **Módem Celular 4G LTE Integrado:** Cada estación física cuenta con un módem industrial USB/PCIe con antena de alta ganancia y SIM de datos multi-operador ya configurada.
* **Cero Configuración de Red Local:** No requiere solicitar contraseñas de redes Wi-Fi públicas ni lidiar con portales cautivos.
* **Plug & Play Total:** **¡Lo único que necesitas es una toma de electricidad (110V/220V)!** Al conectar el enchufe, la pantalla enciende, se conecta a Internet mediante 4G en menos de 10 segundos, contacta al Portal MyPlayAd, sincroniza los videos locales y comienza su rotación publicitaria y juegos arcade.

### 3.4. Modalidad Kiosco Virtual (Digital Signage en Navegador para PC, Laptops y Smart TVs)
Para establecimientos comerciales, oficinas, franquicias o stands que deseen proyectar la experiencia publicitaria e interactiva MyPlayAd **sin necesidad de adquirir hardware físico adicional** (consola Raspberry Pi 5 ni módems 4G):

* **Operación 100% Basada en Navegador:** Cualquier ordenador con Windows, macOS, Linux o televisor Smart TV con navegador web moderno puede transformarse instantáneamente en un quiosco MyPlayAd accediendo a `/demo` desde el Portal Web.
* **Segmentación por Plan y Pantalla:**
  * Al ingresar con credenciales de **Cliente Comercial**, el Kiosco Virtual detecta el plan suscrito (`currentUser.plan.games`) y desbloquea únicamente los minijuegos contratados, cargando la lista de reproducción de videos asignada a su pantalla virtual.
  * Al ingresar como **Super Administrador**, habilita el catálogo íntegro de los 13 minijuegos arcade y permite asociar cualquier pantalla registrada o la pantalla virtual global.
* **Soporte de Pantalla Completa y Orientaciones:** Permite alternar entre formato apaisado (16:9) y tótem vertical (9:16) con un solo clic o mediante el atajo `F11` para una experiencia inmersiva limpia.

---

## 4. Especificaciones de Hardware — MyPlayAd Hub

Para garantizar una operación ininterrumpida 24/7 en locales comerciales al menor costo de adquisición, el hardware **MyPlayAd Hub** de cada punto de venta admite tanto la nueva generación de placas de bajo consumo como estaciones de alta capacidad:

| Componente | Especificación Recomendada | Función en MyPlayAd |
| :--- | :--- | :--- |
| **MyPlayAd Hub (Económico / 1GB)** | **Raspberry Pi 5 (1GB)** ($45 USD) o **Raspberry Pi 4 (1GB / 2GB)** | Consola embebida ultraligera. Corre bajo Raspberry Pi OS Lite 64-bit con Cage Wayland y ZRAM (consumo ~380MB RAM). |
| **MyPlayAd Hub (Estándar)** | **Raspberry Pi 5 (2GB, 4GB u 8GB)** o **Raspberry Pi 4 (4GB)** | Reproducción dual de video y juegos a 60 fps con soporte para entornos desktop completos o modo Lite. |
| **Módem Celular** | Módulo 4G LTE Industrial (SIM multi-operador) | Conectividad autónoma a Internet sin requerir Wi-Fi ni red cableada local. |
| **Almacenamiento** | MicroSD A2 Clase 10 (16GB, 32GB o 64GB) | Sistema operativo en modo solo lectura (OverlayFS), caché local de videos y binarios de juegos. |
| **Refrigeración** | Cooler activo oficial o disipador pasivo de aluminio | Prevención de *thermal throttling* en reproducción continua de video 24/7. |
| **Conectividad de Video** | Cable Micro-HDMI a HDMI con soporte CEC | Transmisión de video a 1080p/4K y control remoto de energía (encendido/apagado de TV). Conectar a **HDMI 0**. |
| **Pantalla / Monitor (MyPlayAd Kiosk)** | Televisor o Display Comercial (Full HD o 4K) | Orientación vertical (9:16) u horizontal (16:9) con HDMI-CEC habilitado. |
| **Alimentación** | Fuente oficial Raspberry Pi USB-C (15W para RPi 4 / 27W para RPi 5) | Suministro eléctrico estable para evitar bloqueos por bajo voltaje. |

---

## 5. Arquitectura de Software de MyPlayAd Kiosk (`screen/` y `screen-lite/`)

El sistema cuenta con **dos perfiles de software oficiales** según la memoria RAM del hardware:

1. **Perfil Embebido Ligero Universal ([`screen-lite/`](../screen-lite/)):**  
   * **Hardware Objetivo:** MyPlayAd Hub con Raspberry Pi 5 (1GB / 2GB) y Raspberry Pi 4 (1GB / 2GB).
   * **Pila de Software:** Raspberry Pi OS Lite (64-bit) + compositor Wayland **Cage** (~18MB RAM) + **ZRAM Swap LZ4** (añade 1GB de RAM virtual comprimida) + **Chromium Wayland** afinado (<350MB RAM con límite de 2 subprocesos) + **OverlayFS** nativo.
   * **Consumo de Memoria:** Apenas **~380 MB**, dejando más de 600 MB libres en placas de 1GB.
   * **Arranque:** En frío en solo **5 a 8 segundos**.

2. **Perfil Kiosco Estándar ([`screen/`](../screen/)):**  
   * **Hardware Objetivo:** MyPlayAd Hub con Raspberry Pi 5 (4GB u 8GB) con Raspberry Pi OS Desktop.
   * **Pila de Software:** Compositor Wayland `labwc` + `swaybg` + Chromium en modo kiosco.

### 5.1. Rotación Vertical por Hardware (Kernel DRM/KMS)
En lugar de forzar a Chromium o a la CPU a transformar y rotar cada frame en memoria, la rotación de pantalla se delega al Kernel de Linux vía `/boot/firmware/cmdline.txt`:
```text
video=HDMI-A-1:1920x1080@60,rotate=90
```
Esto garantiza aceleración gráfica fluida por GPU (`v3d`) y libera el 100% de la CPU para el juego y el video.

### 4.2. Compositor Wayland Ultraligero (`labwc`)
Se reemplaza el entorno de escritorio tradicional (X11 / PIXEL) por `labwc`, un compositor Wayland minimalista sin barras de tareas, iconos, ventanas ni fondos de escritorio que consuman recursos.

### 4.3. Servidor Node.js Local (`server.js` en `:8090`)
Cada Raspberry Pi corre un micro-servidor local autónomo con las siguientes responsabilidades:
* **Sincronización Inteligente de Videos:** Consulta la API central (`https://videos.myplayad.com/api/screen/:id`) para conocer su lista de reproducción asignada. Descarga automáticamente videos nuevos y purga videos obsoletos.
* **Transcodificación Local con FFmpeg:** Al descargar un video, FFmpeg lo re-escala localmente a 720p con perfiles optimizados para hardware ARM, garantizando reproducción simultánea del video publicitario sin tirones mientras corre el motor arcade.
* **Escucha MQTT en Tiempo Real:** Conectado al broker central, recibe comandos instantáneos:
  * `SYNC_VIDEOS`: Fuerza la actualización inmediata del contenido publicitario.
  * `POWER_ON` / `POWER_OFF`: Envía señales CEC mediante `cec-utils` por el puerto HDMI para apagar o encender el televisor sin intervención humana.
* **Streaming Server-Sent Events (SSE):** Mantiene un canal abierto hacia la interfaz de Chromium para recargar la lista de videos en caliente en cuanto finaliza una descarga.

### 4.4. Chromium en Modo Kiosco Blindado
Chromium se lanza directamente sobre Wayland con flags estrictas para operación comercial desatendida:
* `--ozone-platform=wayland`: Renderizado nativo sobre Wayland sin necesidad de servidor X11 intermedio.
* `--password-store=basic`: Desactiva por completo las solicitudes de desbloqueo de GNOME Keyring al iniciar sesión automática.
* `--autoplay-policy=no-user-gesture-required`: Permite la reproducción automática y en bucle de videos con audio/video sin requerir clics humanos.
* `--kiosk --noerrdialogs --disable-infobars`: Oculta cualquier mensaje de error, diálogos de traducción o bordes de ventana.

### 4.5. Ocultamiento de Puntero de Ratón
Para una estética arcade limpia, se combinan dos técnicas:
1. Generación de un tema de cursor vacío a nivel de sistema Wayland (`~/.icons/empty`).
2. Regla CSS global en la aplicación web: `* { cursor: none !important; }`.

### 4.6. Desactivación Total de Reposo del Sistema Operativo (`disable_sleep.sh`)
Para evitar que el Raspberry Pi 5 o el sistema operativo Debian/Wayland entren en modo ahorro de energía, suspensión o pantalla negra por falta de interacción física de ratón/teclado, el sistema ejecuta `screen/disable_sleep.sh`:
* Enmascara y deshabilita en `systemd` los objetivos: `sleep.target`, `suspend.target`, `hibernate.target` y `hybrid-sleep.target`.
* Desactiva el apagado automático de señal HDMI (DPMS timeout = 0) en el compositor Wayland.
* Asegura que el monitor comercial **únicamente** se apague o encienda cuando el Super Administrador envíe los comandos remotos `POWER_OFF` / `POWER_ON` (HDMI-CEC) desde el Portal.

### 4.7. Suspensión Automática por Inactividad o Vencimiento del Cliente
El reproductor local consulta de forma periódica (`/api/public/screens/:id/current` y `/api/public/screens/:id/videos`) y reacciona de inmediato ante eventos MQTT `SYNC`:
* **Cliente Inactivo:** Si el Super Administrador pausa la cuenta del cliente comercial, la pantalla entra de inmediato en modo Standby.
* **Plan Vencido:** Si la fecha límite de vigencia de la suscripción del cliente expira (`planEndsAt < hoy`), el sistema suspende de forma automática la pantalla.
* Mientras la pantalla esté en suspensión comercial por inactividad o plan vencido, **no reproducirá videos publicitarios ni minijuegos arcade** hasta que la cuenta sea reactivada y cuente con un plan vigente.

---

## 5. Motor Arcade y Control Móvil WebRTC (`games/`)

1. **Latencia Cero en QR:** Cada minijuego incluye su propio generador local de códigos QR (`qrcode.min.js`), eliminando peticiones a APIs externas de Google Charts o CDN y garantizando que el QR aparezca al instante en pantalla.
2. **Conexión P2P Directa (WebRTC DataChannel):** Cuando el usuario escanea el código con su cámara, se conecta a `dev-controllers.myplayad.com` o `controllers.myplayad.com`. Tras un breve intercambio de señalización WebSocket (STUN/TURN), la comunicación entre el móvil y la pantalla pasa a ser directa Peer-to-Peer a través de un canal de datos binario de alta frecuencia (60Hz) con vibración háptica al pulsar botones o mover el pad direccional.
3. **Validación de Identidad y Nickname:** El sistema exige al jugador ingresar un apodo de al menos 2 caracteres antes de habilitar el control, impidiendo inicios de partida accidentales.
4. **Reproducción Publicitaria Pre-Juego Obligatoria (Pre-Game Video Ad) & Fallback Inteligente:** Cada vez que un jugador escanea el QR y conecta su teléfono, la pantalla arcade consulta la existencia de un spot publicitario activo:
   * **Con Video Activo:** Se reproduce el video en pantalla completa (`#ad-video-overlay`) con temporizador regresivo. El smartphone muestra la pantalla de espera publicitaria (`#ad-waiting-screen` con *"📺 ¡MIRA LA PANTALLA! Tu partida comenzará automáticamente al finalizar el video"*). Al finalizar el video (o por timeout de 65s), el kiosco envía `{ type: 'game_start' }` por DataChannel, activando los controles táctiles y comenzando el juego.
   * **Sin Video Asignado (Fallback):** Si la pantalla no tiene videos asignados, **nunca envía `ad_playing`** al celular; envía inmediatamente `{ type: 'game_start' }` para habilitar el mando táctil sin esperas ni bloqueos en el móvil.
5. **Endurecimiento Táctil en Celulares (Mobile Hardening Anti-Zoom & Anti-Selección):** Todos los controladores móviles incorporan bloqueo estricto de gestos de zoom en iOS Safari (`gesturestart`), pellizco multitáctil en Android (`touchmove`), doble toque rápido (`touchend <= 300ms`), menús contextuales (`contextmenu`) y selección accidental de texto (`user-select: none`). Los campos de texto (`<input>` y `<textarea>`) quedan expresamente protegidos para permitir la escritura del apodo sin impedimentos.
6. **Kiosco Virtual en la Nube (`/demo`):** Para agilizar pruebas, auditorías comerciales y permitir a los clientes operar sin hardware dedicado, el Portal Web incluye el **Kiosco Virtual**:
   * **Modo Twin Console:** Replica fielmente la distribución dual de pantalla (50% juego arcade CRT + 50% video publicitario activo con cabecera `MYPLAYAD TV`).
   * **Segmentación Estricta por Plan:** Los usuarios clientes únicamente pueden seleccionar y jugar los títulos autorizados en su plan de suscripción (`currentUser.plan.games`), reproduciendo la playlist comercial asignada a su pantalla virtual.
   * **Control Remoto Directo:** Soporta el escaneo de código QR local y enlace WebRTC en tiempo real idéntico al quiosco físico comercial.

![Kiosco Virtual MyPlayAd en Modo Horizontal (16:9 TV)](img/12-demo-kiosk-landscape.png)

![Kiosco Virtual MyPlayAd en Modo Vertical (9:16 Tótem)](img/13-demo-kiosk-portrait.png)

---

## 6. Guía de Instalación y Despliegue de un Kiosco

### Paso 1: Flasheo de la Tarjeta MicroSD
1. Descarga e instala **Raspberry Pi Imager**.
2. Selecciona:
   * **Dispositivo:** Raspberry Pi 5.
   * **Sistema Operativo:** *Raspberry Pi OS (64-bit)* basado en Debian Bookworm/Trixie.
3. En las opciones de personalización (engranaje):
   * Asignar nombre de host: ej. `MyPlayAd1`.
   * Crear usuario y contraseña (el instalador soporta cualquier nombre de usuario: `screen`, `consola1`, `consola2`, etc.).
   * Configurar red Wi-Fi o conexión cableada Ethernet.
   * Habilitar servicio SSH con autenticación de clave o contraseña.

### Paso 2: Identificador Único de Pantalla (`config.txt`)
En la partición de arranque de la MicroSD (`/boot/firmware/config.txt`), añade al final del archivo el ID generado en el Portal Web para esa pantalla:
```ini
# Configuración MyPlayAd Screen
SCREEN_ID="b34ab9d7-3639-4cbf-85b8-b5bbd306c1ef"
SCREEN_ROTATE=90
SCREEN_RESOLUTION=1920x1080
```

### Paso 3: Clonar el Repositorio y Ejecutar el Instalador
Conéctate por SSH a la Raspberry Pi y ejecuta según tu placa y sistema operativo:

#### Opción A: Modo Kiosk Lite Embebido (Recomendado para MyPlayAd Hub desde 1GB RAM)
Ideal para placas con 1GB de RAM sobre **Raspberry Pi OS Lite (64-bit)**:
```bash
# Clonar el proyecto
git clone https://github.com/bmecdev/myplayad.git ~/screen

# Entrar a la carpeta screen-lite y ejecutar el instalador universal
cd ~/screen/screen-lite
sudo bash setup_lite.sh
```
*Autodetecta si la placa es RPi 4 o RPi 5, instala el compositor Wayland **Cage**, configura **ZRAM LZ4** (~1.6GB virtuales en RAM), ajusta flags de Chromium a <350MB, habilita auto-encendido **HDMI-CEC** e incluye scripts de protección **OverlayFS**.*

#### Opción B: Modo Kiosco Estándar (Para MyPlayAd Hub con Desktop y >=4GB RAM)
```bash
cd ~/screen/screen
chmod +x setup_kiosk.sh
sudo ./setup_kiosk.sh
```

### Paso 4: Reiniciar
```bash
sudo reboot
```
La Raspberry Pi encenderá directamente en modo kiosco vertical a pantalla completa, despertando el televisor por HDMI-CEC.

### Paso 5: Blindaje Anti-Apagones (Recomendado para Opción A)
Para hacer la tarjeta MicroSD inmune a apagones abruptos cuando los empleados desconectan la pantalla de la pared:
```bash
sudo bash ~/screen/screen-lite/scripts/enable-readonly.sh
sudo reboot
```

---

## 7. Mantenimiento y Operación

### Diagnóstico Rápido por SSH
* **Ver logs del servidor en tiempo real:**
  ```bash
  tail -f ~/screen/server.log
  ```
* **Probar encendido/apagado del televisor mediante HDMI-CEC:**
  ```bash
  bash ~/screen/power.sh on
  bash ~/screen/power.sh off
  ```
* **Comprobar videos descargados en la pantalla:**
  ```bash
  ls -lh ~/screen/videos/*/
  ```
* **Actualización en caliente del software:**
  ```bash
  bash ~/screen/update.sh
  ```
* **Desactivar reposo automático del sistema operativo en el Raspberry Pi:**
  ```bash
  sudo bash ~/screen/disable_sleep.sh
  ```
* **Asociación de Consola física en el Portal:**
  En el Portal MyPlayAd (módulo Pantallas), cada pantalla física puede vincularse con el identificador de la consola (ej. `consola1`, `consola2`) para saber con precisión qué equipo físico y usuario de Linux está operando en cada punto de venta.

---

## 8. Control de Energía y Horarios Programados (Auto Power HDMI-CEC)

Para maximizar la vida útil del display y minimizar el consumo de energía en horas no laborales, el sistema incorpora un motor inteligente de encendido automático por hardware y programación diaria de energía:

### 8.1. Encendido Automático Inmediato al Encender la Raspberry Pi 5 (Boot-time CEC)
Los televisores comerciales y residenciales no se encienden solo con la presencia de señal eléctrica HDMI; por normativas internacionales de consumo eléctrico permanecen en Standby a menos que reciban una orden de encendido activa. MyPlayAd implementa una arquitectura de encendido en 4 capas para que **el televisor se encienda de forma instantánea y seleccione la entrada HDMI correcta en cuanto la Raspberry Pi recibe energía**:

1. **Arranque Temprano del Sistema Operativo (`systemd`):** El servicio `myplayad-tv-poweron.service` se ejecuta al alcanzar `multi-user.target` enviando inmediatamente los frames HDMI-CEC `(echo "on 0"; echo "tx 10:04"; sleep 1; echo "as") | cec-client -s -d 1`. Esto permite que el televisor despierte y precaliente su panel mientras cargan los servicios gráficos.
2. **Activación de Tubería Wayland (`labwc/autostart`):** Al iniciar la sesión gráfica, el compositor ejecuta `power.sh on &`, asegurando la activación del puerto de video (`wlr-randr --output HDMI-A-1 --on --transform $SCREEN_ROTATE`).
3. **Servidor Local Node.js (`server.js`):** Al levantar el servidor HTTP local (:8090), confirma la orden de encendido vía script para certificar disponibilidad de pantalla.
4. **Firmware HDMI Hotplug Forzado (`/boot/firmware/config.txt`):** Con las directivas `hdmi_force_hotplug=1`, `hdmi_force_hotplug:0=1` y `cec_osd_name=MyPlayAd`, la Raspberry Pi nunca corta el reloj HDMI aunque el televisor esté apagado al momento de conectar la consola.
5. **Doble Puerto Micro-HDMI y Refuerzo de 3 Segundos:** Se emite la señal a ambos puertos de la RPi 5 (`/dev/cec0` y `/dev/cec1`) y se despacha un refuerzo de señal activa (`as`) a los 3 segundos para garantizar que Smart TVs con arranque lento de panel completen la conmutación de entrada.

### 8.2. Horarios Comerciales y Control Remoto Cloud
* **Horario de Encendido y Apagado:** Configurable por pantalla desde el Portal (por defecto `08:00` a `22:00`).
* **Ejecución Automática por MQTT:** El servicio `powerScheduler` evalúa cada minuto el estado de las pantallas y despacha comandos `POWER_ON` o `POWER_OFF` hacia el broker MQTT.
* **Control Físico HDMI-CEC:** Al recibir `POWER_OFF`, la Raspberry Pi ejecuta `screen/power.sh off` poniendo el televisor en standby real mediante comandos nativos CEC (`echo "standby 0" | cec-client`). Al llegar la hora de encendido (`POWER_ON`), despierta el televisor y activa la entrada HDMI correspondiente (`echo "on 0" | cec-client`).
* **Capa de Respaldo por Sondeo (Polling):** Si la pantalla se reinicia fuera de horario, la API `/api/public/screens/:id/current` responde indicando que se encuentra en reposo programado (`scheduledPowerOff: true`), activando inmediatamente el modo de reposo visual.

### 8.3. Configuración Requerida por Marca de Televisor (HDMI-CEC)
Para que el televisor reconozca las órdenes de la Raspberry Pi, debe habilitarse el protocolo CEC en su menú de ajustes:

| Marca | Nombre Comercial CEC | Ruta de Menú en el Televisor |
| :--- | :--- | :--- |
| **Samsung** | **Anynet+ (HDMI-CEC)** | *Menú → Configuración → General → Administrador de dispositivos externos → Anynet+ (HDMI-CEC)*: **ACTIVADO**. |
| **LG** | **SIMPLINK (HDMI-CEC)** | *Ajustes → General → Dispositivos → Ajustes de HDMI → SIMPLINK (HDMI-CEC)*: **ACTIVADO** y **Encendido sincronizado**: **ACTIVADO**. |
| **Sony** | **BRAVIA Sync** | *Ajustes → Canales y entradas → Entradas externas → Ajustes de BRAVIA Sync → Control de BRAVIA Sync*: **ACTIVADO**. |
| **TCL / Hisense** | **Control CEC** | *Ajustes → Sistema / Entradas → Control de CEC / HDMI y CEC*: **ACTIVADO** y **Auto encendido de TV**: **ACTIVADO**. |
| **Xiaomi / Android TV** | **HDMI-CEC** | *Ajustes → Preferencias del dispositivo → Entradas → Control HDMI (CEC)*: **ACTIVADO** y **TV auto power on**: **ACTIVADO**. |
| **Philips** | **EasyLink** | *Ajustes → Ajustes generales → EasyLink → EasyLink*: **ACTIVADO** y **Auto encendido**: **ACTIVADO**. |
| **Panasonic** | **VIERA Link** | *Menú → Configuración → Ajustes VIERA Link → VIERA Link*: **ACTIVADO** y **Encendido automático**: **ACTIVADO**. |

---

## 9. Segmentación Estricta de Videos por Cliente

Para salvaguardar la privacidad comercial y evitar que videos de un cliente se reproduzcan en pantallas ajenas:

1. **Aislamiento a Nivel de Base de Datos:**
   * Cada video tiene asignado un propietario (`video.userId`).
   * Cada pantalla asignada a un cliente tiene un propietario (`screen.userId`).
2. **Validación en Servidor:**
   * Al asignar videos existentes en el detalle de una pantalla, la API restringe la consulta estrictamente a los videos pertenecientes al cliente dueño de esa pantalla.
   * La API pública `/api/public/screens/:id/videos` que descarga los videos en el reproductor físico filtra en su consulta SQL/Prisma que los videos pertenezcan al mismo `userId` de la pantalla.
   * Si un Super Admin o usuario intenta asignar un video perteneciente al Cliente A en una pantalla del Cliente B, el sistema rechaza la operación con código HTTP 400/403.

---

## 10. Sistema de Premios, Redención en Caja y Captación de Leads (Multi-tenant)

MyPlayAd incorpora un motor integral de gamificación y generación de prospectos comerciales que premia a los usuarios que superan récords de puntuación en las pantallas físicas:

1. **Configuración Dinámica y Puntajes Sugeridos:**
   * Cada pantalla (o **Grupo de Pantallas**) permite configurar incentivos por juego: título del premio (ej: *"1 Café Gratis"*), puntuación mínima requerida (con referencias calibradas **Fácil / Medio / Difícil** para los 13 juegos) y minutos de vigencia para canje inmediato.
   * El Super Administrador controla por Plan (`allowRewards`) qué niveles de suscripción tienen habilitado este módulo.
2. **Captación de Datos y Consentimiento Legal:**
   * Tras superar el récord, el smartphone del jugador presenta un formulario protegido contra zoom donde captura Nombre, Email, WhatsApp y aceptación obligatoria de la política de tratamiento de datos personales y recepción de promociones.
3. **Validación Antifraude en Punto de Venta y Edición de Leads:**
   * El sistema emite un código alfanumérico único (ej: `WIN-8392`) con temporizador regresivo visible en el móvil.
   * El comerciante busca y valida el código o correo desde el Portal (`/rewards`), quemando el código para evitar reutilizaciones posteriores o capturas de pantalla de otros días. También puede corregir nombre, correo o WhatsApp si el jugador cometió un error de digitación.
4. **Exportación y Aislamiento:**
   * Arquitectura multi-tenant absoluta: cada cliente solo puede consultar, validar, editar y exportar los prospectos generados en sus propios kioscos. El Super Admin dispone de filtro global por cliente.
   * Botón de descarga en formato CSV / Excel listo para campañas de difusión externa.

---

## 11. Cupo Libre de Juegos por Plan y Grupos de Pantallas

* **Selección Libre de Juegos (`maxGames`):** Cada plan define la cantidad máxima de juegos simultáneos que el cliente puede activar del catálogo completo (o acceso ilimitado en planes VIP). El cliente activa o cambia sus juegos libremente desde `/games` y el sistema sincroniza sus pantallas y Kiosco Virtual al instante, desactivando automáticamente cualquier juego que deje de estar habilitado.
* **Grupos de Pantallas (`ScreenGroup`):** Los clientes con múltiples sedes o televisores pueden agrupar sus pantallas y aplicar masivamente **Juego y Premio** o **Videos** (en modo agregar o reemplazar) con sincronización MQTT en tiempo real, conservando la libertad de ajustar cualquier pantalla individualmente.




---

## 12. Equipos Oficiales MyPlayAd y Modelo Comercial por Hub

MyPlayAd opera bajo **3 modalidades físicas oficiales** gestionadas desde un único portal:

1. **Hub MyPlayAd (HDMI):** Dispositivo Plug & Play que se conecta a los televisores existentes del cliente (horizontal o vertical) para convertirlos en estaciones interactivas con publicidad y juegos por QR.
2. **Kiosco Mediano:** Estación portable (32"–43") con Hub integrado, ideal para tiendas locales, recepciones, ferias y stands.
3. **Kiosco Grande:** Kiosco vertical fijo de gran formato (43"–65"+ 4K) con Hub integrado, diseñado para centros comerciales y áreas de alto tráfico.

### Estructura de Cobro (Plan por Hub + Renta Mensual)
* **Plan por Hub (Servicio de Nube):** Cada Hub tiene su propio plan con cuota de videos, cupo libre de juegos y permiso de Premios & Leads. El servicio de nube se ofrece en modalidad **Mensual** o **Anual** (con **Descuento Anual %** configurable exclusivamente por el Super Admin).
* **Arriendo de Equipos Físicos (`Hub`, `Kiosco Mediano`, `Kiosco Grande`):** El canon de arriendo de equipos es **únicamente mensual** y solo es editable por el Super Admin (el cliente lo visualiza en solo lectura).
* **Cobro Unificado y Prorrateo:** Todos los Hubs de un cliente comparten la misma fecha de corte mensual. Si se añade un Hub a mitad del mes vigente (ventana de 28–31 días), se calcula automáticamente el prorrateo por regla de 3. El cliente consulta el desglose completo en **`Mi Facturación`** (`/billing`) y puede programar cambios de plan para el próximo corte desde **`Plan de este Hub`**.

---

## 13. Experiencia Multijugador Simultáneo (1 a 4 Jugadores)

Los 5 títulos arcade ideales del catálogo soportan partidas simultáneas de **1 a 4 jugadores** escaneando el **mismo código QR**:
* **🐍 Snake**, **🔫 Duck Hunt**, **🚀 Galaga**, **👾 Space Invaders** y **👻 Pac-Man**.
* **Lobby QR rápido:** al ingresar el Jugador 1, el QR permanece visible junto a los 4 cupos (`P1`–`P4`) con cuenta regresiva de 15 segundos y botón **Iniciar partida ahora** en el celular de P1.
* **Podio y Premios individuales:** cada jugador juega con su propio color neón, puntaje y vidas; al finalizar se muestra el podio 1°–4° en pantalla y cada teléfono recibe su puesto, puntaje y validación individual de premio (`reward.js`).

---

## 14. Operación Autónoma del Hub (Wi-Fi Cifrado, Rotación Kanshi y Modos Centrados)

* **Wi-Fi Cifrado AES-256-GCM (MQTT + USB + OverlayFS):** El Hub escanea redes cercanas a demanda por MQTT (`WIFI_SCAN`), aplica credenciales cifradas remotamente por MQTT (`APPLY_WIFI_KEY`) o mediante memoria USB (`myplayad-wifi.key`), y las reconecta automáticamente tras cada reinicio bajo OverlayFS mediante `myplayad-wifi-boot.service`.
* **Rotación en caliente vía `kanshi`:** Permite alternar entre Vertical (9:16) y Horizontal (16:9) en segundos desde el Portal sin reiniciar el equipo.
* **Modos Centrados Automáticos:** Cuando un Hub tiene solo videos asignados o solo un juego activo, la interfaz centra automáticamente ese contenido a pantalla completa (`.video-only` / `.game-only`).
