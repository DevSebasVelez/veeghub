"use server";

import { revalidatePath } from "next/cache";

import prisma from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { actionErrorMessage, actionState } from "@/lib/admin/actions/shared";
import type { AdminFormState } from "@/lib/admin/actions/types";
import { parseForm, projectFeeSchema } from "@/lib/admin/schemas";
import { generateFeeReceivables } from "@/lib/admin/services/fees";

function revalidateFees(projectId?: string) {
  revalidatePath("/admin/finanzas/fees");
  revalidatePath("/admin/finanzas");
  revalidatePath("/admin");
  if (projectId) revalidatePath(`/admin/proyectos/${projectId}`);
}

async function assertProjectHasClient(projectId: string) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { clientId: true },
  });
  if (!project.clientId) {
    throw new Error("Asigna un cliente al proyecto antes de ponerle un fee: el cobro necesita a quién facturar.");
  }
}

export async function createProjectFee(formData: FormData): Promise<AdminFormState> {
  await requireAdmin();

  return actionState(async () => {
    const data = parseForm(projectFeeSchema, formData);
    await assertProjectHasClient(data.projectId);
    // One active fee per project: a new one replaces the running one.
    await prisma.$transaction([
      prisma.projectFee.updateMany({
        where: { projectId: data.projectId, active: true },
        data: { active: false },
      }),
      prisma.projectFee.create({ data }),
    ]);
    await generateFeeReceivables();
    revalidateFees(data.projectId);
  });
}

export async function updateProjectFee(id: string, formData: FormData): Promise<AdminFormState> {
  await requireAdmin();

  return actionState(async () => {
    const data = parseForm(projectFeeSchema, formData);
    // Milestones already created keep their amount and date.
    await prisma.projectFee.update({ where: { id }, data });
    await generateFeeReceivables();
    revalidateFees(data.projectId);
  });
}

export async function setProjectFeeActive(id: string, active: boolean): Promise<AdminFormState> {
  await requireAdmin();

  return actionState(async () => {
    const fee = await prisma.projectFee.update({ where: { id }, data: { active } });
    if (active) await generateFeeReceivables();
    revalidateFees(fee.projectId);
  });
}

/** «Generar cobros del mes»: what the cron does, on demand. */
export async function generateFeesNow(): Promise<AdminFormState> {
  await requireAdmin();

  try {
    const { created, skipped } = await generateFeeReceivables();
    revalidateFees();
    const parts = [
      created === 0
        ? "Los cobros del mes ya estaban generados."
        : `Se generaron ${created} cobro(s).`,
    ];
    if (skipped.length) parts.push(`${skipped.length} fee(s) sin cliente no se generaron.`);
    return { ok: true, message: parts.join(" ") };
  } catch (error) {
    return { ok: false, error: actionErrorMessage(error) };
  }
}

export async function createProjectFeeState(_state: AdminFormState, formData: FormData) {
  return createProjectFee(formData);
}

export async function updateProjectFeeState(id: string, _state: AdminFormState, formData: FormData) {
  return updateProjectFee(id, formData);
}
