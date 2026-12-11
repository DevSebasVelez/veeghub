import { NextResponse } from "next/server";

import prisma from "@/lib/db/prisma";
import { canAccessProject, requireUser } from "@/lib/auth/guards";
import { getR2DownloadUrl } from "@/lib/storage/r2";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  const user = await requireUser();

  const { fileId } = await params;
  const forceDownload =
    new URL(request.url).searchParams.get("download") === "1";

  const file = await prisma.driveFile.findUnique({
    where: { id: fileId },
    select: { objectKey: true, name: true, projectId: true },
  });

  // A collaborator downloads only files of their projects; any other file
  // does not exist for them.
  if (!file || !(await canAccessProject(user, file.projectId))) {
    return new NextResponse("No encontrado", { status: 404 });
  }

  const url = await getR2DownloadUrl(
    file.objectKey,
    forceDownload ? { filename: file.name } : undefined,
  );

  return NextResponse.redirect(url);
}
