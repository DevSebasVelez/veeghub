"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";

import {
  createUser,
  resetUserPassword,
  updateUser,
} from "@/lib/admin/actions/users/actions";
import { unwrap } from "@/lib/admin/actions/types";
import {
  CreateTrigger,
  DialogSubmitFooter,
  EditTrigger,
  type EntityOption,
} from "@/components/admin/dialogs/_base";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type UserForDialog = {
  id: string;
  name: string | null;
  email: string;
  role: "ADMIN" | "COLLABORATOR";
  active: boolean;
  projectIds: string[];
};

const ROLE_CHOICES = [
  {
    value: "COLLABORATOR" as const,
    label: "Colaborador",
    hint: "Solo sus proyectos asignados. Sin cobros, facturas ni egresos.",
    icon: UserRound,
  },
  {
    value: "ADMIN" as const,
    label: "Administrador",
    hint: "Todo el panel, incluidas finanzas y usuarios.",
    icon: ShieldCheck,
  },
];

export function UserDialog({
  user,
  projects,
  isSelf = false,
}: {
  user?: UserForDialog;
  projects: EntityOption[];
  /** Your own row: role and active cannot change (you would lock yourself out). */
  isSelf?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [role, setRole] = useState<UserForDialog["role"]>(user?.role ?? "COLLABORATOR");
  const [active, setActive] = useState(user?.active ?? true);
  const [selected, setSelected] = useState(() => new Set(user?.projectIds ?? []));

  function reset() {
    setRole(user?.role ?? "COLLABORATOR");
    setActive(user?.active ?? true);
    setSelected(new Set(user?.projectIds ?? []));
  }

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const formData = new FormData(event.currentTarget);
    formData.set("role", role);
    formData.set("active", active ? "true" : "false");
    formData.set("projectIds", [...selected].join(","));

    setSaving(true);
    try {
      unwrap(user ? await updateUser(user.id, formData) : await createUser(formData));
      setOpen(false);
      router.refresh();
      toast.success(user ? "Usuario actualizado." : "Usuario creado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        {user ? <EditTrigger /> : <CreateTrigger label="Nuevo usuario" />}
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{user ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
          <DialogDescription>
            {user
              ? "Cambia sus datos, su rol o los proyectos que ve."
              : "Crea el acceso y comparte la contraseña temporal por un canal privado. Podrá cambiarla en «Mi cuenta»."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <FieldGroup>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>Nombre</FieldLabel>
                <Input name="name" defaultValue={user?.name ?? ""} required />
              </Field>
              <Field>
                <FieldLabel>Correo</FieldLabel>
                <Input
                  name="email"
                  type="email"
                  autoComplete="off"
                  defaultValue={user?.email ?? ""}
                  required
                />
              </Field>
            </div>
            {user ? null : (
              <Field>
                <FieldLabel>Contraseña temporal</FieldLabel>
                <Input
                  name="password"
                  type="text"
                  autoComplete="new-password"
                  minLength={10}
                  placeholder="Mínimo 10 caracteres"
                  required
                />
              </Field>
            )}

            <Field>
              <FieldLabel>Rol</FieldLabel>
              <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
                {ROLE_CHOICES.map((choice) => {
                  const Icon = choice.icon;
                  const checked = role === choice.value;
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      disabled={isSelf}
                      onClick={() => setRole(choice.value)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        checked ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/40",
                      )}
                    >
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span>
                        <span className="block text-sm font-medium">{choice.label}</span>
                        <span className="block text-xs text-muted-foreground">{choice.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Field>

            {role === "COLLABORATOR" ? (
              <Field>
                <FieldLabel>
                  Proyectos asignados{" "}
                  <span className="font-normal text-muted-foreground">· {selected.size}</span>
                </FieldLabel>
                {projects.length === 0 ? (
                  <p className="rounded-xl bg-muted/40 px-4 py-4 text-sm text-muted-foreground">
                    Aún no hay proyectos.
                  </p>
                ) : (
                  <div className="max-h-56 divide-y overflow-y-auto rounded-xl border">
                    {projects.map((p) => (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/30"
                      >
                        <Checkbox
                          checked={selected.has(p.id)}
                          onCheckedChange={(v) => toggle(p.id, v === true)}
                        />
                        <span className="truncate">{p.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </Field>
            ) : null}

            <label className="flex items-center justify-between gap-4 rounded-xl bg-muted/40 px-4 py-3">
              <span>
                <span className="block text-sm font-medium">Acceso activo</span>
                <span className="block text-xs text-muted-foreground">
                  Desactivado no puede entrar y su sesión abierta deja de funcionar.
                </span>
              </span>
              <Switch checked={active} onCheckedChange={setActive} disabled={isSelf} />
            </label>
          </FieldGroup>
          <DialogSubmitFooter submitLabel={user ? "Guardar" : "Crear usuario"} saving={saving} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ResetPasswordDialog({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      unwrap(await resetUserPassword(userId, new FormData(event.currentTarget)));
      setOpen(false);
      toast.success("Contraseña restablecida.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8 rounded-full"
          aria-label={`Restablecer contraseña de ${name}`}
        >
          <KeyRound className="size-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Restablecer contraseña</DialogTitle>
          <DialogDescription>
            Nueva contraseña temporal para {name}. Compártela por un canal privado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field>
            <FieldLabel>Nueva contraseña</FieldLabel>
            <Input
              name="password"
              type="text"
              autoComplete="new-password"
              minLength={10}
              placeholder="Mínimo 10 caracteres"
              required
            />
          </Field>
          <DialogSubmitFooter submitLabel="Restablecer" saving={saving} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
