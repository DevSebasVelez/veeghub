import prisma from "@/lib/db/prisma";
import { getPage } from "@/components/admin/pagination";
import { projectScope, type CurrentUser } from "@/lib/auth/guards";

const TASKS_PAGE_SIZE = 30;

export async function getTasksPageData({
  user,
  pageParam,
  projectFilter,
  showDone,
}: {
  user: CurrentUser;
  pageParam?: string;
  projectFilter: string;
  showDone: boolean;
}) {
  const page = getPage(pageParam);
  // Collaborators: only tasks of their projects, whatever the filter says.
  const scope = { project: projectScope(user) };
  const where = {
    ...scope,
    ...(projectFilter !== "all" ? { projectId: projectFilter } : {}),
    ...(showDone ? {} : { status: { not: "DONE" as const } }),
  };

  const [projects, tasks, total, pendingTotal, doneTotal] = await Promise.all([
    prisma.project.findMany({
      where: projectScope(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.task.findMany({
      where,
      orderBy: [{ priority: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * TASKS_PAGE_SIZE,
      take: TASKS_PAGE_SIZE,
      include: {
        project: { select: { id: true, name: true } },
        assignee: { select: { name: true, email: true } },
      },
    }),
    prisma.task.count({ where }),
    prisma.task.count({
      where: {
        ...scope,
        ...(projectFilter !== "all" ? { projectId: projectFilter } : {}),
        status: { not: "DONE" },
      },
    }),
    showDone
      ? prisma.task.count({
          where: {
            ...scope,
            ...(projectFilter !== "all" ? { projectId: projectFilter } : {}),
            status: "DONE",
          },
        })
      : Promise.resolve(0),
  ]);

  return {
    page,
    pageSize: TASKS_PAGE_SIZE,
    projects,
    tasks,
    total,
    pendingTotal,
    doneTotal,
  };
}
