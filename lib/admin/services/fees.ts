import prisma from "@/lib/db/prisma";
import { dayStartUtc } from "@/lib/admin/format";
import { feeDuePeriods, feeTitle } from "@/lib/admin/finance/fees";

/**
 * Creates the receivable of every active fee for the periods due so far.
 * Idempotent: the (fee, period) unique key skips periods already created,
 * even if the cron and the «Generar» button run at the same time. A
 * milestone deleted by hand comes back on the next run; cancel it instead.
 */
export async function generateFeeReceivables(now = new Date()) {
  const today = dayStartUtc(now);
  const fees = await prisma.projectFee.findMany({
    where: { active: true },
    include: { project: { select: { id: true, clientId: true } } },
  });

  // A receivable needs a client: fees of projects without one are skipped
  // and reported, never invented.
  const skipped = fees.filter((fee) => !fee.project.clientId).map((fee) => fee.id);

  const rows = fees
    .filter((fee) => fee.project.clientId)
    .flatMap((fee) =>
      feeDuePeriods(fee, today).map((p) => ({
        clientId: fee.project.clientId as string,
        projectId: fee.project.id,
        feeId: fee.id,
        feePeriod: p.period,
        title: feeTitle(fee.concept, p.period),
        amount: fee.amount,
        currency: fee.currency,
        dueDate: p.expenseDate,
        status: "PLANNED" as const,
      })),
    );

  const { count } = rows.length
    ? await prisma.receivable.createMany({ data: rows, skipDuplicates: true })
    : { count: 0 };

  return { created: count, skipped };
}
