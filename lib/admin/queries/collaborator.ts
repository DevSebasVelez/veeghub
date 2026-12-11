import prisma from "@/lib/db/prisma";
import { dayStartUtc } from "@/lib/admin/format";
import { projectScope, type CurrentUser } from "@/lib/auth/guards";

/**
 * «Mi trabajo»: the home of a collaborator. Only their projects, and nothing
 * of money: no budgets, milestones or invoices are read here.
 */
export async function getCollaboratorHome(user: CurrentUser, now = new Date()) {
  const scope = projectScope(user);
  const today = dayStartUtc(now);
  const openTask = { project: scope, status: { not: "DONE" as const } };

  const [projects, tasks, openCount, overdueCount, meetings] = await Promise.all([
    prisma.project.findMany({
      where: { ...scope, status: { in: ["ACTIVE", "PAUSED", "LEAD"] } },
      orderBy: [{ status: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        status: true,
        client: { select: { name: true } },
        tasks: { select: { status: true } },
      },
    }),
    prisma.task.findMany({
      where: openTask,
      // Mine first, then by date; undated ones last.
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { priority: "asc" }],
      take: 40,
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        assigneeId: true,
        project: { select: { id: true, name: true } },
      },
    }),
    prisma.task.count({ where: openTask }),
    prisma.task.count({ where: { ...openTask, dueDate: { lt: today } } }),
    prisma.meeting.findMany({
      where: { project: scope, status: "SCHEDULED", endsAt: { gte: now } },
      orderBy: { startsAt: "asc" },
      take: 5,
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        meetLink: true,
        project: { select: { id: true, name: true } },
      },
    }),
  ]);

  const mine = tasks.filter((t) => t.assigneeId === user.id);
  const others = tasks.filter((t) => t.assigneeId !== user.id);

  return {
    today,
    projects: projects.map((p) => {
      const done = p.tasks.filter((t) => t.status === "DONE").length;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        clientName: p.client?.name ?? null,
        done,
        total: p.tasks.length,
      };
    }),
    tasks: [...mine, ...others].slice(0, 8),
    mineCount: mine.length,
    openCount,
    overdueCount,
    meetings,
  };
}
