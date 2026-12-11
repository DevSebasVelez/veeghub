import { CalendarDays, Video } from "lucide-react";

import { MeetingDialog } from "@/components/admin/dialogs/meeting-dialog";
import type { EntityOption } from "@/components/admin/dialogs/_base";
import { StatusBadge } from "@/components/admin/status-badge";
import { IconTile } from "@/components/admin/tone";
import { formatDate, timeInAppZone } from "@/lib/admin/format";

type Meeting = {
  id: string;
  title: string;
  clientId: string | null;
  projectId: string | null;
  startsAt: string;
  endsAt: string;
  meetLink: string | null;
  notes: string | null;
  status: string;
};

/** The project's meetings, newest first, in the ficha. */
export function ProjectMeetingsPanel({
  projectId,
  meetings,
  clients,
  hideClient,
}: {
  projectId: string;
  meetings: Meeting[];
  clients: EntityOption[];
  hideClient: boolean;
}) {
  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">Reuniones</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Llamadas y revisiones de este proyecto.
          </p>
        </div>
        <MeetingDialog
          mode="create"
          clients={clients}
          fixedProjectId={projectId}
          hideClient={hideClient}
        />
      </div>
      {meetings.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-12 text-center text-sm text-muted-foreground">
          <CalendarDays className="size-8 opacity-25" />
          <p>Sin reuniones de este proyecto.</p>
          <p className="text-xs">Agenda una con «Nueva reunión» y aparecerá aquí y en el calendario.</p>
        </div>
      ) : (
        <div className="divide-y">
          {meetings.map((m) => (
            <div key={m.id} className="group flex items-center gap-3 px-5 py-3.5">
              <IconTile icon={CalendarDays} tone="blue" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(m.startsAt)} – {timeInAppZone(m.endsAt)}
                  {m.notes ? ` · ${m.notes.slice(0, 80)}` : ""}
                </p>
              </div>
              <StatusBadge value={m.status} />
              {m.meetLink ? (
                <a
                  href={m.meetLink}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Abrir videollamada"
                  className="flex size-8 items-center justify-center rounded-full border text-muted-foreground hover:text-foreground"
                >
                  <Video className="size-4" />
                </a>
              ) : null}
              <div className="transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                <MeetingDialog
                  meeting={m}
                  clients={clients}
                  fixedProjectId={projectId}
                  hideClient={hideClient}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
