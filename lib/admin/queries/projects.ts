import type { Prisma } from "@/app/generated/prisma/client";
import type { ProjectStatus } from "@/app/generated/prisma/enums";
import prisma from "@/lib/db/prisma";
import { getPage } from "@/components/admin/pagination";
import { projectScope, type CurrentUser } from "@/lib/auth/guards";

const PROJECTS_PAGE_SIZE = 15;

export async function getProjectsPageData({
  user,
  pageParam,
  q,
  status,
  clientId,
}: {
  user: CurrentUser;
  pageParam?: string;
  q: string;
  status: string;
  clientId: string;
}) {
  const page = getPage(pageParam);
  const scope = projectScope(user);
  const isAdmin = user.role === "ADMIN";
  const where: Prisma.ProjectWhereInput = {
    ...scope,
    ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    ...(status ? { status: status as ProjectStatus } : {}),
    ...(clientId ? { clientId } : {}),
  };

  const [clients, allProjects, projects, total] = await Promise.all([
    prisma.client.findMany({
      // A collaborator filters only by the clients of their projects.
      where: isAdmin ? {} : { projects: { some: scope } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.project.findMany({
      where: scope,
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.project.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PROJECTS_PAGE_SIZE,
      take: PROJECTS_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        clientId: true,
        status: true,
        description: true,
        stack: true,
        repositoryUrl: true,
        productionUrl: true,
        stagingUrl: true,
        budget: true,
        startDate: true,
        dueDate: true,
        client: { select: { name: true } },
        tasks: { select: { id: true, status: true } },
        receivables: {
          select: {
            amount: true,
            paidAmount: true,
            withheldAmount: true,
            status: true,
          },
          where: { status: { notIn: ["PAID", "CANCELLED"] } },
        },
        _count: { select: { tasks: true, files: true } },
      },
    }),
    prisma.project.count({ where }),
  ]);

  return {
    page,
    pageSize: PROJECTS_PAGE_SIZE,
    clients,
    allProjects,
    // Money stays with the admin.
    projects: isAdmin
      ? projects
      : projects.map((p) => ({ ...p, budget: null, receivables: [] })),
    total,
  };
}
