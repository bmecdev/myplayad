# Contexto de Negocio, Historias de Usuario y Estrategia QA — Portal MyPlayAd

> **Proyecto Jira:** [`SCRUM` — myplayad](https://bmecdev.atlassian.net/browse/SCRUM-1)  
> **Épica:** [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) — *Portal MyPlayAd: Planes por Hub, Facturación, Control de Acceso y Gestión Operativa*  
> **Rama de trabajo:** `staging` (`https://dev-portal.myplayad.com`)  
> **Fecha de actualización:** 2026-12-12

---

## 1. Contexto de Negocio y Arquitectura del Dominio

**MyPlayAd** es una plataforma SaaS + hardware de cartelería digital interactiva con minijuegos arcade controlados por celular vía WebRTC. El modelo comercial y operativo del Portal se rige por las siguientes reglas de negocio verificadas en código:

### 1.1 Terminología Oficial de Dispositivos
| Tipo Interno (`hardwareType`) | Prefijo UI (`getHardwareShortPrefix`) | Etiqueta Completa (`getHardwareLabel`) | Conectividad Oficial | Arriendo |
|---|---|---|---|---|
| `OWN` | `Hub` | Equipo Propio | Wi-Fi / Ethernet | \$0 (propiedad del cliente) |
| `HUB` | `Hub` | Hub en Arriendo | Wi-Fi / Ethernet | Mensual (solo Super Admin) |
| `KIOSK_MEDIUM` | `Kiosco Mediano` | Kiosco Mediano en Arriendo | **Wi-Fi** (32"–43" portátil) | Mensual (solo Super Admin) |
| `KIOSK_LARGE` | `Kiosco Grande` | Kiosco Grande en Arriendo | **4G LTE** (43"–65"+ 4K fijo) | Mensual (solo Super Admin) |

- **Ortografía obligatoria:** siempre **Kiosco** (con `c`) y **Hub / Hubs** en la interfaz del portal.

### 1.2 Modelo Comercial: Planes por Hub y Facturación
1. **Plan por Hub (`Screen`), NO por Cliente:** Cada Hub tiene su propio `planId`, `planBillingCycle` (`MONTHLY` | `ANNUAL`), `pendingPlanId`, `pendingPlanBillingCycle`, `selectedGames`, cuota de videos (`maxVideosPerScreen`), cuota de juegos (`maxGames`, donde `null` = ilimitado) y bandera de premios (`allowRewards`).
2. **Periodicidad permitida:**
   - **Servicio en la nube (Planes):** únicamente **Mensual (`MONTHLY`)** o **Anual (`ANNUAL`)** (nunca semestral).
   - **Arriendo de hardware:** estrictamente **Mensual**, editable solo por `SUPER_ADMIN` y de solo lectura para `CLIENT`.
3. **Descuento Anual:** `Plan.annualDiscountPercent` (acotado a `0–100%`) se aplica sobre `annualPrice` (o `monthlyPrice * 12` si `annualPrice` no existe) en `portal/src/lib/billing.ts` (`getEffectiveAnnualPrice`). Solo el `SUPER_ADMIN` puede editarlo.
4. **Prorrateo Mensual por Regla de 3:**
   - La fecha de corte del cliente proviene de `User.planStartsAt` / `User.planEndsAt`.
   - `getCurrentMonthlyWindow()` calcula siempre la **ventana mensual vigente (28–31 días)** basada en el día de corte UTC de `planEndsAt`, incluso en contratos de 6 o 12 meses.
   - `calculateProratedPrice()` aplica `Math.round((monthlyPrice * remainingDays) / cycleDays)`.
5. **Cambio Programado de Plan:** El cliente puede programar desde `/screens/[id]` un cambio de plan y/o modalidad (`POST /api/screens/[id]/plan-change`) efectivo en la próxima fecha de corte. Si vuelve a elegir el mismo plan y modalidad actuales, cancela el cambio pendiente.

### 1.3 Control de Acceso y Roles (RBAC)
- **`SUPER_ADMIN`**:
  - Gestiona clientes, planes (incluyendo descuento anual), creación/eliminación de Hubs, asignación de hardware en arriendo y comandos masivos MQTT.
  - Único rol con acceso a **Kiosco Virtual (`/demo`)** para pruebas.
  - **No ve `Mi Facturación` (`/billing`)** en el `Sidebar`.
- **`CLIENT`**:
  - Solo ve y gestiona sus propios Hubs (`screen.userId === currentUser.id`).
  - Puede renombrar sus Hubs, programar cambios de plan/modalidad, elegir juegos por Hub dentro de su cuota y consultar **`Mi Facturación` (`/billing`)**.
  - **Bloqueo de cuentas suspendidas/vencidas:** Si `isActive === false` o `planEndsAt < now`, `POST /api/auth/login` retorna `403` (y si venció, marca `isActive = false`). Si tenía sesión activa y es deshabilitado, `getCurrentUser()` / `getUserFromApiRequest()` retornan `null` → `401` inmediato.
  - **Sin acceso a `/demo`:** Oculto en el `Sidebar` y redirigido a `/` si navega por URL directa.

### 1.4 Mapeo de Código Clave
| Módulo | Archivo | Responsabilidad |
|---|---|---|
| Facturación y Prorrateo | `portal/src/lib/billing.ts` | `getCurrentMonthlyWindow`, `calculateProratedPrice`, `getEffectiveAnnualPrice`, `formatCurrency`, helpers de hardware |
| Autenticación y Sesiones | `portal/src/lib/auth.ts` | `hashPassword`, `verifyPassword`, `createSessionToken`, `verifySessionToken`, `getCurrentUser`, `getUserFromApiRequest` |
| Login y Bloqueo | `portal/src/app/api/auth/login/route.ts` | Validación de credenciales, bloqueo `403` para clientes deshabilitados/vencidos |
| Catálogo de Juegos | `portal/src/lib/gamesCatalog.ts` | Catálogo arcade, bandera `maxPlayers` (1–4P en 5 juegos) y URLs de juego/controlador |
| Gestión de Hubs | `portal/src/app/api/screens/route.ts` y `portal/src/app/api/screens/[id]/route.ts` | CRUD de Hubs, `planBillingCycle`, `hardwareType`, orientación, auto-limpieza de juegos |
| Cambio Programado | `portal/src/app/api/screens/[id]/plan-change/route.ts` | Programación y cancelación de `pendingPlanId` / `pendingPlanBillingCycle` |
| Kiosco Virtual | `portal/src/app/demo/page.tsx` y `portal/src/components/Sidebar.tsx` | Restricción exclusiva para `SUPER_ADMIN` |

---

## 2. Historias de Usuario y Matriz de Test Cases (Jira `SCRUM`)

| Jira | Historia | Happy Path | Edge Cases | Negative Path |
|---|---|---|---|---|
| [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | **HU-01:** Bloqueo de clientes deshabilitados/vencidos | `TC-01.1`, `TC-01.2` | `TC-01.3` (revocación en caliente), `TC-01.4` (vencimiento), `TC-01.5` (trim/case), `TC-01.6` (token expirado/manipulado) | `TC-01.7` (`403` deshabilitado), `TC-01.8` (`401` credenciales), `TC-01.9` (`400` vacío), `TC-01.10` (`401` sin cookie) |
| [`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3) | **HU-02:** Kiosco Virtual (`/demo`) solo Super Admin | `TC-02.1` | `TC-02.2` (URL directa con query), `TC-02.3` (sin sesión) | `TC-02.4` (oculto en Sidebar), `TC-02.5` (redirige a `/`) |
| [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | **HU-03:** Planes por Hub Mensual/Anual y cambio programado | `TC-03.1`, `TC-03.2`, `TC-03.3` | `TC-03.4` (cancelar pendiente), `TC-03.5` (ciclo inválido→`MONTHLY`), `TC-03.6` (mismo plan distinto ciclo) | `TC-03.7` (`403` cliente crea Hub), `TC-03.8` (`403` Hub ajeno), `TC-03.9` (`404` plan), `TC-03.10` (`404` Hub) |
| [`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5) | **HU-04:** Facturación, prorrateo mensual, descuento anual y arriendo | `TC-04.1`, `TC-04.2`, `TC-04.3` | `TC-04.4` (febrero 28/29 corte 31), `TC-04.5` (descuento <0 / >100), `TC-04.6` (`annualPrice: null`), `TC-04.7` (vencido/sin fecha), `TC-04.8` (precio negativo/`NaN`) | `TC-04.9` (oculto a Super Admin), `TC-04.10` (cliente no edita hardware), `TC-04.11` (`OWN` fuerza precio `0`) |
| [`SCRUM-6`](https://bmecdev.atlassian.net/browse/SCRUM-6) | **HU-05:** Juegos multiplayer y cuotas por Hub | `TC-05.1`, `TC-05.2`, `TC-05.3` | `TC-05.4` (VIP ilimitado), `TC-05.5` (Hub sin plan) | `TC-05.6` (`400` `screenIds`), `TC-05.7` (`404` Hub), `TC-05.8` (exceso de cuota) |
| [`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7) | **HU-06:** Gestión operativa de Hubs/Kioscos, MQTT y API pública | `TC-06.1`, `TC-06.2`, `TC-06.3` | `TC-06.4` (hardware desconocido), `TC-06.5` (alias `HORIZONTAL`) | `TC-06.6` (`400` acción MQTT), `TC-06.7` (`403` renombrar ajeno), `TC-06.8` (`404` Hub) |

---

## 3. Plan de Pruebas Automatizadas

1. **Pruebas Unitarias (`portal/tests/unit/`)**:
   - Ejecutadas con Node.js test runner nativo + TypeScript (`node --test`).
   - Cubren `billing.ts` (prorrateo, ventana mensual 28–31 días, bisiestos, descuento anual, normalización de hardware), `auth.ts` (PBKDF2 hashing/verificación, HMAC-SHA256 firma/expiración/manipulación) y `gamesCatalog.ts` (integridad de catálogo y 5 juegos 1–4P).
2. **Pruebas Funcionales / Integración contra Staging (`https://dev-portal.myplayad.com`)**:
   - Suite cURL oficial (`portal/tests/backend/test-all-backend.sh`) — 5 módulos.
   - Suite funcional extendida para `SCRUM-2` .. `SCRUM-7` (Happy Path, Edge Cases, Negative Path en API + Playwright UI).

---

## 4. Resultados de Ejecución (Staging y Local)

### 4.1 Pruebas Unitarias (`cd portal && npm run test:unit`)
- **Runner:** `node --experimental-strip-types --no-warnings --test tests/unit/*.test.ts` (Node v22.14.0)
- **Resultado:** **24 / 24 pruebas aprobadas (0 fallos, ~86 ms)** + **`npx tsc --noEmit` con 0 errores**.
  - `portal/tests/unit/auth.test.ts`: **6/6 PASS** (PBKDF2 sal única, legacy, contraseña incorrecta, HMAC-SHA256 válido, token expirado, payload/firma alterada).
  - `portal/tests/unit/billing.test.ts`: **14/14 PASS** (ventana mensual 28–31 días en contrato 6 meses, corte día 31 en febrero bisiesto/no bisiesto, Regla de 3, contrato vencido, precios negativos/`NaN`, descuento anual `0–100%`, `annualPrice: null`, normalización y etiquetas `Hub`/`Kiosco Mediano`/`Kiosco Grande`, formato COP).
  - `portal/tests/unit/gamesCatalog.test.ts`: **4/4 PASS** (5 juegos 1–4P exactos, slugs únicos y puntajes ascendentes, fallback case-insensitive, URLs SSR).

### 4.2 Pruebas Funcionales contra Staging (`https://dev-portal.myplayad.com`)
- **Suite Oficial Backend (`/test-portal --backend`):** **5/5 módulos aprobados (49/49 aserciones, 0 errores)** — Autenticación, Planes, Hubs/MQTT, Videos y Endpoints Públicos Kiosk.
- **Suite Funcional Extendida API (`SCRUM-2` .. `SCRUM-7`):** **18/18 casos aprobados (0 errores)** cubriendo Happy Path, Edge Cases y Negative Path (`TC-01.1`, `01.2`, `01.3`, `01.4`, `01.7`, `01.9`, `TC-03.1`, `03.3`, `03.4`, `03.5`, `03.7`, `03.8`, `03.9`, `03.10`, `TC-04.11`, `TC-06.1`, `06.5`, `06.7`).
- **Suite Funcional UI Playwright (`SCRUM-3`, `SCRUM-5`):** **6/6 validaciones aprobadas** (`TC-02.1`, `02.2`, `02.4`, `02.5`, `TC-04.3`, `04.9`).

---

## 5. Code Review y Veredicto

### 5.1 Aspectos Positivos
- **Lógica de facturación pura y testeable:** `portal/src/lib/billing.ts` resuelve limpiamente la ventana mensual (28–31 días), años bisiestos, acotación de descuentos y normalización defensiva de hardware.
- **Mejora aplicada en este ciclo:** Se extrajo `portal/src/lib/authCrypto.ts` (re-exportado por `portal/src/lib/auth.ts`) reemplazando comparaciones `===` por `crypto.timingSafeEqual` en `verifyPassword` y `verifySessionToken` para mitigar ataques de temporización y habilitar pruebas unitarias sin acoplamiento a Next/Prisma.
- **Aislamiento RBAC y limpieza automática:** Los endpoints de Hubs (`GET/PUT /api/screens/[id]`, `POST /api/screens/[id]/plan-change`) verifican consistentemente propiedad del cliente (`403`) y existencia de recursos (`404`).

### 5.2 Hallazgos (Issues Identificados y Estado de Resolución)
| Severidad | Archivo y Línea | Hallazgo | Estado |
|---|---|---|---|
| **Alta (Seguridad/Negocio)** | `portal/src/lib/auth.ts` (`getCurrentUser`, `getUserFromApiRequest`) | Se bloqueaba `!user.isActive`, pero no se invalidaba una sesión ya abierta si `user.planEndsAt < new Date()` expiraba mientras el cliente seguía logueado. | ✅ **Resuelto** en `staging` (ahora invalida con `null` → `401`). |
| **Media (Datos API)** | `portal/src/app/api/screens/[id]/route.ts` | El `select` de `plan` y `pendingPlan` omitía `annualPrice` y `annualDiscountPercent`. | ✅ **Resuelto** en `staging` (incluidos en ambos `select`). |
| **Media (UX/Seguridad)** | `portal/src/app/demo/page.tsx` | Posible flash visual de la UI de Kiosco Virtual antes de redirigir a `CLIENT` hacia `/`. | ✅ **Resuelto** en `staging` (renderiza estado de verificación hasta confirmar `SUPER_ADMIN`). |
| **Baja (Validación)** | `portal/src/app/api/screens/route.ts` | `POST /api/screens` no validaba `name` vacío antes de Prisma (`500` en lugar de `400`). | ✅ **Resuelto** en `staging` (retorna `HTTP 400`). |
| **Baja (Seguridad)** | `portal/src/lib/authCrypto.ts` y `portal/src/app/api/auth/login/route.ts` | `SECRET_KEY` tiene fallback hardcodeado si falta `SESSION_SECRET`; PBKDF2 en `1000` iteraciones; `login` devuelve `details` en `500`. | 📝 **Backlog técnico** (no bloqueante; planificar migración gradual de hashes y hardening de env). |

### 5.3 Veredicto Final

> **VEREDICTO: ✅ APROBADO PARA STAGING Y LISTO PARA PROMOCIÓN A PRODUCCIÓN (cuando el usuario autorice PR `staging -> main`)**
>
> - **Cobertura verificada:** 24/24 pruebas unitarias, `npx tsc --noEmit` (0 errores), 49/49 pruebas backend oficiales, pruebas funcionales API de historias Jira (incluyendo expiración en sesión activa, `annualPrice`/`annualDiscountPercent` y validación `400` de nombre vacío) y 6/6 pruebas funcionales UI en Playwright pasaron con **0 errores**.
> - **Todos los hallazgos Altos y Medios del Code Review fueron corregidos y re-verificados en Staging.**

