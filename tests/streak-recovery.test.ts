import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  addDaysToDateKey,
  STREAK_RECOVERY_COST,
  STREAK_RECOVERY_MIN_STREAK,
  resolveStreakRecovery,
  streakRecoveryIdempotencyKey,
  toStreakRecoveryOffer,
  type StreakRecoverySnapshot,
} from "../src/lib/streak-recovery.ts";
import { dateKeyToUtcDate } from "../src/lib/streak-utils.ts";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

function snapshot(
  overrides: Partial<StreakRecoverySnapshot> = {},
): StreakRecoverySnapshot {
  return {
    todayKey: "2026-12-10",
    lastActiveDayKey: "2026-12-08",
    streakCount: 0,
    previousStreak: 7,
    hasHistoryForMissedDay: false,
    streakShields: 0,
    streakFrozenUntilKey: null,
    coins: 300,
    ...overrides,
  };
}

describe("constantes e helpers da restauração de ofensiva", () => {
  it("usa custo fixo de 150 moedas e ofensiva mínima de 2 dias", () => {
    assert.equal(STREAK_RECOVERY_COST, 150);
    assert.equal(STREAK_RECOVERY_MIN_STREAK, 2);
  });

  it("converte chaves de calendário em meia-noite UTC", () => {
    assert.equal(
      dateKeyToUtcDate("2026-12-08").toISOString(),
      "2026-12-08T00:00:00.000Z",
    );
    assert.equal(addDaysToDateKey("2026-12-31", 1), "2027-01-01");
    assert.equal(addDaysToDateKey("2026-03-01", -1), "2026-02-28");
  });

  it("gera chave de idempotência por usuário e dia perdido", () => {
    assert.equal(
      streakRecoveryIdempotencyKey(7, "2026-12-09"),
      "streak_recovery:7:2026-12-09",
    );
  });
});

describe("resolveStreakRecovery — elegibilidade", () => {
  it("libera quando perdeu exatamente um dia e tinha ofensiva", () => {
    const decision = resolveStreakRecovery(snapshot());

    assert.equal(decision.eligible, true);
    if (!decision.eligible) return;
    assert.equal(decision.previousStreak, 7);
    assert.equal(decision.missedDayKey, "2026-12-09");
    assert.equal(decision.cost, STREAK_RECOVERY_COST);
    assert.equal(decision.canAfford, true);
    assert.equal(decision.expiresOn, "2026-12-10");
  });

  it("usa o streakCount quando o cron ainda não preservou o valor", () => {
    const decision = resolveStreakRecovery(
      snapshot({ streakCount: 4, previousStreak: null }),
    );

    assert.equal(decision.eligible, true);
    if (!decision.eligible) return;
    assert.equal(decision.previousStreak, 4);
  });

  it("bloqueia quem nunca teve atividade", () => {
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ lastActiveDayKey: null })),
      { eligible: false, reason: "sem-atividade" },
    );
  });

  it("bloqueia quando a ofensiva está ativa (tarefa hoje ou ontem)", () => {
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ lastActiveDayKey: "2026-12-10" })),
      { eligible: false, reason: "ofensiva-ativa" },
    );
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ lastActiveDayKey: "2026-12-09" })),
      { eligible: false, reason: "ofensiva-ativa" },
    );
  });

  it("bloqueia depois da janela de um dia", () => {
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ lastActiveDayKey: "2026-12-07" })),
      { eligible: false, reason: "muito-tarde" },
    );
  });

  it("não cobra quando escudo ou congelamento já protegeram o dia", () => {
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ hasHistoryForMissedDay: true })),
      { eligible: false, reason: "protegida" },
    );
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ streakShields: 1 })),
      { eligible: false, reason: "protegida" },
    );
    assert.deepEqual(
      resolveStreakRecovery(
        snapshot({ streakFrozenUntilKey: "2026-12-09" }),
      ),
      { eligible: false, reason: "protegida" },
    );
  });

  it("aceita congelamento que expirou antes do dia perdido", () => {
    const decision = resolveStreakRecovery(
      snapshot({ streakFrozenUntilKey: "2026-12-07" }),
    );
    assert.equal(decision.eligible, true);
  });

  it("bloqueia ofensiva curta demais", () => {
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ previousStreak: 1 })),
      { eligible: false, reason: "sem-ofensiva" },
    );
  });

  it("bloqueia estado inconsistente entre streakCount e previousStreak", () => {
    assert.deepEqual(
      resolveStreakRecovery(snapshot({ streakCount: 4, previousStreak: 7 })),
      { eligible: false, reason: "estado-inconsistente" },
    );
  });

  it("mantém a oferta mesmo sem saldo suficiente", () => {
    const decision = resolveStreakRecovery(snapshot({ coins: 100 }));

    assert.equal(decision.eligible, true);
    if (!decision.eligible) return;
    assert.equal(decision.canAfford, false);
  });

  it("trata a virada de ano na conta de dias", () => {
    const decision = resolveStreakRecovery(
      snapshot({
        todayKey: "2027-01-02",
        lastActiveDayKey: "2026-12-31",
      }),
    );

    assert.equal(decision.eligible, true);
    if (!decision.eligible) return;
    assert.equal(decision.missedDayKey, "2027-01-01");
  });
});

