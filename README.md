# MyPlayAd - Interactive Digital Signage & Retro Games

Este repositorio contiene el código fuente completo del sistema MyPlayAd, una plataforma de publicidad interactiva y cartelería digital (Digital Signage) que combina reproducción de videos con minijuegos retro (Arkanoid Clon, Circus Charlie, Cyber Canyon, Duck Hunt, Galaga Clon, Space Invaders Clon, Mega Man Arcade, OutRun Clon, Pacman Clon, Pinball Arcade, Skyroads Clon, Snake Clon, Star Wars: Falcon) controlados en tiempo real desde los teléfonos de los usuarios.

## Arquitectura del Ecosistema MyPlayAd

El ecosistema de MyPlayAd se estructura en cuatro pilares tecnológicos oficiales:

1. **`portal/` — MyPlayAd Portal (Next.js):** El panel de administración web y la API pública. Maneja la programación de campañas publicitarias, gestión de pantallas, catálogo arcade con reproductor interactivo por teclado/QR (`/games`), y el **Kiosco Virtual** en vivo para PC/Smart TV (`/demo`) con rotación de videos comerciales por plan y orientación vertical/horizontal.
2. **`screen/` y `screen-lite/` — MyPlayAd Kiosk (Edge Player):** El reproductor interactivo local que opera sobre las pantallas físicas y tótems. Dispone del perfil estándar en `screen/` (para entornos desktop con `labwc`) y del perfil embebido ultraligero en [`screen-lite/`](screen-lite/) (Wayland directo con Cage + ZRAM a ~380MB RAM para **MyPlayAd Hub** desde 1GB).
3. **`games/` — Catálogo Retro Arcade:** Minijuegos retro interactivos (Arkanoid, Circus Charlie, Cyber Canyon, Duck Hunt, Galaga, Space Invaders, Mega Man, OutRun, Pacman, Pinball, Skyroads, Snake, Star Wars). Vista de pantalla arcade en TV y vista de control táctil en el smartphone vía WebRTC DataChannel (0ms latencia).
4. **MyPlayAd Media — Distribución de Pauta Publicitaria:** El subsistema integral de almacenamiento, sincronización en caché local, cuotas de rotación por plan comercial y anuncios pre-juego obligatorios (*pre-game video ads*).

---

## 📚 Documentación Técnica & Videotutoriales del Portal

Toda la documentación oficial del sistema y sus guías interactivas se encuentran disponibles en la carpeta [`docs/`](docs/):

* 📖 **[Manual del Portal MyPlayAd (Markdown)](docs/MANUAL_PORTAL_MYPLAYAD.md)** / 📄 **[Descargar en Word (.docx)](docs/MANUAL_PORTAL_MYPLAYAD.docx)**: Guía detallada con capturas oficiales de autenticación, control de energía HDMI-CEC, Grupos de Pantallas, biblioteca de videos con cuotas, planes por cupo de juegos (`maxGames`), Premios por Puntaje y Captación de Leads (`/rewards`) con puntajes sugeridos y Kiosco Virtual.
* 📖 **[Manual de Producto & Arquitectura (Markdown)](docs/MANUAL_PRODUCTO_MYPLAYAD.md)** / 📄 **[Descargar en Word (.docx)](docs/MANUAL_PRODUCTO_MYPLAYAD.docx)**: Documento integral sobre la arquitectura física, cloud, protocolos WebRTC, publicidad pre-juego, hardening táctil móvil, Grupos de Pantallas y motor de Premios & Leads multi-tenant.
* 🎬 **[Serie de 11 Videotutoriales Interactivos (`docs/videos/`)](docs/videos/)**: Cápsulas audiovisuales HD con cursor interactivo, banners explicativos paso a paso y flujos de negocio completos (planes con cupo de juegos, tótems, clientes, pauta de videos, programación arcade, control remoto OTA, Kiosco Virtual, Premios & Leads y Grupos de Pantallas).

---

## 📦 4 Opciones de Producto MyPlayAd & Conectividad Plug & Play

MyPlayAd se adapta a cualquier infraestructura mediante **4 opciones de producto** bien diferenciadas:

