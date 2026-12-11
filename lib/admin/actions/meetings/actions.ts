"use server";

import { revalidatePath } from "next/cache";

import prisma from "@/lib/db/prisma";
import { assertProjectTarget, requireUser, type CurrentUser } from "@/lib/auth/guards";
import type { AdminFormState } from "@/lib/admin/actions/types";
import { actionState } from "@/lib/admin/actions/shared";
import { meetingSchema, parseForm } from "@/lib/admin/schemas";

const MEETING_STATUSES = ["SCHEDULED", "COMPLETED", "CANCELLED"] as const;

export type MeetingStatusValue = (typeof MEETING_STATUSES)[number];

function revalidateMeetings(projectId?: string | null) {
  revalidatePath("/admin");
  revalidatePath("/admin/reuniones");
  if (projectId) revalidatePath(`/admin/proyectos/${projectId}`);
}

/** A meeting of a project belongs to that project's client. */
async function withProjectClient<T extends { clientId: string | null; projectId: string | null }>(
  data: T,
): Promise<T> {
  if (!data.projectId || data.clientId) return data;
  const project = await prisma.project.findUnique({
    where: { id: data.projectId },
    select: { clientId: true },
  });
  return { ...data, clientId: project?.clientId ?? null };
}

async function assertMeeting(user: CurrentUser, id: string) {
  const current = await prisma.meeting.findUniqueOrThrow({
    where: { id },
    select: { projectId: true, clientId: true },
  });
  await assertProjectTarget(user, current);
  return current;
}

export async function createMeeting(formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = await withProjectClient(parseForm(meetingSchema, formData));
    await assertProjectTarget(user, data);

    await prisma.meeting.create({ data });

    revalidateMeetings(data.projectId);
  });
}

export async function updateMeeting(id: string, formData: FormData): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const data = await withProjectClient(parseForm(meetingSchema, formData));
    const current = await assertMeeting(user, id);
    await assertProjectTarget(user, data);

    await prisma.meeting.update({
      where: { id },
      data,
    });

    revalidateMeetings(data.projectId ?? current.projectId);
  });
}

export async function updateMeetingStatus(
  id: string,
  status: MeetingStatusValue,
): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    if (!MEETING_STATUSES.includes(status)) {
      throw new Error("Estado de reunión inválido");
    }
    const current = await assertMeeting(user, id);

    await prisma.meeting.update({
      where: { id },
      data: { status },
    });

    revalidateMeetings(current.projectId);
  });
}

export async function deleteMeeting(id: string): Promise<AdminFormState> {
  const user = await requireUser();

  return actionState(async () => {
    const current = await assertMeeting(user, id);

    await prisma.meeting.delete({ where: { id } });

    revalidateMeetings(current.projectId);
  });
}
