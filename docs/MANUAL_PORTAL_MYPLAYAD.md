# Manual de Usuario y Administración del Portal Web — MyPlayAd

---

## 1. Introducción al Portal Administrativo

El **Portal Web de MyPlayAd** es el centro de control unificado desde donde administradores (`SUPER_ADMIN`) y clientes anunciantes (`CLIENT`) gestionan toda su red de pantallas digitales, asignación de spots de video publicitario, planes de suscripción, control de energía masivo y catálogo de minijuegos arcade.

* **URL de Staging (Entorno de Pruebas):** `https://dev-portal.myplayad.com`
* **URL de Producción:** `https://portal.myplayad.com`

### 1.1. Modalidades de Pantallas & Conectividad Plug & Play:
* **🕹️ MyPlayAd Hub (Consola Standalone desde 1GB RAM):** Dispositivo compacto para clientes o pautantes que ya disponen de televisores o monitores. Corre bajo la arquitectura embebida ultraligera [`screen-lite/`](../screen-lite/) (Cage + Wayland + ZRAM a ~380MB RAM) o Kiosk estándar en Raspberry Pi 4 y 5.
* **🏢 MyPlayAd Kiosk — Pantalla Grande Fija:** Formato tótem vertical de gran formato (43&quot;, 55&quot;, 65&quot;+) Full HD / 4K para áreas de alta concurrencia en **Centros Comerciales (CC / Malls)**, pasillos y plazoletas de comidas. Estructura fija para instalación permanente y duradera.
* **🏪 MyPlayAd Kiosk — Pantalla Mediana Portable:** Formato ligero y estilizado (32&quot; a 43&quot;) con atril portable para **Negocios Locales, Stands y Ferias Comerciales**. Se transporta y monta en menos de 5 minutos en recepciones o mostradores.
* **🖥️ MyPlayAd Kiosk Virtual (`/demo`):** Reproductor interactivo basado 100% en navegador para PC, laptops o Smart TVs sin requerir hardware Raspberry Pi dedicado.
* **📶 Conectividad 4G LTE Incluida (Plug & Play):** Cada pantalla física incluye módem celular 4G LTE preconfigurado de fábrica. **¡Lo único que necesitas es una toma de corriente eléctrica!** No requiere solicitar claves Wi-Fi locales ni permisos de red corporativa.

---

## 2. Acceso y Autenticación

El acceso al portal está protegido mediante sesiones cifradas con tokens HMAC-SHA256 (`myplayad_session`).

![Pantalla de Login del Portal MyPlayAd](img/01-login.png)

### Pasos para Iniciar Sesión:
1. Ingresa a la URL del portal en cualquier navegador moderno.
2. Escribe tu **Nombre de usuario** y **Contraseña**.
3. Haz clic en **Ingresar al Panel**.
4. El sistema validará tus credenciales y te redirigirá automáticamente a la vista correspondiente según tu rol:
   * **Super Admin:** Acceso completo a pantallas globales, clientes, planes, biblioteca de videos y métricas de red.
   * **Cliente Anunciante:** Acceso enfocado a sus pantallas asignadas, carga de sus videos publicitarios y consulta del estado de rotación de su plan contratado.

### 2.1. Navegación Responsive y Colapso del Menú Lateral:
* **Botón de Ocultar Menú en Escritorio:** En la parte superior del menú lateral (junto al logo), se encuentra el botón para colapsar y ocultar el panel. Al hacer clic, el menú se desliza suavemente hacia la izquierda permitiendo que las tablas, paneles y catálogos aprovechen el **100% del ancho de la pantalla**.
* **Reapertura Rápida:** Cuando el menú está oculto en escritorio, aparece un botón flotante *"Mostrar Menú"* en la esquina superior izquierda para reabrirlo en cualquier momento. La preferencia se memoriza automáticamente en el navegador.
* **Experiencia Móvil y Tablets (< 1024px):**
  * En smartphones y tablets, el portal se adapta al ancho de pantalla sin márgenes forzados.
  * Cuenta con una barra superior fija con botón de menú hamburguesa (`☰`) y logotipo.
  * Al pulsar el botón, el menú lateral se despliega como un cajón deslizante sobre un fondo oscuro desenfocado y se cierra automáticamente al elegir cualquier sección o pulsar fuera de él.

---

## 3. Módulo de Pantallas (`/screens`)

El módulo de pantallas es el corazón operativo del sistema, permitiendo monitorear y controlar en tiempo real el parque de dispositivos físicos desplegados en puntos de venta.

![Dashboard de Gestión de Pantallas](img/02-dashboard-screens.png)

### Funcionalidades Principales:
* **Métricas Globales:** Visualiza de un vistazo el total de pantallas registradas, pantallas encendidas, pantallas apagadas y tasa de disponibilidad.
* **Control Remoto Masivo HDMI-CEC:**
  * **Encender Todas:** Envía una orden MQTT `POWER_ON` a todas las pantallas activas, encendiendo físicamente los televisores comerciales conectados vía cable HDMI.
  * **Apagar Todas:** Envía una orden MQTT `POWER_OFF` para apagar masivamente los monitores al cierre comercial, ahorrando energía sin desconectar el sistema operativo.
