"use client";

import { type FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";

import {
  createProjectFee,
  generateFeesNow,
  setProjectFeeActive,
  updateProjectFee,
} from "@/lib/admin/actions/fees/actions";
import { unwrap } from "@/lib/admin/actions/types";
import {
  CreateTrigger,
  DialogSubmitFooter,
  EditTrigger,
  type EntityOption,
} from "@/components/admin/dialogs/_base";
import { DatePickerField } from "@/components/admin/date-picker-field";
import { FormSelect } from "@/components/admin/form-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export type FeeForDialog = {
  id: string;
  projectId: string;
  amount: string;
  dayOfMonth: number;
  /** yyyy-MM-dd */
  startDate: string;
  endDate: string | null;
  concept: string | null;
  notes: string | null;
};

export function FeeDialog({
  fee,
  projects = [],
  fixedProjectId,
  defaultStartDate,
  trigger,
}: {
  fee?: FeeForDialog;
  /** Projects that can get a fee (with a client, no running fee). */
  projects?: EntityOption[];
  fixedProjectId?: string;
  /** yyyy-MM-dd: first day of the current month. */
  defaultStartDate: string;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const projectId = fee?.projectId ?? fixedProjectId;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const formData = new FormData(event.currentTarget);
      unwrap(fee ? await updateProjectFee(fee.id, formData) : await createProjectFee(formData));
      setOpen(false);
      router.refresh();
      toast.success(fee ? "Fee actualizado." : "Fee creado. El cobro del mes ya está en Hitos.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (fee ? <EditTrigger /> : <CreateTrigger label="Nuevo fee" />)}
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{fee ? "Editar fee mensual" : "Nuevo fee mensual"}</DialogTitle>
          <DialogDescription>
            Cada mes se crea un hito con este monto y fecha de cobro. Los hitos ya creados no
            cambian si editas el fee.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <FieldGroup>
            {projectId ? (
              <input type="hidden" name="projectId" value={projectId} />
            ) : (
              <Field>
                <FieldLabel>Proyecto</FieldLabel>
                <FormSelect
                  name="projectId"
                  defaultValue={projects[0]?.id}
                  placeholder="Proyecto con cliente"
                  options={projects.map((p) => ({ value: p.id, label: p.name }))}
                />
                <FieldDescription>
                  Solo proyectos con cliente y sin un fee en curso.
                </FieldDescription>
              </Field>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>Monto mensual (USD)</FieldLabel>
                <Input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue={fee?.amount ?? ""}
                  placeholder="40.00"
                  required
                />
              </Field>
              <Field>
                <FieldLabel>Día de cobro</FieldLabel>
                <Input
                  name="dayOfMonth"
                  type="number"
                  min="1"
                  max="28"
                  step="1"
                  defaultValue={fee?.dayOfMonth ?? 5}
                  required
                />
                <FieldDescription>Del 1 al 28.</FieldDescription>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>Desde</FieldLabel>
                <DatePickerField name="startDate" defaultValue={fee?.startDate ?? defaultStartDate} />
                <FieldDescription>El primer cobro es el de ese mes.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel>Hasta</FieldLabel>
                <DatePickerField name="endDate" defaultValue={fee?.endDate} />
                <FieldDescription>Vacío mientras siga el servicio.</FieldDescription>
              </Field>
            </div>
            <Field>
              <FieldLabel>Concepto</FieldLabel>
              <Input
                name="concept"
                defaultValue={fee?.concept ?? ""}
                placeholder="Fee mensual"
              />
              <FieldDescription>
                Título del hito y de la factura, seguido del mes: «Fee mensual · Enero 2027».
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel>Notas</FieldLabel>
              <Textarea
                name="notes"
                rows={2}
                defaultValue={fee?.notes ?? ""}
                placeholder="Qué cubre: hosting, base de datos, correo, soporte menor…"
              />
            </Field>
          </FieldGroup>
          <DialogSubmitFooter submitLabel={fee ? "Guardar" : "Crear fee"} saving={saving} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GenerateFeesButton({ primary = false }: { primary?: boolean }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <Button
      type="button"
      size="sm"
      variant={primary ? "default" : "outline"}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await generateFeesNow();
          if (!result.ok) {
            toast.error(result.error ?? "No se pudo generar.");
            return;
          }
          toast.success(result.message ?? "Listo.");
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Repeat className="size-3.5" />}
      Generar cobros
    </Button>
  );
}

export function FeeActiveSwitch({ id, active, label }: { id: string; active: boolean; label: string }) {
  const [checked, setChecked] = useState(active);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label={label}
      onCheckedChange={(value) => {
        setChecked(value);
        startTransition(async () => {
          const result = await setProjectFeeActive(id, value);
          if (!result.ok) {
            setChecked(!value);
            toast.error(result.error ?? "No se pudo actualizar.");
            return;
          }
          toast.success(value ? "Fee activo." : "Fee pausado: no se generarán más cobros.");
          router.refresh();
        });
      }}
    />
  );
}
