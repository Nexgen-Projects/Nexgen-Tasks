import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  getNewlyUnlockedThemes,
  isThemeUnlocked,
  THEME_CATALOG,
} from "../src/lib/themes.ts";

describe("catálogo de temas", () => {
  it("contém os cinco temas com os níveis aprovados", () => {
    assert.deepEqual(THEME_CATALOG, [
      { id: "default", name: "Padrão", requiredLevel: 1 },
      { id: "dracula", name: "Drácula", requiredLevel: 3 },
      { id: "emerald", name: "Esmeralda", requiredLevel: 5 },
      { id: "cyberpunk", name: "Cyberpunk", requiredLevel: 8 },
      { id: "gold", name: "Dourado", requiredLevel: 12 },
    ]);
  });
});

describe("isThemeUnlocked", () => {
  it("respeita o limite exato de nível", () => {
    assert.equal(isThemeUnlocked("dracula", { level: 2, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("dracula", { level: 3, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("emerald", { level: 4, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("emerald", { level: 5, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("cyberpunk", { level: 7, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("cyberpunk", { level: 8, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("gold", { level: 11, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("gold", { level: 12, unlockedThemes: [] }), true);
  });

  it("mantém temas comprados antes da mudança mesmo abaixo do nível exigido", () => {
    assert.equal(
      isThemeUnlocked("dracula", { level: 1, unlockedThemes: ["dracula"] }),
      true,
    );
    assert.equal(
      isThemeUnlocked("gold", { level: 2, unlockedThemes: ["gold"] }),
      true,
    );
  });

  it("recusa temas inexistentes no catálogo", () => {
    assert.equal(
      isThemeUnlocked("tema-inexistente", { level: 99, unlockedThemes: [] }),
      false,
    );
  });
});

describe("getNewlyUnlockedThemes", () => {
  it("retorna os temas cujo nível foi alcançado na faixa", () => {
    assert.deepEqual(
      getNewlyUnlockedThemes(2, 3, []).map((theme) => theme.id),
      ["dracula"],
    );
    assert.deepEqual(
      getNewlyUnlockedThemes(4, 8, []).map((theme) => theme.id),
      ["emerald", "cyberpunk"],
    );
  });

  it("não notifica temas que já estavam desbloqueados", () => {
    assert.deepEqual(
      getNewlyUnlockedThemes(2, 8, ["dracula", "cyberpunk"]).map(
        (theme) => theme.id,
      ),
      ["emerald"],
    );
  });

  it("não retorna temas quando o nível não aumenta", () => {
    assert.deepEqual(getNewlyUnlockedThemes(5, 5, []), []);
    assert.deepEqual(getNewlyUnlockedThemes(8, 7, []), []);
  });
});

describe("regras de servidor para temas", () => {
  it("compra de tema retorna 410 sem acessar banco ou livro-razão", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/loja/buy-theme/route.ts"),
      "utf8",
    );

    assert.match(source, /status:\s*410/);
    assert.doesNotMatch(source, /prisma|debitCoins|creditCoins|coinTransaction/);
  });

  it("equipamento valida nível e temas legados sem bypass de admin", () => {
    const actions = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/actions.ts"),
      "utf8",
    );
    const selectTheme = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/loja/select-theme/route.ts"),
      "utf8",
    );
    const equipTheme = actions.slice(
      actions.indexOf("export async function equipTheme"),
      actions.indexOf("export async function purchaseStreakFreeze"),
    );

    assert.match(equipTheme, /unlockedThemes: true, level: true/);
    assert.match(equipTheme, /isThemeUnlocked\(theme, usuario\)/);
    assert.doesNotMatch(equipTheme, /USER_ADMIN|admin_mode_enabled/);
    assert.match(selectTheme, /unlockedThemes: true, level: true/);
    assert.match(selectTheme, /isThemeUnlocked\(theme, usuario\)/);
  });

  it("remove a compra de temas e apresenta o desbloqueio por nível na loja", () => {
    const actions = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/actions.ts"),
      "utf8",
    );
    const shop = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/page.tsx"),
      "utf8",
    );

    assert.doesNotMatch(actions, /purchaseTheme/);
    assert.doesNotMatch(shop, /purchaseTheme|theme\.cost/);
    assert.match(shop, /THEME_CATALOG/);
    assert.match(shop, /isThemeUnlocked\(theme\.id, state\)/);
    assert.match(shop, /Faltam \{levelsRemaining\}/);
    assert.match(shop, /<Lock /);
  });
});
