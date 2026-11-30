import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { claimAdminOperationInTx } from "../src/lib/admin-operation.ts";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

const OPERATION_ID = "11111111-1111-4111-8111-111111111111";

describe("autorização do Modo Admin", () => {
  it("exige sessão, role USER_ADMIN e cookie exato no servidor", () => {
    const source = readSource("src/lib/admin-auth.ts");

    assert.match(source, /getUsuarioId\(\)/);
    assert.match(source, /status: 401/);
    assert.match(source, /status: 403/);
    assert.match(source, /usuario\?\.role === "USER_ADMIN"/);
    assert.match(source, /isAdminModeCookieEnabled\(cookieStore\.toString\(\)\)/);
    assert.doesNotMatch(source, /document\.cookie/);
  });

  it("protege GET e POST das ferramentas com requireAdminMode", () => {
    const source = readSource("src/app/api/admin/test-tools/route.ts");

    assert.equal((source.match(/await requireAdminMode\(\)/g) ?? []).length, 2);
    assert.match(source, /status: auth\.status/);
    assert.match(source, /runAdminTestTool\(auth\.userId, input\)/);
    assert.doesNotMatch(source, /body\.userId|body\.id_usuario/);
  });

  it("não permite escolher outro usuário pelo corpo da requisição", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /runAdminTestTool\(\s*userId: number/);
    assert.match(source, /where: \{ id_usuario: userId \}/);
    assert.doesNotMatch(source, /input\.userId|input\.id_usuario/);
  });
});

describe("validação e allowlist das ferramentas admin", () => {
  it("limita as ações à allowlist e exige UUID de operação", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    for (const action of [
      "grant-xp",
      "recalculate-level",
      "grant-level-up-coins",
      "adjust-coins",
      "grant-shop-item",
      "record-streak-day",
      "run-streak-protection",
      "sync-achievements",
      "unlock-achievement",
      "unlock-theme",
      "equip-theme",
    ]) {
      assert.ok(source.includes(`"${action}"`), `ação ausente: ${action}`);
    }

    assert.match(source, /ADMIN_TEST_TOOL_ACTIONS\.some/);
    assert.match(source, /isValidUuid\(input\.operationId\)/);
    assert.match(source, /Tema inválido/);
    assert.match(source, /Conquista inválida/);
    assert.match(source, /Item da Loja inválido/);
  });

  it("valida valores, motivos e datas antes de mutar dados", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /Number\.isInteger\(value\)/);
    assert.match(source, /amount === 0/);
    assert.match(source, /Informe o motivo do ajuste/);
    assert.match(source, /DATE_KEY_PATTERN/);
    assert.match(source, /date\.toISOString\(\)\.slice\(0, 10\) !== value/);
    assert.match(source, /dayType !== "real" && input\.dayType !== "protected"/);
  });
});