* **Estado de Conexión en Tiempo Real:** Cada tarjeta de pantalla indica si el reproductor está online u offline, su dirección IP local, resolución actual y última hora de sincronización.
* **Indicador de Cuota de Videos en Rotación:** Muestra el cumplimiento de la cuota publicitaria (ej. `2 / 15 videos en rotación`), alertando si una pantalla no tiene videos asignados o si ya alcanzó su límite máximo permitido por su plan.
* **Configuración de Orientación de Pantalla (Vertical 9:16 Tótem vs Horizontal 16:9 TV):** Permite definir la orientación física tanto al crear la pantalla como desde su panel de detalle (`/screens/:id`). Al cambiar la orientación, el Portal actualiza la base de datos y transmite de inmediato una orden MQTT (`SET_ORIENTATION`) a la Raspberry Pi. La consola ejecuta en caliente la transformación de video en Wayland (`wlr-randr`), actualiza el perfil persistente en `~/.config/kanshi/config` y fija `SCREEN_ROTATE` en `/boot/firmware/config.txt`. El reproductor adapta en tiempo real su distribución dual: en modo **Vertical (9:16)** el juego arcade se ubica en la parte superior y los videos abajo; en modo **Horizontal (16:9)** el juego se posiciona a la izquierda y los videos a la derecha en proporción simétrica.
* **Horario Programado de Energía (Auto Power):** Cada tarjeta muestra el horario diario de encendido y apagado (ej. `08:00 a 22:00` o `Desactivado (24h)`). Al ingresar al detalle de la pantalla (`/screens/:id`), es posible activar o pausar el horario y ajustar las horas de encendido y reposo diario. El sistema envía automáticamente las órdenes HDMI-CEC a la Raspberry Pi para apagar el televisor durante la noche y encenderlo en la mañana.
* **Vinculación de Consola Hardware (Raspberry Pi):** Badge interactivo con el usuario/ID de la Raspberry Pi física (ej. `consola1`, `consola2`). El Super Admin puede hacer clic en el botón de edición para vincular o actualizar la consola física asignada.
* **Grupos de Pantallas Multi-tenant (`ScreenGroup`):** Sección dedicada encima del listado de pantallas donde cada cliente puede crear grupos (ej. *"Sede Norte"*, *"Barra Principal"*, *"Todas"*) y asociar una o varias pantallas. Desde cada tarjeta de grupo dispone de dos acciones masivas con sincronización MQTT instantánea:
  * **🎮 Juego y Premio:** Asigna el mismo juego (y opcionalmente su premio con puntajes sugeridos Fácil/Medio/Difícil) o quita el juego a todas las pantallas del grupo en un solo paso.
  * **🎬 Videos:** Asigna videos de la biblioteca del cliente en modo *Agregar a los actuales* o *Reemplazar playlist*, validando la cuota `maxVideosPerScreen` en cada pantalla.
* **Copiado Rápido de SCREEN_ID:** Botón de un solo clic junto al ID de la pantalla que copia el UUID directamente al portapapeles con confirmación visual, facilitando pegarlo en `/boot/firmware/config.txt` al configurar una nueva consola.

---

## 4. Filtrado Avanzado de Pantallas por Cliente

Para redes con múltiples clientes o franquicias, el Super Administrador puede segmentar la vista para supervisar clientes específicos.

![Filtro de Pantallas por Cliente](img/03-screens-filter-client.png)

* **Todos los clientes:** Muestra el parque completo de pantallas del sistema.
* **Cliente Específico:** Filtra inmediatamente las pantallas asociadas a una cuenta comercial determinada.
* **Sin Asignar:** Identifica pantallas nuevas o en inventario que aún no han sido vinculadas a ningún cliente comercial.

---

## 5. Actualizaciones OTA y Mantenimiento Remoto

Desde el botón **Actualizaciones OTA** en la sección de pantallas, el administrador puede desplegar actualizaciones de software sin tener que trasladarse físicamente a los locales.

![Modal de Actualizaciones OTA](img/04-screens-ota-modal.png)

### Opciones de Mantenimiento:
* **Actualizar Software (Git Pull):** Descarga la última versión estable del reproductor desde GitHub y reinicia el servicio automáticamente.
* **Forzar Sincronización de Videos:** Obliga a las pantallas seleccionadas a revisar de inmediato si hay nuevos videos pendientes en el servidor central.
* **Reinicio de Sistema (Reboot):** Reinicia el hardware de la Raspberry Pi de forma segura.

---

## 6. Módulo de Videos Publicitarios y Pauta — MyPlayAd Media (`/videos`)

En este módulo se gestiona el inventario de piezas publicitarias (**MyPlayAd Media**) que se exhibirán en la zona de video del Kiosco Dual y durante las pausas publicitarias obligatorias pre-juego.

![Biblioteca de Videos Publicitarios](img/05-videos-library.png)

### Características de la Biblioteca:
* **Filtro por Cliente Anunciante:** Permite auditar el contenido por empresa o anunciante.
* **Previsualización de Videos:** Reproductor integrado para verificar que el spot cuente con la relación de aspecto adecuada (vertical 9:16 o 1080x1920) y buena calidad visual.
* **Badges de Asignación:** Indica en cuántas pantallas está rotando actualmente cada spot publicitario.

---

## 7. Carga y Asignación de Videos con Validación de Cuotas

Al hacer clic en **Subir Video**, se despliega el modal inteligente de carga:

