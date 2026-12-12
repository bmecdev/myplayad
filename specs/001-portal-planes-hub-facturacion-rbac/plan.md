# Plan Técnico — `001-portal-planes-hub-facturacion-rbac`

> **Spec:** [spec.md](./spec.md) · **Rama:** `staging`

---

## 1. Arquitectura y Decisiones Técnicas
1. **Separación de criptografía pura:** Se extrajo `portal/src/lib/authCrypto.ts` (re-exportado por `portal/src/lib/auth.ts`) usando `crypto.timingSafeEqual` en `verifyPassword` y `verifySessionToken` para eliminar comparaciones vulnerables a timing y habilitar pruebas unitarias sin acoplamiento a Next/Prisma.
2. **Invalidación estricta de sesión:** Tanto `getCurrentUser()` como `getUserFromApiRequest()` validan `!user.isActive` y `user.planEndsAt < new Date()` para rol `CLIENT`.
3. **Facturación por Hub:** `portal/src/lib/billing.ts` centraliza `getCurrentMonthlyWindow()` (ventana 28–31 días), `calculateProratedPrice()`, `getEffectiveAnnualPrice()` y helpers de terminología oficial (`Hub`, `Kiosco Mediano`, `Kiosco Grande`).
4. **Protección de `/demo`:** Oculto en `portal/src/components/Sidebar.tsx` y bloqueado con estado de carga previo a redirección en `portal/src/app/demo/page.tsx`.

## 2. Archivos Principales
| Módulo | Archivo |
|---|---|
| Criptografía y Sesión | `portal/src/lib/authCrypto.ts`, `portal/src/lib/auth.ts`, `portal/src/app/api/auth/login/route.ts` |
| Facturación y Hardware | `portal/src/lib/billing.ts`, `portal/src/app/billing/page.tsx` |
| Hubs y Planes | `portal/src/app/api/screens/route.ts`, `portal/src/app/api/screens/[id]/route.ts`, `portal/src/app/api/screens/[id]/plan-change/route.ts` |
| Kiosco Virtual | `portal/src/app/demo/page.tsx`, `portal/src/components/Sidebar.tsx` |
| Pruebas Unitarias | `portal/tests/unit/auth.test.ts`, `billing.test.ts`, `gamesCatalog.test.ts` |
| Pruebas Funcionales | `portal/tests/functional/jira-api-functional.mjs`, `jira-ui-functional.mjs` |
