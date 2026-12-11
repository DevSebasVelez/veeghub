"use server";

import { revalidatePath } from "next/cache";

import type { CredentialKind } from "@/app/generated/prisma/enums";
import prisma from "@/lib/db/prisma";
import { assertProjectTarget, requireUser } from "@/lib/auth/guards";
import { credentialSchema, parseForm } from "@/lib/admin/schemas";
import { decryptSecret, encryptSecret } from "@/lib/security/credentials";
import { actionResult, actionState } from "@/lib/admin/actions/shared";
import type { AdminFormState } from "@/lib/admin/actions/types";

export async function createCredential(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(credentialSchema, formData);
    await assertProjectTarget(user, data);
    const encrypted = data.secret ? encryptSecret(data.secret) : {};

    await prisma.credential.create({
      data: {
        clientId: data.clientId,
        projectId: data.projectId,
        title: data.title,
        kind: data.kind as CredentialKind,
        url: data.url,
        username: data.username,
        accessMethod: data.accessMethod,
        notes: data.notes,
        ...encrypted,
      },
    });

    revalidatePath("/admin/credenciales");
    if (data.projectId) revalidatePath(`/admin/proyectos/${data.projectId}`);
  });
}

export async function updateCredential(id: string, formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(credentialSchema, formData);
    const current = await prisma.credential.findUniqueOrThrow({
      where: { id },
      select: { projectId: true, clientId: true },
    });
    await assertProjectTarget(user, current);
    await assertProjectTarget(user, data);
    const encrypted = data.secret ? encryptSecret(data.secret) : {};

    await prisma.credential.update({
      where: { id },
      data: {
        clientId: data.clientId,
        projectId: data.projectId,
        title: data.title,
        kind: data.kind as CredentialKind,
        url: data.url,
        username: data.username,
        accessMethod: data.accessMethod,
        notes: data.notes,
        ...encrypted,
      },
    });

    revalidatePath("/admin/credenciales");
    if (data.clientId) revalidatePath(`/admin/clientes/${data.clientId}`);
    if (data.projectId) revalidatePath(`/admin/proyectos/${data.projectId}`);
  });
}

export async function revealCredential(id: string) {
  const user = await requireUser();

  return actionResult(async () => {
    const current = await prisma.credential.findUniqueOrThrow({
      where: { id },
      select: { projectId: true, clientId: true },
    });
    // A collaborator reveals only the credentials of their projects.
    await assertProjectTarget(user, current);

    const credential = await prisma.credential.update({
      where: { id },
      data: { lastViewedAt: new Date() },
    });

    if (
      !credential.encryptedSecret ||
      !credential.secretIv ||
      !credential.secretTag
    ) {
      return credential.accessMethod ?? "Sin secreto guardado";
    }

    return decryptSecret({
      encryptedSecret: credential.encryptedSecret,
      secretIv: credential.secretIv,
      secretTag: credential.secretTag,
    });
  });
}

export async function createCredentialState(
  _state: AdminFormState,
  formData: FormData,
) {
  return createCredential(formData);
}

export async function updateCredentialState(
  id: string,
  _state: AdminFormState,
  formData: FormData,
) {
  return updateCredential(id, formData);
}
