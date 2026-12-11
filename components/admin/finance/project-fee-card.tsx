import Link from "next/link";
import { Repeat } from "lucide-react";

import { FeeActiveSwitch, FeeDialog } from "@/components/admin/finance/fee-controls";
import { IconTile } from "@/components/admin/tone";
import { formatCurrency, formatDateOnly } from "@/lib/admin/format";

type Fee = {
  id: string;
  amount: { toString(): string };
  dayOfMonth: number;
  startDate: Date;
  endDate: Date | null;
  active: boolean;
  concept: string | null;
  notes: string | null;
};

const isoDay = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** The project's monthly fee, on top of its milestones. */
export function ProjectFeeCard({
  projectId,
  fee,
  hasClient,
  defaultStartDate,
}: {
  projectId: string;
  fee: Fee | null;
  hasClient: boolean;
  defaultStartDate: string;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center">
      <IconTile icon={Repeat} tone="blue" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">Fee mensual</p>
        {fee ? (
          <>
            <p className="text-2xl font-semibold tabular-nums">
              {formatCurrency(fee.amount.toString())}
              <span className="text-sm font-normal text-muted-foreground"> /mes</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {[
                `Cobro el día ${fee.dayOfMonth}`,
                `desde ${formatDateOnly(fee.startDate)}`,
                fee.endDate ? `hasta ${formatDateOnly(fee.endDate)}` : null,
                fee.active ? null : "pausado",
              ]
                .filter(Boolean)
                .join(" · ")}
              {" · "}
              <Link href="/admin/finanzas/fees" className="hover:text-foreground hover:underline">
                Ver todos los fees
              </Link>
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {hasClient
              ? "Sin fee. Si VeegSoft aloja este proyecto, agrégale su fee: el cobro de cada mes aparecerá en Hitos."
              : "Asigna un cliente al proyecto para poder cobrarle un fee mensual."}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        {fee ? (
          <>
            <FeeActiveSwitch id={fee.id} active={fee.active} label="Fee activo" />
            <FeeDialog
              defaultStartDate={defaultStartDate}
              fee={{
                id: fee.id,
                projectId,
                amount: fee.amount.toString(),
                dayOfMonth: fee.dayOfMonth,
                startDate: isoDay(fee.startDate) as string,
                endDate: isoDay(fee.endDate),
                concept: fee.concept,
                notes: fee.notes,
              }}
            />
          </>
        ) : hasClient ? (
          <FeeDialog fixedProjectId={projectId} defaultStartDate={defaultStartDate} />
        ) : null}
      </div>
    </section>
  );
}
