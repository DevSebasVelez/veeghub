import { test } from "node:test";
import assert from "node:assert/strict";

import { canAccessPath } from "./permissions";

test("admin opens everything", () => {
  for (const path of ["/admin", "/admin/finanzas", "/admin/usuarios", "/admin/proyectos/x/estado-de-cuenta"]) {
    assert.equal(canAccessPath("ADMIN", path), true, path);
  }
});

test("collaborator opens only the work screens", () => {
  for (const path of [
    "/admin",
    "/admin/proyectos",
    "/admin/proyectos/abc",
    "/admin/tareas",
    "/admin/reuniones",
    "/admin/drive/download/file1",
    "/admin/cuenta",
  ]) {
    assert.equal(canAccessPath("COLLABORATOR", path), true, path);
  }
});

test("collaborator is kept out of money and admin screens", () => {
  for (const path of [
    "/admin/finanzas",
    "/admin/finanzas/fees",
    "/admin/egresos",
    "/admin/facturas",
    "/admin/clientes",
    "/admin/clientes/abc",
    "/admin/reportes",
    "/admin/leads",
    "/admin/marketing",
    "/admin/campanas",
    "/admin/credenciales",
    "/admin/drive",
    "/admin/usuarios",
    "/admin/proyectos/abc/estado-de-cuenta",
    "/admin/proyectos-falsos",
    "/admin/tareasx",
  ]) {
    assert.equal(canAccessPath("COLLABORATOR", path), false, path);
  }
});

test("no role opens nothing", () => {
  assert.equal(canAccessPath(null, "/admin"), false);
  assert.equal(canAccessPath(undefined, "/admin/proyectos"), false);
});
