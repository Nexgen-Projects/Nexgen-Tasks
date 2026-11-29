import { describe, it } from "node:test";
import assert from "node:assert/strict";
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
