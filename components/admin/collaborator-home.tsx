import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckSquare,
  Video,
} from "lucide-react";

import { getCollaboratorHome } from "@/lib/admin/queries/collaborator";
import type { CurrentUser } from "@/lib/auth/guards";
import { formatDate, formatDateOnly, timeInAppZone } from "@/lib/admin/format";
import { ProjectAvatar } from "@/components/admin/entity-avatar";
import { StatusBadge } from "@/components/admin/status-badge";
import { TaskCheckbox } from "@/components/admin/task-checkbox";
import { IconTile, KpiCard } from "@/components/admin/tone";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const PRIORITY_DOT: Record<string, string> = {
  URGENT: "bg-red-500",
  HIGH: "bg-orange-500",
  MEDIUM: "bg-blue-500",
  LOW: "bg-zinc-400",
};

function CardHeader({
  title,
  subtitle,
  href,
  linkLabel,
}: {
  title: string;
  subtitle: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between border-b px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {href ? (
        <Link
          href={href}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          {linkLabel}
          <ArrowRight className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

/** Home of a collaborator: their projects, tasks and meetings. No money. */
export async function CollaboratorHome({ user }: { user: CurrentUser }) {
  const data = await getCollaboratorHome(user);
  const firstName = (user.name ?? user.email).split(/\s+/)[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hola, {firstName}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Tus proyectos, tareas y reuniones de hoy.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          icon={BriefcaseBusiness}
          tone="emerald"
          label="Mis proyectos"
          value={String(data.projects.length)}
          helper="Activos o en pausa"
          href="/admin/proyectos"
        />
        <KpiCard
          icon={CheckSquare}
          tone="violet"
          label="Tareas abiertas"
          value={String(data.openCount)}
          helper={`${data.mineCount} asignadas a ti`}
          href="/admin/tareas"
        />
        <KpiCard
          icon={AlertTriangle}
          tone={data.overdueCount ? "red" : "zinc"}
          label="Vencidas"
          value={String(data.overdueCount)}
          helper={data.overdueCount ? "Revisa sus fechas" : "Todo al día"}
          href="/admin/tareas"
          active={data.overdueCount > 0}
        />
        <KpiCard
          icon={CalendarDays}
          tone="blue"
          label="Próximas reuniones"
          value={String(data.meetings.length)}
          helper={
            data.meetings[0]
              ? formatDate(data.meetings[0].startsAt)
              : "Sin reuniones agendadas"
          }
          href="/admin/reuniones"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="rounded-2xl border bg-card">
          <CardHeader
            title="Tareas pendientes"
            subtitle="Primero las tuyas, luego las del equipo, por fecha."
            href="/admin/tareas"
            linkLabel="Ver todas"
          />
          {data.tasks.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-12 text-center text-sm text-muted-foreground">
              <CheckSquare className="size-8 opacity-25" />
              <p>No hay tareas abiertas en tus proyectos.</p>
              <p className="text-xs">Crea una desde la ficha de un proyecto.</p>
            </div>
          ) : (
            <div className="divide-y">
              {data.tasks.map((task) => {
                const overdue = task.dueDate && task.dueDate < data.today;
                return (
                  <div key={task.id} className="flex items-center gap-3 px-5 py-3.5">
                    <TaskCheckbox id={task.id} done={false} />
                    <span
                      className={cn("size-1.5 shrink-0 rounded-full", PRIORITY_DOT[task.priority])}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{task.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        <Link
                          href={`/admin/proyectos/${task.project.id}`}
                          className="hover:text-foreground hover:underline"
                        >
                          {task.project.name}
                        </Link>
                        {task.assigneeId === user.id ? " · Tuya" : ""}
                      </p>
                    </div>
                    {task.dueDate ? (
                      <span
                        className={cn(
                          "shrink-0 text-xs tabular-nums",
                          overdue ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
                        )}
                      >
                        {formatDateOnly(task.dueDate)}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border bg-card">
          <CardHeader
            title="Próximas reuniones"
            subtitle="De tus proyectos."
            href="/admin/reuniones"
            linkLabel="Calendario"
          />
          {data.meetings.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              Nada agendado. Las reuniones de tus proyectos aparecerán aquí.
            </p>
          ) : (
            <div className="divide-y">
              {data.meetings.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-5 py-3.5">
                  <IconTile icon={CalendarDays} tone="blue" size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatDate(m.startsAt)} – {timeInAppZone(m.endsAt)}
                      {m.project ? ` · ${m.project.name}` : ""}
                    </p>
                  </div>
                  {m.meetLink ? (
                    <a
                      href={m.meetLink}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Abrir videollamada"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full border text-muted-foreground hover:text-foreground"
                    >
                      <Video className="size-4" />
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border bg-card">
        <CardHeader
          title="Mis proyectos"
          subtitle="Avance según tareas completadas."
          href="/admin/proyectos"
          linkLabel="Ver todos"
        />
        {data.projects.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            Aún no tienes proyectos asignados. Cuando el administrador te asigne uno, aparecerá aquí.
          </p>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.projects.map((p) => {
              const progress = p.total ? Math.round((p.done / p.total) * 100) : 0;
              return (
                <Link
                  key={p.id}
                  href={`/admin/proyectos/${p.id}`}
                  className="flex flex-col gap-3 rounded-xl bg-muted/40 px-4 py-3.5 transition-colors hover:bg-accent/60"
                >
                  <div className="flex items-center gap-3">
                    <ProjectAvatar name={p.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.clientName ?? "Sin cliente"}
                      </p>
                    </div>
                    <StatusBadge value={p.status} />
                  </div>
                  <div className="flex items-center gap-2">
                    <Progress value={progress} className="h-1.5 flex-1" />
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {p.done}/{p.total}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
