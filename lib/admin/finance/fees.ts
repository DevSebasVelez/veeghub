// Monthly fees of hosted projects: which periods are due, the milestone
// title, and the month's margin. Pure, so it is tested without a database.

import { duePeriods, type DuePeriod } from "@/lib/admin/finance/recurrence";
import { monthLabel } from "@/lib/admin/finance/month";
import { toCents, type MoneyInput } from "@/lib/admin/finance/money";

/**
 * At most this many periods are created at once, so a fee whose start date
 * is far back (or a cron that was down) does not flood the receivables.
 */
export const FEE_BACKFILL_LIMIT = 3;

export type FeeTemplate = {
  dayOfMonth: number;
  startDate: Date;
  endDate: Date | null;
};

/** Periods of the fee due up to the end of `today`'s month, oldest first. */
export function feeDuePeriods(fee: FeeTemplate, today: Date): DuePeriod[] {
  return duePeriods({ ...fee, frequency: "MONTHLY" }, today, FEE_BACKFILL_LIMIT);
}

/** Milestone title: «Fee mensual · Diciembre 2026». */
export function feeTitle(concept: string | null | undefined, period: string) {
  return `${concept?.trim() || "Fee mensual"} · ${monthLabel(period)}`;
}

/** Monthly cost of a recurring expense: yearly ones count one twelfth. */
export function monthlyCents(amount: MoneyInput, frequency: string) {
  const cents = toCents(amount);
  return frequency === "YEARLY" ? Math.round(cents / 12) : cents;
}

/** Whether a template with these dates runs at some point of the month. */
export function activeInMonth(
  template: { startDate: Date; endDate: Date | null },
  month: { from: Date; to: Date },
) {
  return (
    template.startDate.getTime() <= month.to.getTime() &&
    (!template.endDate || template.endDate.getTime() >= month.from.getTime())
  );
}

/**
 * The month's result: what the fees bring in minus what the services cost.
 * No proration per project (decision of 2026-12-10): one global figure.
 */
export function feeMargin(feesCents: number, infraCents: number) {
  const marginCents = feesCents - infraCents;
  return {
    marginCents,
    /** Share of the fees left after infrastructure, 0–100; null without fees. */
    marginRate: feesCents > 0 ? Math.round((marginCents / feesCents) * 1000) / 10 : null,
  };
}
