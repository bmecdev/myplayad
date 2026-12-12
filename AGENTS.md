# MyPlayAd Workspace - Agent & Developer Guidelines

Este archivo contiene las directrices del proyecto y define los agentes y comandos disponibles para **Antigravity**, **Codex**, **Claude Code** y otros asistentes de IA.

---

## 🔒 Regla Obligatoria de Despliegue y Protección de `main`

> [!CAUTION]
> **PROHIBIDO desplegar, hacer push o mergear a `main` sin autorización explícita del usuario.**
> 1. Todo cambio debe desarrollarse en una rama (`feat/*`, `fix/*`, `game/*`) y entrar a **`staging`** mediante **Pull Request** con check obligatorio **`QA Unitarias, TypeScript y Auditoría`** (Auto-merge habilitado). Al mergearse en `staging`, `deploy-staging.yml` despliega y corre automáticamente las **Pruebas Funcionales en Staging**.
> 2. Tanto `staging` como `main` en GitHub están protegidas con **Pull Request obligatorio** y **`enforce_admins: true`**; además `main` exige **`Validar Flujo Staging -> Main`** (solo acepta merges desde `staging`).
> 3. Nunca crear ni mergear un PR hacia `main` hasta haber probado en vivo sobre Staging y recibir confirmación explícita del usuario.

---

## 📐 Metodología GitHub Spec Kit (`/spec-kit` y `/code-review`)

Este repositorio adopta el estándar **GitHub Spec Kit (Spec-Driven Development)** con la siguiente estructura organizada:

