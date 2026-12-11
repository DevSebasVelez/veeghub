"use client";

import { type FormEvent, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { changeOwnPassword } from "@/lib/admin/actions/users/actions";
import { unwrap } from "@/lib/admin/actions/types";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function ChangePasswordForm() {
  const form = useRef<HTMLFormElement>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      unwrap(await changeOwnPassword(new FormData(event.currentTarget)));
      form.current?.reset();
      toast.success("Contraseña actualizada.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form ref={form} onSubmit={handleSubmit} className="space-y-4 p-5">
      <FieldGroup>
        <Field>
          <FieldLabel>Contraseña actual</FieldLabel>
          <Input name="currentPassword" type="password" autoComplete="current-password" required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel>Nueva contraseña</FieldLabel>
            <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
          </Field>
          <Field>
            <FieldLabel>Repítela</FieldLabel>
            <Input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
          </Field>
        </div>
      </FieldGroup>
      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Cambiar contraseña
        </Button>
      </div>
    </form>
  );
}