describe("idempotência e preservação do ledger", () => {
  it("marca operações admin com amount zero e chave única", async () => {
    const captured: { strings: string[]; values: unknown[] } = {
      strings: [],
      values: [],
    };
    const tx = {
      $executeRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
        captured.strings = [...strings];
        captured.values = values;
        return 1;
      },
    };

    const applied = await claimAdminOperationInTx(
      tx as never,
      7,
      OPERATION_ID,
      "grant-xp",
      "Concessão de 100 XP",
    );

    assert.equal(applied, true);
    assert.ok(captured.values.includes(`admin-test:7:grant-xp:${OPERATION_ID}`));
    assert.match(captured.strings.join(" "), /\(\s*SELECT "coins"[\s\S]*?\)\s*,\s*'admin_test'/);
    assert.match(captured.strings.join(" "), /ON CONFLICT \("idempotency_key"\) DO NOTHING/);
  });

  it("retorna false quando a chave já existe", async () => {
    const tx = { $executeRaw: async () => 0 };
    const applied = await claimAdminOperationInTx(
      tx as never,
      7,
      OPERATION_ID,
      "grant-xp",
      "Concessão de 100 XP",
    );
    assert.equal(applied, false);
  });

  it("usa o serviço de ajuste de moedas com ledger e idempotência", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /applyAdminCoinAdjustmentWithStore/);
    assert.match(source, /createPrismaCoinStore\(prisma\)/);
    assert.match(source, /admin-test:\$\{userId\}:adjust-coins:\$\{input\.operationId\}/);
    assert.match(source, /InsufficientCoinsError/);
  });

  it("torna os quatro resgates admin da Loja idempotentes", () => {
    const files = [
      "src/app/api/loja/route.ts",
      "src/app/api/loja/buy-xp-multiplier/route.ts",
      "src/app/loja/actions.ts",
    ];

    for (const file of files) {
      const source = readSource(file);
      assert.match(source, /claimAdminOperationInTx/, file);
      assert.match(source, /if \(!claimed\)/, file);
    }

    const actions = readSource("src/app/loja/actions.ts");
    assert.match(actions, /"shop-freeze"/);
    assert.match(actions, /"shop-ai"/);
  });

  it("só entrega o item após um débito efetivamente aplicado", () => {
    const files = [
      "src/app/api/loja/route.ts",
      "src/app/api/loja/buy-xp-multiplier/route.ts",
      "src/app/loja/actions.ts",
    ];

    for (const file of files) {
      const source = readSource(file);
      assert.match(source, /debitCoinsInTxWithResult/, file);
      assert.match(source, /if \(!debit\.applied\)/, file);
      assert.doesNotMatch(source, /const existingTx = await tx\.coinTransaction\.findUnique/, file);
    }

    const shieldRoute = readSource("src/app/api/loja/route.ts");
    assert.match(shieldRoute, /req\.json\(\)\.catch\(\(\) => null\)/);
    assert.match(shieldRoute, /Corpo da requisição inválido/);
  });
});

describe("integração com streak, conquistas e temas", () => {
  it("reutiliza o motor de proteção e sincronização de conquistas", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /runStreakProtection\(store, localNow\)/);
    assert.match(source, /syncAchievements\(userId\)/);
    assert.match(source, /computeLongestStreak\(dateKeys\)/);
    assert.match(source, /computeTaskCompletionStreakUpdate/);
  });

  it("não repete o grant retroativo de níveis nem reduz o recorde", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /grant_migration:\$\{userId\}:levels/);
    assert.match(source, /migrationGrant\.amount \/ COINS_PER_LEVEL_UP/);
    assert.match(
      source,
      /const longestStreak = Math\.max\(\s*usuario\.longestStreak,\s*computeLongestStreak\(dateKeys\)/,
    );
  });

  it("executa a proteção no fuso do cron e em uma transação só", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /timeZone: "America\/Sao_Paulo"/);
    assert.match(source, /return prisma\.\$transaction\(async \(tx\) =>/);
    assert.match(source, /syncAchievementsInTx\(tx, userId\)/);
    assert.match(source, /streakShields: \{ gt: 0 \}/);
  });

  it("desbloqueia conquistas sem duplicar recompensas", () => {
    const source = readSource("src/lib/admin-test-tools.ts");

    assert.match(source, /ON CONFLICT \("id_usuario", "achievement_id"\) DO NOTHING/);
    assert.match(source, /achievement:\$\{userId\}:\$\{achievement\.id\}/);
    assert.match(source, /inserted\.length === 0/);
    assert.match(source, /ACHIEVEMENT_CATALOG\.some/);
  });

  it("libera temas e equipa pelo fluxo estrito existente", () => {
    const service = readSource("src/lib/admin-test-tools.ts");
    const route = readSource("src/app/api/admin/test-tools/route.ts");
    const equip = readSource("src/app/loja/actions.ts");

    assert.match(service, /unlockedThemes: \[\.\.\.usuario\.unlockedThemes, theme\.id\]/);
    assert.match(route, /await equipTheme\(input\.themeId \?\? ""\)/);
    assert.match(route, /result\.applied = true/);
    assert.doesNotMatch(
      service,
      /case "equip-theme":\s*outcome = await unlockTheme/,
    );
    const equipStart = equip.indexOf("export async function equipTheme");
    const equipEnd = equip.indexOf("export async function purchaseStreakFreeze", equipStart);
    assert.ok(equipStart >= 0 && equipEnd > equipStart);
    const equipThemeSource = equip.slice(equipStart, equipEnd);
    assert.match(equipThemeSource, /if \(!isThemeUnlocked\(theme, usuario\)\)/);
    assert.doesNotMatch(equipThemeSource, /USER_ADMIN|admin_mode_enabled/);
  });
});

