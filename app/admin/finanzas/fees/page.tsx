import Link from "next/link";
import {
  AlertCircle,
  ArrowDownToLine,
  CalendarClock,
  Repeat,
  Server,
  TrendingUp,
} from "lucide-react";

import { FinanceTabs } from "@/components/admin/finance/finance-tabs";
import { FeeActiveSwitch, FeeDialog, GenerateFeesButton } from "@/components/admin/finance/fee-controls";
import { HitoRow } from "@/components/admin/finance/hito-row";
import { PaymentReceiptMenu } from "@/components/admin/dialogs/receipt-dialogs";
import { MonthPicker } from "@/components/admin/finance/month-picker";
import { ProjectAvatar } from "@/components/admin/entity-avatar";
import { IconTile, KpiCard, TONE_WASH } from "@/components/admin/tone";
import { fromCents } from "@/lib/admin/finance/money";
import { resolveMonth } from "@/lib/admin/finance/period";
import { formatCurrency, formatDateOnly } from "@/lib/admin/format";
import { getFeesPageData } from "@/lib/admin/queries/fees";
import { cn } from "@/lib/utils";

// Negative results read "−$15,00", not "$-15,00".
const money = (cents: number) =>
  cents < 0 ? `−${formatCurrency(fromCents(-cents))}` : formatCurrency(fromCents(cents));
