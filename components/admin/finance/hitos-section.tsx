import { HitoRow } from "@/components/admin/finance/hito-row";
import { Pagination } from "@/components/admin/pagination";
import {
  getReceivablesSectionData,
  type ReceivableScope,
  type ReceivableView,
} from "@/lib/admin/queries/receivables";

const VIEW_COPY: Record<ReceivableView, { title: string; subtitle: string; empty: string }> = {
  pendientes: {
    title: "Por cobrar",
    subtitle: "Hitos abiertos, del más próximo al más lejano.",
    empty: "No hay hitos pendientes de cobro.",
  },
  "por-facturar": {
    title: "Por facturar",
    subtitle: "Hitos abiertos que aún no tienen factura.",
    empty: "Todo lo pendiente ya está facturado.",
  },
  vencidos: {
    title: "Vencidos",
    subtitle: "Hitos abiertos cuya fecha esperada ya pasó.",
    empty: "Nada vencido. Los hitos con fecha pasada y sin cobrar aparecen aquí.",
  },
  todos: {
    title: "Todos los hitos",
    subtitle: "Incluye cobrados y cancelados.",
    empty: "Aún no hay hitos registrados. Créalos desde «Nuevo hito» o desde un proyecto.",
  },
};

export async function HitosSection({
  pageParam,
  view,
  scope,
}: {
  pageParam?: string;
  view: ReceivableView;
  scope: ReceivableScope;
}) {
  const { page, pageSize, total, receivables, clients, projects, invoiceCtx } =
    await getReceivablesSectionData({ pageParam, view, scope });
  const copy = VIEW_COPY[view];
  const filtered = Boolean(scope.clientId || scope.projectId);

  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">{copy.title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{copy.subtitle}</p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {total} {total === 1 ? "hito" : "hitos"}
        </span>
      </div>

      {receivables.length === 0 ? (
        <p className="px-6 py-16 text-center text-sm text-muted-foreground">
          {filtered
            ? "Ningún hito coincide con el cliente o proyecto elegido."
            : copy.empty}
        </p>
      ) : (
        <div className="divide-y">
          {receivables.map((item) => (
            <HitoRow
              key={item.id}
              item={item}
              clients={clients}
              projects={projects}
              invoiceCtx={invoiceCtx}
              showContext
            />
          ))}
        </div>
      )}

      <div className="px-5 pb-4">
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          basePath="/admin/finanzas"
          searchParams={{
            estado: view === "pendientes" ? "" : view,
            cliente: scope.clientId ?? "",
            proyecto: scope.projectId ?? "",
          }}
        />
      </div>
    </section>
  );
}
