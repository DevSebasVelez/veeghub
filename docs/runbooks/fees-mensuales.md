# Runbook · Fees mensuales y colaboradores

## Puesta en marcha (una vez por base)

1. Desplegar (las migraciones `roles_colaborador` y `fees_mensuales` son solo aditivas).
2. `npm run fees:setup` con el `DATABASE_URL` de la base: crea la categoría «Infraestructura» (marcada
   como infraestructura) y los proveedores Vercel, DigitalOcean, Neon, Cloudflare, Resend y GitHub. Es
   idempotente.
3. En **Egresos › Recurrentes**, una plantilla por servicio pagado, categoría «Infraestructura», con su
   proveedor. Si un servicio es de un solo proyecto (un droplet), ponle el proyecto.

## Alta de un proyecto con fee (paso 8 del procedimiento de infraestructura)

1. El proyecto debe tener cliente.
2. Ficha › Pagos › «Fee mensual», o **Cobros › Fees › Nuevo fee**: monto, día de cobro, desde qué mes.
3. Al guardar se crea el hito del mes. Los siguientes los crea el cron.

## Cada mes

- **Cobros › Fees** muestra cada fee con el hito del mes: «Facturar» (factura SRI), «Cobrar» (pago),
  ícono de comprobante (RC) cuando hay pago.
- KPIs: fees del mes, cobrado, por cobrar (y vencidos), margen = fees − infraestructura.
- El dashboard avisa si hay fees vencidos.
- No borres un hito de fee: el cron lo vuelve a crear. **Cancélalo**.
- Editar un fee no cambia los hitos ya creados. Pausarlo (switch) detiene los siguientes.

## Colaboradores

- **Recursos › Usuarios › Nuevo usuario**: rol Colaborador, contraseña temporal (mín. 10), proyectos.
  Comparte la contraseña por un canal privado; la persona la cambia en «Mi cuenta».
- También se asigna desde la ficha del proyecto («Equipo › Asignar»).
- Desactivar el acceso corta su sesión en la siguiente petición.
- Qué ve: inicio «Mi trabajo», Proyectos, Tareas y Reuniones de sus proyectos; en la ficha, tareas, notas,
  archivos, reuniones y credenciales. Puede borrar solo sus propias notas y no borra carpetas.
- Qué no ve: clientes, cobros, fees, facturas, egresos, reportes, leads, marketing, campañas, drive
  general, credenciales generales, usuarios.

## Cómo se generan solos (worker de Cloudflare)

- Vercel Hobby solo permite crons diarios, así que un **Worker de Cloudflare con Cron Trigger** (cuenta
  VeegSoft) llama cada 15 min a `GET /api/cron/marketing` con `Authorization: Bearer $CRON_SECRET`.
- Esa ruta hace, en orden: recordatorios de marketing, reintentos SRI, **cobros de fees** y sync de Meta.
  Cada paso tiene su propio try/catch: si uno falla, los demás siguen.
- El hito de cada fee aparece al inicio del mes, con fecha en su día de cobro. Las pasadas siguientes no
  lo duplican (`@@unique([feeId, feePeriod])`).
- Respaldo manual: botón «Generar cobros» en Cobros › Fees. Crear o editar un fee también genera su cobro.
- Comprobar que corre: Cloudflare › Workers › el worker › Logs / Cron Events (una llamada cada 15 min).

## Seguridad y accesos

- **Endpoint del cron:** sin el header correcto responde 401 y no ejecuta nada (`lib/security/cron-auth.ts`,
  comparación en tiempo constante). Si `CRON_SECRET` no está definido, nunca autoriza. Solo dispara tareas
  idempotentes; no devuelve datos ni acepta parámetros.
- **`CRON_SECRET`:** vive solo en las variables de Vercel y en el secreto del worker. Nunca en el repo ni
  en documentos. Si se sospecha filtración: cambiar el valor en ambos lados y redesplegar.
- **R2:** guarda archivos (Drive, XML/RIDE, comprobantes), no montos; los pagos están en Neon. El
  colaborador solo descarga archivos de sus proyectos mediante URLs firmadas que valida VeegHub.
- **Cuentas de servicio:** el colaborador no recibe la clave del Gmail de VeegSoft (da control de todo por
  recuperación de contraseña). En Cloudflare, si necesita entrar, rol limitado (p. ej. solo DNS): sin R2 ni
  Workers, donde vería el bucket completo o el secreto del cron.
- El token de R2 de VeegHub debe estar limitado a su bucket.

## Diagnóstico

- Respuesta del cron: campo `fees` → `{ created, skipped }` (o `{ status: "failed" }` y el error en los
  logs de Vercel con prefijo `[fees]`). `skipped` lista fees cuyo proyecto no tiene
  cliente.
- Permisos: `lib/auth/permissions.ts` y su test.