![Modal de Subida y Asignación de Videos](img/06-videos-upload-modal.png)

### Proceso de Carga:
1. **Archivo de Video:** Arrastra o selecciona un archivo en formato `.mp4` o `.webm`.
2. **Cliente Propietario (Super Admin):** Selecciona el cliente al que pertenecerá el video publicitario.
3. **Asignación de Pantallas:** Selecciona a qué pantalla o pantallas se asignará el nuevo spot.
4. **Control de Cuotas en Tiempo Real:** El sistema valida contra el plan contratado por el cliente cuántos videos tiene permitidos por pantalla. Si una pantalla ya tiene su cupo lleno (ej. `15 / 15 videos usados`), el sistema bloquea la asignación para evitar sobrepasar los límites comerciales acordados.

### 7.1. Segmentación Estricta de Videos por Cliente
* **Aislamiento Total entre Clientes:** Los clientes que inicien sesión en el portal únicamente pueden visualizar, subir y asignar sus propios videos. No tienen visibilidad del contenido de otras marcas.
* **Restricción de Pantallas Cruzadas:** El sistema impide asignar un video de un cliente a la pantalla de otro cliente distinto, tanto en la interfaz como en el backend (`HTTP 400`).
* **Sincronización Segura en Kiosco:** La API pública (`/api/public/screens/:id/videos`) únicamente entrega los videos que pertenezcan al cliente dueño de la pantalla, garantizando que un televisor nunca descargue ni reproduzca contenido publicitario ajeno.

### 7.2. Desasignación de Pantalla vs. Eliminación Definitiva de la Biblioteca
* **Desasignar de una Pantalla (`/screens/:id`):** Si deseas retirar un video de la rotación de un televisor específico sin borrarlo de tu inventario, pulsa el botón **Desasignar** en la lista de *"Videos en Rotación"* de la pantalla. El video dejará de reproducirse en ese kiosco, liberará de inmediato 1 espacio en la cuota de videos permitidos por el plan y enviará una notificación MQTT para refrescar la cartelera. El archivo permanecerá disponible en tu biblioteca.
* **Eliminar Definitivamente (`/videos`):** Si deseas dar de baja un spot por completo, pulsa el icono de papelera en la tarjeta del video dentro de la biblioteca. El sistema desvinculará automáticamente el video de todas las pantallas donde estuviese asignado, notificará por MQTT a las pantallas afectadas y eliminará el registro y los archivos físicos en disco.

---

## 8. Módulo de Planes y Cuotas (`/plans`)

El módulo de planes define las condiciones comerciales y técnicas del servicio publicitario, permitiendo segmentar el catálogo de juegos y limitar la cantidad máxima de videos en rotación activa por pantalla.

![Catálogo de Planes de Suscripción](img/07-plans-catalog.png)

### Elementos de cada Plan:
* **Nombre y Slug:** Identificador comercial único (ej. *Plan Básico*, *Plan Arcade Pro*, *Plan VIP Todo Incluido*).
* **Badge de Videos por Pantalla (`maxVideosPerScreen`):** Cuota estricta y 100% editable de anuncios simultáneos en rotación que cada pantalla vinculada a este plan puede reproducir en su bucle (ej. `5 videos por pantalla`, `15 videos por pantalla` o `25 videos por pantalla`).
* **Cupo Libre de Juegos (`maxGames`):** Define cuántos juegos puede elegir libremente el cliente desde el catálogo completo (ej. *Hasta 2 juegos a elección*, *Hasta 5 juegos a elección* o *Juegos Ilimitados*). El cliente puede activar y cambiar sus juegos cuando quiera respetando su cupo.
* **Permiso de Premios & Leads (`allowRewards`):** Controla si los clientes de este plan tienen habilitado el módulo de Premios por Puntaje y Captación de Leads (`Premios & Leads: Sí / No`).

---

## 9. Creación y Edición de Planes

Al pulsar en **Nuevo Plan** o en el botón de edición de un plan existente:

![Modal de Creación y Edición de Planes](img/08-plans-new-modal.png)

### Campos a Configurar:
1. **Nombre del Plan y Slug:** Nombre comercial e identificador único.
2. **Máximo de Videos por Pantalla (`maxVideosPerScreen`):** Parámetro numérico clave que regula la cuota de rotación en el reproductor.
3. **Habilitar Premios & Captación de Leads (`allowRewards`):** Interruptor que activa o restringe el módulo `/rewards` y los premios en pantalla para los clientes de este plan.
4. **Cupo de Juegos del Plan (`maxGames`):** Checkbox **Juegos Ilimitados (Todo el catálogo)** o campo numérico con la cantidad máxima de juegos a elección del cliente. Si se reduce el cupo de un plan, el sistema recorta automáticamente excedentes y desactiva en las pantallas los juegos que ya no estén habilitados.

---

## 10. Gestión de Usuarios y Clientes (`/users`)

En esta sección el Super Administrador gestiona el directorio de clientes, sus planes de suscripción, fechas de vigencia, pantallas asignadas y estados de actividad.

![Gestión de Usuarios y Clientes](img/09-users-management.png)

### 10.1. Tipos de Cuentas:
* **Super Admin:** Control total sobre todos los módulos, gestión de planes y acceso irrestricto a todas las pantallas y videos.
* **Cliente:** Acceso restringido únicamente a sus propias pantallas físicas y a la subida de sus propios anuncios, limitado por la cuota de videos de su plan asignado.

