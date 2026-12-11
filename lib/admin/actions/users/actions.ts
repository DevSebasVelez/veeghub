"use server";

import { revalidatePath } from "next/cache";
import { compare, hash } from "bcryptjs";

import prisma from "@/lib/db/prisma";
import { requireAdmin, requireUser } from "@/lib/auth/guards";
import { actionState } from "@/lib/admin/actions/shared";
import type { AdminFormState } from "@/lib/admin/actions/types";
import {
  changePasswordSchema,
  newUserSchema,
  parseForm,
  passwordSchema,
  userSchema,
} from "@/lib/admin/schemas";

const HASH_ROUNDS = 12;

function revalidateUsers() {
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/proyectos");
}

/** At least one active admin must remain, or nobody could manage the panel. */
async function assertKeepsAnAdmin(userId: string, next: { role: string; active: boolean }) {
  if (next.role === "ADMIN" && next.active) return;
  const others = await prisma.user.count({
    where: { role: "ADMIN", active: true, id: { not: userId } },
  });
  if (others === 0) {
    throw new Error("Debe quedar al menos un administrador activo.");
  }
}

/** Collaborators are members of their projects; admins see all without it. */
async function replaceMemberships(userId: string, role: string, projectIds: string[]) {
  const ids = role === "ADMIN" ? [] : projectIds;
  await prisma.$transaction([
    prisma.projectMember.deleteMany({
      where: { userId, projectId: { notIn: ids } },
    }),
    prisma.projectMember.createMany({
      data: ids.map((projectId) => ({ userId, projectId })),
      skipDuplicates: true,
    }),
  ]);
}

export async function createUser(formData: FormData): Promise<AdminFormState> {
  await requireAdmin();

  return actionState(async () => {
    const data = parseForm(newUserSchema, formData);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        role: data.role,
        active: data.active,
        passwordHash: await hash(data.password, HASH_ROUNDS),
      },
    });
    await replaceMemberships(user.id, data.role, data.projectIds);
    revalidateUsers();
  });
}

export async function updateUser(id: string, formData: FormData): Promise<AdminFormState> {
  const me = await requireAdmin();

  return actionState(async () => {
    const data = parseForm(userSchema, formData);
    if (id === me.id && (data.role !== "ADMIN" || !data.active)) {
      throw new Error("No puedes quitarte el rol de administrador ni desactivarte.");
    }
    await assertKeepsAnAdmin(id, data);

    await prisma.user.update({
      where: { id },
      data: { name: data.name, email: data.email, role: data.role, active: data.active },
    });
    await replaceMemberships(id, data.role, data.projectIds);
    revalidateUsers();
  });
}

export async function resetUserPassword(id: string, formData: FormData): Promise<AdminFormState> {
  await requireAdmin();

  return actionState(async () => {
    const data = parseForm(passwordSchema, formData);
    await prisma.user.update({
      where: { id },
      data: { passwordHash: await hash(data.password, HASH_ROUNDS) },
    });
  });
}

/** Team of a project, from its ficha. Only collaborators are stored. */
export async function setProjectMembers(
  projectId: string,
  userIds: string[],
): Promise<AdminFormState> {
  await requireAdmin();

  return actionState(async () => {
    const collaborators = await prisma.user.findMany({
      where: { id: { in: userIds }, role: "COLLABORATOR" },
      select: { id: true },
    });
    const ids = collaborators.map((u) => u.id);
    await prisma.$transaction([
      prisma.projectMember.deleteMany({
        where: { projectId, userId: { notIn: ids } },
      }),
      prisma.projectMember.createMany({
        data: ids.map((userId) => ({ userId, projectId })),
        skipDuplicates: true,
      }),
    ]);
    revalidatePath(`/admin/proyectos/${projectId}`);
    revalidateUsers();
  });
}

/** Anyone signed in changes their own password. */
export async function changeOwnPassword(formData: FormData): Promise<AdminFormState> {
  const me = await requireUser();

  return actionState(async () => {
    const data = parseForm(changePasswordSchema, formData);
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { passwordHash: true },
    });
    if (!(await compare(data.currentPassword, user.passwordHash))) {
      throw new Error("La contraseña actual no es correcta.");
    }
    await prisma.user.update({
      where: { id: me.id },
      data: { passwordHash: await hash(data.password, HASH_ROUNDS) },
    });
  });
}
