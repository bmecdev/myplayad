# Code Review — `001-portal-planes-hub-facturacion-rbac`

| Campo | Valor |
|---|---|
| **Fecha** | 2026-12-12 |
| **Rama / Commit revisado** | `staging` (`38bc36b` / `247857a`) |
| **Spec / Jira** | [spec.md](../spec.md) · [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) .. `SCRUM-7` |
| **Reporte QA asociado** | [test-report.md](./test-report.md) (`102/102 PASS`) |

---

## 1. Checklist de Cumplimiento Constitucional
- [x] Desarrollado, probado y desplegado exclusivamente en **`staging`** (sin tocar `main`)
- [x] Cumple reglas de negocio (planes por Hub, mensual/anual, prorrateo 28–31 días, arriendo mensual)
- [x] Terminología oficial correcta (`Hub`, `Kiosco Mediano`, `Kiosco Grande`, siempre `Kiosco` con `c`)
- [x] RBAC y seguridad verificados (`401`/`403`, sin fuga de datos entre clientes, `timingSafeEqual`)
- [x] Pruebas unitarias (`24/24`) y `npx tsc --noEmit` con 0 errores
- [x] Pruebas funcionales reales en Staging (`78/78`) con 0 fallos

## 2. Aspectos Positivos
- Arquitectura limpia y testeable en `portal/src/lib/billing.ts` y `portal/src/lib/authCrypto.ts`.
- Cobertura end-to-end trazable a Jira (`SCRUM-2` .. `SCRUM-7`) con limpieza garantizada de datos temporales en Staging.
- Protección de rama `main` reforzada en GitHub (`PR obligatorio`, `Validar Flujo Staging -> Main`, `enforce_admins: true`) y hook local `pre-push`.

## 3. Hallazgos y Resolución
| Severidad | Archivo | Hallazgo | Estado |
|---|---|---|---|
| **Alta** | `portal/src/lib/auth.ts` | Sesiones activas no se invalidaban al vencer `planEndsAt` si `isActive` seguía `true`. | ✅ **Resuelto y verificado en Staging** (`TC-CR.1` → `401`) |
| **Media** | `portal/src/app/api/screens/[id]/route.ts` | `GET /api/screens/[id]` omitía `annualPrice` y `annualDiscountPercent` en `plan` y `pendingPlan`. | ✅ **Resuelto y verificado en Staging** (`TC-CR.2` → `200`) |
| **Media** | `portal/src/app/demo/page.tsx` | Posible flash de render en `/demo` antes de redirigir a `CLIENT` hacia `/`. | ✅ **Resuelto y verificado en Staging** (`TC-02.2`) |
| **Baja** | `portal/src/app/api/screens/route.ts` | `POST /api/screens` no validaba `name` vacío antes de Prisma (`500` → `400`). | ✅ **Resuelto y verificado en Staging** (`TC-CR.4` → `400`) |
| **Baja** | `portal/src/lib/authCrypto.ts` / `login/route.ts` | Fallback de `SESSION_SECRET`, PBKDF2 en 1000 iteraciones y `details` en `500`. | 📝 **Backlog técnico** (no bloqueante) |

## 4. Veredicto Final

> **VEREDICTO: ✅ APROBADO**
>
> Todos los hallazgos Críticos, Altos y Medios fueron corregidos y re-verificados en vivo sobre **Staging (`https://dev-portal.myplayad.com`)** con **102/102 pruebas aprobadas**. El código cumple al 100% con la Constitución del proyecto y está listo para abrir Pull Request `staging -> main` únicamente cuando el usuario lo autorice explícitamente.
