import { UserRound } from "lucide-react";

import { requireUser } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { ChangePasswordForm } from "@/components/admin/change-password-form";
import { UserAvatar } from "@/components/admin/entity-avatar";
import { IconTile } from "@/components/admin/tone";

export default async function AccountPage() {
  const user = await requireUser();
  const name = user.name ?? user.email;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <IconTile icon={UserRound} tone="indigo" size="lg" className="max-sm:hidden" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
          <p className="text-sm text-muted-foreground">Tus datos de acceso a VeegHub.</p>
        </div>
      </div>

      <section className="flex items-center gap-4 rounded-2xl border bg-card p-5">
        <UserAvatar name={name} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">{name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</p>
        </div>
      </section>

      <section className="rounded-2xl border bg-card">
        <div className="border-b px-5 py-4">
          <h2 className="text-sm font-semibold">Contraseña</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Mínimo 10 caracteres. Si te dieron una temporal, cámbiala aquí.
          </p>
        </div>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
