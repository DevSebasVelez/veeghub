"use server";

import { z } from "zod";

import prisma from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { lookupSriTaxpayer, type SriLookup } from "@/lib/sri/taxpayer";

export type TaxpayerLookupResult = SriLookup & {
  /** A client already saved with this cédula or RUC, to avoid duplicates. */
  existingClient: { id: string; name: string } | null;
};

/**
 * «Buscar en el SRI»: registry data for a cédula or RUC. Never throws for
 * the external source: when the SRI is down the user types the data.
 */
export async function lookupTaxpayer(raw: string): Promise<TaxpayerLookupResult> {
  await requireAdmin();
  const id = z.string().max(20).parse(raw).replace(/[\s.-]/g, "");

  // A person may be saved by cédula or by their persona natural RUC.
  const ids = [id];
  if (/^\d{10}$/.test(id)) ids.push(`${id}001`);
  if (/^\d{13}$/.test(id) && Number(id[2]) <= 5) ids.push(id.slice(0, 10));

  const [sri, existingClient] = await Promise.all([
    lookupSriTaxpayer(id),
    id ? prisma.client.findFirst({ where: { taxId: { in: ids } }, select: { id: true, name: true } }) : null,
  ]);

  return { ...sri, existingClient };
}
