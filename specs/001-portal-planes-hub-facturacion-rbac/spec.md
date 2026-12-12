# Especificación Funcional — `001-portal-planes-hub-facturacion-rbac`

> **Jira Epic:** [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) (`Finalizada`)  
> **Estado:** ✅ Verificado en Staging (`https://dev-portal.myplayad.com`)  
> **Referencias:** [Constitución](../../.specify/memory/constitution.md) · [Contexto del Proyecto](../../.specify/memory/project-context.md)

---

## 1. Objetivo de Negocio
Consolidar el modelo comercial y de seguridad del **Portal MyPlayAd**:
- Planes de nube asignados **por Hub** en modalidad **Mensual (`MONTHLY`)** o **Anual (`ANNUAL`)** con descuento anual exclusivo del `SUPER_ADMIN` y cambio programado a la próxima fecha de corte.
- Facturación transparente en `/billing` (solo `CLIENT`) con prorrateo mensual por Regla de 3 (**28–31 días**) y arriendo mensual de hardware (`Hub`, `Kiosco Mediano`, `Kiosco Grande`).
- Control de acceso estricto: bloqueo inmediato de clientes deshabilitados o vencidos y restricción de **Kiosco Virtual (`/demo`)** únicamente para `SUPER_ADMIN`.

---

## 2. Historias de Usuario y Test Cases (Sincronizados con Jira)

### HU-01 ([`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2)): Bloqueo de clientes deshabilitados o vencidos
- **Como** Super Administrador **Quiero** bloquear login y revocar sesiones de clientes deshabilitados o con suscripción vencida **Para** impedir acceso no autorizado.
- **Test Cases:**
  - **Happy Path:** `TC-01.1` (login `CLIENT` activo → `200`), `TC-01.2` (login `SUPER_ADMIN` → `200`).
  - **Edge Cases:** `TC-01.3` (revocación en caliente al deshabilitar → `401`), `TC-01.4` (suscripción vencida en login → `403` + auto-desactivación), `TC-CR.1` (sesión activa invalidada si `planEndsAt < now` → `401`), `TC-01.6` (token expirado/alterado → `null`).
  - **Negative Path:** `TC-01.7` (cliente deshabilitado → `403`), `TC-01.8` (credenciales inválidas → `401`), `TC-01.9` (login vacío → `400`), `TC-01.10` (`/api/screens` sin cookie → `401`).

### HU-02 ([`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3)): Kiosco Virtual (`/demo`) exclusivo de Super Admin
- **Como** Super Administrador **Quiero** restringir `/demo` a `SUPER_ADMIN` **Para** usarlo solo como simulador interno de pruebas.
- **Test Cases:**
  - **Happy Path:** `TC-02.1a` / `TC-02.1b` (`SUPER_ADMIN` ve enlace y opera `/demo`).
  - **Edge Cases:** `TC-02.2` (`CLIENT` accede directo a `/demo?screenId=test` → redirige a `/` sin flash).
  - **Negative Path:** `TC-02.4` (oculto en Sidebar de `CLIENT`).

### HU-03 ([`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4)): Planes por Hub Mensual/Anual y cambio programado
- **Como** Super Admin y Cliente **Quiero** asignar y programar planes por Hub en modalidad `MONTHLY` o `ANNUAL` **Para** gestionar cada punto físico con su propia periodicidad.
- **Test Cases:**
  - **Happy Path:** `TC-03.1` (crear Hub `ANNUAL` → `201`), `TC-03.3` (cliente programa `ANNUAL` → `200`).
  - **Edge Cases:** `TC-03.4` (cancelar cambio enviando plan+ciclo actual), `TC-03.5` (`SEMIANNUAL` normaliza a `MONTHLY`).
  - **Negative Path:** `TC-03.7` (`CLIENT` crea Hub → `403`), `TC-03.8` (`CLIENT` edita Hub ajeno → `403`), `TC-03.9` (plan inexistente → `404`), `TC-03.10` (Hub inexistente → `404`), `TC-CR.4` (nombre vacío → `400`).

### HU-04 ([`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5)): Facturación, prorrateo mensual, descuento anual y arriendo
- **Como** Cliente **Quiero** ver en `/billing` mi desglose mensual/anual, prorrateo (28–31 días) y arriendo mensual **Para** conocer el monto exacto a pagar.
- **Test Cases:**
  - **Happy Path:** `TC-04.1` (ventana 28–31 días en contrato 6 meses + Regla de 3), `TC-04.2` (descuento anual 20%), `TC-04.3a/b` (`/billing` visible para `CLIENT`), `TC-CR.2` (`GET /api/screens/[id]` expone `annualPrice` y `annualDiscountPercent`).
  - **Edge Cases:** `TC-04.4` (febrero 28/29 corte día 31), `TC-04.5` (descuento `<0` / `>100`), `TC-04.6` (`annualPrice: null`), `TC-04.7` (contrato vencido), `TC-04.8` (precio negativo/`NaN`).
  - **Negative Path:** `TC-04.9` (oculto en Sidebar de `SUPER_ADMIN`), `TC-04.11` (`OWN` fuerza arriendo `0`).

### HU-05 ([`SCRUM-6`](https://bmecdev.atlassian.net/browse/SCRUM-6)): Catálogo multiplayer y cuotas por Hub
- **Test Cases:** `TC-05.2` (exactamente 5 juegos 1–4P: `duckhunt`, `galaga`, `invaders`, `pacman`, `snake`), `TC-05.6` (`400` `screenIds` inválido), `TC-05.7` (`404` Hub inexistente).

### HU-06 ([`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7)): Operación de Hubs/Kioscos, renombrado y MQTT
- **Test Cases:** `TC-06.1` (renombrado por dueño → `200`), `TC-06.4` (hardware desconocido → `OWN`/`Hub`), `TC-06.5` (`HORIZONTAL` → `LANDSCAPE`), `TC-06.6` (`400` acción MQTT inválida), `TC-06.7` (`403` renombrar Hub ajeno).
