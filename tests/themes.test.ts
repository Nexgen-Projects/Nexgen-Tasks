import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canPreviewTheme,
  getNewlyUnlockedThemes,
  isCosmeticTheme,
  isThemeUnlocked,
  normalizeBaseThemeMode,
  resolveEffectiveTheme,
  THEME_CATALOG,
} from "../src/lib/themes.ts";

function luminance(hex: string) {
  const channels = hex
    .replace("#", "")
    .match(/../g)!
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) =>
      channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    );

  return (
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  );
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function readCssVariable(block: string, name: string) {
  const match = block.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(match, `Variável CSS --${name} ausente no bloco do tema`);
  return match[1];
}

function readThemeBlock(css: string, themeId: string) {
  if (themeId === "default") {
    const match = css.match(/:root\s*\{([\s\S]*?)\}/);
    assert.ok(match, "Bloco :root ausente");
    return match[1];
  }

  const start = css.indexOf(`[data-theme="${themeId}"]`);
  assert.ok(start >= 0, `Bloco CSS do tema ${themeId} ausente`);
  const nextTheme = [...css.matchAll(/\[data-theme="([^"]+)"\],\r?\n\.theme-\1\s*\{/g)]
    .find((match) => match.index! > start);
  const end =
    nextTheme?.index ?? css.indexOf("@theme inline", start);
  assert.ok(end > start, `Fim do bloco CSS do tema ${themeId} não encontrado`);
  return css.slice(start, end);
}

describe("catálogo de temas", () => {
  it("contém os doze temas com os níveis e preços aprovados", () => {
    assert.deepEqual(THEME_CATALOG, [
      { id: "default", name: "Padrão", requiredLevel: 1 },
      { id: "dracula", name: "Drácula", requiredLevel: 3 },
      { id: "emerald", name: "Esmeralda", requiredLevel: 5 },
      { id: "aurora", name: "Aurora Boreal", requiredLevel: 6 },
      { id: "cyberpunk", name: "Cyberpunk", requiredLevel: 8 },
      { id: "nebula", name: "Nebulosa", requiredLevel: 10 },
      { id: "gold", name: "Dourado", requiredLevel: 12 },
      {
        id: "paper",
        name: "Papel",
        requiredLevel: 1,
        priceCoins: 400,
        purchaseOnly: true,
      },
      {
        id: "forest",
        name: "Floresta",
        requiredLevel: 1,
        priceCoins: 600,
        purchaseOnly: true,
      },
      {
        id: "ruby",
        name: "Rubi",
        requiredLevel: 1,
        priceCoins: 900,
        purchaseOnly: true,
      },
      {
        id: "ocean",
        name: "Oceano Profundo",
        requiredLevel: 1,
        priceCoins: 1200,
        purchaseOnly: true,
      },
      { id: "eclipse", name: "Eclipse Solar", requiredLevel: 15, secret: true },
    ]);
  });
});

describe("isThemeUnlocked", () => {
  it("respeita o limite exato de nível", () => {
    assert.equal(isThemeUnlocked("dracula", { level: 2, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("dracula", { level: 3, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("emerald", { level: 4, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("emerald", { level: 5, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("aurora", { level: 5, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("aurora", { level: 6, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("cyberpunk", { level: 7, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("cyberpunk", { level: 8, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("nebula", { level: 9, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("nebula", { level: 10, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("gold", { level: 11, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("gold", { level: 12, unlockedThemes: [] }), true);
    assert.equal(isThemeUnlocked("eclipse", { level: 14, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("eclipse", { level: 15, unlockedThemes: [] }), true);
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
    assert.equal(
      isThemeUnlocked("eclipse", { level: 2, unlockedThemes: ["eclipse"] }),
      true,
    );
  });

  it("recusa temas inexistentes no catálogo", () => {
    assert.equal(
      isThemeUnlocked("tema-inexistente", { level: 99, unlockedThemes: [] }),
      false,
    );
  });

  it("libera temas de compra somente pelo registro em unlockedThemes", () => {
    assert.equal(isThemeUnlocked("paper", { level: 1, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("paper", { level: 99, unlockedThemes: [] }), false);
    assert.equal(
      isThemeUnlocked("paper", { level: 1, unlockedThemes: ["paper"] }),
      true,
    );
    assert.equal(isThemeUnlocked("forest", { level: 99, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("ruby", { level: 99, unlockedThemes: [] }), false);
    assert.equal(isThemeUnlocked("ocean", { level: 99, unlockedThemes: [] }), false);
  });
});

describe("canPreviewTheme", () => {
  it("mantém preview disponível para temas não secretos bloqueados", () => {
    assert.equal(
      canPreviewTheme("dracula", { level: 1, unlockedThemes: [] }),
      true,
    );
    assert.equal(
      canPreviewTheme("paper", { level: 1, unlockedThemes: [] }),
      true,
    );
    assert.equal(
      canPreviewTheme("ocean", { level: 1, unlockedThemes: [] }),
      true,
    );
  });

  it("bloqueia preview do Eclipse enquanto ele está bloqueado", () => {
    assert.equal(
      canPreviewTheme("eclipse", { level: 14, unlockedThemes: [] }),
      false,
    );
  });

  it("libera preview do Eclipse por nível ou acesso legado", () => {
    assert.equal(
      canPreviewTheme("eclipse", { level: 15, unlockedThemes: [] }),
      true,
    );
    assert.equal(
      canPreviewTheme("eclipse", { level: 2, unlockedThemes: ["eclipse"] }),
      true,
    );
  });

  it("recusa preview de tema inexistente", () => {
    assert.equal(
      canPreviewTheme("tema-inexistente", { level: 99, unlockedThemes: [] }),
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
      ["emerald", "aurora", "cyberpunk"],
    );
  });

  it("não notifica temas que já estavam desbloqueados", () => {
    assert.deepEqual(
      getNewlyUnlockedThemes(2, 8, ["dracula", "cyberpunk"]).map(
        (theme) => theme.id,
      ),
      ["emerald", "aurora"],
    );
  });

  it("revela o Eclipse Solar ao atingir o nível 15", () => {
    const themes = getNewlyUnlockedThemes(14, 15, []);
    assert.deepEqual(themes, [
      { id: "eclipse", name: "Eclipse Solar", requiredLevel: 15, secret: true },
    ]);
  });

  it("retorna os novos temas em ordem de nível em uma progressão ampla", () => {
    assert.deepEqual(
      getNewlyUnlockedThemes(5, 15, ["cyberpunk", "gold"]).map(
        (theme) => theme.id,
      ),
      ["aurora", "nebula", "eclipse"],
    );
  });

  it("não retorna temas quando o nível não aumenta", () => {
    assert.deepEqual(getNewlyUnlockedThemes(5, 5, []), []);
    assert.deepEqual(getNewlyUnlockedThemes(8, 7, []), []);
  });

  it("nunca anuncia temas exclusivos de compra por progressão de nível", () => {
    const unlockedByLevel = getNewlyUnlockedThemes(1, 20, []).map(
      (theme) => theme.id,
    );

    assert.deepEqual(unlockedByLevel, [
      "dracula",
      "emerald",
      "aurora",
      "cyberpunk",
      "nebula",
      "gold",
      "eclipse",
    ]);
    for (const paidTheme of ["paper", "forest", "ruby", "ocean"] as const) {
      assert.equal(unlockedByLevel.includes(paidTheme), false);
    }
  });
});

describe("contraste dos novos temas", () => {
  const expectedThemes = [
    "aurora",
    "nebula",
    "eclipse",
    "paper",
    "forest",
    "ruby",
    "ocean",
  ] as const;

  for (const themeId of expectedThemes) {
    it(`atinge contraste AA para textos e AAA para o botão ${themeId}`, () => {
      const css = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/globals.css"),
        "utf8",
      );
      const block = readThemeBlock(css, themeId);
      const background = readCssVariable(block, "background");
      const background2 = readCssVariable(block, "background-2");
      const card = readCssVariable(block, "bgcard");
      const subbackground = readCssVariable(block, "subbackground");
      const text = readCssVariable(block, "text");
      const subText = readCssVariable(block, "subText");
      const primary = readCssVariable(block, "primary");
      const secondary = readCssVariable(block, "secondary");
      const button = readCssVariable(block, "button");

      for (const foreground of [text, subText, primary, secondary]) {
        for (const surface of [background, background2, card, subbackground]) {
          assert.ok(
            contrastRatio(foreground, surface) >= 4.5,
            `${foreground} sobre ${surface} precisa de pelo menos 4,5:1`,
          );
        }
      }

      assert.ok(
        contrastRatio("#ffffff", button) >= 7,
        `O texto branco sobre ${button} precisa de pelo menos 7:1`,
      );
    });
  }
  it("mantém --text e --subText legíveis em todos os doze temas", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const allThemes = [
      "default",
      "dark",
      "emerald",
      "aurora",
      "cyberpunk",
      "nebula",
      "dracula",
      "gold",
      "paper",
      "forest",
      "ruby",
      "ocean",
      "eclipse",
    ] as const;

    for (const themeId of allThemes) {
      const block = readThemeBlock(css, themeId);
      const text = readCssVariable(block, "text");
      const subText = readCssVariable(block, "subText");

      for (const surface of ["background", "background-2", "bgcard", "subbackground"] as const) {
        const background = readCssVariable(block, surface);

        for (const foreground of [text, subText]) {
          assert.ok(
            contrastRatio(foreground, background) >= 4.5,
            `${themeId}: ${foreground} sobre ${background} precisa de pelo menos 4,5:1`,
          );
        }
      }
    }
  });
});

describe("contraste do botão destrutivo", () => {
  it("atinge contraste AA em todos os temas", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const tokens = [
      ...css.matchAll(
        /--buttonRed:\s*(#[0-9a-f]{6});\s*--buttonRedText:\s*(#[0-9a-f]{6});/gi,
      ),
    ];

    assert.equal(tokens.length, 13);
    for (const token of tokens) {
      assert.ok(
        contrastRatio(token[2], token[1]) >= 4.5,
        `${token[2]} sobre ${token[1]} precisa de pelo menos 4,5:1`,
      );
    }
  });
});

describe("tokens refinados", () => {
  const css = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/globals.css"),
    "utf8",
  );

  it("mantém a paleta índigo, turquesa e violeta da Aurora", () => {
    const block = readThemeBlock(css, "aurora");

    assert.equal(readCssVariable(block, "background"), "#060d1f");
    assert.equal(readCssVariable(block, "background-2"), "#0b1530");
    assert.equal(readCssVariable(block, "bgcard"), "#0e1a3a");
    assert.equal(readCssVariable(block, "subbackground"), "#15254d");
    assert.equal(readCssVariable(block, "primary"), "#2dd4bf");
    assert.equal(readCssVariable(block, "secondary"), "#b170f8");
    assert.equal(readCssVariable(block, "button"), "#312e81");
  });

  it("mantém a paleta clara Champagne do Dourado", () => {
    const block = readThemeBlock(css, "gold");

    assert.equal(readCssVariable(block, "background"), "#faf7f0");
    assert.equal(readCssVariable(block, "background-2"), "#f3ede0");
    assert.equal(readCssVariable(block, "bgcard"), "#ffffff");
    assert.equal(readCssVariable(block, "subbackground"), "#efe7d6");
    assert.equal(readCssVariable(block, "text"), "#1f1a12");
    assert.equal(readCssVariable(block, "subText"), "#6b5c43");
    assert.equal(readCssVariable(block, "primary"), "#8a5a00");
    assert.equal(readCssVariable(block, "secondary"), "#eab308");
    assert.equal(readCssVariable(block, "button"), "#7c4a03");
  });

  it("mantém a paleta cósmica e o botão AAA do Eclipse Solar", () => {
    const block = readThemeBlock(css, "eclipse");

    assert.equal(readCssVariable(block, "background"), "#060609");
    assert.equal(readCssVariable(block, "background-2"), "#0c0c12");
    assert.equal(readCssVariable(block, "bgcard"), "#111118");
    assert.equal(readCssVariable(block, "subbackground"), "#1a1a24");
    assert.equal(readCssVariable(block, "text"), "#fafafa");
    assert.equal(readCssVariable(block, "subText"), "#cbd5e1");
    assert.equal(readCssVariable(block, "primary"), "#fbbf24");
    assert.equal(readCssVariable(block, "secondary"), "#f97316");
    assert.equal(readCssVariable(block, "button"), "#9a3412");
  });
});

describe("efeito visual da Nebulosa", () => {
  it("aplica um céu estrelado discreto no tema e no preview", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const block = readThemeBlock(css, "nebula");

    assert.match(block, /\[data-theme="nebula"\] body/);
    assert.match(block, /\[data-theme="nebula"\] \.min-h-screen/);
    assert.match(block, /\.theme-nebula/);
    assert.match(block, /radial-gradient/);
    assert.match(block, /background-size:\s*180px 180px, 240px 240px, 320px 320px/);
    assert.match(block, /background-repeat:\s*repeat/);
    assert.doesNotMatch(block, /animation:/);
  });
});

describe("efeito visual do Eclipse Solar", () => {
  it("aplica um halo de corona suave no tema, no preview e nas páginas internas", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const block = readThemeBlock(css, "eclipse");

    assert.match(block, /\[data-theme="eclipse"\] body/);
    assert.match(block, /\[data-theme="eclipse"\] \.min-h-screen/);
    assert.match(block, /\.theme-eclipse/);
    assert.match(block, /radial-gradient/);
    assert.match(block, /rgba\(251, 191, 36, 0\.26\)/);
    assert.match(block, /rgba\(249, 115, 22, 0\.12\)/);
    assert.match(block, /background-repeat:\s*no-repeat/);
  });
});

describe("contraste do tema Dourado", () => {
  it("atinge contraste AA para textos e AAA para o texto do botão", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const start = css.indexOf('[data-theme="gold"]');
    const end = css.indexOf("@theme inline", start);
    assert.ok(start >= 0 && end > start);
    const block = css.slice(start, end);

    assert.match(block, /\.theme-gold/);
    const background = readCssVariable(block, "background");
    const card = readCssVariable(block, "bgcard");
    const subbackground = readCssVariable(block, "subbackground");
    const text = readCssVariable(block, "text");
    const subText = readCssVariable(block, "subText");
    const primary = readCssVariable(block, "primary");
    const button = readCssVariable(block, "button");

    for (const foreground of [text, subText, primary]) {
      for (const surface of [background, card, subbackground]) {
        assert.ok(
          contrastRatio(foreground, surface) >= 4.5,
          `${foreground} sobre ${surface} precisa de pelo menos 4,5:1`,
        );
      }
    }

    assert.ok(
      contrastRatio("#ffffff", button) >= 7,
      `O texto branco sobre ${button} precisa de pelo menos 7:1`,
    );
  });

  it("restringe o fundo dos botões com texto branco aos temas que precisam de contraste", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const start = css.indexOf('[data-theme="gold"]');
    const end = css.indexOf("@theme inline", start);
    assert.ok(start >= 0 && end > start);
    const block = css.slice(start, end);

    for (const themeId of [
      "gold",
      "aurora",
      "nebula",
      "eclipse",
      "forest",
      "ruby",
      "ocean",
    ]) {
      assert.match(block, new RegExp(`\\[data-theme="${themeId}"\\] \\.text-white`));
      assert.match(block, new RegExp(`\\.theme-${themeId} \\.text-white`));
    }
    assert.match(block, /background-color:\s*var\(--button\)/);
    assert.match(block, /background-image:\s*none/);

    const overrides = [...css.matchAll(/background-color:\s*var\(--button\)/g)];
    assert.equal(overrides.length, 4);
    for (const override of overrides) {
      assert.ok(override.index! > start && override.index! < end);
    }
  });
});

describe("interface da Loja", () => {
  it("mascara o Eclipse e bloqueia o preview enquanto ele está secreto", () => {
    const shop = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/page.tsx"),
      "utf8",
    );

    assert.match(shop, /canPreviewTheme\(previewTheme, state\)/);
    assert.match(shop, /secretLocked \? "\?\?\?" : theme\.name/);
    assert.match(shop, /Tema secreto — desbloqueie para revelar\./);
    assert.match(shop, /"SECRETO"/);
    assert.match(shop, /grid grid-cols-2 gap-2/);
    assert.match(shop, /disabled=\{!previewAvailable\}/);
    assert.match(shop, /"Visualizar tema"/);
    assert.match(shop, /"Preview bloqueado"/);
    assert.match(shop, /"Bloqueado"/);
  });

  it("padroniza o texto de compra da análise de IA", () => {
    const shop = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/page.tsx"),
      "utf8",
    );

    assert.match(shop, /Comprar por 150 moedas/);
    assert.doesNotMatch(shop, /Comprar \(150 moedas\)/);
  });

  it("mantém o toast padrão de tema desbloqueado com ícone Palette", () => {
    const celebration = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/achievement-celebration.tsx"),
      "utf8",
    );

    assert.match(celebration, /Novo tema desbloqueado:/);
    assert.match(celebration, /<Palette /);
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

  it("compra apenas temas pagos, com chave determinística e sem cobrar duas vezes", () => {
    const actions = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/actions.ts"),
      "utf8",
    );
    const start = actions.indexOf("export async function purchaseTheme");
    const end = actions.indexOf("export async function equipTheme", start);
    assert.ok(start >= 0 && end > start);
    const purchase = actions.slice(start, end);

    assert.match(purchase, /findTheme\(themeId\)/);
    assert.match(purchase, /theme\.purchaseOnly/);
    assert.match(purchase, /theme\.priceCoins/);
    assert.match(
      purchase,
      /purchase:\$\{id_usuario\}:theme:\$\{theme\.id\}/,
    );
    assert.match(purchase, /usuario\.unlockedThemes\.includes\(theme\.id\)/);
    assert.match(purchase, /totalShopPurchases: \{ increment: 1 \}/);
    assert.match(purchase, /claimAdminOperationInTx/);
    assert.match(purchase, /InsufficientCoinsError/);
  });

  it("apresenta preço, bloqueia duplo clique e libera o preview no mobile", () => {
    const shop = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/loja/page.tsx"),
      "utf8",
    );

    assert.match(shop, /purchaseTheme/);
    assert.match(shop, /purchasingTheme/);
    assert.match(shop, /Comprar por \$\{theme\.priceCoins\} moedas/);
    assert.match(shop, /max-h-\[90dvh\]/);
    assert.match(shop, /overscroll-contain/);
    assert.match(
      shop,
      /border-\(--subbackground\) bg-\(--bgcard\) p-5 text-\(--text\)/,
    );
    assert.doesNotMatch(shop, /border-white\/20/);
    assert.match(shop, /canPreviewTheme\(theme\.id, state\)/);
    assert.match(shop, /THEME_CATALOG/);
    assert.match(shop, /isThemeUnlocked\(theme\.id, state\)/);
    assert.match(shop, /Faltam \{levelsRemaining\}/);
    assert.match(shop, /<Lock /);
  });
});

describe("reconciliação de tema e prevenção de vazamento entre contas", () => {
  it("normaliza o modo base para light ou dark com fallback seguro", () => {
    assert.equal(normalizeBaseThemeMode("dark"), "dark");
    assert.equal(normalizeBaseThemeMode("light"), "light");
    assert.equal(normalizeBaseThemeMode("default"), "light");
    assert.equal(normalizeBaseThemeMode("eclipse"), "light");
    assert.equal(normalizeBaseThemeMode(null), "light");
  });

  it("identifica temas cosméticos corretamente", () => {
    assert.equal(isCosmeticTheme("eclipse"), true);
    assert.equal(isCosmeticTheme("paper"), true);
    assert.equal(isCosmeticTheme("default"), false);
    assert.equal(isCosmeticTheme("light"), false);
    assert.equal(isCosmeticTheme("dark"), false);
    assert.equal(isCosmeticTheme(null), false);
  });

  it("resolve tema padrão preservando o modo base claro ou escuro", () => {
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "default", level: 15, unlockedThemes: ["eclipse"] },
        "light",
      ),
      "light",
    );
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "default", level: 1, unlockedThemes: [] },
        "dark",
      ),
      "dark",
    );
  });

  it("aplica tema cosmético apenas quando desbloqueado e derruba para modo base se bloqueado ou inválido", () => {
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "eclipse", level: 15, unlockedThemes: [] },
        "light",
      ),
      "eclipse",
    );
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "eclipse", level: 1, unlockedThemes: [] },
        "dark",
      ),
      "dark",
    );
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "paper", level: 1, unlockedThemes: ["paper"] },
        "light",
      ),
      "paper",
    );
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "paper", level: 20, unlockedThemes: [] },
        "light",
      ),
      "light",
    );
    assert.equal(
      resolveEffectiveTheme(
        { currentTheme: "tema-inexistente", level: 20, unlockedThemes: [] },
        "dark",
      ),
      "dark",
    );
  });

  it("GET /api/theme retorna currentTheme, level e unlockedThemes sem cache", () => {
    const apiTheme = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/theme/route.ts"),
      "utf8",
    );
    assert.match(apiTheme, /currentTheme:\s*true/);
    assert.match(apiTheme, /level:\s*true/);
    assert.match(apiTheme, /unlockedThemes:\s*true/);
    assert.match(apiTheme, /no-store/);
  });

  it("ThemeSync usa no-store, depende do email da sessão e limpa tema no logout/login/register", () => {
    const providers = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/Providers.tsx"),
      "utf8",
    );
    const themeSwitch = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ThemeSwitch.tsx"),
      "utf8",
    );
    const profileClient = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/profile/_components/ProfileClient.tsx"),
      "utf8",
    );
    const loginPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/login/page.tsx"),
      "utf8",
    );
    const registerPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/register/page.tsx"),
      "utf8",
    );

    assert.match(providers, /cache:\s*"no-store"/);
    assert.match(providers, /session\?\.user\?\.email/);
    assert.match(providers, /resolveEffectiveTheme/);
    assert.match(providers, /resetCosmeticThemeToBaseMode/);
    assert.match(themeSwitch, /saveBaseMode/);
    assert.match(profileClient, /resetCosmeticThemeToBaseMode/);
    assert.match(loginPage, /resetCosmeticThemeToBaseMode/);
    assert.match(registerPage, /resetCosmeticThemeToBaseMode/);
  });
});