describe("toStreakRecoveryOffer", () => {
  it("retorna null quando não é elegível", () => {
    assert.equal(
      toStreakRecoveryOffer(
        { eligible: false, reason: "muito-tarde" },
        300,
      ),
      null,
    );
  });

  it("expõe oferta pronta para a UI", () => {
    const offer = toStreakRecoveryOffer(
      resolveStreakRecovery(snapshot({ coins: 200 })),
      200,
    );

    assert.deepEqual(offer, {
      previousStreak: 7,
      cost: STREAK_RECOVERY_COST,
      coins: 200,
      canAfford: true,
      expiresOn: "2026-12-10",
    });
  });
});

describe("registro do rompimento da ofensiva", () => {
  it("o cron preserva o valor perdido com UPDATE condicional", () => {
    const cron = read("src/app/api/cron/notifications/route.ts");
    assert.match(
      cron,
      /resetStreakCount: async \(userId, lostStreakCount, missedDate\)/,
    );
    assert.match(cron, /"previous_streak" = \$\{lostStreakCount\}/);
    assert.match(cron, /"streak_broken_at" = now\(\)/);
    assert.match(cron, /NOT EXISTS/);
    assert.match(cron, /"streak_count" = \$\{lostStreakCount\}/);
  });

  it("a ferramenta admin registra o rompimento do mesmo jeito", () => {
    const tools = read("src/lib/admin-test-tools.ts");
    assert.match(tools, /resetStreakCount: async \(/);
    assert.match(tools, /"previous_streak" = \$\{lostStreakCount\}/);
    assert.match(tools, /"streak_broken_at" = now\(\)/);
  });

  it("a conclusão de tarefa limpa a oferta ao recomeçar a ofensiva", () => {
    const gamification = read("src/lib/gamification.ts");
    assert.match(gamification, /previousStreak: null, streakBrokenAt: null/);
    assert.match(gamification, /isFirstTaskOfDay/);
  });

  it("grava o dia no fuso do usuário com data UTC (@db.Date)", () => {
    const gamification = read("src/lib/gamification.ts");
    assert.match(
      gamification,
      /getDateKeyInTimezone\(new Date\(\), usuario\.timezone\)/,
    );
    assert.match(gamification, /dateKeyToUtcDate\(todayKey\)/);
    assert.match(gamification, /dateOnlyKey\(usuario\.lastActiveDay\)/);
    assert.match(gamification, /"timezone"/);
  });
});

describe("migration da restauração de ofensiva", () => {
  const sql = read("prisma/migrations/20261203_add_streak_recovery.sql");

  it("adiciona as duas colunas de forma idempotente", () => {
    assert.match(sql, /ADD COLUMN IF NOT EXISTS previous_streak INTEGER/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS streak_broken_at TIMESTAMP/);
  });

  it("garante previous_streak não negativo com CHECK idempotente", () => {
    assert.match(sql, /usuario_previous_streak_check/);
    assert.match(sql, /previous_streak >= 0/);
    assert.match(sql, /IF NOT EXISTS/);
  });

  it("é estrutural e não altera dados", () => {
    assert.doesNotMatch(sql, /\b(DELETE|UPDATE|INSERT)\b/i);
  });

  it("declara os campos mapeados no schema", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(schema, /previousStreak\s+Int\?\s+@map\("previous_streak"\)/);
    assert.match(
      schema,
      /streakBrokenAt\s+DateTime\?\s+@map\("streak_broken_at"\)/,
    );
  });
});