| Opción de Producto | Entorno Objetivo | Formato & Dimensiones | Requisitos & Conectividad | Características Destacadas |
| :--- | :--- | :--- | :--- | :--- |
| **🕹️ 1. MyPlayAd Hub (Consola Standalone)** | Negocios o empresas de publicidad que **ya tienen pantallas o televisores**. | Dispositivo compacto Plug & Play (Raspberry Pi 4 / Raspberry Pi 5 desde 1GB RAM) con salida HDMI y software arcade/publicidad. | Cable HDMI al televisor + corriente + Wi-Fi o red local. | Aprovecha tu inversión previa en pantallas sin comprar nuevo hardware de visualización. Gestión remota Cloud. |
| **🎪 2. Pantalla Mediana Portable** | **Negocios Locales, Stands y Ferias** | Formato estilizado 32" a 43" (Full HD) con atril o soporte portable. | **¡Solo electricidad!** Conexión celular 4G LTE interna preconfigurada. | Ligera, compacta y transportable. Montaje en menos de 5 minutos en mostradores, recepciones o stands. |
| **🏢 3. Pantalla Grande Fija** | **Centros Comerciales (CC / Malls)** | Tótem vertical 43", 55" o 65"+ (Full HD / 4K). | **¡Solo electricidad!** Conexión celular 4G LTE interna preconfigurada. | Estructura fija de alta presencia, visibilidad en pasillos centrales, plazas y plazoletas de comidas. Máximo impacto visual. |
| **🖥️ 4. Kiosco Virtual (Web PC / Smart TV)** | **Oficinas, Franquicias y Negocios sin hardware RPi** | Navegador web en ordenadores (Windows/Mac/Linux) o Smart TVs (`/demo`). | Conexión a Internet + Navegador moderno (Chrome/Edge/Safari/Firefox). | Cero hardware adicional. Segmentación estricta por plan (`currentUser.plan.games`), playlist de pantalla y modo pantalla completa `F11`. |

### 📶 Conectividad 4G LTE Incluida (Opciones 2 y 3)
* **100% Autónoma:** Cada pantalla física (Mediana Portable y Grande Fija) incorpora su propio módem celular 4G LTE preconfigurado con tarjeta SIM multi-operador.
* **Sin Trabas de TI:** No necesitas pedir claves de Wi-Fi, tender cables ethernet ni lidiar con firewalls corporativos del centro comercial o local.
* **Plug & Play:** **¡Lo único que necesitas es electricidad!** Conéctala a una toma corriente estándar (110V/220V) y la pantalla arrancará de inmediato, sincronizando sus videos y activando su horario programado.

---
## 🕹️ Catálogo de Minijuegos Disponibles en Producción

<!-- GAMES_CATALOG_START -->
Actualmente la rama principal (`main`) cuenta con **13 minijuegos** interactivos adaptados al estándar **Pure Arcade** (pantalla completa, gabinete centrado, bezel de 440px y QR local offline):

