# 🎛️ MyPlayAd Portal Web (Next.js + Prisma + PostgreSQL)

Panel de administración SaaS multi-tenant para gestionar **Hubs**, **Kioscos (Mediano y Grande)**, **Planes por Hub**, **Videos publicitarios**, **Juegos Arcade (1–4 jugadores)**, **Premios & Leads**, **Conexión Wi-Fi cifrada** y **Facturación**.

- **Producción:** `https://portal.myplayad.com`
- **Staging:** `https://dev-portal.myplayad.com`

---

## 🚀 Funcionalidades Principales

### 1. Gestión de Hubs y Equipos en Arriendo (`/screens`, `/screens/[id]`)
- Cada Hub tiene su propio **prefijo automático** según el equipo: **`Hub`**, **`Kiosco Mediano`** o **`Kiosco Grande`**.
- **Super Admin:** crea Hubs, los asigna a clientes, define el **Plan de cada Hub** y gestiona **Equipos en Arriendo** (`OWN`, `HUB`, `KIOSK_MEDIUM`, `KIOSK_LARGE`) con su canon mensual (estrictamente solo lectura para el cliente).
- **Cliente:** puede **renombrar** su Hub, controlar energía (HDMI-CEC + horario automático), rotar orientación en tiempo real (`PORTRAIT` / `LANDSCAPE` vía MQTT + `kanshi`), programar juegos y premios, gestionar videos, configurar Wi-Fi y **programar cambio de plan para la próxima fecha de corte** desde la tarjeta **`Plan de este Hub`**.
- **Grupos de Hubs:** asignación masiva de juego, premio o lista de videos a múltiples Hubs simultáneamente.

### 2. Planes por Hub y Modelo de Facturación (`/plans`, `/users`, `/billing`)
- **Servicio de Nube (Planes por Hub):** dos modalidades únicamente — **Mensual** (`monthlyPrice`) o **Anual** (`annualPrice`) con **Descuento Anual (%)** (`annualDiscountPercent`, editable exclusivamente por Super Admin).
- **Renta de Equipos Físicos:** siempre facturada **mensualmente** (`hardwareMonthlyPrice`).
- **Ciclo unificado por cliente (`planStartsAt` / `planEndsAt`) + Prorrateo (Regla de 3):** al agregar un Hub a mitad del mes vigente (ventana de 28–31 días), se calcula automáticamente el cobro proporcional por los días restantes.
- **Mi Facturación (`/billing`, solo clientes):** desglose transparente por Hub (plan, equipo en arriendo, tarifa mensual/anual, descuento anual, cambios de plan programados y prorrateo).

### 3. Catálogo de Juegos & Multijugador 1–4 Jugadores (`/games`, `/demo`)
- 13 juegos arcade retro; **5 con multijugador simultáneo de 1 a 4 jugadores** (`snake`, `duckhunt`, `galaga`, `invaders`, `pacman`) señalizados con el badge **`1–4 Jugadores`**.
- Cada Hub elige sus juegos activos dentro del cupo `maxGames` de **su propio plan** (`POST /api/screens/[id]/games-selection`).
- **Kiosco Virtual (`/demo`):** vista previa en vivo en PC o Smart TV.

### 4. Premios por Puntaje y Leads (`/rewards`)
- Configuración de premio, puntaje mínimo (con botones sugeridos Fácil / Medio / Difícil calibrados por juego) y vigencia del código de canje.
- Verificación y redención de códigos en caja, edición de leads y exportación CSV.

### 5. Conexión Wi-Fi Cifrada MQTT + USB (`WifiKeyCard`)
- **Escaneo en vivo por MQTT** (`POST /api/screens/[id]/wifi-scan` → `WIFI_SCAN`): lista las redes Wi-Fi cercanas detectadas por el Hub (encendiendo `wlan0` automáticamente si estaba por Ethernet).
- **Envío directo cifrado AES-256-GCM por MQTT** (`POST /api/screens/[id]/wifi-key` → `APPLY_WIFI_KEY`): aplica y persiste la red en `/boot/firmware/myplayad-wifi.key` al instante.
- **Respaldo Offline USB:** descarga automática de `myplayad-wifi.key` para aplicar sin internet.

---

## 🛠️ Desarrollo Local

```bash
cd portal
npm install
npx prisma generate
npx prisma db push
npm run dev
```

### Variables de Entorno Clave
- `DATABASE_URL`: cadena PostgreSQL (`myplayad` o `myplayad_staging`)
- `SESSION_SECRET`: secreto HMAC-SHA256 para cookies de sesión
- `MQTT_URL`: broker MQTT WebSocket (por defecto `wss://videos.myplayad.com/mqtt`)
- `MYPLAYAD_WIFI_KEY_SECRET`: secreto compartido con el Hub para cifrado AES-256-GCM de llaves Wi-Fi

---

## 🧪 Pruebas Automatizadas
```bash
# Desde la raíz del repositorio:
./.agents/skills/test-portal/scripts/run-portal-tests.sh
```
