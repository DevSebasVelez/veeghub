import { cache } from "react";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import type { Prisma } from "@/app/generated/prisma/client";
import prisma from "@/lib/db/prisma";
import type { Role } from "@/lib/auth/permissions";

export type CurrentUser = {
  id: string;
  name: string | null;
  email: string;
  role: Role;
};

/**
 * The signed-in user as the database has it now. The role in the JWT can be
 * stale (a collaborator demoted or deactivated keeps the token until it
 * expires), so every guard reads the row again. `cache` makes it one query
 * per request however many guards run.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, active: true },
  });
  if (!user || !user.active) return null;

  return { id: user.id, name: user.name, email: user.email, role: user.role };
});

/** Any active user. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Admin only. A collaborator who reaches an admin page or action goes back
 * to their home, not to /login (signed in, that would loop).
 */
export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/admin");
  return user;
}

/** Projects the user may see: all for an admin, their assigned ones otherwise. */
export function projectScope(user: CurrentUser): Prisma.ProjectWhereInput {
  return user.role === "ADMIN" ? {} : { members: { some: { userId: user.id } } };
}

export async function canAccessProject(user: CurrentUser, projectId: string | null | undefined) {
  if (user.role === "ADMIN") return true;
  if (!projectId) return false;
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
    select: { projectId: true },
  });
  return Boolean(member);
}

/**
 * The user, if they may work on `projectId`. Otherwise the project does not
 * exist for them: 404, so its id reveals nothing.
 */
export async function requireProjectAccess(projectId: string | null | undefined) {
  const user = await requireUser();
  if (!(await canAccessProject(user, projectId))) notFound();
  return user;
}

/**
 * Where a record of a project's workspace (file, folder, credential,
 * meeting) may be written. Admins write anywhere. A collaborator only inside
 * a project they belong to: the project is required, and a client, if given,
 * must be that project's client. Throws a user-facing message otherwise.
 */
export async function assertProjectTarget(
  user: CurrentUser,
  target: { projectId?: string | null; clientId?: string | null },
) {
  if (user.role === "ADMIN") return;
  if (!target.projectId || !(await canAccessProject(user, target.projectId))) {
    throw new Error("Solo puedes trabajar en tus proyectos asignados.");
  }
  if (target.clientId) {
    const project = await prisma.project.findUnique({
      where: { id: target.projectId },
      select: { clientId: true },
    });
    if (project?.clientId !== target.clientId) {
      throw new Error("Solo puedes trabajar en tus proyectos asignados.");
    }
  }
}