### 10.2. Antigüedad y Datos del Cliente:
* Cada cliente muestra su nombre comercial, usuario (`@usuario`), correo de contacto y su tiempo acumulado como cliente de la plataforma (ej. *Cliente: Hace 1 año y 3m*, *Cliente: Hace 15 días* o *Cliente: Hoy*).

### 10.3. Control de Estado (Activo / Inactivo):
* **Interruptor Rápido en la Tabla:** El Super Admin puede activar o suspender a un cliente directamente con un solo clic mediante el botón de encendido/apagado.
* **Efecto Inmediato en Pantallas Físicas:** Al marcar a un cliente como **Inactivo**, todas las pantallas asignadas a su cuenta se suspenden de inmediato vía MQTT y entran en modo **Standby / Reposo**. Mientras el cliente esté suspendido, las pantallas **no reproducirán videos publicitarios ni minijuegos arcade**.
* **Reactivación:** Al volver a activar al cliente, las pantallas se sincronizan automáticamente y retoman su rotación comercial normal.

### 10.4. Planes, Vigencia y Atajos de Duración:
* Cada cliente puede tener asignado un plan de suscripción con su rango de vigencia:
  * **Fecha de Inicio:** Momento en que comienza a regir la suscripción (a las 00:00:00).
  * **Fecha de Terminación:** Día límite de la suscripción. La cobertura es válida durante todo el día indicado hasta las **23:59:59.999**.
* **Atajos de Cálculo Rápido de Duración:** Al crear o editar un cliente, se dispone de botones de cálculo instantáneo basados en aritmética de calendario pura:
  * `+1 Mes`, `+3 Meses`, `+6 Meses`, `+1 Año`, `+2 Años` y `Sin Límite`.
* **Insignias de Estado de Vigencia:**
  * `PROGRAMADO`: Si la fecha de inicio del plan es posterior a la fecha actual.
  * `VENCIDO`: Si la fecha de terminación del plan ya ha pasado.

### 10.5. Desactivación Automática por Vencimiento y Reactivación Automática:
* **Detección Automática de Vencimiento:** Cuando la fecha de terminación del plan expira (`planEndsAt < hoy`), el sistema detecta el vencimiento de manera automática y cambia el estado del cliente a `isActive: false` en la base de datos.
* **Etiqueta en la Tabla:** La interfaz muestra el distintivo **`🔴 INACTIVO (VENCIDO)`**.
* **Protección contra Activaciones Accidentales:** No se permite activar manualmente a un cliente cuyo plan esté vencido. Si el administrador intenta activarlo, el sistema emitirá una alerta solicitando ampliar primero la fecha de vigencia en el modal de edición.
* **Reactivación Automática al Renovar la Vigencia:** Si se cambia la fecha de terminación por una válida dentro del rango futuro (o se usa cualquiera de los atajos `+1 Mes`, `+3 Meses`, `+6 Meses`, `+1 Año`, `+2 Años` o `Sin Límite`), el sistema **reactiva automáticamente al cliente (`isActive: true`)**.
* **Reanudación Inmediata de Pantallas:** Al guardar la renovación, el sistema envía un evento MQTT en tiempo real a todas sus pantallas físicas para que salgan del modo reposo y reanuden la emisión de anuncios y minijuegos sin necesidad de intervención manual en el local.

### 10.6. Modal de Pantallas Asignadas:
Al pulsar sobre el botón de pantallas de un cliente se abre un modal de doble propósito:
1. **Pestaña "Pantallas Asignadas":** Muestra la lista visual de todas las pantallas asignadas a ese cliente, su estado de conectividad en tiempo real (**Online / Offline**), si la pantalla está en reproducción o reposo, el identificador de la consola física (ej. `consola1`) y un botón para desvincularla con un solo clic.
2. **Pestaña "Asignar / Gestionar":** Buscador de pantallas disponibles con opciones de selección masiva (*"Seleccionar visibles"* / *"Deseleccionar visibles"*) y checkboxes para vincular o transferir pantallas entre clientes.

---

## 11. Catálogo de Minijuegos Arcade y Reproductor Integrado (`/games`)

El catálogo de juegos interactivos muestra la biblioteca completa de experiencias lúdicas disponibles en la plataforma MyPlayAd.

![Catálogo de Minijuegos Arcade](img/10-games-catalog.png)

* **Reproductor Jugable en Vivo:** Al hacer clic en cualquier tarjeta de juego o en el botón **"Jugar Ahora"**, se abre un visor interactivo en modal que ejecuta el juego directamente en el navegador.
  * **Controles por Teclado:** Soporte inmediato para teclas de flechas, `WASD`, `Espacio` y `Enter` para saltar el código QR y jugar al instante.
  * **Enlace a Mando Móvil:** Botón directo para abrir el controlador táctil web en el celular o escanear el QR generado en la pantalla arcade.
  * **Pantalla Completa:** Botón para expandir la consola de juego a pantalla completa sin distracciones.

![Modal del Minijuego Arcade Jugable](img/11-game-play-modal.png)

