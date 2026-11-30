import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ACHIEVEMENT_CATALOG,
  COIN_REWARD_BY_RARITY,
} from "../src/lib/achievements-catalog.ts";
import {
  computeMetricsFromRawData,
  evaluateAchievementCode,
  type RawUserAchievementInputs,
} from "../src/lib/achievements-engine.ts";
import {
  applyInitialCoinsGrantForUser,
  applyAdminCoinAdjustmentWithStore,
  COINS_PER_BACKLOG,
  COINS_PER_LEVEL_UP,
  COINS_PER_TASK,
  COINS_PER_WEEKLY_TASK,
  computeInitialCoinsGrant,
  creditCoinsWithStore,
  debitCoinsInAdapter,
  debitCoinsInAdapterWithResult,
  debitCoinsWithStore,
  grantLevelUpCoinsWithStore,
  InsufficientCoinsError,
  isValidUuid,
  type CoinStore,
  type CoinTxAdapter,
} from "../src/lib/coins-engine.ts";

type LedgerRow = {
  userId: number;
  amount: number;
  balanceAfter: number;
  type: string;
  referenceType: string | null;
  referenceId: string | null;
  description: string | null;
  idempotencyKey: string;
};

type MemoryUser = {
  coins: number;
  totalCoinsSpent: number;
  unlockedThemes: Set<string>;
};

/**
 * Store em memória com mutex assíncrono por usuário simulando `SELECT ... FOR UPDATE`
 * e `ON CONFLICT (idempotency_key) DO NOTHING` do PostgreSQL.
 */
function createInMemoryCoinStore(
  initialUsers: Record<
    number,
    { coins: number; totalCoinsSpent?: number; unlockedThemes?: string[] }
  >,
) {
  const users = new Map<number, MemoryUser>();
  for (const [id, data] of Object.entries(initialUsers)) {
    users.set(Number(id), {
      coins: data.coins,
      totalCoinsSpent: data.totalCoinsSpent ?? 0,
      unlockedThemes: new Set(data.unlockedThemes ?? []),
    });
  }

  const ledger: LedgerRow[] = [];
  const usedKeys = new Set<string>();
  const locks = new Map<number, Promise<void>>();

  async function withUserLock<T>(
    userId: number,
    fn: (tx: CoinTxAdapter, user: MemoryUser) => Promise<T>,
  ): Promise<T> {
    const prev = locks.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    locks.set(userId, prev.then(() => next));

    await prev;
    try {
      const user = users.get(userId);
      if (!user) throw new Error("Usuário não encontrado");

      const adapter: CoinTxAdapter = {
        lockUserCoins: async (uid) => {
          await new Promise((r) => setTimeout(r, 2));
          return users.get(uid)?.coins ?? null;
        },
        insertTransactionOnConflictDoNothing: async (input) => {
          if (usedKeys.has(input.idempotencyKey)) {
            return false;
          }
          usedKeys.add(input.idempotencyKey);
          ledger.push(input);
          return true;
        },
        hasTransactionByKey: async (key) => usedKeys.has(key),
        updateUserCoins: async (uid, newBalance, spentIncrement) => {
          const target = users.get(uid);
          if (!target) return;
          target.coins = newBalance;
          if (spentIncrement && spentIncrement > 0) {
            target.totalCoinsSpent += spentIncrement;
          }
        },
      };

      return await fn(adapter, user);
    } finally {
      release();
    }
  }

  const store: CoinStore = {
    withUserTransaction: (userId, fn) =>
      withUserLock(userId, (adapter) => fn(adapter)),
    getCoins: async (userId) => users.get(userId)?.coins ?? 0,
  };

  return { store, withUserLock, users, ledger };
}

