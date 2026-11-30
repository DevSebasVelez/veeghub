"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Search } from "lucide-react";

import { lookupTaxpayer } from "@/lib/admin/actions/sri/lookup";
import type { SriTaxpayer } from "@/lib/sri/taxpayer";
import { Button } from "@/components/ui/button";

type Note = { tone: "ok" | "warn" | "error"; text: string; client?: { id: string; name: string } };

const TONE = {
  ok: "text-emerald-700 dark:text-emerald-300",
  warn: "text-amber-700 dark:text-amber-300",
  error: "text-red-600 dark:text-red-400",
} as const;

/**
 * «Buscar en el SRI»: looks a cédula or RUC up in the SRI public registry
 * and hands the data to `onFound`. The result line stays under the field:
 * status, regime and whether the client already exists.
 */
export function SriLookupButton({
  value,
  onFound,
  ignoreClientId,
  disabled,
}: {
  value: string;
  onFound: (taxpayer: SriTaxpayer) => void;
  /** Client being edited: finding itself is not a duplicate. */
  ignoreClientId?: string;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<Note | null>(null);

  function search() {
    startTransition(async () => {
      try {
        const result = await lookupTaxpayer(value);
        const other = result.existingClient && result.existingClient.id !== ignoreClientId ? result.existingClient : undefined;
        switch (result.status) {
          case "found": {
            const t = result.taxpayer;
            onFound(t);
            const facts = [t.taxpayerType, t.regime, t.withholdingAgent ? "agente de retención" : null].filter(Boolean);
            setNote(
              t.status === "ACTIVO"
                ? { tone: "ok", text: `Datos del SRI · ${["ACTIVO", ...facts].join(" · ")}`, client: other }
                : { tone: "warn", text: `El RUC está ${t.status || "sin estado"} en el SRI. Confírmalo antes de facturar.`, client: other },
            );
            break;
          }
          case "not_found":
            setNote({ tone: "warn", text: `El SRI no tiene el RUC ${result.ruc}. Llena los datos a mano.`, client: other });
            break;
          case "invalid":
            setNote({ tone: "error", text: result.error });
            break;
          default:
            setNote({ tone: "warn", text: "El SRI no responde ahora. Llena los datos a mano o intenta más tarde.", client: other });
        }
      } catch {
        setNote({ tone: "warn", text: "No se pudo consultar el SRI. Llena los datos a mano." });
      }
    });
  }

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={search}
        disabled={disabled || pending || !value.trim()}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
        {pending ? "Consultando…" : "Buscar en el SRI"}
      </Button>
      {note ? (
        <p className={`text-xs ${TONE[note.tone]}`} role="status">
          {note.text}
          {note.client ? (
            <>
              {" "}
              Ya existe como cliente:{" "}
              <Link href={`/admin/clientes/${note.client.id}`} className="font-medium underline underline-offset-2">
                {note.client.name}
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