* **Juegos Clásicos y Nuevos:** Arkanoid, Circus Charlie, Cyber Canyon, Duck Hunt, Galaga, Space Invaders, Mega Man, OutRun, Pacman, Pinball, Skyroads, Snake Retro y Star Wars Falcon.
* **Selección Libre por Cupo de Plan (Clientes):** En el encabezado se muestra el contador en vivo (`X / Y juegos activos` o `Juegos Ilimitados`). El cliente puede pulsar **+ Activar en mi Plan** en cualquier juego del catálogo hasta llenar su cupo y **Quitar de mi plan** cuando desee intercambiarlo por otro. Al quitar un juego, se desactiva automáticamente de cualquier pantalla que lo tuviera asignado (con notificación MQTT inmediata).
* **Compatibilidad Móvil:** Cada juego cuenta con sus controladores web optimizados (joystick analógico, pad direccional de 4 vías o botones de acción hápticos) y su respectiva integración WebRTC de latencia cero.

---

## 12. Kiosco Virtual (`/demo`) — Reproductor Digital Signage para PC, Laptops y Smart TVs

El módulo **Kiosco Virtual** (accesible desde la barra lateral o mediante el botón de TV en cada pantalla de `/screens`) cumple una doble función estratégica en la plataforma MyPlayAd:

1. **Simulador Arcade y Laboratorio de Demostración:** Recrea fielmente el entorno visual dual de las consolas físicas comerciales (Raspberry Pi 4 / Pi 5) para verificar la rotación publicitaria y la jugabilidad WebRTC con mandos móviles.
2. **Consola Digital Signage Basada en Navegador (Sin Hardware RPi):** Permite a aquellos clientes comerciales o franquicias que no disponen de una consola física Raspberry Pi utilizar cualquier ordenador, mini-PC, laptop o Smart TV con navegador web moderno como un punto de cartelería digital interactiva 100% operativo y conectado a la nube.

![Kiosco Virtual en Modo Horizontal (16:9 TV)](img/12-demo-kiosk-landscape.png)

### 12.1. Segmentación Inteligente por Rol de Usuario

* **Para Clientes Comerciales (`ROLE_CLIENT`):**
  * **Filtrado Estricto de Minijuegos:** El selector de juegos muestra exactamente los títulos arcade activados por el cliente en **Juegos de mi Plan** (`selectedGames`) o el catálogo completo si su plan es ilimitado (`maxGames = null`).
  * **Asociación Automática de Pantallas y Videos:** Carga automáticamente las pantallas registradas por el cliente y reproduce exclusivamente la lista de videos publicitarios aprobados y asignados a esa pantalla.
* **Para Super Administradores (`SUPER_ADMIN`):**
  * **Acceso Total al Catálogo:** Acceso ilimitado a los 13 minijuegos retro del sistema.
  * **Selector Global de Pantallas:** Posibilidad de vincular el Kiosco Virtual a cualquier pantalla del ecosistema o utilizar la *Pantalla Virtual por Defecto* para pruebas comerciales y auditorías técnicas.

### 12.2. Características y Modos de Operación

* **Visualización Dual Simultánea:**
  * **Lado Arcade (50%):** Ejecuta el minijuego seleccionado de forma interactiva con renderizado CRT retro, scanlines, audio sintetizado Web Audio API y conexión WebRTC P2P con teléfonos móviles en tiempo real (QR generado localmente a 0ms de latencia).
  * **Lado Video Publicitario (50%):** Consola arcade con bisel (`kiosk-bezel`), cabecera de canal comercial `MYPLAYAD TV` con indicador rojo pulsante `● ON AIR`, y altavoces estéreo simulados con reproducción continua de la lista de reproducción activa.
* **Obligatoriedad de Publicidad Pre-Juego (*Pre-Game Ad*):** Al escanear el QR o pulsar iniciar partida desde el móvil, el Kiosco Virtual activa de inmediato el spot publicitario asignado a pantalla completa sobre la zona arcade (`#ad-video-overlay`) con cuenta regresiva regresiva, mientras el mando móvil muestra la pantalla de espera *"📺 ¡MIRA LA PANTALLA!"*. Al culminar el video (o ante fallback de seguridad de 65s), se activan los controles táctiles y comienza el juego.
* **Conmutador de Orientación de Pantalla:**
  * **Horizontal (16:9):** Distribución para televisores y monitores comerciales apaisados (Juego a la izquierda, Video a la derecha).
  * **Vertical (9:16):** Distribución para tótems publicitarios, pantallas verticales y kioscos de pie (Juego arriba, Video abajo).
* **Modo Pantalla Completa:** Al proyectar el Kiosco Virtual en un monitor o televisor comercial y pulsar pantalla completa (tecla `F11`), el navegador oculta todos los controles del portal y despliega la experiencia comercial pura en resolución nativa.

![Kiosco Virtual en Modo Vertical (9:16 Tótem)](img/13-demo-kiosk-portrait.png)

---

## 13. Módulo de Premios por Récord y Captación de Clientes (Leads) — `/rewards`

El módulo de **Premios y Leads** convierte las pantallas arcade de MyPlayAd en potentes herramientas de captación de clientes en el punto de venta (restaurantes, cafés, bares, ferias y locales comerciales). Permite al cliente premiar a los jugadores que superen una meta de puntaje a cambio de sus datos de contacto (Nombre, Correo, WhatsApp) y autorización para recibir promociones.