* **Memoria global (`.specify/memory/`):**
  * [constitution.md](file:///Users/gonza/mycodes/myPlayAd/.specify/memory/constitution.md): Reglas inmutables del proyecto (protección de `main`, negocio, RBAC, QA).
  * [project-context.md](file:///Users/gonza/mycodes/myPlayAd/.specify/memory/project-context.md): Contexto vivo de producto, arquitectura, stack, entornos y Jira (`SCRUM`).
* **Plantillas estándar (`.specify/templates/`):** `spec-template.md`, `plan-template.md`, `tasks-template.md`, `test-report-template.md`, `code-review-template.md`.
* **Especificaciones y Reportes (`specs/`):**
  * Índice maestro: [specs/README.md](file:///Users/gonza/mycodes/myPlayAd/specs/README.md).
  * Cada feature vive en `specs/<NNN-slug>/` con `spec.md` (HUs Jira + Test Cases Happy/Edge/Negative), `plan.md`, `tasks.md` y `reports/` (`test-report.md` y `code-review.md`).
* **Comandos disponibles:**
  * **`/spec-kit`** ([SKILL.md](file:///Users/gonza/mycodes/myPlayAd/.agents/skills/spec-kit/SKILL.md)): Ejecuta el ciclo completo Contexto → Jira (HUs + TCs) → `spec/plan/tasks` → Código + Unit Tests → Deploy `staging` → Pruebas Funcionales reales → Reportes MD.
  * **`/code-review`** ([SKILL.md](file:///Users/gonza/mycodes/myPlayAd/.agents/skills/code-review/SKILL.md)): Audita contra la constitución, el spec y Staging, y emite `reports/code-review.md` con **Veredicto Final**.

---

## 🎮 Agente Creador de Juegos (`/game`)

Cuando el usuario ejecute el comando `/game` o solicite crear un nuevo juego para MyPlayAd:

### 1. Protocolo de Entrevista y Referencias
1. **Entrevistar al usuario**: Preguntarle el nombre, concepto, mecánicas, reglas, condiciones de victoria/derrota y el tipo de control móvil deseado (joystick analógico, pad direccional, trackpad, botones de acción, toques).
2. **Mensaje de Referencia Obligatorio**:
   > *"Si tienes algún archivo, imagen, spritesheet, prototipo o proyecto de referencia, puedes colocarlo en la carpeta `referencia/` en la raíz del proyecto y lo analizaré para trabajar sobre él."*
3. **Revisión de `referencia/`**: Inspeccionar la carpeta [`referencia/`](file:///Users/gonza/mycodes/myPlayAd/referencia) en la raíz para detectar cualquier recurso colocado por el usuario e incorporarlo al juego.

### 2. Estándar de Referencia: `games/arkanoid/game`
Todo nuevo juego debe replicar fielmente la arquitectura, paleta de colores CRT, renderizado de canvas y sistema de comunicación de [`games/arkanoid/game`](file:///Users/gonza/mycodes/myPlayAd/games/arkanoid/game):

* **Estructura obligatoria**:
  * `games/<slug>/game/`: Pantalla del juego (TV/Kiosco en modo Arcade Puro, centrado, a pantalla completa sin videos duplicados).
    * `index.html`: Consola LCD retro con scanlines CRT + canvas 200x160 base escalado a 400x320 + overlays (QR de 160x160 generado localmente, Hall of Fame, y Overlay de Video Publicitario Pre-Juego `#ad-video-overlay`) + footer de consola arcade con grille.
    * `style.css`: Paleta neón retro (`--bg-deep: #0a0f0d`, `--panel: #101a15`, `--phosphor: #3dff8a`, `--amber: #ffb703`, `--danger: #ff4d6d`, `--white: #eafff2`), fuentes `'Press Start 2P'` y `'VT323'`, renderizado `image-rendering: pixelated; crisp-edges;`, consola espaciosa de 440px x 400px base centrada que escala responsivamente ocupando el 95-98% de la altura de la pantalla.
    * `script.js`: Bucle de juego con canvas 2d, gestión de vidas y score, motor reactivo `autoScale()` multi-etapa con medición de dimensiones no transformadas (`offsetWidth`/`offsetHeight`), generación local instantánea de QR (`qrcode.min.js`) incluyendo parámetro `&screenId=...`, WebSocket signaling, WebRTC Host con DataChannel y sistema de reproducción publicitaria pre-juego (`playPreGameAdThenStart()`).
    * `qrcode.min.js`: Librería cliente de generación local de códigos QR (0ms latencia, sin peticiones de red externas ni bloqueos por adblockers).
    * `config.js`: Parámetros de señalización, TURN y endpoints.
  * `games/<slug>/control/`: Controlador web móvil para el teléfono del usuario.
    * `index.html`: Pantalla de bienvenida con Nickname + pantalla de espera publicitaria `#ad-waiting-screen` ("📺 ¡MIRA LA PANTALLA!") + interfaz táctil (joystick/trackpad/botones) + pantalla de agradecimiento con contenedor dinámico de premio/lead `#reward-section`.
    * `style.css`: Estilo oscuro neón optimizado para dispositivos táctiles (`touch-action: none`).
    * `script.js`: Conexión WebRTC P2P con la pantalla del juego vía DataChannel, envío de comandos en tiempo real a 60fps con vibración táctil háptica y llamada a `checkAndDisplayReward(finalScore, slug)` al terminar la partida.
    * `reward.js`: Módulo estandarizado de validación de premio, formulario de datos de contacto (lead) con aceptación de términos y temporizador en vivo de código temporal para canje en caja.
    * `config.js`: Configuración de señalización para el cliente móvil.
  * `games/<slug>/game.json`: Metadatos del minijuego (nombre, slug, icono, género, descripción y tipo de controles) consumidos por el actualizador automático del catálogo en `README.md`.

### 3. Protocolo Obligatorio WebRTC y Señalización (`server/server.js`)
Para evitar fallos de conexión P2P entre la pantalla (Host) y el teléfono (Controller) y evitar que el móvil se quede congelado en *"Enlazando..."*:

* **Enrutamiento por `playerId` (Crítico)**:
  * El servidor `server/server.js` asigna un `playerId` numérico al controlador y lo inyecta en cada mensaje hacia el host (`data.playerId`).
  * **El Host SIEMPRE debe responder incluyendo `playerId: data.playerId`** tanto en el mensaje `answer` como en cada `candidate`. Si se omite o se usa `to: data.from`, el servidor no encuentra el controlador y descarta la respuesta silenciosamente.
  * Mapear conexiones en el Host por `playerId`: `peerConnections.set(playerId, pc)` y `dataChannels.set(playerId, dc)`.
  * Escuchar `controller_connected` y `controller_disconnected` en el socket del Host. Al recibir `controller_connected`, ocultar de inmediato el overlay de espera (`waitingOverlay.classList.add('hidden')`).
* **Formato Estricto de `offer` y `answer` (Evita error 'Enlazando...')**:
  * **En el Host (`game/script.js`)**:
    ```javascript
    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.send(JSON.stringify({
        type: 'answer',
        sdp: answer.sdp, // <-- OBLIGATORIO: answer.sdp (string), NUNCA el objeto answer completo
        roomId: GameState.roomId,
        playerId: playerId
    }));
    ```
  * **En el Móvil (`control/script.js`)**:
    ```javascript
    const sdp = typeof data.sdp === 'string' ? data.sdp : (data.sdp?.sdp || '');
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
    // Transición inmediata a los controles al recibir answer
    roomSelection.style.display = 'none';
    container.style.display = 'flex';
    ```
* **Cola Obligatoria de Candidatos ICE (`pendingCandidates`)**:
  * Tanto en el Host como en el Controller, si llegan candidatos ICE antes de que `pc.setRemoteDescription` haya resuelto, `pc.addIceCandidate` arroja `InvalidStateError` y la conexión P2P se bloquea.
  * **Solución obligatoria**: Si `!pc.remoteDescription`, almacenar en `pendingCandidates.push(data.candidate)` y vaciar la cola con `await pc.addIceCandidate` justo después de `await pc.setRemoteDescription(...)`.
* **Configuración del DataChannel en el Móvil**:
  * Crear el canal como `pc.createDataChannel('control', { ordered: false });`.
  * **NUNCA usar `maxRetransmits: 0`** en el canal principal, ya que descarta paquetes en redes móviles inestables y provoca la pérdida del mensaje inicial `{ type: 'join' }`.
  * Al abrir el canal (`onopen`), enviar `{ type: 'join', nickname: nickname, value: nickname }`.
* **Detección Dinámica de Entornos (Staging / Dev / Prod)**:
  * En `config.js` tanto de `game/` como de `control/`:
    ```javascript
    const isDevHost = typeof window !== 'undefined' && (
        window.location.hostname.includes('dev') || 
        window.location.hostname.includes('staging') || 
        window.location.hostname.includes('test')
    );
    const CONTROL_URL = isDevHost 
        ? 'https://dev-controllers.myplayad.com/<slug>' 
        : 'https://controllers.myplayad.com/<slug>';
    ```
* **Estado del Controlador Móvil**:
  * Al cargar con `?room=XXXX`, mostrar `"INGRESA TU NICKNAME"` (no `"Conectando..."` antes de que el usuario pulse el botón de jugar).
  * **Validación Obligatoria de Nickname**: En NINGÚN juego se debe permitir iniciar la partida sin haber escrito un nickname (mínimo 2 caracteres). El botón de inicio debe comenzar deshabilitado (`disabled`), activarse únicamente cuando el usuario escriba su apodo (evento `input`), y advertir visualmente si intenta enviar vacío. El placeholder del campo de texto debe ser sutil y de baja opacidad (`color: rgba(255, 255, 255, 0.22)`), NUNCA un valor prellenado ni un placeholder llamativo como `PILOT` o `PLAYER` que confunda al usuario haciéndole creer que ya está escrito.

### 4. Obligatoriedad de Publicidad Pre-Juego (Pre-Game Video Ad)
**TODO juego DEBE reproducir obligatoriamente un video publicitario en la pantalla arcade antes de iniciar cada partida.** Mientras tanto, el controlador móvil entra en pantalla de espera invitando al jugador a mirar la TV:

* **Pantalla del Juego (`game/index.html` y `game/script.js`)**:
  * **Overlay HTML Obligatorio**:
    ```html
    <div id="ad-video-overlay" class="hidden">
        <video id="ad-video-player" playsinline preload="auto"></video>
        <div class="ad-hud-header">
            <span class="ad-badge">📺 PUBLICIDAD</span>
            <span class="ad-countdown" id="ad-countdown">INICIANDO...</span>
        </div>
        <div class="ad-hud-footer">
            <span class="ad-pilot-name" id="ad-pilot-name">PILOTO: ----</span>
            <span class="ad-subtext">EL JUEGO COMENZARÁ AL FINALIZAR</span>
        </div>
    </div>
    ```
  * **Consulta de Video (`requestAdVideo()`)**:
    * Al inicializar o registrar la sala, solicitar la URL del video publicitario activo mediante consulta al kiosco (`/api/kiosk/current` o endpoint del portal) o `window.parent.postMessage({ type: 'GET_AD_VIDEO' }, '*')`.
  * **Ciclo de Reproducción (`playPreGameAdThenStart(nickname, startGameCallback)`)**:
    * Al recibir el evento `{ type: 'join' }` o apodo desde el móvil:
      1. Consultar de inmediato `requestAdVideo()`.
      2. **Si NO hay video disponible (`!videoUrl`)**:
         - **NUNCA enviar `ad_playing`** al celular.
         - Enviar `{ type: 'game_start' }` para confirmar la activación directa de los controles táctiles.
         - Iniciar inmediatamente la partida (`startGameCallback()`).
      3. **Si SÍ hay video disponible (`videoUrl` válido)**:
         - Enviar mensaje por DataChannel a los mandos móviles: `{ type: 'ad_playing', nickname: nickname }`.
         - Ocultar overlays de espera y Game Over.
         - Pausar el reproductor lateral del kiosco si aplica: `window.parent.postMessage({ type: 'GAME_AD_START' }, '*')`.
         - Mostrar `#ad-video-overlay`, actualizar `#ad-pilot-name` y reproducir `adVideoPlayer.play()`.
         - Actualizar la cuenta regresiva en `#ad-countdown` con `adVideoPlayer.ontimeupdate`.
         - Al finalizar el video (`onended`), por error (`onerror`) o por fallback de seguridad (timeout de 65s):
           - Ocultar `#ad-video-overlay`.
           - Notificar al kiosco: `window.parent.postMessage({ type: 'GAME_AD_END' }, '*')`.
           - Notificar a todos los celulares conectados: `{ type: 'game_start' }` para activar los controles táctiles.
           - Ejecutar `startGameCallback()` para arrancar el bucle del juego.

* **Controlador Móvil (`control/index.html` y `control/script.js`)**:
  * **Pantalla de Espera Publicitaria `#ad-waiting-screen`**:
    * Debe existir en `control/index.html` con el texto *"¡MIRA LA PANTALLA! Tu partida comenzará automáticamente al finalizar el video"* y el badge del piloto.
  * **Estado Inicial y Conexión (`onopen` / `answer`)**:
    * Al recibir `answer` o abrir el canal DataChannel (`onopen`), los controles táctiles deben activarse de una vez y `#ad-waiting-screen` permanecer oculta (`display: none`). NUNCA bloquear al usuario en la pantalla de espera de video antes de que la pantalla confirme que existe un anuncio.
  * **Manejo de Mensajes en DataChannel**:
    * Al recibir `{ type: 'ad_playing' }`: ocultar controles táctiles y mostrar `#ad-waiting-screen`.
    * Al recibir `{ type: 'game_start' }`: ocultar `#ad-waiting-screen` y mostrar los controles táctiles listos para jugar.

---

### 5. Obligatoriedad de Bloqueo de Zoom y Selección Táctil en Celulares (Mobile Hardening)
**En NINGÚN control móvil se debe permitir zoom ni selección accidental de texto.**
En un smartphone, cualquier gesto involuntario de zoom (pellizco multitáctil o doble toque rápido), selección de texto o menú contextual arruina la jugabilidad y descoloca la pantalla arcade:

* **Meta Viewport Obligatorio en `control/index.html`**:
  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
  ```
* **Estilos CSS Obligatorios en `control/style.css`**:
  ```css
  * {
      -webkit-touch-callout: none;
      -webkit-user-select: none;
      user-select: none;
  }
  input, textarea {
      -webkit-user-select: text;
      user-select: text;
  }
  ```
* **Función Inmune de Prevención en `control/script.js`**:
  **DEBE ejecutarse de forma inmediata (IIFE) en la cabecera de todo `control/script.js`**:
  ```javascript
  (function preventZoomAndSelection() {
      // 1. Prevenir gestos de zoom en iOS Safari (pinch / gesture)
      document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
      document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
      document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

      // 2. Prevenir zoom por pellizco multitáctil en Android y navegadores web
      document.addEventListener('touchmove', (e) => {
          if (e.touches && e.touches.length > 1) {
              e.preventDefault();
          }
      }, { passive: false });

      // 3. Prevenir doble toque rápido para zoom (Double-tap zoom)
      let lastTouchEndTime = 0;
      document.addEventListener('touchend', (e) => {
          const now = Date.now();
          if (now - lastTouchEndTime <= 300) {
              if (!e.target || (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA')) {
                  e.preventDefault();
              }
          }
          lastTouchEndTime = now;
      }, { passive: false });

      // 4. Prevenir selección de texto accidental al arrastrar controles
      document.addEventListener('selectstart', (e) => {
          if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
          e.preventDefault();
      });

      // 5. Prevenir menú contextual de pulsación larga (Copy / Select All / Callout)
      document.addEventListener('contextmenu', (e) => {
          if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
          e.preventDefault();
      });
  })();
  ```
  *(Nota crítica: los campos `<input>` y `<textarea>` quedan explícitamente protegidos para permitir al jugador escribir su apodo sin problemas).*

---

### 6. Soporte Obligatorio de Teclado y Pruebas Locales (Pre-Push)
**TODO juego DEBE poder jugarse y probarse al 100% con teclado antes de hacer push a Git.**
Esto permite al desarrollador y al agente verificar la jugabilidad, mecánicas y colisiones inmediatamente en el navegador sin requerir obligatoriamente el móvil:

* **Mapeo Obligatorio de Teclas en `game/script.js`**:
  * **Movimiento**: Flechas del cursor (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`) y teclas `WASD`.
  * **Acción / Disparo**: Tecla `Espacio`, `Enter` o `Z`/`X`.
  * **Eventos `keydown` y `keyup`**: Manejar tanto el inicio como el cese de movimiento al soltar la tecla (`keyup`) para evitar inercias o movimientos infinitos indeseados.
* **Inicio Rápido Local (Bypass del QR)**:
  * Al hacer clic en la pantalla arcade (`mainScreen.addEventListener('click', ...)`) o al presionar `Espacio`/`Enter` en el overlay de espera, el juego debe ocultar el overlay (`waitingOverlay.classList.add('hidden')`) e iniciar la partida directamente con un nickname por defecto (`PILOT` / `PLAYER 1`).
* **Protocolo de Verificación Pre-Push**:
  * **ANTES** de hacer commit o push a la rama de Staging, el juego debe probarse con teclado para comprobar:
    1. Movimiento fluido a 60fps.
    2. Detección de colisiones y límites de pantalla.
    3. Gestión correcta de vidas y suma de puntuación.
    4. Audio sintetizado Web Audio API operativo tras interacción.
    5. Transición limpia a Game Over y reinicio.

### 7. Flujo Git y CI/CD Obligatorio para Juegos (`game/<slug>`)
**PROHIBIDO desarrollar o commitear juegos directamente en `main`.**
Cualquier push a `main` dispara el despliegue a **PRODUCCIÓN** (`/var/www/myplayad/`). Para garantizar que todo juego se pruebe antes en dispositivos móviles reales sobre el VPS:

1. **Aislamiento Inicial en Rama Dedicada**:
   - **ANTES** de escribir código para un juego nuevo o refactorizar uno existente, cambiar a su rama:
     ```bash
     # Usar el script del skill o comando git:
     ./.agents/skills/game/scripts/start-game-branch.sh <slug>
     # O manualmente:
     git checkout main && git pull origin main
     git checkout -b game/<slug>
     ```
   - Verificar siempre que `git branch --show-current` sea `game/<slug>`.
2. **Despliegue Continuo a Staging**:
   - Cada `git push origin game/<slug>` activa automáticamente el workflow `.github/workflows/deploy-staging.yml`.
   - Se despliega de forma segura en `/var/www/myplayad-staging/`.
   - URLs de prueba inmediata en móvil, pantalla, portal y videos:
     - 📺 Pantalla: `https://dev.myplayad.com/<slug>/`
     - 📱 Control Móvil: `https://dev-controllers.myplayad.com/<slug>/`
     - 🎛️ Portal Staging: `https://dev-portal.myplayad.com`
     - 🎬 Servidor Videos Staging: `https://dev-videos.myplayad.com`
3. **Promoción a Producción (PR y Merge)**:
   - Solo cuando el juego esté 100% probado en Staging:
     ```bash
     # Usar el script de promoción:
     ./.agents/skills/game/scripts/promote-to-main.sh <slug>
     # O crear PR manualmente:
     gh pr create --base main --head game/<slug> --title "feat(game): agregar minijuego <slug>" --body "..."
     ```
   - Al aprobar y mergear el PR a `main`, el workflow `.github/workflows/deploy.yml` lo publicará automáticamente en producción.
4. **Actualización Obligatoria del Catálogo de Juegos en `README.md`**:
   - Cada juego DEBE incluir su archivo de metadatos `games/<slug>/game.json` (nombre, slug, icon, genre, description, controls).
   - En cada merge hacia `main`, el catálogo de juegos en `README.md` se actualiza automáticamente con todos los juegos presentes en la rama principal.
   - En el pipeline de CI/CD, el workflow `.github/workflows/deploy.yml` ejecuta `python3 .agents/skills/game/scripts/update-games-readme.py` y commitea la tabla actualizada en `main` si hubo cambios.
   - Si el desarrollador o agente hace merge manual en local, debe ejecutar siempre `python3 .agents/skills/game/scripts/update-games-readme.py` antes de hacer push a `main`.

---

## 🧪 Agente de Pruebas Guiadas e Iteración (`/test`)

Cuando el usuario ejecute el comando `/test` o solicite probar, depurar o validar un minijuego:

### Regla de Oro: Comunicación Activa y Bucle de Corrección en Caliente
> [!CAUTION]
> **PROHIBIDO avanzar entre fases sin la confirmación explícita del usuario.**
> En cada etapa (teclado y móvil), el agente **SIEMPRE DEBE PREGUNTAR AL USUARIO si todo funciona bien o qué toca corregir**, y aplicar los ajustes de código de inmediato en el chat hasta que el usuario dé el visto bueno.

### Flujo Obligatorio de 3 Pasos de `/test`:
1. **Paso 1: Pruebas Locales con Teclado (Pre-Push)**:
   - Verificar sintaxis con `node -c`.
   - Indicar al usuario que abra localmente `file:///.../games/<slug>/game/index.html`.
   - Guiarlo a comprobar: inicio rápido (clic o teclas `Espacio`/`Enter`/flechas retiran el QR y arrancan la partida), fluidez a 60fps con flechas/WASD, límites de pantalla, colisiones, vidas, audio y pantalla de Game Over.
   - **Pregunta Obligatoria**:
     > *"¿Cómo se siente el juego con el teclado? ¿El movimiento, las colisiones, el inicio y el audio funcionan bien o hay algo que debamos corregir antes de subirlo a Staging?"*
   - Si el usuario reporta fallas o mejoras, corregir el código en el chat de inmediato y pedirle probar de nuevo.
2. **Paso 2: Push a Staging y Pruebas con Celular**:
   - Solo cuando el usuario aprueba el teclado, hacer `git push origin game/<slug>`.
   - Proporcionar las URLs de Staging:
     - 🖥️ Pantalla: `https://dev.myplayad.com/<slug>/`
     - 📱 Control Móvil: `https://dev-controllers.myplayad.com/<slug>/`
   - Guiar al usuario a escanear el QR o abrir el control en su teléfono real y probar: conexión DataChannel WebRTC, nickname, respuesta háptica, sensibilidad táctil del joystick/slider/botones y Game Over.
   - **Pregunta Obligatoria**:
     > *"¿Cómo se siente el control en el celular? ¿La sensibilidad, la velocidad de respuesta, el tamaño de los botones táctiles o la interfaz están bien, o qué ajustes hacemos en el código?"*
   - Si el usuario reporta que va lento, está muy sensible o hay errores, calibrar el código de inmediato, hacer push a Staging y pedirle re-probar.
3. **Paso 3: Actualización y Merge a Producción (`main`)**:
   - Solo cuando el usuario valida al 100% el juego en su celular:
     - Ejecutar `python3 .agents/skills/game/scripts/update-games-readme.py` para actualizar el catálogo de `README.md`.
     - Promover y mergear la rama `game/<slug>` hacia `main`.
     - Hacer `git push origin main` para que el CI/CD publique en `/var/www/myplayad/`.
     - Entregar las URLs de Producción verificadas.

---

## 🖥️ Agente de Pruebas del Portal (`/test-portal`)

Cuando el usuario ejecute el comando `/test-portal` o solicite probar, verificar o auditar el Portal Web de MyPlayAd:

### 1. Arquitectura de Pruebas
* **Frontend (UI & E2E)**: Se valida utilizando **Playwright** en modo headless.
  * Autenticación (`01-auth.spec.ts`): Carga de login, alertas de credenciales inválidas, login exitoso de Super Admin y redirección.
  * Pantallas & Control Remoto (`02-screens.spec.ts`): Filtro de pantallas por cliente, botones de encendido/apagado masivo (`Encender Todas`/`Apagar Todas`), indicadores de cuota de rotación (`X / Y videos en rotación`) y modal de actualizaciones OTA.
  * Videos & Cuotas (`03-videos.spec.ts`): Filtro de videos por cliente en Super Admin, badges de cliente propietario, modal de subida con selector de cliente y selector de pantallas con indicación de cuota (`X / Y videos usados`).
  * Planes (`04-plans.spec.ts`): Visualización de catálogo de planes con badge `maxVideosPerScreen` (`X videos por pantalla`) y modal de creación/edición de plan con límite de videos.
* **Backend (APIs & Lógica)**: Se valida utilizando **cURL** con aserciones estrictas de códigos de estado HTTP, esquemas JSON y cookies de sesión HMAC-SHA256.
  * Autenticación (`01-auth.sh`): Login con error (401), login exitoso (200), sesión activa en `/api/auth/me`, rutas protegidas sin cookie (401) y logout.
  * Planes y Cuotas (`02-plans.sh`): Catálogo de planes, campo `maxVideosPerScreen`, slugs y asociación de juegos arcade.
  * Pantallas y Control Remoto (`03-screens.sh`): Listado de pantallas, filtro `?userId=UNASSIGNED`, comando masivo MQTT `POWER_ON` y `POWER_OFF`, y validación de error 400.
  * Videos y Asignaciones (`04-videos.sh`): Listado con relación `user` y `userId`, filtro `?userId=UNASSIGNED`, y validación de payload en `PUT /api/videos/[id]/screens`.
  * Kiosk Público (`05-kiosk-public.sh`): Pre-flight CORS `OPTIONS` (`Access-Control-Allow-Origin: *`), consulta pública de contenido activo para kioscos (`/current`) y heartbeat.

### 2. Comandos de Ejecución
```bash
# Suite unificada completa (Backend con cURL + Frontend con Playwright):
./.agents/skills/test-portal/scripts/run-portal-tests.sh

# Solo pruebas de backend:
./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend

# Solo pruebas de frontend:
./.agents/skills/test-portal/scripts/run-portal-tests.sh --frontend

# Apuntar a entorno específico (por defecto Staging: https://dev-portal.myplayad.com):
./.agents/skills/test-portal/scripts/run-portal-tests.sh --target http://localhost:3000
./.agents/skills/test-portal/scripts/run-portal-tests.sh --target https://portal.myplayad.com
```

---

## 📁 Estructura del Repositorio

* **`games/`**: Minijuegos retro interactivos (Snake, Arkanoid, Invaders, etc.).
* **`portal/`**: Panel de administración y API pública (Next.js 16, React 19, Prisma, Tailwind).
* **`screen/`**: Servidor Node.js local y frontend del reproductor que corre físicamente en cada televisor / Raspberry Pi 5.
* **`server/`**: Servidor WebSocket de señalización WebRTC y servidor STUN/TURN (Mosquitto, Coturn).
* **`referencia/`**: Carpeta donde el usuario coloca archivos, mockups, código o imágenes de referencia para nuevos juegos.

---

## 🛠️ Convenciones de Desarrollo
* Mantener la integridad de los comentarios y estándares de código existentes.
* Probar la responsividad en orientaciones horizontal (16:9) y vertical (9:16) en resoluciones 1080p y 4K.