describe("coins-engine — crédito, débito e saldo insuficiente", () => {
  it("credita e debita corretamente mantendo o livro-razão e totalCoinsSpent", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 0 },
    });

    const afterTask = await creditCoinsWithStore(
      store,
      1,
      COINS_PER_TASK,
      "task",
      "task:10:first-complete",
      { referenceType: "tarefa", referenceId: "10" },
    );
    assert.equal(afterTask, 10);

    const afterBacklog = await creditCoinsWithStore(
      store,
      1,
      COINS_PER_BACKLOG,
      "backlog",
      "backlog:g1:done",
    );
    assert.equal(afterBacklog, 60);

    const afterDebit = await debitCoinsWithStore(
      store,
      1,
      40,
      "purchase:1:item:11111111-1111-4111-8111-111111111111",
    );
    assert.equal(afterDebit, 20);
    assert.equal(users.get(1)?.coins, 20);
    assert.equal(users.get(1)?.totalCoinsSpent, 40);
    assert.equal(ledger.length, 3);
    assert.deepEqual(
      ledger.map((l) => l.amount),
      [10, 50, -40],
    );
    assert.equal(
      ledger.reduce((acc, row) => acc + row.amount, 0),
      users.get(1)?.coins,
    );
  });

  it("falha com InsufficientCoinsError quando saldo é menor que o custo sem gravar no ledger", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 100 },
    });

    await assert.rejects(
      () =>
        debitCoinsWithStore(
          store,
          1,
          150,
          "purchase:1:advanced-ai:22222222-2222-4222-8222-222222222222",
        ),
      (err: unknown) =>
        err instanceof InsufficientCoinsError &&
        err.available === 100 &&
        err.required === 150,
    );

    assert.equal(users.get(1)?.coins, 100);
    assert.equal(users.get(1)?.totalCoinsSpent, 0);
    assert.equal(ledger.length, 0);
  });

  it("valida UUIDs para compras", () => {
    assert.equal(isValidUuid("11111111-1111-4111-8111-111111111111"), true);
    assert.equal(isValidUuid(""), false);
    assert.equal(isValidUuid("nao-eh-uuid"), false);
    assert.equal(isValidUuid(null), false);
  });
});

