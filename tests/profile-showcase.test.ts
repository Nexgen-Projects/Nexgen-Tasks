import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_PROFILE_TIME_ZONE,
  FEATURED_ACHIEVEMENTS_LIMIT,
  formatProfileDate,
  resolveProfileTheme,
  resolveProfileTimeZone,
  selectFeaturedAchievements,
  type FeaturedAchievement,
} from "../src/lib/profile-showcase.ts";
import { THEME_CATALOG } from "../src/lib/themes.ts";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

function achievement(
  id: string,
  overrides: Partial<FeaturedAchievement> = {},
): FeaturedAchievement {
  return {
    id,
    code: id,
    name: `Conquista ${id}`,
    description: "Descrição da conquista",
    icon: "trophy",
    rarity: "comum",
    unlockedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("seleção da vitrine de conquistas", () => {
  it("ordena por raridade e depois pela data de desbloqueio mais recente", () => {
    const items = [
      achievement("comum-recente", {
        rarity: "comum",
        unlockedAt: "2026-11-30T12:00:00.000Z",
      }),
      achievement("lendaria-antiga", {
        rarity: "lendaria",
        unlockedAt: "2026-01-01T12:00:00.000Z",
      }),
      achievement("epica", {
        rarity: "epica",
        unlockedAt: "2026-05-01T12:00:00.000Z",
      }),
      achievement("rara", {
        rarity: "rara",
        unlockedAt: "2026-06-01T12:00:00.000Z",
      }),
      achievement("lendaria-nova", {
        rarity: "lendaria",
        unlockedAt: "2026-10-01T12:00:00.000Z",
      }),
    ];

    const result = selectFeaturedAchievements(items);

    assert.deepEqual(
      result.map((item) => item.id),
      ["lendaria-nova", "lendaria-antiga", "epica", "rara", "comum-recente"],
    );
  });

  it("limita a quantidade exibida e aceita lista vazia", () => {
    const items = Array.from({ length: 8 }, (_, index) =>
      achievement(`item-${index}`),
    );

    assert.equal(FEATURED_ACHIEVEMENTS_LIMIT, 6);
    assert.equal(selectFeaturedAchievements(items).length, 6);
    assert.equal(selectFeaturedAchievements(items, 2).length, 2);
    assert.equal(selectFeaturedAchievements(items, 0).length, 0);
    assert.deepEqual(selectFeaturedAchievements([]), []);
  });
});

describe("tema e datas da vitrine", () => {
  it("resolve o tema ativo e cai para default quando inválido", () => {
    for (const theme of THEME_CATALOG) {
      assert.equal(resolveProfileTheme(theme.id).id, theme.id);
    }

    assert.equal(resolveProfileTheme("paper").name, "Papel");
    assert.equal(resolveProfileTheme("nao-existe").id, "default");
    assert.equal(resolveProfileTheme(null).id, "default");
    assert.equal(resolveProfileTheme(undefined).id, "default");
  });

  it("usa fuso seguro e formata datas em pt-BR", () => {
    assert.equal(resolveProfileTimeZone("America/Sao_Paulo"), "America/Sao_Paulo");
    assert.equal(resolveProfileTimeZone("Fuso/Invalido"), DEFAULT_PROFILE_TIME_ZONE);
    assert.equal(resolveProfileTimeZone(null), DEFAULT_PROFILE_TIME_ZONE);

    const formatted = formatProfileDate(
      "2026-11-30T12:00:00.000Z",
      "America/Sao_Paulo",
    );

    assert.ok(formatted);
    assert.match(formatted, /2026/);
    assert.match(formatted, /nov/);
    assert.equal(formatProfileDate(null, "America/Sao_Paulo"), null);
    assert.equal(formatProfileDate("data-invalida", "America/Sao_Paulo"), null);
  });
});

describe("estrutura da vitrine social", () => {
  it("isola dados privados com isOwner e mantém o restante público", () => {
    const showcase = readSource("src/components/profile/ProfileShowcase.tsx");

    assert.match(showcase, /isOwner\?: boolean/);
    assert.match(showcase, /isOwner = true/);
    assert.match(showcase, /isOwner && user\.email/);
    assert.match(showcase, /isOwner && user\.isAdmin/);
    assert.match(showcase, /isOwner && memberSinceLabel/);
    assert.match(
      showcase,
      /\{isOwner && \(\s*<div className="mt-3 flex flex-wrap items-center justify-between gap-2">/,
    );
    assert.match(showcase, /resolvedCoinHistoryHref/);
    assert.match(showcase, /Tema ativo: \{theme\.name\}/);
    assert.match(showcase, /Vitrine de conquistas/);
    assert.match(showcase, /Sua vitrine está esperando a primeira conquista/);
  });

  it("usa ícones de conquista mapeados e não renderiza emojis", () => {
    const showcase = readSource("src/components/profile/ProfileShowcase.tsx");

    assert.match(showcase, /AchievementIcon icon=\{achievement\.icon\}/);
    assert.match(showcase, /ACHIEVEMENT_RARITY_LABELS/);
    assert.doesNotMatch(showcase, /[\u{1F300}-\u{1FAFF}]/u);
  });

  it("usa tokens de tema, tabular-nums e proteção contra overflow no mobile", () => {
    const showcase = readSource("src/components/profile/ProfileShowcase.tsx");

    assert.match(showcase, /bg-\[var\(--bgcard\)\]/);
    assert.match(showcase, /bg-\[var\(--subbackground\)\]/);
    assert.match(showcase, /text-\[var\(--text\)\]/);
    assert.match(showcase, /text-\[var\(--subText\)\]/);
    assert.doesNotMatch(showcase, /text-white/);
    assert.match(showcase, /w-16 h-16 shrink-0 rounded-full/);
    assert.match(showcase, /min-w-0 flex-1/);
    assert.match(showcase, /tabular-nums/);
    assert.match(showcase, /line-clamp-2/);
    assert.match(showcase, /grid grid-cols-2 gap-3 sm:grid-cols-4/);
    assert.match(showcase, /grid gap-3 sm:grid-cols-2 xl:grid-cols-3/);
  });

  it("mapeia todos os temas para ícones lucide", () => {
    const themeIcon = readSource("src/components/ThemeIcon.tsx");

    assert.match(themeIcon, /Record<ThemeId, LucideIcon>/);
    for (const icon of [
      "Palette",
      "Moon",
      "Leaf",
      "Sparkles",
      "Zap",
      "MoonStar",
      "Crown",
      "FileText",
      "Gem",
      "Waves",
      "Sun",
    ]) {
      assert.match(themeIcon, new RegExp(icon));
    }
  });

  it("carrega somente conquistas ativas e delega a ordenação para a função pura", () => {
    const loader = readSource("src/lib/profile-showcase-data.ts");

    assert.match(loader, /where: \{ userId, achievement: \{ isActive: true \} \}/);
    assert.match(loader, /orderBy: \{ unlockedAt: "desc" \}/);
    assert.match(loader, /selectFeaturedAchievements\(achievements\)/);
    assert.match(loader, /unlockedCount: achievements\.length/);
  });
});

describe("integração do perfil", () => {
  it("mantém a página como server component com sessão e redirecionamento", () => {
    const page = readSource("src/app/profile/page.tsx");

    assert.doesNotMatch(page, /"use client"/);
    assert.match(page, /export const dynamic = "force-dynamic"/);
    assert.match(page, /getServerSession\(authOptions\)/);
    assert.match(page, /redirect\("\/login"\)/);
    assert.match(page, /loadProfileShowcase\(usuario\.id_usuario\)/);
    assert.match(page, /<MobileNavigation \/>/);
    assert.match(page, /<ProfileClient/);
  });

  it("mantém os formulários no client e remove o GamificationProgress duplicado", () => {
    const client = readSource("src/app/profile/_components/ProfileClient.tsx");

    assert.match(client, /"use client"/);
    assert.match(client, /<ProfileShowcase/);
    assert.match(client, /handleChangePassword/);
    assert.match(client, /handleDeleteAccount/);
    assert.match(client, /signOut/);
    assert.doesNotMatch(client, /<GamificationProgress/);
  });
});
