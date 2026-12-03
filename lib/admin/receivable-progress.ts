import type { Tone } from "@/components/admin/tone";
import { dayStartUtc, formatDateOnly } from "@/lib/admin/format";

/**
 * Where a milestone (Receivable) stands, as one phrase.
 *
 * The stored status and the invoice link are two separate facts ("Planificado"
 * + "Sin factura", "Facturado" + "Factura 001-…"); what the person wants to
 * know is the combination: still to invoice, invoiced and waiting for the
 * money, late, or collected. This folds them into one phase.
 */
export type ReceivablePhase =
  | "planned"
  | "invoiced"
  | "partial"
  | "overdue"
  | "paid"
  | "cancelled";

export const PHASE_LABEL: Record<ReceivablePhase, string> = {
  planned: "Por facturar",
  invoiced: "Facturado · por cobrar",
  partial: "Cobro parcial",
  overdue: "Vencido",
  paid: "Cobrado",
  cancelled: "Cancelado",
};

// Status colors are fixed across the panel (convenciones §5).
export const PHASE_TONE: Record<ReceivablePhase, Tone> = {
  planned: "zinc",
  invoiced: "blue",
  partial: "amber",
  overdue: "red",
  paid: "emerald",
  cancelled: "zinc",
};

type ReceivableLike = {
  amount: { toString(): string };
  paidAmount: { toString(): string };
  withheldAmount: { toString(): string };
  status: string;
  dueDate: Date | null;
  invoiceId?: string | null;
  invoice?: { id: string } | null;
  /** Most recent payment first; only the first is read. */
  payments?: Array<{ paidAt: Date }>;
};

const DAY_MS = 86_400_000;

export function describeReceivable(r: ReceivableLike, now = new Date()) {
  const amount = Number(r.amount);
  const paid = Number(r.paidAmount);
  const remaining = amount - paid - Number(r.withheldAmount);
  const hasInvoice = Boolean(r.invoice ?? r.invoiceId);

  // dueDate is a @db.Date (UTC midnight); compare against Ecuador's today in
  // the same form so a milestone due today is not late after 19:00 local.
  const today = dayStartUtc(now);
  const daysToDue = r.dueDate
    ? Math.round((r.dueDate.getTime() - today.getTime()) / DAY_MS)
    : null;

  let phase: ReceivablePhase;
  if (r.status === "CANCELLED") phase = "cancelled";
  else if (r.status === "PAID" || remaining <= 0) phase = "paid";
  else if (daysToDue !== null && daysToDue < 0) phase = "overdue";
  else if (paid > 0 || r.status === "PARTIALLY_PAID") phase = "partial";
  else if (hasInvoice || r.status === "INVOICED") phase = "invoiced";
  else phase = "planned";

  const lastPaidAt = r.payments?.[0]?.paidAt ?? null;

  let when: string;
  let whenUrgent = false;
  if (phase === "paid") {
    when = lastPaidAt ? `Cobrado el ${formatDateOnly(lastPaidAt)}` : "Cobrado";
  } else if (phase === "cancelled") {
    when = r.dueDate ? `Era para el ${formatDateOnly(r.dueDate)}` : "Sin fecha";
  } else if (!r.dueDate || daysToDue === null) {
    when = "Sin fecha esperada";
  } else if (daysToDue < 0) {
    const late = -daysToDue;
    when = `Esperado el ${formatDateOnly(r.dueDate)} · hace ${late} ${late === 1 ? "día" : "días"}`;
    whenUrgent = true;
  } else if (daysToDue === 0) {
    when = "Esperado hoy";
    whenUrgent = true;
  } else if (daysToDue <= 30) {
    when = `Esperado el ${formatDateOnly(r.dueDate)} · en ${daysToDue} ${daysToDue === 1 ? "día" : "días"}`;
  } else {
    when = `Esperado el ${formatDateOnly(r.dueDate)}`;
  }

  return {
    phase,
    label: PHASE_LABEL[phase],
    tone: PHASE_TONE[phase],
    amount,
    remaining: Math.max(remaining, 0),
    isOpen: phase !== "paid" && phase !== "cancelled",
    when,
    whenUrgent,
    hasDueDate: Boolean(r.dueDate),
  };
}