describe("coins-engine — idempotência e concorrência", () => {
  it("crédito com a mesma idempotencyKey duas vezes paga apenas uma vez", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 0 },
    });

    const first = await creditCoinsWithStore(
      store,
      1,
      COINS_PER_TASK,
      "task",
      "task:99:first-complete",
    );
    const second = await creditCoinsWithStore(
      store,
      1,
      COINS_PER_TASK,
      "task",
      "task:99:first-complete",
    );

    assert.equal(first, 10);
    assert.equal(second, 10);
    assert.equal(users.get(1)?.coins, 10);
    assert.equal(ledger.length, 1);
  });

  it("débito concorrente com a mesma chave aplica o débito apenas uma vez", async () => {
    const { withUserLock, users, ledger } = createInMemoryCoinStore({
      1: { coins: 500 },
    });
    const sameKey =
      "purchase:1:streak-shield:ffffffff-ffff-4fff-8fff-ffffffffffff";

    const results = await Promise.all([
      withUserLock(1, (adapter) =>
        debitCoinsInAdapterWithResult(adapter, 1, 500, sameKey),
      ),
      withUserLock(1, (adapter) =>
        debitCoinsInAdapterWithResult(adapter, 1, 500, sameKey),
      ),
    ]);

    assert.equal(results.filter((result) => result.applied).length, 1);
    assert.equal(users.get(1)?.coins, 0);
    assert.equal(users.get(1)?.totalCoinsSpent, 500);
    assert.equal(ledger.length, 1);
  });

  it("duas compras simultâneas com saldo para apenas uma: só uma sucede", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 500 },
    });

    const results = await Promise.allSettled([
      debitCoinsWithStore(
        store,
        1,
        500,
        "purchase:1:streak-shield:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      ),
      debitCoinsWithStore(
        store,
        1,
        500,
        "purchase:1:streak-shield:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(
      (rejected[0] as PromiseRejectedResult).reason instanceof
        InsufficientCoinsError,
    );
    assert.equal(users.get(1)?.coins, 0);
    assert.equal(users.get(1)?.totalCoinsSpent, 500);
    assert.equal(ledger.length, 1);
  });

  it("duas compras simultâneas de item repetível com mesmo UUID (duplo clique) debitam só uma vez", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 1000 },
    });

    const sameKey =
      "purchase:1:streak-shield:cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const [b1, b2] = await Promise.all([
      debitCoinsWithStore(store, 1, 500, sameKey),
      debitCoinsWithStore(store, 1, 500, sameKey),
    ]);

    assert.equal(b1, 500);
    assert.equal(b2, 500);
    assert.equal(users.get(1)?.coins, 500);
    assert.equal(ledger.length, 1);
  });

  it("duas compras simultâneas de item repetível com UUIDs diferentes e saldo suficiente debitam ambas", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 1000 },
    });

    await Promise.all([
      debitCoinsWithStore(
        store,
        1,
        500,
        "purchase:1:streak-shield:dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      ),
      debitCoinsWithStore(
        store,
        1,
        500,
        "purchase:1:streak-shield:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      ),
    ]);

    assert.equal(users.get(1)?.coins, 0);
    assert.equal(users.get(1)?.totalCoinsSpent, 1000);
    assert.equal(ledger.length, 2);
  });

  it("duas compras simultâneas de tema único com saldo para duas: apenas uma debita", async () => {
    const { withUserLock, users, ledger } = createInMemoryCoinStore({
      1: { coins: 2000 },
    });

    async function buyThemeAttempt(uuid: string) {
      return withUserLock(1, async (adapter, user) => {
        if (user.unlockedThemes.has("emerald")) {
          return { alreadyOwned: true, coins: user.coins };
        }
        const coins = await debitCoinsInAdapter(
          adapter,
          1,
          1000,
          `purchase:1:theme-emerald:${uuid}`,
        );
        user.unlockedThemes.add("emerald");
        return { alreadyOwned: false, coins };
      });
    }

    const [r1, r2] = await Promise.all([
      buyThemeAttempt("11111111-1111-4111-8111-111111111111"),
      buyThemeAttempt("22222222-2222-4222-8222-222222222222"),
    ]);

    assert.equal(
      [r1.alreadyOwned, r2.alreadyOwned].filter(Boolean).length,
      1,
    );
    assert.equal(users.get(1)?.coins, 1000);
    assert.equal(ledger.length, 1);
  });
});

