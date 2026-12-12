# Índice Maestro de Especificaciones, QA y Code Reviews (`specs/`)

Este proyecto sigue el estándar **GitHub Spec Kit (Spec-Driven Development)** adaptado a **MyPlayAd**, integrando Jira (`SCRUM`), pruebas unitarias, pruebas funcionales en **Staging** y Code Reviews formales con veredicto.

---

## 1. Mapa de Carpetas Estándar

```text
myPlayAd/
├── .specify/                                    # Memoria global y plantillas Spec Kit
│   ├── memory/
│   │   ├── constitution.md                      # Reglas inmutables (staging->main, RBAC, negocio, QA)
│   │   └── project-context.md                   # Contexto vivo de producto, stack, URLs y Jira
│   └── templates/                               # Plantillas estándar para cada nueva feature
│       ├── spec-template.md                     # Spec + HUs + Test Cases (Happy/Edge/Negative)
│       ├── plan-template.md                     # Plan técnico
│       ├── tasks-template.md                    # Checklist de ejecución
│       ├── test-report-template.md              # Reporte de pruebas unitarias y funcionales Staging
│       └── code-review-template.md              # Reporte de Code Review con veredicto
│
├── specs/                                       # Especificaciones y reportes por Feature
│   ├── README.md                                # Este índice maestro
│   └── <NNN-feature-slug>/                      # Carpeta numerada por iniciativa (ej. 001-...)
│       ├── spec.md                              # Historias de Usuario (Jira) + Test Cases
│       ├── plan.md                              # Diseño técnico y contratos API/UI
│       ├── tasks.md                             # Checklist trazable de implementación y QA
│       └── reports/
│           ├── test-report.md                   # Evidencia real de pruebas en Staging
│           └── code-review.md                   # Auditoría de código y Veredicto Final
│
└── .agents/skills/                              # Comandos ejecutables para agentes IA
    ├── spec-kit/SKILL.md                        # Flujo completo Spec-Driven (/spec-kit)
    └── code-review/SKILL.md                     # Comando dedicado de Code Review (/code-review)
```

---

## 2. Documentos Globales de Referencia
- 📜 [Constitución del Proyecto](../.specify/memory/constitution.md)
- 🧠 [Contexto Vivo del Proyecto](../.specify/memory/project-context.md)
- 📖 [Contexto Consolidado de Negocio y QA (docs/)](../docs/CONTEXTO_NEGOCIO_Y_QA.md)

---

## 3. Catálogo de Especificaciones (Features)

| # | Feature | Jira Epic | Spec | Plan | Tareas | Reporte QA | Code Review | Estado |
|---|---|---|---|---|---|---|---|---|
| `001` | **Portal: Planes por Hub, Facturación y RBAC** | [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) | [spec.md](./001-portal-planes-hub-facturacion-rbac/spec.md) | [plan.md](./001-portal-planes-hub-facturacion-rbac/plan.md) | [tasks.md](./001-portal-planes-hub-facturacion-rbac/tasks.md) | [test-report.md](./001-portal-planes-hub-facturacion-rbac/reports/test-report.md) (`102/102`) | [code-review.md](./001-portal-planes-hub-facturacion-rbac/reports/code-review.md) (`✅ APROBADO`) | ✅ Verificado en Staging |
| `002` | **Catálogo Maestro Completo de MyPlayAd (6 Épicas, 23 HUs, 170+ TCs)** | [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1), `SCRUM-8..12` | [spec.md](./002-catalogo-completo-myplayad/spec.md) | [plan.md](./002-catalogo-completo-myplayad/plan.md) | [tasks.md](./002-catalogo-completo-myplayad/tasks.md) | [test-report.md](./002-catalogo-completo-myplayad/reports/test-report.md) (`144/144`) | [code-review.md](./002-catalogo-completo-myplayad/reports/code-review.md) (`✅ APROBADO`) | ✅ Verificado en Staging |
| `003` | **Hardening InfraSec Zero-Downtime (5432, `.env`, MQTT Auth, Nginx)** | [`SCRUM-30`](https://bmecdev.atlassian.net/browse/SCRUM-30) | [spec.md](./003-infrasec-hardening/spec.md) | *Etapa 2A/2B* | *En ejecución* | *Staging CI* | *En progreso* | 🔄 Etapa 2A en Staging |

---

## 4. Cómo Iniciar una Nueva Feature con Spec Kit
1. Pide al agente ejecutar **`/spec-kit`** con el objetivo de la nueva funcionalidad.
2. El agente leerá `.specify/memory/constitution.md` y `project-context.md`, creará la carpeta `specs/<NNN-slug>/`, registrará HUs + Test Cases en Jira, implementará código + unit tests, subirá a **`staging`**, correrá pruebas funcionales reales y generará `reports/test-report.md`.
3. Ejecuta **`/code-review`** para auditar contra la constitución/spec y generar `reports/code-review.md` con su **Veredicto Final**.
4. Solo cuando tú lo autorices explícitamente, se abre el PR `staging -> main`.