### 13.1. Configuración del Premio por Pantalla o por Grupo
Desde el panel de detalle de una pantalla (`/screens/:id`) —pulsando el botón directo **🎁 Configurar Premio** (o dentro de **Cambiar Juego / Programar Juego**)—, o de forma masiva desde un **Grupo de Pantallas** (`/screens` → **🎮 Juego y Premio**):
1. Activa la casilla **🎁 Habilitar Premio / Premio por Puntaje** (disponible si el plan tiene `allowRewards` activo).
2. **Título del Premio:** Escribe el beneficio que entregarás al cliente (ej: *"1 Café Americano Gratis"*, *"15% de Descuento en la Cuenta"* o *"1 Porción de Papas"*).
3. **Puntaje Mínimo y Botones de Referencia Sugerida:** Puedes escribir el puntaje manualmente o hacer clic en uno de los 3 botones sugeridos calibrados para cada juego (**🟢 Fácil**, **🟡 Medio**, **🔴 Difícil**):

| Juego | 🟢 Fácil | 🟡 Medio | 🔴 Difícil |
| :--- | :---: | :---: | :---: |
| **Snake** | 80 | 200 | 450 |
| **Arkanoid** | 250 | 750 | 1,800 |
| **Space Invaders** | 300 | 900 | 2,200 |
| **Pac-Man** | 1,000 | 3,500 | 8,000 |
| **Star Wars: Falcon** | 1,000 | 3,000 | 7,500 |
| **Circus Charlie** | 1,500 | 5,000 | 12,000 |
| **Mega Man** | 1,500 | 4,500 | 10,000 |
| **SkyRoads** | 1,500 | 4,500 | 10,000 |
| **Cyber Canyon** | 2,000 | 6,000 | 15,000 |
| **Pinball** | 2,000 | 6,000 | 15,000 |
| **Galaga** | 2,500 | 7,500 | 18,000 |
| **Duck Hunt** | 3,500 | 10,000 | 22,000 |
| **OutRun** | 5,000 | 15,000 | 35,000 |

4. **Minutos para Canjear:** Ventana de tiempo estricta para redimir el premio en caja (por defecto 15 minutos, máximo 120 min).

### 13.2. Experiencia del Jugador en su Móvil
1. El jugador escanea el código QR de la pantalla arcade con su smartphone. El QR incluye automáticamente el identificador de la pantalla (`&screenId=...`).
2. Juega la partida desde su móvil. Al terminar (`FIN DE PARTIDA`):
   * Si **no alcanzó** el puntaje mínimo: Se muestra la pantalla estándar de agradecimiento.
   * Si **superó** el récord establecido: Se activa de inmediato el contenedor **🎁 ¡GANASTE UN PREMIO!**.
3. **Formulario de Registro (Lead):**
   * Nombre completo.
   * Correo electrónico.
   * WhatsApp / Teléfono de contacto.
   * Casilla legal obligatoria: *"Acepto los términos y condiciones, la política de tratamiento de datos personales y autorizo recibir novedades y promociones de este establecimiento"*.
4. **Emisión del Código Único:**
   * Al enviar el formulario, el sistema genera un código alfanumérico corto (ej: `WIN-7K42`).
   * El celular despliega un **reloj regresivo en vivo** (ej: `⏱️ VÁLIDO POR: 14:59`) y la advertencia: *"Válido únicamente para redimir ahora mismo en el establecimiento"*. Esto impide fraudes con capturas de pantalla de otros días.

### 13.3. Validación en Mostrador / Caja (`/rewards`)
En el menú lateral del Portal, tanto el cliente como sus cajeros tienen acceso directo a la sección **🎁 Premios & Leads**:
1. El cliente pide al jugador su código (ej: `WIN-7K42`) o su correo electrónico y lo ingresa en el buscador de caja.
2. El sistema valida el estado en tiempo real:
   * **Listo para Canjear (`PENDING`):** Muestra el premio a entregar y el botón verde **"Marcar como Entregado / Canjear Ahora"**.
   * **Ya Canjeado (`REDEEMED`):** Alerta que el código ya fue entregado previamente indicando la fecha y hora exacta del canje.
   * **Expirado (`EXPIRED`):** Advierte si el tiempo límite del reloj regresivo concluyó.
3. Al hacer clic en canjear, el código queda "quemado" de forma irreversible en la base de datos.

### 13.4. Aislamiento Multi-tenant, Edición de Datos y Descarga de Base de Datos
* **Privacidad Estricta Multi-tenant:** Cada cliente (`User`) es dueño exclusivo de sus pantallas y sus jugadores. Ningún cliente puede ver, buscar, editar ni validar los leads o premios de otro establecimiento.
* **Vista Global para Super Admin:** El Super Administrador cuenta con un **filtro desplegable por Cliente**, un buscador en tabla y la columna **Cliente** (visible en la tabla, en la ficha de canje y en el CSV exportado).
* **Corrección de Datos del Jugador (`✏️`):** Si el jugador digitó mal su nombre, correo electrónico o número de WhatsApp en el celular, el cliente puede corregirlo desde el botón de edición de cada fila sin alterar el código ni la constancia legal de aceptación de términos.
* **Descarga en Excel / CSV:** La tabla de jugadores incluye el botón **"Descargar Leads (Excel / CSV)"**. El cliente puede descargar en un solo clic su base de datos completa con nombres, emails, números de WhatsApp y fechas para realizar campañas de fidelización o difusión por sus propios medios (WhatsApp Business, Mailchimp, etc.).

