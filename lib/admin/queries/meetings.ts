import prisma from "@/lib/db/prisma";
import { projectScope, type CurrentUser } from "@/lib/auth/guards";

/** A collaborator sees the meetings of their projects only. */
function meetingScope(user: CurrentUser | undefined) {
  return !user || user.role === "ADMIN" ? {} : { project: projectScope(user) };
}

export async function getMeetingsInRange(start: Date, end: Date, user?: CurrentUser) {
  return prisma.meeting.findMany({
    where: {
      ...meetingScope(user),
      startsAt: { lt: end },
      endsAt: { gt: start },
    },
    include: {
      client: { select: { id: true, name: true } },
      project: { select: { id: true, name: true } },
    },
    orderBy: { startsAt: "asc" },
  });
}

export async function getClientOptions() {
  return prisma.client.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export async function getUpcomingMeetings(limit = 5, user?: CurrentUser) {
  return prisma.meeting.findMany({
    where: {
      ...meetingScope(user),
      status: "SCHEDULED",
      endsAt: { gte: new Date() },
    },
    include: {
      client: { select: { id: true, name: true } },
      project: { select: { id: true, name: true } },
    },
    orderBy: { startsAt: "asc" },
    take: limit,
  });
}

export async function getProjectOptions(user: CurrentUser) {
  return prisma.project.findMany({
    where: projectScope(user),
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
