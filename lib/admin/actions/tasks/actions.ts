"use server";

import { revalidatePath } from "next/cache";

import prisma from "@/lib/db/prisma";
import { canAccessProject, requireUser, type CurrentUser } from "@/lib/auth/guards";
import { taskSchema, parseForm } from "@/lib/admin/schemas";
import { actionState } from "@/lib/admin/actions/shared";
import type { AdminFormState } from "@/lib/admin/actions/types";

const NOT_YOURS = "Solo puedes trabajar en tus proyectos asignados.";

/** The task's project, if the user may work on it. */
async function taskProject(user: CurrentUser, id: string) {
  const task = await prisma.task.findUniqueOrThrow({
    where: { id },
    select: { projectId: true },
  });
  if (!(await canAccessProject(user, task.projectId))) throw new Error(NOT_YOURS);
  return task.projectId;
}

/** The assignee must be able to see the project: an admin or a member. */
async function assertAssignee(projectId: string, assigneeId: string | null | undefined) {
  if (!assigneeId) return;
  const assignee = await prisma.user.findUnique({
    where: { id: assigneeId },
    select: { role: true, active: true, projects: { where: { projectId }, select: { projectId: true } } },
  });
  if (!assignee?.active || (assignee.role !== "ADMIN" && assignee.projects.length === 0)) {
    throw new Error("Esa persona no está asignada al proyecto.");
  }
}

function revalidateTasks(projectId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/tareas");
  revalidatePath("/admin/proyectos");
  if (projectId) revalidatePath(`/admin/proyectos/${projectId}`);
}

export async function createTask(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(taskSchema, formData);
    if (!(await canAccessProject(user, data.projectId))) throw new Error(NOT_YOURS);
    await assertAssignee(data.projectId, data.assigneeId);

    await prisma.task.create({ data });

    revalidateTasks(data.projectId);
  });
}

export async function updateTask(id: string, formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(taskSchema, formData);
    await taskProject(user, id);
    if (!(await canAccessProject(user, data.projectId))) throw new Error(NOT_YOURS);
    await assertAssignee(data.projectId, data.assigneeId);

    await prisma.task.update({
      where: { id },
      data: {
        ...data,
        completedAt: data.status === "DONE" ? new Date() : null,
      },
    });

    revalidateTasks(data.projectId);
  });
}

export async function toggleTaskStatus(id: string, done: boolean): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    await taskProject(user, id);

    const task = await prisma.task.update({
      where: { id },
      data: {
        status: done ? "DONE" : "TODO",
        completedAt: done ? new Date() : null,
      },
      select: { projectId: true },
    });

    revalidateTasks(task.projectId);
  });
}

export async function renameTask(id: string, title: string): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const trimmed = title.trim();
    if (!trimmed) throw new Error("El título no puede estar vacío");

    const projectId = await taskProject(user, id);

    await prisma.task.update({
      where: { id },
      data: { title: trimmed },
    });

    revalidatePath("/admin/tareas");
    revalidatePath(`/admin/proyectos/${projectId}`);
  });
}

export async function createTaskState(
  _state: AdminFormState,
  formData: FormData,
) {
  return createTask(formData);
}

export async function updateTaskState(
  id: string,
  _state: AdminFormState,
  formData: FormData,
) {
  return updateTask(id, formData);
}