---

## 14. Videotutoriales Interactivos y Flujos de Negocio Paso a Paso

Para facilitar la capacitación de nuevos administradores y la inducción de clientes comerciales, el portal cuenta con una **suite completa de 11 cápsulas de video tutorial** grabadas en alta resolución.

Cada video incluye:
* **Cursor interactivo animado:** Muestra desplazamientos fluidos y ondas de clic (*ripple*) sobre los controles clave.
* **Banners informativos en tiempo real:** Subtítulos al pie de la pantalla que explican la lógica de negocio y las validaciones de cada paso.
* **Pausas pedagógicas:** Tiempos de lectura calibrados para asimilar las respuestas del sistema.

### 14.1. Catálogo de Videotutoriales

| # | Cápsula / Archivo | Tamaño | Duración | Descripción y Flujo Cubierto |
|---|---|---|---|---|
| **01** | `videos/01-creacion-planes-comerciales.webm` | ~2.5 MB | ~35s | **Creación y Configuración de Planes por Hub:** Configuración de tarifa mensual/anual, **Descuento Anual (%)** (solo Super Admin), `maxVideosPerScreen`, cupo libre de juegos (`maxGames` o Ilimitados) y permiso de Premios & Leads (`allowRewards`). |
| **02** | `videos/02-alta-pantalla-kiosco.webm` | ~2.8 MB | ~40s | **Alta y Configuración de Hub / Kiosco:** Registro del Hub con asignación de cliente, **Plan del Hub**, **Equipo en Arriendo** (`Hub`, `Kiosco Mediano`, `Kiosco Grande`), cálculo en vivo de prorrateo mensual, horarios HDMI-CEC y copia de `SCREEN_ID`. |
| **03** | `videos/03-alta-cliente-y-asignacion.webm` | 2.12 MB | ~30s | **Alta de Cliente Comercial y Asignación de Recursos:** Creación de cuenta de anunciante (`cliente_titan`), vinculación de su plan comercial, vigencia del contrato mediante el atajo `+1 Año` y asignación de la pantalla creada. |
| **04** | `videos/04-subida-videos-y-cuotas.webm` | 1.64 MB | ~25s | **Subida de Videos Publicitarios y Validación de Cuotas:** Carga de spot en MP4, selección del cliente y pantalla propietaria, y demostración del indicador de cuota (`X / 5 videos usados`) para evitar sobrecupos. |
| **05** | `videos/05-programacion-juegos-arcade.webm` | 2.30 MB | ~35s | **Asignación y Calendario Arcade:** Configuración del minijuego base por defecto (*Arkanoid*) y creación de una programación en el calendario (`Schedule`) para un torneo o promoción especial con fechas de inicio y fin. |
| **06** | `videos/06-control-remoto-hdmi-ota.webm` | 2.04 MB | ~30s | **Control Remoto HDMI-CEC y Actualizaciones OTA:** Envío de órdenes masivas MQTT de encendido y apagado (*Encender Todas* / *Apagar Todas*) y despliegue remoto de software a las consolas sin visitas técnicas. |
| **07** | `videos/07-roles-admin-vs-cliente.webm` | 2.16 MB | ~30s | **Diferencia de Roles (Super Admin vs. Cliente):** Demostración del acceso irrestricto del Super Admin frente a la vista limpia, privada y aislada del Cliente (que solo ve sus pantallas y cuota disponible). |
| **08** | `videos/08-mantenimiento-y-bajas.webm` | 2.45 MB | ~31s | **Desasignación y Eliminación de Recursos:** Ciclo completo de bajas. Retiro de video de rotación (liberando cuota), borrado definitivo de spot, cancelación de programación arcade, baja de pantalla física y cierre de cuenta de cliente y plan. |
| **09** | `videos/09-kiosco-virtual-pc-smart-tv.webm` | 2.99 MB | ~26s | **Kiosco Virtual en Navegador (PC y Smart TV):** Demostración de la consola digital signage dual sin hardware Raspberry Pi, conmutador de orientaciones (16:9 y 9:16 Tótem), filtrado de juegos seleccionados por el cliente y rotación comercial activa. |
| **10** | `videos/10-premios-por-puntaje-y-leads.webm` | 2.82 MB | ~35s | **Premios por Puntaje, Puntajes Sugeridos y Leads (`/rewards`):** Botón directo *Configurar Premio* con botones sugeridos Fácil/Medio/Difícil, validación en mostrador por código o email, filtro Super Admin por cliente, edición de datos de leads y exportación CSV. |
| **11** | `videos/11-grupos-pantallas-y-cupo-juegos.webm` | 2.85 MB | ~34s | **Grupos de Hubs y Cupo Libre de Juegos:** Selección libre del cliente por Hub en `/games`, creación de un Grupo de Hubs en `/screens` y asignación masiva de *Juego y Premio* y *Videos*. |
| **12** | `videos/12-facturacion-planes-por-hub-y-wifi.webm` | ~2.5 MB | ~35s | **Mi Facturación, Plan por Hub y Wi-Fi MQTT/USB:** Desglose mensual/anual en `/billing`, tarjeta *Plan de este Hub*, cambio de plan programado al próximo corte, renombrar Hub con prefijo automático y escaneo Wi-Fi por MQTT. |

