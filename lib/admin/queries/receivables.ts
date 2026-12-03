import type { Prisma } from "@/app/generated/prisma/client";
import prisma from "@/lib/db/prisma";
import { getPage } from "@/components/admin/pagination";
import { dayStartUtc } from "@/lib/admin/format";

const RECEIVABLES_PAGE_SIZE = 15;

/** The Cobros list views (`?estado=`). Open = not paid and not cancelled. */
export const RECEIVABLE_VIEWS = ["pendientes", "por-facturar", "vencidos", "todos"] as const;
export type ReceivableView = (typeof RECEIVABLE_VIEWS)[number];

export function parseReceivableView(value?: string, legacyTab?: string): ReceivableView {
  if (RECEIVABLE_VIEWS.includes(value as ReceivableView)) return value as ReceivableView;
  return legacyTab === "todos" ? "todos" : "pendientes";
}

export type ReceivableScope = { clientId?: string; projectId?: string };

/** Client/project filter, shared by the list and the KPI cards above it. */
export function receivableScopeWhere({ clientId, projectId }: ReceivableScope): Prisma.ReceivableWhereInput {
  return {
    ...(clientId ? { clientId } : {}),
    ...(projectId === "none" ? { projectId: null } : projectId ? { projectId } : {}),
  };
}

export function receivableViewWhere(view: ReceivableView): Prisma.ReceivableWhereInput {
  const open: Prisma.ReceivableWhereInput = { status: { notIn: ["PAID", "CANCELLED"] } };
  switch (view) {
    case "todos":
      return {};
    case "por-facturar":
      return { ...open, invoiceId: null };
    case "vencidos":
      // dueDate is a @db.Date: compare with Ecuador's today at UTC midnight.
      return { ...open, dueDate: { lt: dayStartUtc(new Date()) } };
    default:
      return open;
  }
}

type ReceivableSectionItem = Prisma.ReceivableGetPayload<{
  include: {
    client: { select: { id: true; name: true } };
    project: { select: { id: true; name: true } };
    invoice: { select: { id: true; invoiceNumber: true; status: true } };
    payments: { select: { paidAt: true } };
  };
}>;

export async function getReceivablesSectionData({
  pageParam,
  view,
  scope,
}: {
  pageParam?: string;
  view: ReceivableView;
  scope: ReceivableScope;
}) {
  const page = getPage(pageParam);
  const where: Prisma.ReceivableWhereInput = {
    ...receivableViewWhere(view),
    ...receivableScopeWhere(scope),
  };

  const [receivables, total, clients, projects, clientsWithContext] =
    await Promise.all([
      prisma.receivable.findMany({
        where,
        orderBy: [
          { dueDate: { sort: "asc", nulls: "last" } },
          { createdAt: "asc" },
        ],
        skip: (page - 1) * RECEIVABLES_PAGE_SIZE,
        take: RECEIVABLES_PAGE_SIZE,
        include: {
          client: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
          invoice: { select: { id: true, invoiceNumber: true, status: true } },
          payments: {
            select: { paidAt: true },
            orderBy: { paidAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.receivable.count({ where }),
      prisma.client.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.project.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.client.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          projects: {
            orderBy: { name: "asc" },
            select: { id: true, name: true },
          },
          receivables: {
            where: { invoiceId: null, status: { notIn: ["CANCELLED"] } },
            orderBy: { createdAt: "desc" },
            select: { id: true, title: true, projectId: true, amount: true },
          },
        },
      }),
    ]);

  const invoiceCtx = clientsWithContext.map((c) => ({
    ...c,
    receivables: c.receivables.map((r) => ({
      id: r.id,
      title: r.title,
      projectId: r.projectId,
      amount: r.amount.toString(),
    })),
  }));

  return {
    page,
    pageSize: RECEIVABLES_PAGE_SIZE,
    total,
    receivables: receivables as ReceivableSectionItem[],
    clients,
    projects,
    invoiceCtx,
  };
}
