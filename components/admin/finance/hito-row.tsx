import Link from "next/link";
import {
  AlertCircle,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  FileText,
  Hourglass,
} from "lucide-react";

import { QuickInvoiceDialog } from "@/components/admin/dialogs/invoice-dialog";
import {
  ReceivableDialog,
  SinglePaymentDialog,
} from "@/components/admin/dialogs/receivable-dialog";
import { IconTile, TONE_TILE } from "@/components/admin/tone";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/admin/format";
import {
  describeReceivable,
  type ReceivablePhase,
} from "@/lib/admin/receivable-progress";
import { forReceivableDialog } from "@/lib/admin/serialize";
import { cn } from "@/lib/utils";

const PHASE_ICON: Record<ReceivablePhase, React.ElementType> = {
  planned: CircleDashed,
  invoiced: FileText,
  partial: Hourglass,
  overdue: AlertCircle,
  paid: CircleCheck,
  cancelled: CircleSlash,
};

export type HitoRowItem = {
  id: string;
  clientId: string;
  projectId: string | null;
  title: string;
  description: string | null;
  amount: { toString(): string };
  paidAmount: { toString(): string };
  withheldAmount: { toString(): string };
  dueDate: Date | null;
  status: string;
  client?: { id: string; name: string } | null;
  project?: { id: string; name: string } | null;
  invoice: { id: string; invoiceNumber: string | null; status: string } | null;
  payments?: Array<{ paidAt: Date }>;
};

/**
 * One milestone as a single row: what it is and when the money is expected on
 * the left, one status pill and the amount on the right, then the actions that
 * apply to where it stands (invoice it, see the invoice, collect, edit).
 */
export function HitoRow({
  item,
  clients,
  projects,
  invoiceCtx,
  showContext = false,
  extraActions,
}: {
  item: HitoRowItem;
  clients: { id: string; name: string }[];
  projects: { id: string; name: string }[];
  invoiceCtx: React.ComponentProps<typeof QuickInvoiceDialog>["clientsWithContext"];
  /** Show project and client in the meta line (lists that mix projects). */
  showContext?: boolean;
  /** More row actions, before «Editar» (e.g. the payment receipt). */
  extraActions?: React.ReactNode;
}) {
  const d = describeReceivable(item);
  const Icon = PHASE_ICON[d.phase];
  const partlyPaid = d.isOpen && d.remaining < d.amount;
  const context = showContext
    ? [item.project?.name, item.client?.name].filter(Boolean).join(" · ")
    : "";

  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:gap-4",
        d.phase === "cancelled" && "opacity-60",
      )}
    >
      {/* What and when */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <IconTile icon={Icon} tone={d.tone} size="sm" />
        <div className="min-w-0">
          <p
            className={cn(
              "truncate text-sm font-medium",
              d.phase === "cancelled" && "line-through",
            )}
          >
            {item.title}
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            {context ? <span className="truncate">{context}</span> : null}
            {context ? <span aria-hidden>·</span> : null}
            <span
              className={cn(
                d.whenUrgent && "font-medium text-red-600 dark:text-red-400",
                !d.hasDueDate && d.isOpen && "italic",
              )}
            >
              {d.when}
            </span>
            {item.invoice ? (
              <>
                <span aria-hidden>·</span>
                <Link
                  href={`/admin/facturas/${item.invoice.id}`}
                  className="tabular-nums underline-offset-2 hover:text-foreground hover:underline"
                >
                  Factura {item.invoice.invoiceNumber ?? "borrador"}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>

      {/* Status and amount */}
      <div className="flex items-center justify-between gap-4 pl-11 sm:justify-end sm:pl-0">
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
            TONE_TILE[d.tone],
          )}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {d.label}
        </span>
        <div className="w-28 shrink-0 text-right">
          <p className="text-sm font-semibold tabular-nums">
            {formatCurrency(d.amount.toFixed(2))}
          </p>
          {partlyPaid ? (
            <p className="text-xs tabular-nums text-amber-600 dark:text-amber-400">
              Faltan {formatCurrency(d.remaining.toFixed(2))}
            </p>
          ) : null}
          {Number(item.withheldAmount) > 0 ? (
            <p className="text-xs tabular-nums text-muted-foreground">
              Retenido {formatCurrency(item.withheldAmount.toString())}
            </p>
          ) : null}
        </div>
      </div>

      {/* Actions for where it stands */}
      <div className="flex shrink-0 items-center justify-end gap-1 pl-11 sm:w-52 sm:pl-0">
        {item.invoice ? (
          <Button asChild variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs">
            <Link href={`/admin/facturas/${item.invoice.id}`}>
              <FileText className="size-3" />
              Ver factura
            </Link>
          </Button>
        ) : d.isOpen ? (
          <QuickInvoiceDialog
            clientsWithContext={invoiceCtx}
            fixedClientId={item.clientId}
            fixedProjectId={item.projectId}
            fixedReceivableId={item.id}
            receivableTitle={item.title}
          />
        ) : null}
        {d.isOpen ? (
          <SinglePaymentDialog
            receivable={{
              id: item.id,
              title: item.title,
              amount: formatCurrency(item.amount.toString()),
              remaining: formatCurrency(d.remaining.toFixed(2)),
            }}
          />
        ) : null}
        {extraActions}
        <ReceivableDialog
          receivable={forReceivableDialog(item)}
          clients={clients}
          projects={projects}
          compact
        />
      </div>
    </div>
  );
}
