import { z } from "zod";

import { checkCedula, checkRuc } from "@/lib/sri/identification";

// Public RUC registry of the SRI (free, no key): the same endpoints the
// «SRI en línea» pages call. Ported from quilloac (src/lib/sri.ts), plus the
// establishments endpoint, which gives the head-office address.
//
// - A cédula is looked up as a persona natural RUC (cédula + 001): if the
//   person has or had a RUC it comes back; without one there is no data.
// - The registry has no email or phone. The address is the one of the head
//   office (matriz) as the SRI has it.
// - The SRI firewall leaves requests without a browser User-Agent hanging, so
//   one is sent with a short timeout.
// - Never blocks: any failure is `unavailable` and the user types the data.

const BASE = "https://srienlinea.sri.gob.ec/sri-catastro-sujeto-servicio-internet/rest";
const TAXPAYER_URL = `${BASE}/ConsolidadoContribuyente/obtenerPorNumerosRuc`;
const ESTABLISHMENTS_URL = `${BASE}/Establecimiento/consultarPorNumeroRuc`;

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

const TIMEOUT_MS = 5000;
const HIT_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 500;

export type SriTaxpayer = {
  ruc: string;
  /** Razón social as the SRI has it (personas naturales: SURNAMES NAMES). */
  legalName: string;
  /** Trade name of the head office, when it differs from the legal name. */
  tradeName: string | null;
  /** Head-office address, «PROVINCIA / CANTÓN / PARROQUIA / CALLE». */
  address: string | null;
  /** ACTIVO, SUSPENDIDO, PASIVO… */
  status: string;
  /** PERSONA NATURAL, SOCIEDAD… */
  taxpayerType: string;
  /** GENERAL, RIMPE… */
  regime: string | null;
  keepsAccounting: boolean | null;
  withholdingAgent: boolean | null;
  specialTaxpayer: boolean | null;
};

export type SriLookup =
  | { status: "found"; taxpayer: SriTaxpayer }
  | { status: "not_found"; ruc: string }
  | { status: "invalid"; error: string }
  | { status: "unavailable" };

const taxpayerSchema = z.array(
  z.object({
    numeroRuc: z.string(),
    razonSocial: z.string().min(1),
    estadoContribuyenteRuc: z.string().nullish(),
    tipoContribuyente: z.string().nullish(),
    regimen: z.string().nullish(),
    obligadoLlevarContabilidad: z.string().nullish(),
    agenteRetencion: z.string().nullish(),
    contribuyenteEspecial: z.string().nullish(),
  }),
);

const establishmentsSchema = z.array(
  z.object({
    nombreFantasiaComercial: z.string().nullish(),
    direccionCompleta: z.string().nullish(),
    estado: z.string().nullish(),
    matriz: z.string().nullish(),
  }),
);

const clean = (value: string | null | undefined) => value?.replace(/\s+/g, " ").trim() || null;

function yesNo(value: string | null | undefined): boolean | null {
  if (value === "SI") return true;
  if (value === "NO") return false;
  return null;
}

/** RUC to look up for a cédula or RUC, or the reason it is not one. */
export function sriRucFor(raw: string): { ruc: string } | { error: string } {
  const id = raw.replace(/[\s.-]/g, "");
  if (/^\d{10}$/.test(id)) {
    const check = checkCedula(id);
    return check.ok ? { ruc: `${id}001` } : { error: check.error };
  }
  if (/^\d{13}$/.test(id)) {
    const check = checkRuc(id);
    return check.ok ? { ruc: id } : { error: check.error };
  }
  return { error: "Escribe una cédula (10 dígitos) o un RUC (13 dígitos)." };
}

type Registry = Omit<SriTaxpayer, "tradeName" | "address">;

/** Registry body: a list with the taxpayer, or empty when it does not exist. */
export function parseTaxpayerResponse(body: string): Registry | null {
  if (!body.trim()) return null;
  const parsed = taxpayerSchema.safeParse(JSON.parse(body));
  const first = parsed.success ? parsed.data[0] : undefined;
  if (!first) return null;
  return {
    ruc: first.numeroRuc,
    legalName: clean(first.razonSocial) ?? first.razonSocial,
    status: first.estadoContribuyenteRuc ?? "",
    taxpayerType: first.tipoContribuyente ?? "",
    regime: clean(first.regimen),
    keepsAccounting: yesNo(first.obligadoLlevarContabilidad),
    withholdingAgent: yesNo(first.agenteRetencion),
    specialTaxpayer: yesNo(first.contribuyenteEspecial),
  };
}

/** Head office of the establishments body: the open matriz, else any matriz, else the first. */
export function parseHeadOffice(body: string): { tradeName: string | null; address: string | null } | null {
  if (!body.trim()) return null;
  const parsed = establishmentsSchema.safeParse(JSON.parse(body));
  if (!parsed.success || parsed.data.length === 0) return null;
  const list = parsed.data;
  const office =
    list.find((e) => e.matriz === "SI" && e.estado === "ABIERTO") ?? list.find((e) => e.matriz === "SI") ?? list[0];
  return { tradeName: clean(office.nombreFantasiaComercial), address: clean(office.direccionCompleta) };
}

// Per-instance cache: the same number repeats while typing and retrying.
const cache = new Map<string, { value: SriTaxpayer | null; expires: number }>();

function remember(ruc: string, value: SriTaxpayer | null) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(ruc, { value, expires: Date.now() + (value ? HIT_TTL_MS : MISS_TTL_MS) });
}

function get(url: string, fetcher: typeof fetch) {
  return fetcher(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
}

async function headOffice(ruc: string, fetcher: typeof fetch) {
  try {
    const response = await get(`${ESTABLISHMENTS_URL}?numeroRuc=${ruc}`, fetcher);
    return response.ok ? parseHeadOffice(await response.text()) : null;
  } catch {
    return null;
  }
}

export async function lookupSriTaxpayer(raw: string, fetcher: typeof fetch = fetch): Promise<SriLookup> {
  const target = sriRucFor(raw);
  if ("error" in target) return { status: "invalid", error: target.error };
  const { ruc } = target;

  const cached = cache.get(ruc);
  if (cached && cached.expires > Date.now()) {
    return cached.value ? { status: "found", taxpayer: cached.value } : { status: "not_found", ruc };
  }

  try {
    // Both at once: the address costs no extra wait.
    const [response, office] = await Promise.all([get(`${TAXPAYER_URL}?ruc=${ruc}`, fetcher), headOffice(ruc, fetcher)]);
    if (response.status === 204 || response.status === 404) {
      remember(ruc, null);
      return { status: "not_found", ruc };
    }
    if (!response.ok) return { status: "unavailable" };
    const registry = parseTaxpayerResponse(await response.text());
    if (!registry) {
      remember(ruc, null);
      return { status: "not_found", ruc };
    }
    const tradeName = office?.tradeName && office.tradeName !== registry.legalName ? office.tradeName : null;
    const taxpayer: SriTaxpayer = { ...registry, tradeName, address: office?.address ?? null };
    remember(ruc, taxpayer);
    return { status: "found", taxpayer };
  } catch {
    return { status: "unavailable" };
  }
}

/** Tests only. */
export function clearSriTaxpayerCache() {
  cache.clear();
}