describe("regras de negócio — tarefas, semanais, multiplicador e level-up", () => {
  it("tarefa semanal paga por ocorrência (weeklyTaskId + scheduledDate) e não duplica na mesma data", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 0 },
    });

    await creditCoinsWithStore(
      store,
      1,
      COINS_PER_WEEKLY_TASK,
      "weekly_task",
      "weekly:wt-1:2026-11-29:coins",
    );
    // Reabertura/reconclusão da mesma ocorrência não paga
    await creditCoinsWithStore(
      store,
      1,
      COINS_PER_WEEKLY_TASK,
      "weekly_task",
      "weekly:wt-1:2026-11-29:coins",
    );
    // Outra ocorrência (semana/dia seguinte) paga normalmente
    await creditCoinsWithStore(
      store,
      1,
      COINS_PER_WEEKLY_TASK,
      "weekly_task",
      "weekly:wt-1:2026-12-06:coins",
    );

    assert.equal(users.get(1)?.coins, 20);
    assert.equal(ledger.length, 2);
  });

  it("level-up em cascata credita 25 moedas por nível intermediário de forma idempotente", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      1: { coins: 0 },
    });

    await grantLevelUpCoinsWithStore(store, 1, 1, 4);
    await grantLevelUpCoinsWithStore(store, 1, 1, 4);

    assert.equal(users.get(1)?.coins, COINS_PER_LEVEL_UP * 3);
    assert.equal(ledger.length, 3);
    assert.deepEqual(
      ledger.map((l) => l.idempotencyKey),
      ["level:1:2", "level:1:3", "level:1:4"],
    );
  });

  it("multiplicador vale apenas para tarefa concluída (não multiplica conquista, backlog, semanal nem level-up)", () => {
    const gamificationSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/gamification.ts"),
      "utf8",
    );
    const achievementsSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/achievements.ts"),
      "utf8",
    );
    const backlogSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/backlog/[id]/route.ts"),
      "utf8",
    );

    assert.match(gamificationSrc, /hasActiveXpMultiplier[\s\S]*COINS_PER_TASK \* 2/);
    assert.doesNotMatch(achievementsSrc, /xpMultiplierExpiresAt/);
    assert.doesNotMatch(backlogSrc, /xpMultiplierExpiresAt/);
  });

  it("catálogo atribui coinReward por raridade a todas as conquistas", () => {
    for (const entry of ACHIEVEMENT_CATALOG) {
      assert.equal(
        entry.coinReward,
        COIN_REWARD_BY_RARITY[entry.rarity],
        `coinReward inesperado em ${entry.code}`,
      );
    }
    const spend500 = ACHIEVEMENT_CATALOG.find((a) => a.code === "shop_spend_500");
    assert.ok(spend500);
    assert.match(spend500.description, /500 moedas/);
  });

  it("conquista shop_spend_500 usa totalCoinsSpent e não totalXpSpent", () => {
    const base: RawUserAchievementInputs = {
      userId: 1,
      level: 1,
      xpPoints: 0,
      streakCount: 0,
      timezone: "America/Sao_Paulo",
      totalTasksCompleted: 0,
      totalAiQueries: 0,
      totalShopPurchases: 1,
      totalCoinsSpent: 500,
      totalXpSpent: 0,
      peakOverdueTasks: 0,
      achievementsXpEnabled: true,
      unlockedThemes: [],
      completedTasksTotal: 0,
      urgentCompletedCount: 0,
      completedTasksWithDate: [],
      tasksWithDeadline: [],
      pendingWithDeadline: [],
      backlogCompletedCount: 0,
      completedWeeklySyncs: [],
      streakHistoryRows: [],
    };
    const metrics = computeMetricsFromRawData(base);
    const evalRes = evaluateAchievementCode("shop_spend_500", metrics);
    assert.equal(evalRes.unlocked, true);
    assert.equal(evalRes.progress, 500);
  });
});

describe("retroativo inicial (grant-initial-coins)", () => {
  it("calcula breakdown, detecta possível rebaixamento por compras antigas e é idempotente", async () => {
    const breakdown = computeInitialCoinsGrant({
      userId: 7,
      email: "user@test.com",
      currentCoins: 0,
      currentLevel: 2, // deveria ser 4 se não tivesse gasto XP
      xpPoints: 120,
      totalXpSpent: 250, // 120 + 250 = 370 -> nível 4
      totalTasksCompleted: 20,
      backlogCompletedCount: 2,
      unlockedAchievements: [
        { coinReward: 10, xpReward: 0 },
        { coinReward: 25, xpReward: 25 },
      ],
    });

    assert.equal(breakdown.fromTasks, 200);
    assert.equal(breakdown.fromLevels, 25);
    assert.equal(breakdown.fromAchievements, 35);
    assert.equal(breakdown.fromBacklog, 100);
    assert.equal(breakdown.totalGrant, 360);
    assert.equal(breakdown.possibleLevelDemotion, true);
    assert.equal(breakdown.expectedLevelByXp, 4);

    const { store, users, ledger } = createInMemoryCoinStore({
      7: { coins: 0 },
    });

    const firstBalance = await applyInitialCoinsGrantForUser(store, breakdown);
    const secondBalance = await applyInitialCoinsGrantForUser(store, breakdown);

    assert.equal(firstBalance, 360);
    assert.equal(secondBalance, 360);
    assert.equal(users.get(7)?.coins, 360);
    assert.equal(ledger.length, 4);
  });
});

