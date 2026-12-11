import "dotenv/config";

import prisma from "@/lib/db/prisma";

// npm run fees:setup · Deja lista la base para el módulo de fees (idempotente):
// la categoría «Infraestructura» marcada como infraestructura y un proveedor
// por servicio. Los montos se cargan en la UI (Egresos › plantillas), no aquí.

const CATEGORY = "Infraestructura";
const SERVICES = ["Vercel", "DigitalOcean", "Neon", "Cloudflare", "Resend", "GitHub"];

async function main() {
  const category = await prisma.expenseCategory.upsert({
    where: { name: CATEGORY },
    create: {
      name: CATEGORY,
      description: "Servicios que alojan los proyectos con fee mensual.",
      infrastructure: true,
    },
    update: { infrastructure: true, archived: false },
  });

  const created: string[] = [];
  for (const name of SERVICES) {
    const existing = await prisma.payee.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.payee.create({ data: { name, kind: "SUPPLIER" } });
    created.push(name);
  }

  console.log(
    JSON.stringify({ category: category.name, newPayees: created }, null, 2),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
