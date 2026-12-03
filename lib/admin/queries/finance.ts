import prisma from "@/lib/db/prisma";
import { dayStartUtc } from "@/lib/admin/format";
import {
  receivableScopeWhere,
  type ReceivableScope,
} from "@/lib/admin/queries/receivables";

/** Header dialogs + KPI cards. The KPIs follow the client/project filter. */
export async function getFinanceHeaderData(scope: ReceivableScope = {}) {
  const scoped = receivableScopeWhere(scope);
  const [
    clients,
    projects,
    filterProjects,
    pendingForPayment,
    pendingAgg,
    collectedAgg,
    overdueCount,
  ] = await Promise.all([
    prisma.client.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        clientId: true,
        client: { select: { name: true } },
      },
    }),
    prisma.receivable.findMany({
      where: { status: { notIn: ["PAID", "CANCELLED"] } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        client: { select: { name: true } },
        project: { select: { name: true } },
      },
    }),
    prisma.receivable.aggregate({
      where: { ...scoped, status: { notIn: ["PAID", "CANCELLED"] } },
      _sum: { amount: true, paidAmount: true, withheldAmount: true },
    }),
    prisma.payment.aggregate({
      where: scope.clientId || scope.projectId ? { receivable: scoped } : {},
      _sum: { amount: true },
    }),
    prisma.receivable.count({
      where: {
        ...scoped,
        status: { notIn: ["PAID", "CANCELLED"] },
        // dueDate is a @db.Date: Ecuador's today at UTC midnight.
        dueDate: { lt: dayStartUtc(new Date()) },
      },
    }),
  ]);

  return {
    clients,
    projects,
    filterProjects,
    pendingForPayment,
    totalPending:
      Number(pendingAgg._sum.amount ?? 0) -
      Number(pendingAgg._sum.paidAmount ?? 0) -
      Number(pendingAgg._sum.withheldAmount ?? 0),
    totalCollected: Number(collectedAgg._sum.amount ?? 0),
    overdueCount,
  };
}