describe("serviço e rota de restauração", () => {
  it("o serviço roda em transação interativa com lock", () => {
    const service = read("src/lib/streak-recovery-service.ts");
    assert.match(service, /INTERACTIVE_TRANSACTION_OPTIONS/);
    assert.match(service, /FOR UPDATE/);
    assert.match(service, /debitCoinsInTxWithResult/);
    assert.match(service, /type: "streak_recovery"/);
    assert.match(service, /streakRecoveryIdempotencyKey/);
    assert.match(service, /previousStreak: null/);
    assert.match(service, /streakBrokenAt: null/);
    assert.match(service, /streakHistory\.upsert/);
    assert.match(service, /xpEarned: 0/);
    assert.match(service, /protected: true/);
    assert.match(service, /syncAchievementsInTx/);
    assert.match(service, /lastActiveDay: missedDate/);
    assert.doesNotMatch(service, /xpPoints: nextXpPoints/);
  });

  it("a rota exige sessão e mapeia os erros de domínio", () => {
    const route = read("src/app/api/gamification/recover-streak/route.ts");
    assert.match(route, /getUsuarioId/);
    assert.match(route, /export const maxDuration = 30/);
    assert.match(route, /status: 401/);
    assert.match(route, /error\.status/);
    assert.match(route, /console\.error/);
    assert.match(route, /status: 500/);
    assert.doesNotMatch(route, /searchParams|body|userId/);
  });

  it("o extrato ganha rótulo e ícone próprios", () => {
    const history = read("src/lib/coin-history.ts");
    assert.match(history, /streak_recovery/);
    assert.match(history, /Restauração de ofensiva/);
    assert.match(history, /\| "flame"/);

    const component = read(
      "src/app/loja/historico/_components/CoinHistory.tsx",
    );
    assert.match(component, /Flame/);
    assert.match(component, /flame: Flame/);
  });

  it("o dashboard calcula a oferta sem escrever no banco", () => {
    const dashboard = read("src/lib/dashboard.ts");
    assert.match(dashboard, /resolveStreakRecovery/);
    assert.match(dashboard, /toStreakRecoveryOffer/);
    assert.match(dashboard, /streakRecovery,/);
    assert.match(dashboard, /usuario\.previousStreak/);
    assert.match(dashboard, /usuario\.streakFrozenUntil/);
  });

  it("o tipo de débito da restauração não conta como compra da Loja", () => {
    const engine = read("src/lib/coins-engine.ts");
    assert.match(
      engine,
      /CoinDebitType = "purchase" \| "admin_adjust" \| "streak_recovery"/,
    );
    assert.match(engine, /txType === "purchase" \? amount : 0/);
  });
});

describe("card de restauração no dashboard", () => {
  const card = read("src/components/dashboard/StreakRecoveryCard.tsx");

  it("é um client component com ação travada contra duplo clique", () => {
    assert.match(card, /"use client"/);
    assert.match(card, /type="button"/);
    assert.match(card, /aria-busy=\{restoring\}/);
    assert.match(card, /disabled=\{restoring\}/);
    assert.match(card, /min-h-\[44px\]/);
  });

  it("chama a rota certa e atualiza Sidebar/Perfil", () => {
    assert.match(card, /fetch\("\/api\/gamification\/recover-streak"/);
    assert.match(card, /gamification:update/);
    assert.match(card, /href="\/loja"/);
  });

  it("usa apenas tokens de tema (sem cores fixas)", () => {
    assert.doesNotMatch(card, /#[0-9a-f]{3,8}\b/i);
    assert.match(card, /bg-\[var\(--bgcard\)\]/);
    assert.match(card, /border-\[var\(--subbackground\)\]/);
    assert.match(card, /bg-\[var\(--button\)\]/);
    assert.match(card, /text-\[var\(--text\)\]/);
    assert.match(card, /text-\[var\(--subText\)\]/);
  });

  it("o dashboard renderiza a oferta somente quando existe", () => {
    const page = read("src/app/dashboard/page.tsx");
    assert.match(page, /import StreakRecoveryCard/);
    assert.match(page, /summary\.data\.streakRecovery &&/);
    assert.match(page, /<StreakRecoveryCard/);
    assert.match(page, /onRestored=\{summary\.reload\}/);
  });

  it("documenta o recurso e a chave no AGENTS.md", () => {
    const agents = read("AGENTS.md");
    assert.match(agents, /### Restauração de ofensiva/);
    assert.match(agents, /streak_recovery:\{userId\}:\{missedDay\}/);
    assert.match(agents, /20261203_add_streak_recovery\.sql/);
  });
});
