import { Suspense } from "react";
import { AlertCircle, ArrowDownToLine, Hourglass } from "lucide-react";

import {
  PaymentDialog,
  ReceivableDialog,
} from "@/components/admin/dialogs/receivable-dialog";
import { FilterPopover } from "@/components/admin/finance/filter-popover";
import { FinanceTabs } from "@/components/admin/finance/finance-tabs";
import { withAll } from "@/components/admin/finance/labels";
import { SegmentedLinks } from "@/components/admin/finance/segmented-links";
import { KpiCard } from "@/components/admin/finance/kpi-card";
import { HitosSection } from "@/components/admin/finance/hitos-section";
import { PagosSection } from "@/components/admin/finance/pagos-section";
import { ListGroupSkeleton, TableSkeleton } from "@/components/admin/skeletons";
import { getFinanceHeaderData } from "@/lib/admin/queries/finance";
import {
  parseReceivableView,
  type ReceivableScope,
  type ReceivableView,
} from "@/lib/admin/queries/receivables";
import { formatCurrency } from "@/lib/admin/format";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    tab?: string;
    section?: string;
    year?: string;
    estado?: string;
    cliente?: string;
    proyecto?: string;
  }>;
}) {
  const params = await searchParams;
  const { page: pageParam, section, year: yearParam } = params;

  const isPagosSection = section === "pagos";
  const view = parseReceivableView(params.estado, params.tab);
  // The client/project filter belongs to the Hitos list; the KPIs follow it.
  const scope: ReceivableScope = isPagosSection
    ? {}
    : {
        clientId: cleanId(params.cliente),
        projectId: cleanId(params.proyecto),
      };
  const filtered = Boolean(scope.clientId || scope.projectId);

  // Lightweight data for the header dialogs + summary cards.
  const {
    clients,
    projects,
    filterProjects,
    pendingForPayment,
    overdueCount,
    totalPending,
    totalCollected,
  } = await getFinanceHeaderData(scope);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Finanzas</h1>
          <p className="text-sm text-muted-foreground">
            Hitos de cobro, pagos parciales y cuentas por cobrar.
          </p>
        </div>
        <div className="flex gap-2">
          <PaymentDialog
            receivables={pendingForPayment.map((r) => ({
              id: r.id,
              title: r.title,
              project: r.project,
              client: r.client,
            }))}
          />
          <ReceivableDialog
            clients={clients}
            projects={projects}
            mode="create"
          />
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
        <KpiCard
          icon={Hourglass}
          tone="amber"
          label="Por cobrar"
          value={formatCurrency(totalPending.toFixed(2))}
          info="Saldo pendiente de los hitos activos, ya descontadas las retenciones aplicadas."
          footer={
            <span className="text-xs text-muted-foreground">
              {filtered ? "Del cliente o proyecto filtrado" : "Saldo en hitos activos"}
            </span>
          }
        />
        <KpiCard
          icon={ArrowDownToLine}
          tone="blue"
          label="Total cobrado"
          value={formatCurrency(totalCollected.toFixed(2))}
          info="Suma de todos los pagos de clientes registrados."
          footer={
            <span className="text-xs text-muted-foreground">
              {filtered ? "Del cliente o proyecto filtrado" : "Histórico de pagos"}
            </span>
          }
        />
        <KpiCard
          icon={AlertCircle}
          tone={overdueCount > 0 ? "rose" : "slate"}
          label="Vencidos"
          value={String(overdueCount)}
          href={hitosHref(params, { estado: "vencidos" })}
          footer={
            <span className="text-xs text-muted-foreground">
              Hitos con fecha pasada
            </span>
          }
        />
      </div>

      {/* Section tabs */}
      <FinanceTabs active={isPagosSection ? "pagos" : "hitos"} />

      {/* Active section — streamed with a skeleton on every tab/filter change */}
      {isPagosSection ? (
        <Suspense
          key={`pagos-${yearParam ?? ""}`}
          fallback={<ListGroupSkeleton groups={2} rowsPerGroup={4} />}
        >
          <PagosSection yearParam={yearParam} />
        </Suspense>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedLinks
              label="Vista"
              items={VIEWS.map((v) => ({
                key: v.key,
                label: v.label,
                active: view === v.key,
                href: hitosHref(params, { estado: v.key }),
              }))}
            />
            <FilterPopover
              fields={[
                {
                  name: "cliente",
                  label: "Cliente",
                  value: scope.clientId,
                  options: withAll(
                    "Todos",
                    clients.map((c) => ({ value: c.id, label: c.name })),
                  ),
                },
                {
                  name: "proyecto",
                  label: "Proyecto",
                  value: scope.projectId,
                  options: withAll("Todos", [
                    { value: "none", label: "Sin proyecto" },
                    ...filterProjects
                      // With a client chosen, only that client's projects.
                      .filter((p) => !scope.clientId || p.clientId === scope.clientId)
                      .map((p) => ({
                        value: p.id,
                        label: p.client ? `${p.name} · ${p.client.name}` : p.name,
                      })),
                  ]),
                },
              ]}
            />
          </div>
          <Suspense
            key={`hitos-${view}-${scope.clientId ?? ""}-${scope.projectId ?? ""}-${pageParam ?? "1"}`}
            fallback={<TableSkeleton rows={8} cols={7} />}
          >
            <HitosSection pageParam={pageParam} view={view} scope={scope} />
          </Suspense>
        </div>
      )}
    </div>
  );
}

const VIEWS: Array<{ key: ReceivableView; label: string }> = [
  { key: "pendientes", label: "Por cobrar" },
  { key: "por-facturar", label: "Por facturar" },
  { key: "vencidos", label: "Vencidos" },
  { key: "todos", label: "Todos" },
];

function cleanId(value?: string) {
  return value && value !== "all" ? value : undefined;
}

/** Hitos URL keeping the client/project filter; resets the page. */
function hitosHref(
  params: { cliente?: string; proyecto?: string },
  next: { estado: ReceivableView },
) {
  const search = new URLSearchParams();
  if (next.estado !== "pendientes") search.set("estado", next.estado);
  if (cleanId(params.cliente)) search.set("cliente", params.cliente!);
  if (cleanId(params.proyecto)) search.set("proyecto", params.proyecto!);
  const query = search.toString();
  return query ? `/admin/finanzas?${query}` : "/admin/finanzas";
}
