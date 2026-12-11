"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import prisma from "@/lib/db/prisma";
import { assertProjectTarget, requireUser } from "@/lib/auth/guards";
import {
  driveFileSchema,
  folderSchema,
  parseForm,
} from "@/lib/admin/schemas";
import {
  optionalId,
  requiredText,
  actionState,
} from "@/lib/admin/actions/shared";
import type { AdminFormState } from "@/lib/admin/actions/types";
import { uploadFileRecord } from "@/lib/admin/services/drive-files";

// Admins manage the whole drive. A collaborator works only with the folders
// and files of their assigned projects (see assertProjectTarget).

async function assertFolderTarget(
  user: Awaited<ReturnType<typeof requireUser>>,
  folderId: string | null | undefined,
  projectId: string | null | undefined,
) {
  if (user.role === "ADMIN" || !folderId) return;
  const folder = await prisma.driveFolder.findUnique({
    where: { id: folderId },
    select: { projectId: true },
  });
  if (!folder || folder.projectId !== projectId) {
    throw new Error("Solo puedes trabajar en tus proyectos asignados.");
  }
}

async function revalidateDrive(projectId?: string | null, clientId?: string | null) {
  revalidatePath("/admin/drive");
  if (clientId) revalidatePath(`/admin/clientes/${clientId}`);
  if (projectId) revalidatePath(`/admin/proyectos/${projectId}`);
}

export async function createFolder(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(folderSchema, formData);
    await assertProjectTarget(user, data);
    await assertFolderTarget(user, data.parentId, data.projectId);

    await prisma.driveFolder.create({ data });

    await revalidateDrive(data.projectId, data.clientId);
  });
}

export async function updateFolder(id: string, formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(folderSchema, formData);
    const current = await prisma.driveFolder.findUniqueOrThrow({
      where: { id },
      select: { projectId: true, clientId: true },
    });
    await assertProjectTarget(user, current);
    await assertProjectTarget(user, data);
    await assertFolderTarget(user, data.parentId, data.projectId);

    await prisma.driveFolder.update({
      where: { id },
      data,
    });

    revalidatePath("/admin/drive");
    if (data.clientId) revalidatePath(`/admin/clientes/${data.clientId}`);
    if (data.projectId) revalidatePath(`/admin/proyectos/${data.projectId}`);
  });
}

export async function uploadDriveFile(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const file = formData.get("file") as File | null;

    if (!file || !file.size) {
      throw new Error("Selecciona un archivo para subir.");
    }

    const target = {
      folderId: optionalId(formData, "folderId"),
      clientId: optionalId(formData, "clientId"),
      projectId: optionalId(formData, "projectId"),
    };
    await assertProjectTarget(user, target);
    await assertFolderTarget(user, target.folderId, target.projectId);

    await uploadFileRecord({ file, ...target, prefix: "drive" });

    await revalidateDrive(target.projectId, target.clientId);
  });
}

export async function downloadDriveFile(formData: FormData) {
  // The download route checks access to the file's project.
  await requireUser();
  redirect(`/admin/drive/download/${requiredText(formData, "fileId")}`);
}

export async function updateDriveFile(id: string, formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = parseForm(driveFileSchema, formData);
    const current = await prisma.driveFile.findUniqueOrThrow({
      where: { id },
      select: { projectId: true, clientId: true },
    });
    await assertProjectTarget(user, current);
    await assertProjectTarget(user, data);
    await assertFolderTarget(user, data.folderId, data.projectId);

    await prisma.driveFile.update({
      where: { id },
      data,
    });

    revalidatePath("/admin/drive");
    if (data.clientId) revalidatePath(`/admin/clientes/${data.clientId}`);
    if (data.projectId) revalidatePath(`/admin/proyectos/${data.projectId}`);
  });
}

export async function deleteFolder(id: string): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    // Deleting a folder cascades to its subfolders: admin only.
    if (user.role !== "ADMIN") {
      throw new Error("Solo el administrador puede borrar carpetas.");
    }
    await prisma.driveFolder.delete({ where: { id } });
    revalidatePath("/admin/drive");
    revalidatePath("/admin");
  });
}

export async function deleteDriveFile(id: string): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const current = await prisma.driveFile.findUniqueOrThrow({
      where: { id },
      select: { projectId: true, clientId: true },
    });
    await assertProjectTarget(user, current);
    await prisma.driveFile.delete({ where: { id } });
    await revalidateDrive(current.projectId, current.clientId);
    revalidatePath("/admin");
  });
}

export async function registerDriveFile(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {

    const name = String(formData.get("name") ?? "").trim();
    const objectKey = String(formData.get("objectKey") ?? "").trim();
    const mimeType =
      String(formData.get("mimeType") ?? "").trim() || "application/octet-stream";
    const size = parseInt(String(formData.get("size") ?? "0"), 10);
    const folderId = optionalId(formData, "folderId");
    const clientId = optionalId(formData, "clientId");
    const projectId = optionalId(formData, "projectId");

    if (!name || !objectKey) {
      throw new Error("Datos de archivo incompletos.");
    }
    // Only keys the presign route hands out (drive/<time>-<id>-<name>).
    if (!objectKey.startsWith("drive/")) {
      throw new Error("Datos de archivo incompletos.");
    }
    await assertProjectTarget(user, { projectId, clientId });
    await assertFolderTarget(user, folderId, projectId);

    await prisma.driveFile.create({
      data: { name, objectKey, mimeType, size, folderId, clientId, projectId },
    });

    await revalidateDrive(projectId, clientId);
  });
}

export async function updateFolderState(
  id: string,
  _state: AdminFormState,
  formData: FormData,
) {
  return updateFolder(id, formData);
}

export async function createFolderState(
  _state: AdminFormState,
  formData: FormData,
) {
  return createFolder(formData);
}

export async function updateDriveFileState(
  id: string,
  _state: AdminFormState,
  formData: FormData,
) {
  return updateDriveFile(id, formData);
}