describe("IA e Push usam autorização do servidor", () => {
  it("a cota de IA confia em isAdmin retornado pela API", () => {
    const source = readSource("src/hooks/useAiQuota.ts");

    assert.match(source, /const isAdminMode = data\.isAdmin === true/);
    assert.doesNotMatch(source, /document\.cookie/);
  });

  it("o teste de Push recebe isAdmin do servidor e exige Modo Admin na rota", () => {
    const component = readSource("src/components/PushNotificationSettings.tsx");
    const route = readSource("src/app/api/notifications/send/route.ts");
    const settings = readSource("src/app/settings/page.tsx");
    const toggle = readSource("src/components/AdminModeToggle.tsx");

    assert.match(component, /isAdminMode: boolean/);
    assert.match(component, /Testar como Admin/);
    assert.doesNotMatch(component, /document\.cookie/);
    assert.match(route, /isAdminModeEnabledForUser\(userId\)/);
    assert.match(route, /status: 403/);
    assert.match(settings, /isAdminMode=\{isAdminMode\}/);
    assert.match(toggle, /router\.refresh\(\)/);
  });

  it("valida o corpo do Push e aceita apenas URLs relativas", () => {
    const route = readSource("src/app/api/notifications/send/route.ts");

    assert.match(route, /Array\.isArray\(rawBody\)/);
    assert.match(route, /requestedUrl\.startsWith\("\/"\)/);
    assert.match(route, /!requestedUrl\.startsWith\("\/\/"\)/);
    assert.match(route, /body\.title\.trim\(\)\.slice\(0, 120\)/);
  });
});

describe("interface das ferramentas admin", () => {
  it("expõe as seções e ações aprovadas em Configurações", () => {
    const source = readSource("src/components/AdminTestTools.tsx");

    for (const section of [
      "XP e Nível",
      "Moedas",
      "Loja",
      "Streak e Ciclos",
      "Conquistas",
      "Temas",
    ]) {
      assert.ok(source.includes(section), `seção ausente: ${section}`);
    }

    assert.match(source, /crypto\.randomUUID\(\)/);
    assert.match(source, /operationId/);
    const settings = readSource("src/app/settings/page.tsx");
    assert.match(settings, /<AdminTestTools isAdminMode=\{isAdminMode\} \/>/);
  });

  it("aplica o tema equipado imediatamente no cliente", () => {
    const source = readSource("src/components/AdminTestTools.tsx");

    assert.match(source, /import \{ useTheme \} from "next-themes"/);
    assert.match(source, /const \{ resolvedTheme, setTheme \} = useTheme\(\)/);
    assert.match(source, /action === "equip-theme"/);
    assert.match(source, /data\.state\?\.currentTheme/);
    assert.match(source, /resolvedTheme === "dark"/);
    assert.match(source, /setTheme\(/);
  });

  it("não usa emojis nem acesso direto ao banco no cliente", () => {
    const source = readSource("src/components/AdminTestTools.tsx");

    assert.doesNotMatch(source, /@\/lib\/prisma|@prisma/);
    assert.doesNotMatch(source, /[\u{1F300}-\u{1FAFF}]/u);
  });
});