describe("admin-adjust-coins", () => {
  it("credita e debita com admin_adjust, preserva o ledger e é idempotente", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      7: { coins: 100 },
    });

    const credit = await applyAdminCoinAdjustmentWithStore(store, {
      userId: 7,
      amount: 50,
      reason: "Crédito de teste",
      idempotencyKey: "admin:7:credit:1",
    });
    assert.deepEqual(credit, { before: 100, after: 150, applied: true });

    const repeatedCredit = await applyAdminCoinAdjustmentWithStore(store, {
      userId: 7,
      amount: 50,
      reason: "Crédito de teste",
      idempotencyKey: "admin:7:credit:1",
    });
    assert.deepEqual(repeatedCredit, {
      before: 150,
      after: 150,
      applied: false,
    });

    const debit = await applyAdminCoinAdjustmentWithStore(store, {
      userId: 7,
      amount: -30,
      reason: "Débito de teste",
      idempotencyKey: "admin:7:debit:1",
    });
    assert.deepEqual(debit, { before: 150, after: 120, applied: true });

    assert.equal(users.get(7)?.coins, 120);
    assert.equal(users.get(7)?.totalCoinsSpent, 0);
    assert.equal(ledger.length, 2);
    assert.deepEqual(
      ledger.map((row) => ({
        amount: row.amount,
        type: row.type,
        description: row.description,
        idempotencyKey: row.idempotencyKey,
      })),
      [
        {
          amount: 50,
          type: "admin_adjust",
          description: "Crédito de teste",
          idempotencyKey: "admin:7:credit:1",
        },
        {
          amount: -30,
          type: "admin_adjust",
          description: "Débito de teste",
          idempotencyKey: "admin:7:debit:1",
        },
      ],
    );
  });

  it("recusa ajuste que deixaria saldo negativo sem gravar no ledger", async () => {
    const { store, users, ledger } = createInMemoryCoinStore({
      7: { coins: 100 },
    });

    await assert.rejects(
      () =>
        applyAdminCoinAdjustmentWithStore(store, {
          userId: 7,
          amount: -150,
          reason: "Débito inválido",
          idempotencyKey: "admin:7:debit:invalid",
        }),
      (error: unknown) =>
        error instanceof InsufficientCoinsError &&
        error.available === 100 &&
        error.required === 150,
    );

    assert.equal(users.get(7)?.coins, 100);
    assert.equal(ledger.length, 0);
  });

  it("recusa amount zero e payload inválido", async () => {
    const { store, ledger } = createInMemoryCoinStore({
      7: { coins: 100 },
    });

    await assert.rejects(() =>
      applyAdminCoinAdjustmentWithStore(store, {
        userId: 7,
        amount: 0,
        reason: "Ajuste inválido",
        idempotencyKey: "admin:7:zero",
      }),
    );
    await assert.rejects(() =>
      applyAdminCoinAdjustmentWithStore(store, {
        userId: 7,
        amount: 10,
        reason: " ",
        idempotencyKey: "admin:7:empty-reason",
      }),
    );

    assert.equal(ledger.length, 0);
  });
});

describe("invariante de segurança — XP nunca decresce na Loja", () => {
  it("rotas e actions da loja não subtraem xpPoints nem escrevem em totalXpSpent", () => {
    const shopFiles = [
      "src/app/api/loja/route.ts",
      "src/app/api/loja/buy-theme/route.ts",
      "src/app/api/loja/buy-xp-multiplier/route.ts",
      "src/app/loja/actions.ts",
    ];

    for (const file of shopFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), file), "utf8");
      assert.doesNotMatch(
        content,
        /xpPoints\s*-\s*cost/,
        `${file} ainda subtrai cost de xpPoints`,
      );
      assert.doesNotMatch(
        content,
        /totalXpSpent/,
        `${file} ainda escreve em totalXpSpent`,
      );
    }
  });
});