| Juego | Género | Mecánica & Descripción | Controles Móviles / Teclado | Producción | Staging (Dev) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **🧱 Arkanoid Clon**<br>`arkanoid` | Breakout / Arcade | Clásico rompe-bloques con paleta deflectora, física de rebote balístico y potenciadores. | Deslizador táctil horizontal / Flechas y teclas A-D | 🖥️ [Pantalla](https://games.myplayad.com/arkanoid/)<br>📱 [Control](https://controllers.myplayad.com/arkanoid/) | 🖥️ [Pantalla](https://dev.myplayad.com/arkanoid/)<br>📱 [Control](https://dev-controllers.myplayad.com/arkanoid/) |
| **🎪 Circus Charlie**<br>`circus` | Arcade / Platformer | El inolvidable clásico de circo: en el Nivel 1 monta al león saltando sobre monitos de circo que corren hacia ti y vasijas de fuego, y en el Nivel 2 salta camas elásticas esquivando tragafuegos bajo el dirigible BONUS. | Joystick virtual analógico (◀ Frenar / Avanzar ▶ / Subir / Bajar) y Botón de Salto ★ / Teclado: Flechas o WASD, Espacio / Teclas 1, 2 y 3 para elegir nivel | 🖥️ [Pantalla](https://games.myplayad.com/circus/)<br>📱 [Control](https://controllers.myplayad.com/circus/) | 🖥️ [Pantalla](https://dev.myplayad.com/circus/)<br>📱 [Control](https://dev-controllers.myplayad.com/circus/) |
| **🚀 Cyber Canyon**<br>`cybercanyon` | Simulador / Vuelo 3D | Vuelo supersónico en primera persona a través de un cañón cibernético de vectores CRT inspirado en QuestWorld. | Joystick virtual 360° / Flechas de cursor y WASD | 🖥️ [Pantalla](https://games.myplayad.com/cybercanyon/)<br>📱 [Control](https://controllers.myplayad.com/cybercanyon/) | 🖥️ [Pantalla](https://dev.myplayad.com/cybercanyon/)<br>📱 [Control](https://dev-controllers.myplayad.com/cybercanyon/) |
| **🦆 Duck Hunt**<br>`duckhunt` | Shooter / Arcade NES | El mítico clásico de cacería de patos para 1-4 jugadores simultáneos con la Light Gun Zapper, el perro cazador y rondas progresivas. | Trackpad de mira Zapper + Gatillo / Ratón o Flechas y Espacio | 🖥️ [Pantalla](https://games.myplayad.com/duckhunt/)<br>📱 [Control](https://controllers.myplayad.com/duckhunt/) | 🖥️ [Pantalla](https://dev.myplayad.com/duckhunt/)<br>📱 [Control](https://dev-controllers.myplayad.com/duckhunt/) |
| **🚀 Galaga Clon**<br>`galaga` | Space Shooter | Shooter espacial clásico para 1-4 jugadores simultáneos contra escuadrones de insectoides alienígenas en formación dinámica. | Deslizador horizontal y botón de disparo táctil / Flechas y Espacio | 🖥️ [Pantalla](https://games.myplayad.com/galaga/)<br>📱 [Control](https://controllers.myplayad.com/galaga/) | 🖥️ [Pantalla](https://dev.myplayad.com/galaga/)<br>📱 [Control](https://dev-controllers.myplayad.com/galaga/) |
| **👾 Space Invaders Clon**<br>`invaders` | Fixed Shooter | Defensa cooperativa de la Tierra para 1-4 jugadores contra oleadas alienígenas descendentes con búnkeres destructibles y podio en vivo. | Botones de dirección y disparo láser táctil (1-4 jugadores) / Flechas y Espacio | 🖥️ [Pantalla](https://games.myplayad.com/invaders/)<br>📱 [Control](https://controllers.myplayad.com/invaders/) | 🖥️ [Pantalla](https://dev.myplayad.com/invaders/)<br>📱 [Control](https://dev-controllers.myplayad.com/invaders/) |
| **🤖 Mega Man Arcade**<br>`megaman` | Action / Run & Gun | El clásico bombardero azul de Capcom en formato arcade: corre, salta, dispara el Mega Buster cargable y derrota a los Robot Masters. | Joystick analógico / Botones Salto, Mega Buster cargable y Deslizamiento (Slide) | 🖥️ [Pantalla](https://games.myplayad.com/megaman/)<br>📱 [Control](https://controllers.myplayad.com/megaman/) | 🖥️ [Pantalla](https://dev.myplayad.com/megaman/)<br>📱 [Control](https://dev-controllers.myplayad.com/megaman/) |
| **🏎️ OutRun Clon**<br>`outrun` | Arcade Racing | Carrera retro a alta velocidad con bifurcaciones de ruta hacia 5 metas distintas (A-E) y reloj contrarreloj. | Volante digital, acelerador y freno táctil / Flechas o WASD | 🖥️ [Pantalla](https://games.myplayad.com/outrun/)<br>📱 [Control](https://controllers.myplayad.com/outrun/) | 🖥️ [Pantalla](https://dev.myplayad.com/outrun/)<br>📱 [Control](https://dev-controllers.myplayad.com/outrun/) |
| **🟡 Pacman Clon**<br>`pacman` | Maze / Arcade | Laberinto retro multijugador (1-4 jugadores) donde los Pac-Man compiten por puntos, frutas y fantasmas en simultáneo. | D-Pad táctil / Teclas de flecha | 🖥️ [Pantalla](https://games.myplayad.com/pacman/)<br>📱 [Control](https://controllers.myplayad.com/pacman/) | 🖥️ [Pantalla](https://dev.myplayad.com/pacman/)<br>📱 [Control](https://dev-controllers.myplayad.com/pacman/) |
| **⚡ Pinball Arcade**<br>`pinball` | Arcade / Physics Pinball | Mesa arcade de pinball retro con bumpers luminosos, flippers de alta respuesta, rampas y multibola. | Flippers izquierdo/derecho y resorte de lanzamiento / Teclas Z, X y Espacio | 🖥️ [Pantalla](https://games.myplayad.com/pinball/)<br>📱 [Control](https://controllers.myplayad.com/pinball/) | 🖥️ [Pantalla](https://dev.myplayad.com/pinball/)<br>📱 [Control](https://dev-controllers.myplayad.com/pinball/) |
| **🛸 Skyroads Clon**<br>`skyroads` | Space Platformer / Racing | Nave espacial recorriendo túneles y plataformas en gravedad cero con saltos y turbo. | Joystick analógico virtual + Botones Salto, Turbo y Freno / Teclas de flecha + Espacio | 🖥️ [Pantalla](https://games.myplayad.com/skyroads/)<br>📱 [Control](https://controllers.myplayad.com/skyroads/) | 🖥️ [Pantalla](https://dev.myplayad.com/skyroads/)<br>📱 [Control](https://dev-controllers.myplayad.com/skyroads/) |
| **🐍 Snake Clon**<br>`snake` | Arcade Retro | La serpiente retro clásica Cyber-Viper para 1-4 jugadores simultáneos en la misma arena neón, con manzanas 3D, estrellas doradas y bonificación de supervivencia. | Joystick virtual táctil en celular (1-4 jugadores) / Flechas del teclado y WASD | 🖥️ [Pantalla](https://games.myplayad.com/snake/)<br>📱 [Control](https://controllers.myplayad.com/snake/) | 🖥️ [Pantalla](https://dev.myplayad.com/snake/)<br>📱 [Control](https://dev-controllers.myplayad.com/snake/) |
| **🛸 Star Wars: Falcon**<br>`starwars` | Shooter Espacial 3D | Pilota el legendario Halcón Milenario esquivando asteroides y combatiendo las escuadrillas de cazas Sith y del Imperio en perspectiva 3D retro. | Joystick virtual 360° y Cañón Láser / Flechas de cursor y Espacio | 🖥️ [Pantalla](https://games.myplayad.com/starwars/)<br>📱 [Control](https://controllers.myplayad.com/starwars/) | 🖥️ [Pantalla](https://dev.myplayad.com/starwars/)<br>📱 [Control](https://dev-controllers.myplayad.com/starwars/) |
<!-- GAMES_CATALOG_END -->


## 🚀 Flujo de Ramas y CI/CD (Staging -> Producción)

El repositorio cuenta con un ciclo de despliegue continuo (CI/CD) automatizado con GitHub Actions sobre el VPS de Hostinger, separando estrictamente el entorno de pruebas (**Staging**) del entorno real (**Producción**).

### 🌐 Entornos y Dominios

| Entorno | Rama Git | Desencadenador CI/CD | Directorio VPS | URLs de Acceso |
| :--- | :--- | :--- | :--- | :--- |
| **Staging** (Pruebas) | `staging`, `feat/**`, `fix/**`, `game/**` | Push a la rama (`deploy-staging.yml`) | `/var/www/myplayad-staging/`<br>`/opt/myplayad-staging/` | 🖥️ Pantallas: `https://dev.myplayad.com/<slug>/`<br>📱 Controles: `https://dev-controllers.myplayad.com/<slug>/`<br>🎛️ Portal: `https://dev-portal.myplayad.com`<br>🎬 Videos: `https://dev-videos.myplayad.com` |
| **Producción** | `main` | Push o Merge a `main` (`deploy.yml`) | `/var/www/myplayad/` (frontend)<br>`/opt/myplayad/` (backend) | 🖥️ Pantallas: `https://myplayad.com`<br>📱 Controles: `https://controllers.myplayad.com/<slug>/`<br>🎛️ Portal: `https://portal.myplayad.com`<br>🎬 Videos: `https://videos.myplayad.com` |

### 🧪 Usuarios de Prueba en Staging (`https://dev-portal.myplayad.com`)

| Usuario | Contraseña | Rol | Nombre / Negocio | Plan en Staging | Pantallas |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `cliente_cafe` | `prueba123` | `CLIENT` | Café Retro Arcade | Plan Básico | 1 |
| `cliente_mall` | `prueba123` | `CLIENT` | Centro Comercial Andino | Plan VIP Todo Incluido | 2 |
| `cliente_terraza` | `prueba123` | `CLIENT` | Restaurante La Terraza | Plan Arcade Pro | 2 |

> *(Las credenciales de `SUPER_ADMIN` se gestionan mediante variables de entorno del servidor.)*

### 🔄 Diagrama del Ciclo de Vida

```mermaid
flowchart TD
    A[1. Crear rama game/slug desde main] --> B[2. Desarrollar minijuego o cambios]
    B --> C[3. git push origin game/slug]
    C --> D[4. GitHub Actions: Deploy Staging to VPS]
    D --> E[5. Pruebas reales en móvil via dev-controllers y dev.myplayad.com]
    E --> F{¿Funciona 100% OK?}
    F -- No: Ajustar código --> B
    F -- Sí: Aprobado --> G[6. Crear Pull Request hacia main]
    G --> H[7. Revisión y Merge del PR]
    H --> I[8. GitHub Actions: Deploy to VPS Producción]
    I --> J[9. En vivo para usuarios finales]
```

### 📋 Guía Paso a Paso para Nuevos Juegos (`/game` y `/test`)

> [!TIP]
> Puedes usar el comando **/game** para crear nuevos juegos siguiendo el estándar Pure Arcade, y el comando **/test** para ejecutar el protocolo guiado de pruebas (teclado -> celular en Staging -> merge con bucle interactivo de corrección en el chat).

> [!IMPORTANT]
> **PROHIBIDO desarrollar o commitear juegos directamente en `main`.**
> Commitear en `main` dispara el despliegue directo a los kioscos de producción. Sigue siempre este flujo:

1. **Crear y pasarse a la rama aislada del juego**:
   ```bash
   # Opción recomendada (script automatizado):
   ./.agents/skills/game/scripts/start-game-branch.sh <slug>

   # Opción manual:
   git checkout main && git pull origin main
   git checkout -b game/<slug>
   ```

2. **Desarrollar el Minijuego y Soporte de Teclado**:
   - Implementar la pantalla en `games/<slug>/game/` y el control móvil en `games/<slug>/control/`.
   - Incluir soporte completo de teclado (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `WASD`, `Espacio`, `Enter`) en `game/script.js`.

3. **Probar primero localmente con Teclado (Pre-Push)**:
   - **ANTES** de hacer commit o push, abre `games/<slug>/game/index.html` en tu navegador.
   - Haz clic en la pantalla o pulsa `Espacio`/`Enter` para saltar el QR e iniciar la partida de prueba.
   - Juega 1-2 minutos con el teclado para verificar fluidez a 60fps, detección de colisiones, velocidad de respuesta, puntuación y reinicio.

4. **Subir a Staging para Prueba Móvil**:
   ```bash
   git add games/<slug>/
   git commit -m "feat(game): implementar minijuego <slug>"
   git push origin game/<slug>
   ```
   *El workflow `.github/workflows/deploy-staging.yml` desplegará los cambios en ~20 segundos en `/var/www/myplayad-staging/`.*

5. **Probar en Dispositivos Reales (Staging)**:
   - Abre la pantalla en el navegador: `https://dev.myplayad.com/<slug>/`
   - Escanea el código QR con tu móvil: abrirá `https://dev-controllers.myplayad.com/<slug>/?room=XXXX`
   - Prueba WebRTC, latencia, respuesta táctil, vidas, ranking y reinicio.

6. **Crear Pull Request (PR)**:
   Una vez probado y validado:
   ```bash
   # Opción recomendada:
   ./.agents/skills/game/scripts/promote-to-main.sh <slug>

   # Opción manual:
   gh pr create --base main --head game/<slug> \
       --title "feat(game): agregar minijuego <slug>" \
       --body "Minijuego probado y verificado en Staging."
   ```

7. **Merge y Despliegue en Producción**:
   - Aprueba y mergea el PR (desde la interfaz de GitHub o mediante CLI):
     ```bash
     gh pr merge <PR_URL> --merge --delete-branch
     ```
   - Al mergear en `main`, el workflow `.github/workflows/deploy.yml` actualiza automáticamente el catálogo de juegos en este `README.md` y publica los juegos en producción.
   - Sincroniza tu entorno local:
     ```bash
     git checkout main && git pull origin main
     ```
   - *(Opcional)* Si realizas el merge manualmente en local por CLI:
     ```bash
     python3 .agents/skills/game/scripts/update-games-readme.py
     ```

---

## 🛠️ Cómo Correr el Proyecto Localmente (Desarrollo)

Para probar el proyecto en tu computadora, necesitas tener instalado **Node.js** y **Git**. 

### 1. Iniciar el Portal (Backend/Admin)
El portal provee la API necesaria para que las pantallas sepan qué reproducir.

```bash
cd portal
npm install
npm run dev
```
El portal estará corriendo en `http://localhost:3000`.

### 2. Iniciar el Servidor de Pantalla (Screen Server)
Este es el servidor que corre en la máquina física conectada al televisor (o en tu computador para pruebas). Se encarga de descargar los videos y levantar el reproductor.

Abre una **nueva pestaña** en tu terminal:

```bash
cd screen
npm install

# Inicia el servidor pasando el ID de la pantalla y la URL base de los videos
SCREEN_ID=bc502bba-859c-461c-a795-f6e4bf2d4931 REMOTE_VIDEO_SERVER_URL=https://videos.myplayad.com node server.js
```
*Nota: Reemplaza el `SCREEN_ID` por un ID válido de tu base de datos si estás probando una pantalla específica.*

El servidor local de pantalla estará corriendo en `http://localhost:8090`.

### 3. Probar la Pantalla
Abre tu navegador (Chrome recomendado) e ingresa a:
👉 `http://localhost:8090`

Verás la interfaz de la pantalla principal reproduciendo videos y cambiando a juegos según la programación.

---

## 🎮 Pruebas de Juegos y Controladores

Cuando la pantalla arcade cargue cualquier minijuego (ej. Arkanoid, Circus, Star Wars), se generará automáticamente un **Código QR local** con latencia cero:
1. **Escaneo del Código QR**: Escanea el QR con la cámara de tu smartphone para abrir el controlador web correspondiente (`https://dev-controllers.myplayad.com/<slug>/?room=XXXX` en Staging o `https://controllers.myplayad.com/<slug>/?room=XXXX` en Producción).
2. **Ingreso y Validación de Nickname**: Introduce tu apodo (mínimo 2 caracteres) y presiona **"EMPEZAR A JUGAR"**. El sistema establece una conexión directa Peer-to-Peer vía **WebRTC DataChannel** a 60 fps con vibración táctil háptica.
3. **📺 Publicidad Pre-Juego Obligatoria**:
   - Mientras arranca la partida, la pantalla arcade reproduce un spot de video publicitario (`#ad-video-overlay`) con cuenta regresiva.
   - Simultáneamente, el celular entra en modo de espera con el mensaje: **"📺 ¡MIRA LA PANTALLA! Tu partida comenzará automáticamente al finalizar el video"**.
   - Al finalizar el spot (o por fallback de seguridad), los controles móviles se activan de inmediato y arranca el juego interactivo.
4. **📱 Bloqueo Táctil Inmune (Mobile Hardening)**: Todos los mandos móviles bloquean por completo gestos de zoom (pellizco multitáctil y doble toque rápido), menús contextuales y selección accidental de texto, manteniendo el encuadre arcade intacto durante toda la partida y protegiendo la escritura en el campo de apodo.

---

## 🍓 Configuración para Raspberry Pi (Producción - Modo Kiosco Wayland)

El software de pantalla cuenta con **dos opciones de despliegue** según la memoria y el modelo de Raspberry Pi:

### Opción 1: MyPlayAd Kiosk Lite Embebido (Recomendado para MyPlayAd Hub desde 1GB RAM)
Diseñado específicamente para operar en placas económicas como la **Raspberry Pi 5 de 1GB ($45 USD)** o **Raspberry Pi 4 (1GB / 2GB)** bajo **Raspberry Pi OS Lite (64-bit)** sin escritorio:

```bash
# 1. Clonar el proyecto
git clone https://github.com/bmecdev/myplayad.git ~/screen

# 2. Entrar a la carpeta screen-lite y ejecutar el instalador universal
cd ~/screen/screen-lite
sudo bash setup_lite.sh

# 3. Reiniciar
sudo reboot
```
* **Ventajas:** Consume apenas **~380 MB de RAM**, arranque en frío en **5 a 8 segundos**, compositor Wayland **Cage** sin barras de tareas, memoria virtual **ZRAM LZ4** (~1.6GB en RAM) y blindaje anti-apagones con **OverlayFS** (`sudo bash ~/screen/screen-lite/scripts/enable-readonly.sh`). Más detalles en [`screen-lite/README.md`](screen-lite/README.md).

---

### Opción 2: Modo Kiosco Estándar con Desktop (Para RPi 5 de 4GB u 8GB)
Para placas con entorno de escritorio completo usando el compositor Wayland `labwc`:

1. Flashea la MicroSD con **Raspberry Pi OS con Desktop (64-bit)** mediante Raspberry Pi Imager.
2. Añade tu `SCREEN_ID` y la rotación al final de `/boot/firmware/config.txt`:
   ```ini
   # Configuración MyPlayAd Screen
   SCREEN_ID="tu-uuid-de-pantalla"
   SCREEN_ROTATE=90
   SCREEN_RESOLUTION=1920x1080
   
   # Forzar señal HDMI activa y CEC para encendido automático de televisor
   hdmi_force_hotplug=1
   hdmi_force_hotplug:0=1
   hdmi_force_hotplug:1=1
   cec_osd_name=MyPlayAd
   ```
3. Conéctate por SSH a la Raspberry Pi y ejecuta el instalador automatizado:
   ```bash
   git clone https://github.com/bmecdev/myplayad.git ~/screen
   cd ~/screen/screen
   chmod +x setup_kiosk.sh
   sudo ./setup_kiosk.sh
   sudo reboot
   ```
El instalador configura automáticamente:
* Dependencias completas (`curl`, `git`, `ffmpeg`, `cec-utils`, `swaybg`, `kanshi`, `chromium`).
* Node.js 20 LTS y paquetes npm del servidor local de pantalla.
* Rotación vertical indestructible por hardware (Kernel DRM/KMS).
* Puntero de ratón invisible a nivel de compositor y CSS.
* Servicio `systemd` y autostart de Wayland para encendido automático de TV por HDMI-CEC.
* Auto-actualización silenciosa al encender (`update.sh`) sincronizada con `origin/main`.

---

## 📺 Configuración del Televisor para Encendido Automático (HDMI-CEC)

El sistema MyPlayAd incluye control total de energía mediante el protocolo estándar **HDMI-CEC** (Consumer Electronics Control). Esto permite que:
1. **Al prender o enchufar la Raspberry Pi 5:** El televisor físico se **encienda automáticamente** desde su estado de reposo (Standby) y **conmute de inmediato a la entrada HDMI** correspondiente sin necesidad de usar el control remoto.
2. **Por Horario Comercial Programado:** La pantalla se apague al cierre del negocio y se encienda a la apertura según las horas definidas en el Portal MyPlayAd.
3. **Control Remoto desde el Portal:** El Super Admin puede apagar o encender las pantallas de forma masiva con un solo clic.

> [!IMPORTANT]
> **Para que el televisor responda a las órdenes de la Raspberry Pi 5, debes activar la función HDMI-CEC en el menú de ajustes del TV.** Los fabricantes utilizan diferentes nombres comerciales para esta tecnología:

### 📋 Guía de Activación por Marca de Televisor:

| Marca | Nombre Comercial CEC | Ruta de Configuración en el Menú del TV | Opciones Obligatorias a Activar |
| :--- | :--- | :--- | :--- |
| **Samsung** | **Anynet+** | *Menú → Configuración → General → Administrador de dispositivos externos → Anynet+ (HDMI-CEC)* | Activar **Anynet+ (HDMI-CEC)**. |
| **LG** | **SIMPLINK** | *Ajustes (Engranaje) → General → Dispositivos → Ajustes de HDMI → SIMPLINK (HDMI-CEC)* | Activar **SIMPLINK (HDMI-CEC)** y activar **Encendido sincronizado de energía**. |
| **Sony** | **BRAVIA Sync** | *Ajustes → Canales y entradas → Entradas externas → Ajustes de BRAVIA Sync* | Activar **Control de BRAVIA Sync** y activar **Encendido automático de TV por dispositivo**. |
| **TCL** | **Control CEC** | *Ajustes → Sistema → Entradas → Control de CEC* | Activar **Control CEC**, activar **Encendido de TV por dispositivo** y **Espera de dispositivo**. |
| **Hisense** | **Control CEC** | *Ajustes → Sistema / Entradas → HDMI y CEC → Control CEC* | Activar **Control CEC**, activar **Auto encendido de TV** y **Auto espera**. |
| **Xiaomi / Smart TV Android / Google TV** | **HDMI-CEC** | *Ajustes → Preferencias del dispositivo / Canales y entradas → Entradas → Control HDMI* | Activar **Control HDMI (CEC)** y activar **Encendido de televisor (TV auto power on)**. |
| **Philips** | **EasyLink** | *Ajustes → Ajustes generales → EasyLink → EasyLink* | Activar **EasyLink** y activar **Control remoto EasyLink / Auto encendido**. |
| **Panasonic** | **VIERA Link** | *Menú → Configuración → Ajustes VIERA Link → VIERA Link* | Activar **VIERA Link** y activar **Encendido automático**. |

### 🔌 Recomendaciones de Conexión Física:
* **Puerto Micro-HDMI Recomendado:** Conecta el cable preferiblemente en el puerto **HDMI 0** de la Raspberry Pi 5 (el puerto micro-HDMI situado inmediatamente al lado de la toma de corriente USB-C).
* **Calidad del Cable HDMI:** Utiliza cables Micro-HDMI a HDMI certificados (HDMI 1.4 / 2.0 o superior) que tengan conectado el **pin 13 (línea de bus CEC)**. Evita adaptadores de baja calidad o splitters HDMI pasivos que corten la señal CEC.
* **Puerto HDMI en el TV:** Puedes conectarlo a cualquier puerto HDMI del televisor. Si el televisor cuenta con un puerto marcado como *HDMI (ARC / eARC)* o *HDMI 1 (Best / STB)*, prioriza ese puerto para mayor velocidad de respuesta en el encendido.

### 🛠️ Comandos de Diagnóstico Rápido por SSH:
Si deseas comprobar el funcionamiento de HDMI-CEC directamente en la consola de la Raspberry Pi:
```bash
# Encender el televisor manualmente vía HDMI-CEC:
bash ~/screen/power.sh on

# Apagar el televisor (poner en standby) vía HDMI-CEC:
bash ~/screen/power.sh off

# Escanear dispositivos CEC detectados en el bus HDMI:
echo "scan" | cec-client -s -d 1
```

---

## 🔒 Notas sobre CORS y Seguridad (Mixed Content)
El sistema utiliza una inyección binaria de videos vía `postMessage` para evadir bloqueos de seguridad en navegadores modernos (Chrome Private Network Access y Safari Mixed Content). Esto asegura que los iframes de los juegos que corren bajo `https://` puedan acceder fluidamente a los videos descargados en la red local (`http://localhost`) sin interrupciones. No se requieren configuraciones SSL/TLS en la Raspberry Pi.


---

## ✨ Funcionalidades Avanzadas (Hub, Kioscos, Multijugador 1–4P y Facturación)

### 1. Equipos Oficiales MyPlayAd
- **Hub MyPlayAd (HDMI):** Conecta a los televisores existentes del cliente en horizontal o vertical.
- **Kiosco Mediano:** Estación portable (32"–43") con Hub integrado para locales, ferias y stands.
- **Kiosco Grande:** Kiosco fijo de gran formato (43"–65"+ 4K) con Hub integrado para centros comerciales.
- En el Portal, cada equipo aparece con su prefijo automático (**`Hub`**, **`Kiosco Mediano`** o **`Kiosco Grande`**) antes del nombre y el cliente puede renombrarlo libremente.

### 2. Multijugador Simultáneo (1 a 4 Jugadores)
Los 5 títulos ideales soportan **1 a 4 jugadores simultáneos** en el mismo QR con Lobby compartido (cuenta regresiva de 15s + botón **Iniciar ahora** en P1), 4 colores neón y podio final:
- **🐍 Snake**, **🔫 Duck Hunt**, **🚀 Galaga**, **👾 Space Invaders** y **👻 Pac-Man** (señalizados con badge **`1–4 Jugadores`** en el catálogo del Portal).

### 3. Plan por Hub, Facturación y Equipos en Arriendo
- **Plan por Hub:** cada Hub tiene su propio plan (cuota de videos, cupo libre de juegos y permiso de Premios & Leads) y el cliente puede programar un cambio de plan para la próxima fecha de corte desde la tarjeta **`Plan de este Hub`**.
- **Servicio de Nube (Mensual o Anual):** los planes soportan tarifa **Mensual** o **Anual** con **Descuento Anual (%)** editable exclusivamente por el Super Admin.
- **Renta de Equipos Físicos (`Hub`, `Kiosco Mediano`, `Kiosco Grande`):** siempre facturada **mensualmente**, gestionada solo por Super Admin y visible en modo solo lectura para el cliente.
- **Mi Facturación (`/billing`, solo clientes):** desglose por Hub con prorrateo automático por regla de 3 (ventana mensual de 28–31 días) para Hubs agregados a mitad de mes.

### 4. Conectividad del Hub (Wi-Fi Cifrado MQTT/USB, Staging, OTA y Modos Centrados)
- **Wi-Fi Cifrado AES-256-GCM:** escaneo en vivo por MQTT (`WIFI_SCAN`), envío directo por MQTT (`APPLY_WIFI_KEY`), respaldo por llave USB (`myplayad-wifi.key`) y reconexión automática en cada reinicio bajo OverlayFS (`myplayad-wifi-boot.service`).
- **Autenticación MQTT Zero-Trust (CERO contraseñas en la MicroSD):** el broker Mosquitto exige credenciales (`allow_anonymous false` + ACL de mínimo privilegio), pero **nunca se guarda `MQTT_PASS` en la MicroSD**:
  1. En `/boot/firmware/config.txt` solo se configura `SCREEN_ID=<uuid>` (ninguna contraseña en texto plano).
  2. Al arrancar, `screen/server.js` lee el **serial único de CPU de la Raspberry Pi** (`/sys/firmware/devicetree/base/serial-number`) y solicita las credenciales MQTT por HTTPS (`POST /api/kiosk/mqtt-auth`), manteniéndolas **solo en memoria RAM**.
  3. **Hardware Binding (TOFU):** el primer arranque vincula el `SCREEN_ID` a ese serial de CPU en PostgreSQL. Si alguien clona la SD en otra Raspberry Pi o intenta leerla en un PC, el Portal rechaza el acceso (`HTTP 403`).
  4. **Reemplazo / Revocación:** si se cambia la Raspberry Pi o se revoca un equipo, el Super Admin puede pulsar **Desvincular** en el detalle del Hub en el Portal (o deshabilitar el cliente).
- **Modos Centrados:** si el Hub solo tiene juego o solo tiene videos, el contenido se centra automáticamente a pantalla completa (`.game-only` / `.video-only`).
- **Configuración del Hub en Producción vs Staging (`/boot/firmware/config.txt`):**
  Para apuntar un Hub físico al entorno de **Staging** (`dev-portal.myplayad.com`, `dev-videos.myplayad.com`, `dev.myplayad.com` y actualizaciones OTA desde rama `staging`), agrega `MYPLAYAD_ENV=staging` al final de `/boot/firmware/config.txt` en la MicroSD:
  ```ini
  # MyPlayAd Config
  SCREEN_ID=<uuid-del-hub-en-el-portal>
  MYPLAYAD_ENV=staging       # Opcional: omitir (o usar production) para Producción
  SCREEN_ROTATE=0            # 0: Horizontal | 90: Vertical | 270: Vertical invertido
  SCREEN_RESOLUTION=1920x1080
  ```
  *(Nota: No pongas `REMOTE_VIDEO_SERVER_URL` ni `MQTT_PASS` en `config.txt`; el Hub resuelve automáticamente las URLs según `MYPLAYAD_ENV` y obtiene sus credenciales MQTT por Zero-Trust en RAM).*
- **Rotación en caliente vía `kanshi`** y OTA seguro con fallback tarball HTTPS.

---

## 📚 Documentación y Subproyectos
- **Portal Web:** [portal/README.md](file:///Users/gonza/mycodes/myPlayAd/portal/README.md)
- **Instalación de Hub Físico (Paso a Paso desde SD + USB):** [docs/INSTALACION_HUB_FISICO.md](file:///Users/gonza/mycodes/myPlayAd/docs/INSTALACION_HUB_FISICO.md)
- **Hub / Kiosco (RPi 5):** [screen/README-KIOSK.md](file:///Users/gonza/mycodes/myPlayAd/screen/README-KIOSK.md)
- **Hub Lite (RPi 4/5 1GB+):** [screen-lite/README.md](file:///Users/gonza/mycodes/myPlayAd/screen-lite/README.md)
- **Servidores (Signaling, MQTT, TURN, Docker):** [server/README.md](file:///Users/gonza/mycodes/myPlayAd/server/README.md) y [server/turn/README.md](file:///Users/gonza/mycodes/myPlayAd/server/turn/README.md)
- **Manual del Portal (Markdown & Word):** [MANUAL_PORTAL_MYPLAYAD.md](file:///Users/gonza/mycodes/myPlayAd/docs/MANUAL_PORTAL_MYPLAYAD.md) | [MANUAL_PORTAL_MYPLAYAD.docx](file:///Users/gonza/mycodes/myPlayAd/docs/MANUAL_PORTAL_MYPLAYAD.docx)
- **Manual de Producto (Markdown & Word):** [MANUAL_PRODUCTO_MYPLAYAD.md](file:///Users/gonza/mycodes/myPlayAd/docs/MANUAL_PRODUCTO_MYPLAYAD.md) | [MANUAL_PRODUCTO_MYPLAYAD.docx](file:///Users/gonza/mycodes/myPlayAd/docs/MANUAL_PRODUCTO_MYPLAYAD.docx)
- **Videos Tutoriales:** [`docs/videos/`](file:///Users/gonza/mycodes/myPlayAd/docs/videos) (`01` a `12`)
