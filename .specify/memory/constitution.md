# Constitución del Proyecto MyPlayAd (GitHub Spec Kit)

> Este documento define los principios inmutables de ingeniería, despliegue, negocio y calidad para **MyPlayAd**. Todo agente de IA y desarrollador DEBE cumplir estas reglas sin excepción antes de escribir código o abrir un Pull Request.

---

## Artículo I — Política de Ramas y Protección de `staging` y `main`
1. **Prohibido desplegar, hacer push o mergear a `main` sin autorización explícita del usuario.**
2. **Flujo obligatorio de ramas (`feat/*` / `fix/*` / `game/*` → PR con Auto-merge → `staging` → PR autorizado → `main`):**
   - Todo cambio se desarrolla en una rama de trabajo (`feat/<slug>`, `fix/<slug>` o `game/<slug>`) y entra a **`staging`** mediante **Pull Request** con el check obligatorio **`QA Unitarias, TypeScript y Auditoría`** (unitarias + `tsc --noEmit` + auditoría de juegos/`screen/`). Al pasar en verde, el PR puede auto-mergearse en `staging`.
   - Al mergearse en `staging`, `deploy-staging.yml` despliega automáticamente a `https://dev-portal.myplayad.com` y ejecuta el job **`Pruebas Funcionales en Staging`** (API + Épicas 2&3 + Playwright UI + Backend cURL).
3. `main` está protegida en GitHub con:
   - Pull Request obligatorio (`required_pull_request_reviews`).
   - Status checks obligatorios **`Validar Flujo Staging -> Main`** y **`QA Unitarias, TypeScript y Auditoría`**.
   - `enforce_admins: true`, `allow_force_pushes: false`, `allow_deletions: false`.
4. `staging` está protegida en GitHub con Pull Request obligatorio, check **`QA Unitarias, TypeScript y Auditoría`**, `enforce_admins: true` y **Auto-merge** habilitado en el repositorio.
5. Ningún cambio pasa a `main` sin haber pasado las pruebas funcionales reales en Staging y recibir visto bueno expreso del usuario.

---

## Artículo II — Metodología Spec-Driven Development (GitHub Spec Kit)
Todo desarrollo nuevo o cambio funcional significativo sigue obligatoriamente el ciclo:
1. **Contexto Vivo:** Leer `.specify/memory/constitution.md` y `.specify/memory/project-context.md`.
2. **Jira + Especificación (`specs/<NNN-slug>/spec.md`):**
   - Crear/actualizar Épica e Historias de Usuario (`HU`) en Jira (`SCRUM`).
   - Documentar **Test Cases** completos: **Happy Path**, **Edge Cases** (casos borde) y **Negative Path** (camino negativo).
3. **Plan Técnico (`plan.md`) y Tareas (`tasks.md`):** Definir arquitectura, cambios en Prisma/APIs/UI y checklist ordenado antes de implementar.
4. **Implementación + Pruebas Unitarias:** Escribir código + tests unitarios en `portal/tests/unit/*.test.ts` y verificar `npm run test:unit` + `npx tsc --noEmit` con 0 errores.
5. **Despliegue a Staging y Pruebas Funcionales Reales:** Subir a `staging`, esperar deploy exitoso y ejecutar pruebas funcionales reales (API + Playwright UI + cURL backend) contra `https://dev-portal.myplayad.com`.
6. **Reportes en Markdown (`specs/<NNN-slug>/reports/`):**
   - `reports/test-report.md`: evidencia real caso por caso (HTTP, URLs, tiempos, 0 fallos).
   - `reports/code-review.md`: auditoría formal con severidades (Crítica/Alta/Media/Baja) y **Veredicto Final**.
7. **Cierre en Jira:** Transicionar las historias verificadas y adjuntar comentario QA.

---

## Artículo III — Reglas Inmutables de Negocio
1. **Terminología Oficial:** Usar siempre **Hub**, **Kiosco Mediano** (Wi-Fi) y **Kiosco Grande** (4G LTE). Escribir **Kiosco** siempre con `c`. En el Portal de usuario no usar "Pantallas" sino **Hubs**.
2. **Planes por Hub (no por Cliente):** Cada `Screen` (Hub) tiene su propio `planId`, `planBillingCycle` (`MONTHLY` | `ANNUAL`), `pendingPlanId`, `pendingPlanBillingCycle`, `selectedGames`, `maxVideosPerScreen`, `maxGames` y `allowRewards`.
3. **Modalidades de Cobro:**
   - **Planes en la nube:** únicamente **Mensual** o **Anual** (descuento anual `0–100%` editable solo por `SUPER_ADMIN`).
   - **Arriendo de hardware (`HUB`, `KIOSK_MEDIUM`, `KIOSK_LARGE`):** estrictamente **Mensual** y editable solo por `SUPER_ADMIN` (solo lectura para `CLIENT`). Si `hardwareType === "OWN"`, el precio de arriendo es siempre `0`.
4. **Prorrateo Mensual:** Regla de 3 sobre la ventana mensual vigente (**28–31 días**) calculada con `getCurrentMonthlyWindow()`, nunca sobre la duración total del contrato.
5. **Control de Acceso (RBAC):**
   - **Kiosco Virtual (`/demo`):** exclusivo de `SUPER_ADMIN` (oculto y redirigido para `CLIENT`).
   - **Mi Facturación (`/billing`):** exclusivo de `CLIENT` (oculto en Sidebar para `SUPER_ADMIN`).
   - **Clientes deshabilitados o vencidos:** bloqueados en login (`403`) y con sesiones activas invalidadas de inmediato (`401` si `!isActive` o `planEndsAt < now`).

---

## Artículo IV — Estándares de Seguridad y Calidad
- Comparaciones criptográficas (contraseñas PBKDF2 y firmas HMAC-SHA256) con `crypto.timingSafeEqual`.
- Validación estricta de entradas en endpoints API (`400` ante payloads inválidos, `401` sin sesión, `403` sin permisos, `404` si no existe el recurso).
- Nunca dejar datos temporales de prueba en Staging tras ejecutar suites funcionales (limpieza garantizada en `finally`).
- En minijuegos arcade: mantener arquitectura `games/arkanoid/game`, anuncio pre-juego obligatorio, bloqueo de zoom/selección móvil y soporte 100% teclado antes de push.
- **Versionamiento SemVer Obligatorio (`VERSIONS.json` + `CHANGELOG.md`):** Todo release funcional de **Portal**, **Hub (`screen/`)**, **Server** o **Minijuego (`games/<slug>`)** debe incrementar su versión con `node scripts/bump-version.mjs <portal|hub|server|game <slug>> <patch|minor|major> --note "..."` para mantener sincronizados `VERSIONS.json`, `portal/package.json`, `screen/version.json`, `server/package.json`, `games/*/game.json` y `CHANGELOG.md` (validado automáticamente en QA CI).
