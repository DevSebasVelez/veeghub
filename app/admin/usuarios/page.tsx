import { ShieldCheck, UserCog, UserRound, UserX } from "lucide-react";

import { requireAdmin } from "@/lib/auth/guards";
import prisma from "@/lib/db/prisma";
import { dayStartUtc, formatDateOnly } from "@/lib/admin/format";
import { ResetPasswordDialog, UserDialog } from "@/components/admin/dialogs/user-dialog";
import { UserAvatar } from "@/components/admin/entity-avatar";
import { StatusBadge } from "@/components/admin/status-badge";
import { IconTile, KpiCard } from "@/components/admin/tone";

export default async function UsersPage() {
  const me = await requireAdmin();

  const [users, projects] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        projects: {
          orderBy: { project: { name: "asc" } },
          select: { project: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.project.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const admins = users.filter((u) => u.role === "ADMIN" && u.active).length;
  const collaborators = users.filter((u) => u.role === "COLLABORATOR" && u.active).length;
  const inactive = users.filter((u) => !u.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <IconTile icon={UserCog} tone="indigo" size="lg" className="max-sm:hidden" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
            <p className="text-sm text-muted-foreground">
              Quién entra a VeegHub, con qué rol y qué proyectos ve.
            </p>
          </div>
        </div>
        <UserDialog projects={projects} />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <KpiCard icon={ShieldCheck} tone="violet" label="Administradores" value={String(admins)} helper="Todo el panel" />
        <KpiCard icon={UserRound} tone="sky" label="Colaboradores" value={String(collaborators)} helper="Solo proyectos asignados" />
        <KpiCard icon={UserX} tone="zinc" label="Inactivos" value={String(inactive)} helper="Sin acceso" className="max-xl:col-span-2" />
      </div>

      <section className="rounded-2xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Equipo</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Los colaboradores ven tareas, notas, archivos, credenciales y reuniones de sus proyectos.
            </p>
          </div>
        </div>
        <div className="divide-y">
          {users.map((u) => {
            const name = u.name ?? u.email;
            const isSelf = u.id === me.id;
            return (
              <div key={u.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <UserAvatar name={name} size="sm" className={u.active ? undefined : "opacity-50"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {name}
                      {isSelf ? <span className="font-normal text-muted-foreground"> · tú</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {u.email} · desde {formatDateOnly(dayStartUtc(u.createdAt))}
                    </p>
                    {u.role === "COLLABORATOR" ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {u.projects.length ? (
                          u.projects.map(({ project }) => (
                            <span
                              key={project.id}
                              className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                            >
                              {project.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-amber-700 dark:text-amber-300">
                            Sin proyectos asignados
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  {!u.active ? <StatusBadge value="INACTIVE" /> : null}
                  <StatusBadge value={u.role} />
                  <ResetPasswordDialog userId={u.id} name={name} />
                  <UserDialog
                    projects={projects}
                    isSelf={isSelf}
                    user={{
                      id: u.id,
                      name: u.name,
                      email: u.email,
                      role: u.role,
                      active: u.active,
                      projectIds: u.projects.map((p) => p.project.id),
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
