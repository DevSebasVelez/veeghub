"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { toast } from "sonner";

import { setProjectMembers } from "@/lib/admin/actions/users/actions";
import { unwrap } from "@/lib/admin/actions/types";
import { UserAvatar } from "@/components/admin/entity-avatar";
import { DialogSubmitFooter } from "@/components/admin/dialogs/_base";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Person = { id: string; name: string; active: boolean };

/**
 * Who works on the project, under its title. Admins see every project, so
 * only collaborators are listed; the admin assigns them from here.
 */
export function ProjectTeam({
  projectId,
  members,
  candidates,
  editable,
}: {
  projectId: string;
  members: Person[];
  candidates: Person[];
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);

  if (!editable && members.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1.5">
      <span className="text-xs text-muted-foreground">Equipo</span>
      {members.length ? (
        <div className="flex -space-x-1.5">
          {members.map((m) => (
            <UserAvatar
              key={m.id}
              name={m.name}
              size="sm"
              className="size-7 ring-2 ring-background"
            />
          ))}
        </div>
      ) : null}
      <span className="text-xs text-foreground">
        {members.length
          ? members.map((m) => m.name).join(", ")
          : "Solo administradores"}
      </span>
      {editable ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 rounded-full px-2.5 text-xs"
            onClick={() => setOpen(true)}
          >
            <Users className="size-3.5" />
            Asignar
          </Button>
          <TeamDialog
            key={open ? "open" : "closed"}
            open={open}
            onOpenChange={setOpen}
            projectId={projectId}
            members={members}
            candidates={candidates}
          />
        </>
      ) : null}
    </div>
  );
}

function TeamDialog({
  open,
  onOpenChange,
  projectId,
  members,
  candidates,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  members: Person[];
  candidates: Person[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(() => new Set(members.map((m) => m.id)));
  const [saving, setSaving] = useState(false);

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      unwrap(await setProjectMembers(projectId, [...selected]));
      onOpenChange(false);
      router.refresh();
      toast.success("Equipo actualizado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Equipo del proyecto</DialogTitle>
          <DialogDescription>
            Los colaboradores marcados ven este proyecto: tareas, notas, archivos,
            credenciales y reuniones. Nunca cobros ni egresos.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          {candidates.length === 0 ? (
            <p className="rounded-xl bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
              Aún no hay colaboradores. Créalos en Recursos › Usuarios.
            </p>
          ) : (
            <div className="divide-y rounded-xl border">
              {candidates.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-muted/30"
                >
                  <Checkbox
                    checked={selected.has(c.id)}
                    onCheckedChange={(v) => toggle(c.id, v === true)}
                  />
                  <UserAvatar name={c.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {c.name}
                  </span>
                  {!c.active ? (
                    <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      Inactivo
                    </span>
                  ) : null}
                </label>
              ))}
            </div>
          )}
          <DialogSubmitFooter submitLabel="Guardar" saving={saving} disabled={!candidates.length} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
