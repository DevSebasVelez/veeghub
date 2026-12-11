import prisma from "@/lib/db/prisma";
import { activeInMonth, feeMargin, monthlyCents } from "@/lib/admin/finance/fees";
import { sumCents, toCents } from "@/lib/admin/finance/money";
import type { resolveMonth } from "@/lib/admin/finance/period";
import { describeReceivable } from "@/lib/admin/receivable-progress";

type Month = ReturnType<typeof resolveMonth>;

const receivableInclude = {
  client: { select: { id: true, name: true, email: true, billingEmail: true } },
  project: { select: { id: true, name: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true } },
  payments: {
    select: { id: true, paidAt: true, receiptFolio: true },
    orderBy: { paidAt: "desc" as const },
    take: 1,
  },
};

/**
 * Everything the Fees tab shows for one month: each fee with that month's
 * milestone, the month's totals, the infrastructure cost by service and the
 * margin (fees − infrastructure, no proration per project).
 */
export async function getFeesPageData(month: Month) {
  const [fees, overdueCandidates, templates, oneOff, projects, clients, clientsWithContext] =
    await Promise.all([
      prisma.projectFee.findMany({
        orderBy: [{ active: "desc" }, { project: { name: "asc" } }],
        include: {
          project: {
            select: { id: true, name: true, client: { select: { id: true, name: true } } },
          },
          receivables: {
            where: { feePeriod: month.key },
            include: receivableInclude,
          },
        },
      }),
      // Late fee milestones of any month, for the alert.
      prisma.receivable.findMany({
        where: {
          feeId: { not: null },
          status: { notIn: ["PAID", "CANCELLED"] },
          dueDate: { lt: new Date() },
        },
        select: {
          amount: true,
          paidAmount: true,
          withheldAmount: true,
          status: true,
          dueDate: true,
          invoiceId: true,
        },
      }),
      prisma.recurringExpense.findMany({
        where: { active: true, category: { infrastructure: true } },
        include: {
          payee: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
        },
      }),
      // Infrastructure paid outside a template (an upgrade, a one-off domain).
      prisma.expense.findMany({
        where: {
          recurringExpenseId: null,
          category: { infrastructure: true },
          expenseDate: month.range,
        },
        include: { payee: { select: { id: true, name: true } } },
      }),
      // Projects that can get a fee: with a client and no running fee.
      prisma.project.findMany({
        where: {
          clientId: { not: null },
          status: { not: "ARCHIVED" },
          fees: { none: { active: true } },
        },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.client.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
      prisma.client.findMany({
        where: { projects: { some: { fees: { some: {} } } } },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          projects: { orderBy: { name: "asc" }, select: { id: true, name: true } },
          receivables: {
            where: { invoiceId: null, status: { notIn: ["CANCELLED"] } },
            orderBy: { createdAt: "desc" },
            select: { id: true, title: true, projectId: true, amount: true },
          },
        },
      }),
    ]);

  // Fees of the month: milestones of that period, cancelled ones aside.
  const monthItems = fees.flatMap((f) => f.receivables).filter((r) => r.status !== "CANCELLED");
  const billedCents = sumCents(monthItems, (r) => r.amount);
  const settledCents = monthItems.reduce(
    (sum, r) => sum + Math.min(toCents(r.amount), toCents(r.paidAmount) + toCents(r.withheldAmount)),
    0,
  );
  const collectedCents = sumCents(monthItems, (r) => r.paidAmount);
  const runningFees = fees.filter((f) => f.active);
  const expectedCents = sumCents(runningFees, (f) => f.amount);

  const overdue = overdueCandidates.filter((r) => describeReceivable(r).phase === "overdue");

  // Infrastructure by service (the payee: Vercel, Neon…).
  const services = new Map<string, { name: string; cents: number; items: string[] }>();
  const add = (name: string, cents: number, item: string) => {
    const row = services.get(name) ?? { name, cents: 0, items: [] };
    row.cents += cents;
    row.items.push(item);
    services.set(name, row);
  };
  for (const t of templates) {
    if (!activeInMonth(t, month)) continue;
    add(
      t.payee?.name ?? t.description,
      monthlyCents(t.amount, t.frequency),
      t.project ? `${t.description} · ${t.project.name}` : t.description,
    );
  }
  for (const e of oneOff) {
    add(e.payee?.name ?? e.description, toCents(e.amount), e.description);
  }
  const infra = [...services.values()].sort((a, b) => b.cents - a.cents);
  const infraCents = infra.reduce((sum, s) => sum + s.cents, 0);

  // Margin against what the month bills; before generation, against the plan.
  const baseCents = billedCents || expectedCents;

  return {
    fees: fees.map((f) => ({
      id: f.id,
      active: f.active,
      amount: f.amount.toString(),
      dayOfMonth: f.dayOfMonth,
      startDate: f.startDate,
      endDate: f.endDate,
      concept: f.concept,
      notes: f.notes,
      project: { id: f.project.id, name: f.project.name },
      client: f.project.client,
      receivable: f.receivables[0] ?? null,
    })),
    totals: {
      expectedCents,
      billedCents,
      settledCents,
      collectedCents,
      pendingCents: billedCents - settledCents,
      overdueCount: overdue.length,
      overdueCents: overdue.reduce(
        (sum, r) => sum + toCents(r.amount) - toCents(r.paidAmount) - toCents(r.withheldAmount),
        0,
      ),
      infraCents,
      baseCents,
      ...feeMargin(baseCents, infraCents),
    },
    infra,
    projectsWithoutFee: projects,
    clients,
    projects: fees.map((f) => ({ id: f.project.id, name: f.project.name })),
    invoiceCtx: clientsWithContext.map((c) => ({
      ...c,
      receivables: c.receivables.map((r) => ({
        id: r.id,
        title: r.title,
        projectId: r.projectId,
        amount: r.amount.toString(),
      })),
    })),
  };
}

/** Fee milestones past their date and not settled, for the dashboard alert. */
export async function getOverdueFeeCount(now = new Date()) {
  const open = await prisma.receivable.findMany({
    where: {
      feeId: { not: null },
      status: { notIn: ["PAID", "CANCELLED"] },
      dueDate: { lt: now },
    },
    select: {
      amount: true,
      paidAmount: true,
      withheldAmount: true,
      status: true,
      dueDate: true,
      invoiceId: true,
    },
  });
  return open.filter((r) => describeReceivable(r, now).phase === "overdue").length;
}