const isoDay = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export default async function FeesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const params = await searchParams;
  const month = resolveMonth(params);
  const data = await getFeesPageData(month);
  const { totals } = data;
  const monthName = month.label.toLowerCase();
  const running = data.fees.filter((f) => f.active);
  const generated = totals.billedCents > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex items-center gap-3">
          <IconTile icon={Repeat} tone="blue" size="lg" className="max-sm:hidden" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Fees mensuales</h1>
            <p className="text-sm text-muted-foreground">
              Lo que pagan los proyectos alojados en VeegSoft y lo que cuesta la infraestructura.
            </p>
          </div>
        </div>
        <FeeDialog projects={data.projectsWithoutFee} defaultStartDate={month.current + "-01"} />
      </div>

      <FinanceTabs active="fees" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker value={month.key} current={month.current} />
        <GenerateFeesButton />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          icon={CalendarClock}
          tone="blue"
          label={`Fees de ${monthName}`}
          value={money(generated ? totals.billedCents : totals.expectedCents)}
          helper={
            generated
              ? `${running.length} fee(s) en curso`
              : "Previsto: aún sin cobros generados"
          }
        />
        <KpiCard
          icon={ArrowDownToLine}
          tone="emerald"
          label="Cobrado"
          value={money(totals.collectedCents)}
          helper={
            totals.billedCents
              ? `${Math.round((totals.settledCents / totals.billedCents) * 100)} % del mes`
              : "Sin cobros este mes"
          }
        />
        <KpiCard
          icon={AlertCircle}
          tone={totals.overdueCount ? "red" : "amber"}
          label="Por cobrar"
          value={money(totals.pendingCents)}
          helper={
            totals.overdueCount
              ? `${totals.overdueCount} vencido(s) · ${money(totals.overdueCents)}`
              : "Nada vencido"
          }
          href={totals.overdueCount ? "/admin/finanzas?estado=vencidos" : undefined}
          active={totals.overdueCount > 0}
        />
        <KpiCard
          icon={TrendingUp}
          tone={totals.marginCents >= 0 ? "emerald" : "red"}
          label="Margen"
          value={money(totals.marginCents)}
          helper={`Infra ${money(totals.infraCents)}${
            totals.marginRate !== null ? ` · ${totals.marginRate} %` : ""
          }`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0 rounded-2xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">Proyectos con fee</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cobro de {monthName}: pago, factura y comprobante desde su fila.
              </p>
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">
              {running.length} en curso
            </span>
          </div>

          {data.fees.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-sm text-muted-foreground">
              <Repeat className="size-8 opacity-25" />
              <p className="font-medium text-foreground">Aún no hay fees.</p>
              <p>
                Crea uno con «Nuevo fee»: cada mes aparecerá su cobro aquí y en Hitos.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {data.fees.map((fee) => (
                <div key={fee.id} className={cn("py-1", !fee.active && "opacity-70")}>
                  <div className="flex flex-wrap items-center gap-3 px-5 pt-3">
                    <ProjectAvatar name={fee.project.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/admin/proyectos/${fee.project.id}?tab=pagos`}
                        className="block truncate text-sm font-medium underline-offset-4 hover:underline"
                      >
                        {fee.project.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {[
                          fee.client?.name,
                          `día ${fee.dayOfMonth}`,
                          `desde ${formatDateOnly(fee.startDate)}`,
                          fee.endDate ? `hasta ${formatDateOnly(fee.endDate)}` : null,
                          fee.active ? null : "pausado",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">
                      {formatCurrency(fee.amount)}
                      <span className="text-xs font-normal text-muted-foreground"> /mes</span>
                    </p>
                    <FeeActiveSwitch
                      id={fee.id}
                      active={fee.active}
                      label={`Fee de ${fee.project.name} activo`}
                    />
                    <FeeDialog
                      defaultStartDate={month.current + "-01"}
                      fee={{
                        id: fee.id,
                        projectId: fee.project.id,
                        amount: fee.amount,
                        dayOfMonth: fee.dayOfMonth,
                        startDate: isoDay(fee.startDate) as string,
                        endDate: isoDay(fee.endDate),
                        concept: fee.concept,
                        notes: fee.notes,
                      }}
                    />
                  </div>
                  {fee.receivable ? (
                    <HitoRow
                      item={fee.receivable}
                      clients={data.clients}
                      projects={data.projects}
                      invoiceCtx={data.invoiceCtx}
                      extraActions={
                        fee.receivable.payments[0] && fee.receivable.client ? (
                          <PaymentReceiptMenu
                            payment={{
                              id: fee.receivable.payments[0].id,
                              folio: fee.receivable.payments[0].receiptFolio,
                              receivableTitle: fee.receivable.title,
                              clientName: fee.receivable.client.name,
                              clientEmail:
                                fee.receivable.client.billingEmail ?? fee.receivable.client.email,
                            }}
                          />
                        ) : null
                      }
                    />
                  ) : (
                    <p className="px-5 py-3 text-xs text-muted-foreground">
                      {fee.active
                        ? `Sin cobro de ${monthName}. Si ya corresponde, pulsa «Generar cobros».`
                        : `Sin cobro de ${monthName}.`}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className={cn("rounded-2xl border p-5", TONE_WASH[totals.marginCents >= 0 ? "emerald" : "red"])}>
            <p className="text-xs text-muted-foreground">Resultado de {monthName}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{money(totals.marginCents)}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {generated ? "Fees del mes" : "Fees previstos"}
                </dt>
                <dd className="tabular-nums">{money(totals.baseCents)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Infraestructura</dt>
                <dd className="tabular-nums">− {money(totals.infraCents)}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">
              Sin repartir por proyecto: el total de fees menos el total de servicios.
            </p>
          </section>

          <section className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold">Infraestructura</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Costo mensual por servicio.</p>
              </div>
              <Link href="/admin/egresos" className="text-xs text-muted-foreground hover:text-foreground">
                Plantillas
              </Link>
            </div>
            {data.infra.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                Marca una categoría de egresos como «Servicios de infraestructura» y crea sus
                plantillas recurrentes (Vercel, Neon…) para ver el costo aquí.
              </p>
            ) : (
              <div className="divide-y">
                {data.infra.map((s) => (
                  <div key={s.name} className="flex items-center gap-3 px-5 py-3">
                    <IconTile icon={Server} tone="blue" size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{s.items.join(" · ")}</p>
                    </div>
                    <p className="text-sm tabular-nums">{money(s.cents)}</p>
                  </div>
                ))}
                <div className="flex items-center justify-between bg-muted/40 px-5 py-2.5 text-sm font-medium">
                  <span>Total</span>
                  <span className="tabular-nums">{money(totals.infraCents)}</span>
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
