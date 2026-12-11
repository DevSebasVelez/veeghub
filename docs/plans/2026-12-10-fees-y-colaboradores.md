# Fees mensuales y rol Colaborador

**Fecha:** 2026-12-10 · **Estado:** en producción desde 2026-12-10 · **Origen:** documento «Infraestructura VeegSoft · Estructura 2026», fase 2
(«Controlar en VeegHub»).

## Objetivo

1. Cobrar en VeegHub el **fee mensual** de los proyectos alojados en la infraestructura de VeegSoft:
   cobro generado cada mes, pagos, comprobante o factura SRI, costo de los servicios y margen.
2. Abrir VeegHub a un **colaborador** que solo ve sus proyectos asignados, sin dinero.

## Decisiones

| # | Decisión |
|---|---|
| 1 | Roles `ADMIN` y `COLLABORATOR`. El admin ve todo sin ser miembro; el colaborador solo proyectos donde es `ProjectMember`. |
| 2 | El colaborador ve, de sus proyectos: tareas, notas, archivos, credenciales y reuniones. Nunca hitos, pagos, facturas, egresos, fees, presupuesto ni estado de cuenta. |
| 3 | Permisos en un solo lugar: `lib/auth/permissions.ts` (allowlist de rutas del colaborador). Lo usan el proxy y el menú. Segundo candado: `layout.tsx` con `requireAdmin()` en cada área solo-admin y guards por proyecto en las acciones. |
| 4 | Los guards releen el usuario en la base en cada request: desactivar o degradar a alguien corta su sesión abierta sin esperar al JWT. |
| 5 | Un proyecto ajeno responde 404 (no revela que existe). |
| 6 | Fee = `ProjectFee` (monto, día 1–28, desde/hasta, concepto). Un fee activo por proyecto; crear otro pausa el anterior. |
| 7 | Cada mes el fee crea un `Receivable` normal (`feeId` + `feePeriod`, único) → se paga, factura y emite comprobante con lo que ya existe. |
| 8 | Generación automática en el cron de 15 min (`/api/cron/marketing`) y botón «Generar cobros». Idempotente; crea como mucho los 3 últimos períodos. |
| 9 | Margen **simple**: fees del mes − costo mensual de infraestructura. Sin prorratear por proyecto. |
| 11 | Infraestructura (Cloudflare, R2, worker) se queda en la cuenta VeegSoft. El acceso del colaborador se controla en VeegHub y con su membresía en cada servicio, no moviendo recursos a cuentas personales. |
| 10 | Infraestructura = egresos de categorías marcadas «Servicios de infraestructura»: plantillas recurrentes activas (anuales /12) + gastos sueltos del mes, agrupados por proveedor (Vercel, Neon…). |

## Piezas

- Schema: `UserRole.COLLABORATOR`, `User.active`, `ProjectMember`, `Task.assigneeId`, `Comment.authorId`,
  `Meeting.projectId`, `ProjectFee`, `Receivable.feeId/feePeriod`, `ExpenseCategory.infrastructure`.
- Auth: `lib/auth/{permissions,guards}.ts`, `auth.config.ts`.
- Pantallas: `/admin/usuarios`, `/admin/cuenta`, `/admin/finanzas/fees`, inicio «Mi trabajo» del colaborador,
  equipo y reuniones en la ficha de proyecto, tarjeta «Fee mensual» en Pagos.
- Lógica: `lib/admin/finance/fees.ts` (puro, con tests), `lib/admin/services/fees.ts`, `lib/admin/queries/fees.ts`.

Operación: `docs/runbooks/fees-mensuales.md`.
