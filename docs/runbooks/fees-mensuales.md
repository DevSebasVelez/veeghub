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

## Diagnóstico

- Respuesta del cron: campo `fees` → `{ created, skipped }`. `skipped` lista fees cuyo proyecto no tiene
  cliente.
- Permisos: `lib/auth/permissions.ts` y su test.
