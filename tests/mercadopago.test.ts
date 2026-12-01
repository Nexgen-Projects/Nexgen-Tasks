/**
 * tests/mercadopago.test.ts
 *
 * Trava o catálogo de pacotes de moedas e, nas etapas seguintes, os helpers do
 * Mercado Pago (payload da preferência, assinatura do webhook, status e
 * idempotência). Regras puras, sem rede e sem banco.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  COIN_PACKAGES,
  findCoinPackage,
  formatBrlCents,
} from "../src/lib/coin-packages.ts";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("catálogo de pacotes de moedas", () => {
  it("tem ids únicos e valores positivos em centavos", () => {
    const ids = new Set<string>();
    for (const pkg of COIN_PACKAGES) {
      assert.match(pkg.id, /^[a-z][a-z0-9-]*$/);
      assert.equal(ids.has(pkg.id), false, `id duplicado: ${pkg.id}`);
      ids.add(pkg.id);
      assert.ok(Number.isInteger(pkg.coins) && pkg.coins > 0);
      assert.ok(
        Number.isInteger(pkg.priceBrlCents) && pkg.priceBrlCents > 0,
      );
      assert.ok(pkg.name.trim().length > 0);
    }
  });

  it("expõe os quatro pacotes aprovados", () => {
    assert.deepEqual(
      COIN_PACKAGES.map((pkg) => [pkg.id, pkg.coins, pkg.priceBrlCents]),
      [
        ["starter", 500, 990],
        ["popular", 1200, 1990],
        ["pro", 3000, 4490],
        ["mega", 7000, 8990],
      ],
    );
  });

  it("findCoinPackage aceita apenas ids conhecidos", () => {
    assert.equal(findCoinPackage("popular")?.coins, 1200);
    assert.equal(findCoinPackage("starter")?.name, "Iniciante");
    assert.equal(findCoinPackage("inexistente"), null);
    assert.equal(findCoinPackage(undefined), null);
    assert.equal(findCoinPackage(1200), null);
    assert.equal(findCoinPackage(null), null);
  });

  it("formata centavos em reais no padrão brasileiro", () => {
    assert.equal(formatBrlCents(990), "R$ 9,90");
    assert.equal(formatBrlCents(1990), "R$ 19,90");
    assert.equal(formatBrlCents(8990), "R$ 89,90");
    assert.equal(formatBrlCents(100000), "R$ 1.000,00");
    assert.equal(formatBrlCents(0), "R$ 0,00");
  });

  it("não usa emojis como ícone no catálogo", () => {
    const source = read("src/lib/coin-packages.ts");
    assert.doesNotMatch(
      source,
      /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u,
    );
    assert.match(source, /lucide-react/);
  });
});
