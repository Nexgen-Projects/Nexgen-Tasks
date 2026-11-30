import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAdminModeCookieEnabled } from "../src/lib/admin-mode.ts";

describe("isAdminModeCookieEnabled", () => {
  it("retorna false quando o cookie está ausente", () => {
    assert.equal(isAdminModeCookieEnabled(""), false);
  });

  it("retorna true para o valor true", () => {
    assert.equal(isAdminModeCookieEnabled("admin_mode_enabled=true"), true);
  });

  it("retorna false para o valor false", () => {
    assert.equal(isAdminModeCookieEnabled("admin_mode_enabled=false"), false);
  });

  it("retorna false para valores inválidos", () => {
    assert.equal(isAdminModeCookieEnabled("admin_mode_enabled=invalid"), false);
    assert.equal(isAdminModeCookieEnabled("admin_mode_enabled=TRUE"), false);
    assert.equal(isAdminModeCookieEnabled("admin_mode_enabled="), false);
  });

  it("encontra o cookie entre outros cookies", () => {
    assert.equal(
      isAdminModeCookieEnabled(
        "theme=dark; admin_mode_enabled=true; other=value",
      ),
      true,
    );
    assert.equal(
      isAdminModeCookieEnabled(
        "theme=dark; admin_mode_enabled=false; other=value",
      ),
      false,
    );
  });

  it("ignora cookies com nomes apenas semelhantes", () => {
    assert.equal(
      isAdminModeCookieEnabled(
        "not_admin_mode_enabled=true; admin_mode_enabled_extra=true",
      ),
      false,
    );
  });
});