### 14.2. Automatización y Regeneración con Playwright

Las grabaciones y capturas de pantalla son 100% reproducibles mediante scripts automatizados con Playwright:

```bash
# Capturar todas las pantallas oficiales del portal (13 capturas HD en docs/img/):
cd portal && PORTAL_URL=https://portal.myplayad.com npx playwright test tests/frontend/05-screenshots.spec.ts

# Compilar la documentación Markdown a Word (.docx) con formato ejecutivo:
python3 docs/scripts/md_to_docx.py

# Grabar la serie completa de los 12 videotutoriales en secuencia:
cd portal && node scripts/record-all-videos.mjs

# Grabar cápsulas específicas individualmente:
cd portal && node scripts/record-01-planes.mjs
cd portal && node scripts/record-02-pantalla.mjs
cd portal && node scripts/record-12-facturacion-y-wifi.mjs
```

Los videos generados se guardan automáticamente en la carpeta `docs/videos/` listos para ser reproducidos en navegadores web modernos o integrados en plataformas de capacitación y marketing.

---

## 15. Plan por Hub, Facturación (Mensual/Anual), Arriendo de Equipos y Gestión del Cliente

### 15.1. Equipos Oficiales y Prefijo Automático
Todo dispositivo registrado en el Portal muestra automáticamente su prefijo de equipo antes del nombre:
- **`Hub`** — Hub MyPlayAd conectado por HDMI a televisores propios del cliente o en arriendo.
- **`Kiosco Mediano`** — Kiosco portable (32"–43") con Hub integrado.
- **`Kiosco Grande`** — Kiosco fijo vertical de gran formato (43"–65"+ 4K) con Hub integrado.

El cliente puede **renombrar** libremente el nombre y la ubicación de cualquiera de sus Hubs desde el botón **`✏️ Renombrar`** en `/screens/[id]`, conservando intacto el prefijo oficial.

### 15.2. Modelo Comercial y Facturación (`/plans`, `/users`, `/billing`)
- **Plan por Hub:** cada Hub tiene su propio plan independiente (cuota de videos, cupo libre de juegos `maxGames` y permiso de Premios & Leads).
- **Servicio de Nube (Planes):** solo admite dos modalidades por cliente: **Mensual (`MONTHLY`)** o **Anual (`ANNUAL`)**. Cada plan cuenta con `monthlyPrice`, `annualPrice` y **Descuento Pago Anual (%)** (`annualDiscountPercent`, editable exclusivamente por el Super Admin).
- **Equipos en Arriendo (`Hub`, `Kiosco Mediano`, `Kiosco Grande`):** gestionables **únicamente por Super Admin** (el cliente solo los visualiza). Su canon de arrendamiento se cobra **siempre de forma mensual**.
- **Ciclo unificado y Prorrateo (Regla de 3):** todos los Hubs del cliente comparten la misma fecha de corte mensual. Si se agrega un Hub a mitad del mes vigente (ventana de 28–31 días), el sistema calcula automáticamente el valor proporcional a los días restantes.
- **Mi Facturación (`/billing`, exclusivo para Clientes):** vista transparente con el resumen total del ciclo, detalle por Hub, descuento anual aplicado, renta mensual de equipos, cambios de plan programados y prorrateo.
- **Cambio de Plan Programado (`Plan de este Hub`):** desde la tarjeta **`Plan de este Hub`** en `/screens/[id]`, el cliente puede programar el cambio a otro plan; queda en estado pendiente (`pendingPlanId`) y se aplica automáticamente al llegar la próxima fecha de corte.

---

## 16. Configuración Wi-Fi Cifrada del Hub (MQTT en Vivo + Llave USB)

Desde la tarjeta **Conexión Wi-Fi del Hub** en `/screens/[id]`:
1. **Escaneo en vivo por MQTT:** al abrir el configurador, el Portal envía `WIFI_SCAN` al Hub por MQTT; el Hub enciende la radio `wlan0` si estaba en Ethernet, escanea redes cercanas y muestra la lista con señal (`%`) y seguridad para elegir con un clic.
2. **Envío cifrado AES-256-GCM por MQTT:** al guardar, el Portal cifra las credenciales con `AES-256-GCM` y envía `APPLY_WIFI_KEY` por MQTT; si el Hub está en línea, se conecta al nuevo Wi-Fi al instante y persiste `/boot/firmware/myplayad-wifi.key` para sobrevivir reinicios bajo OverlayFS.
3. **Respaldo Offline por USB:** también descarga `myplayad-wifi.key` para copiarlo a la raíz de cualquier memoria USB y aplicarlo en Hubs sin conexión a internet.

---

## 17. Experiencia Multijugador (1 a 4 Jugadores) y Modos Centrados

- **5 juegos multijugador simultáneos (1–4 jugadores):** **Snake**, **Duck Hunt**, **Galaga**, **Space Invaders** y **Pac-Man** (identificados con el badge **`1–4 Jugadores`** en `/games`). Comparten un Lobby QR con cuenta regresiva de 15s, botón **Iniciar ahora** en el celular de P1, 4 colores neón y podio final (1°–4°).
- **Modos Centrados en el Hub:** si un Hub tiene solo juego o solo videos asignados, la interfaz se adapta y centra automáticamente el contenido activo ocupando toda la pantalla.



