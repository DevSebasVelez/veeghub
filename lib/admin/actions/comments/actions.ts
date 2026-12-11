"use server";

import { revalidatePath } from "next/cache";

import prisma from "@/lib/db/prisma";
import { assertProjectTarget, requireUser } from "@/lib/auth/guards";
import type { AdminFormState } from "@/lib/admin/actions/types";
import { actionState } from "@/lib/admin/actions/shared";
import { optionalId, requiredText } from "@/lib/admin/actions/shared";

export async function createComment(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const body = requiredText(formData, "body");
    const clientId = optionalId(formData, "clientId");
    const projectId = optionalId(formData, "projectId");
    await assertProjectTarget(user, { clientId, projectId });

    await prisma.comment.create({
      data: { body, clientId, projectId, authorId: user.id },
    });

    if (clientId) revalidatePath(`/admin/clientes/${clientId}`);
    if (projectId) revalidatePath(`/admin/proyectos/${projectId}`);
  });
}

export async function deleteComment(id: string): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const current = await prisma.comment.findUniqueOrThrow({
      where: { id },
      select: { authorId: true },
    });
    // A collaborator deletes only their own notes.
    if (user.role !== "ADMIN" && current.authorId !== user.id) {
      throw new Error("Solo puedes borrar tus propias notas.");
    }
    const comment = await prisma.comment.delete({ where: { id } });

    if (comment.clientId) revalidatePath(`/admin/clientes/${comment.clientId}`);
    if (comment.projectId) {
      revalidatePath(`/admin/proyectos/${comment.projectId}`);
    }
  });
}
