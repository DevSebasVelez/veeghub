import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { clearSriTaxpayerCache, lookupSriTaxpayer, parseHeadOffice, sriRucFor } from "@/lib/sri/taxpayer";

// Bodies shaped like srienlinea.sri.gob.ec (captured 2026-11-30 for a public
// company). Tests never call the SRI.
const REGISTRY = JSON.stringify([
  {
    numeroRuc: "1790016919001",
    razonSocial: "CORPORACION  FAVORITA C.A. ",
    estadoContribuyenteRuc: "ACTIVO",
    tipoContribuyente: "SOCIEDAD",
    regimen: "GENERAL",
    obligadoLlevarContabilidad: "SI",
    agenteRetencion: "SI",
    contribuyenteEspecial: "SI",
  },
]);

const ESTABLISHMENTS = JSON.stringify([
  { nombreFantasiaComercial: "SUPERMAXI IÑAQUITO", direccionCompleta: "PICHINCHA / QUITO / AV. AMAZONAS", estado: "ABIERTO", matriz: "NO" },
  { nombreFantasiaComercial: "CORPORACION FAVORITA C.A.", direccionCompleta: "PICHINCHA / RUMIÑAHUI / COTOGCHOA / AV. GENERAL ENRIQUEZ S/N", estado: "ABIERTO", matriz: "SI" },
]);

type Reply = { status?: number; body?: string } | Error;

function fakeFetch(registry: Reply, establishments: Reply = { body: "[]" }) {
  const urls: string[] = [];
  const fetcher = (async (url: string | URL) => {
    urls.push(String(url));
    const reply = String(url).includes("Establecimiento") ? establishments : registry;
    if (reply instanceof Error) throw reply;
    return new Response(reply.status === 204 ? null : (reply.body ?? ""), { status: reply.status ?? 200 });
  }) as typeof fetch;
  return { fetcher, urls };
}

beforeEach(() => clearSriTaxpayerCache());

describe("sriRucFor", () => {
  it("turns a cédula into its persona natural RUC", () => {
    assert.deepEqual(sriRucFor("1710034065"), { ruc: "1710034065001" });
  });

  it("keeps a RUC and strips separators", () => {
    assert.deepEqual(sriRucFor("1790016919-001"), { ruc: "1790016919001" });
  });

  it("rejects what is not an identification", () => {
    assert.ok("error" in sriRucFor("12345"));
    assert.ok("error" in sriRucFor("1710034066"));
  });
});

describe("parseHeadOffice", () => {
  it("prefers the open head office", () => {
    assert.deepEqual(parseHeadOffice(ESTABLISHMENTS), {
      tradeName: "CORPORACION FAVORITA C.A.",
      address: "PICHINCHA / RUMIÑAHUI / COTOGCHOA / AV. GENERAL ENRIQUEZ S/N",
    });
  });

  it("is null for an empty body", () => {
    assert.equal(parseHeadOffice(""), null);
    assert.equal(parseHeadOffice("[]"), null);
  });
});

describe("lookupSriTaxpayer", () => {
  it("returns the registry data with the head-office address", async () => {
    const { fetcher } = fakeFetch({ body: REGISTRY }, { body: ESTABLISHMENTS });
    const result = await lookupSriTaxpayer("1790016919001", fetcher);
    assert.equal(result.status, "found");
    if (result.status !== "found") return;
    assert.equal(result.taxpayer.legalName, "CORPORACION FAVORITA C.A.");
    assert.equal(result.taxpayer.tradeName, null, "same as the legal name, so not repeated");
    assert.equal(result.taxpayer.address, "PICHINCHA / RUMIÑAHUI / COTOGCHOA / AV. GENERAL ENRIQUEZ S/N");
    assert.equal(result.taxpayer.status, "ACTIVO");
    assert.equal(result.taxpayer.withholdingAgent, true);
  });

  it("still answers when the establishments call fails", async () => {
    const { fetcher } = fakeFetch({ body: REGISTRY }, new Error("timeout"));
    const result = await lookupSriTaxpayer("1790016919001", fetcher);
    assert.equal(result.status, "found");
    if (result.status === "found") assert.equal(result.taxpayer.address, null);
  });

  it("is not_found for an empty answer and caches it", async () => {
    const { fetcher, urls } = fakeFetch({ status: 204 });
    assert.deepEqual(await lookupSriTaxpayer("1710034065", fetcher), { status: "not_found", ruc: "1710034065001" });
    await lookupSriTaxpayer("1710034065", fetcher);
    assert.equal(urls.filter((u) => u.includes("ConsolidadoContribuyente")).length, 1);
  });

  it("is unavailable when the SRI fails, without caching", async () => {
    const down = fakeFetch(new Error("ECONNRESET"));
    assert.deepEqual(await lookupSriTaxpayer("1790016919001", down.fetcher), { status: "unavailable" });
    const up = fakeFetch({ body: REGISTRY });
    assert.equal((await lookupSriTaxpayer("1790016919001", up.fetcher)).status, "found");
  });

  it("does not call the SRI for an invalid number", async () => {
    const { fetcher, urls } = fakeFetch({ body: REGISTRY });
    assert.equal((await lookupSriTaxpayer("0000000000", fetcher)).status, "invalid");
    assert.equal(urls.length, 0);
  });
});
