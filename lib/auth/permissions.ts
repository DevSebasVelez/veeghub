// Who may open which part of the panel. Pure and edge-safe: the proxy, the
// navigation and the server guards all read from here, so a new collaborator
// screen is one entry in COLLABORATOR_ROUTES.

export type Role = "ADMIN" | "COLLABORATOR";

/**
 * Paths a collaborator may open. Everything else in /admin (finance,
 * invoices, expenses, clients, leads, marketing, users) is admin-only.
 * Which projects they see inside these screens is decided by the server
 * guards (lib/auth/guards.ts), not here.
 */
const COLLABORATOR_ROUTES: { href: string; exact?: boolean }[] = [
  { href: "/admin", exact: true },
  { href: "/admin/proyectos" },
  { href: "/admin/tareas" },
  { href: "/admin/reuniones" },
  { href: "/admin/drive/download" },
  { href: "/admin/cuenta" },
];

/** Sub-pages of an allowed area that still carry money. */
const COLLABORATOR_DENIED = [/^\/admin\/proyectos\/[^/]+\/estado-de-cuenta(\/|$)/];

function under(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isRole(value: unknown): value is Role {
  return value === "ADMIN" || value === "COLLABORATOR";
}

/** Whether `role` may open `pathname` (a path inside /admin). */
export function canAccessPath(role: Role | null | undefined, pathname: string) {
  if (role === "ADMIN") return true;
  if (role !== "COLLABORATOR") return false;
  if (COLLABORATOR_DENIED.some((rule) => rule.test(pathname))) return false;
  return COLLABORATOR_ROUTES.some((route) => under(pathname, route.href, route.exact));
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrador",
  COLLABORATOR: "Colaborador",
};
