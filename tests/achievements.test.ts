import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENT_CATALOG } from "../src/lib/achievements-catalog.ts";
import {
  ACHIEVEMENT_XP_PER_LEVEL,
  computeMetricsFromRawData,
  evaluateAchievementCode,
  getDateKeyInTimezone,
  getHourInTimezone,
  runAchievementSync,
  type AchievementInsertInput,
  type AchievementSyncStore,
  type CatalogAchievementRecord,
  type RawUserAchievementInputs,
} from "../src/lib/achievements-engine.ts";

function buildRawInputs(
  overrides: Partial<RawUserAchievementInputs> = {},
): RawUserAchievementInputs {
  return {
    userId: 1,
    level: 1,
    xpPoints: 0,
    streakCount: 0,
    timezone: "America/Sao_Paulo",
    totalTasksCompleted: 0,
    totalAiQueries: 0,
    totalShopPurchases: 0,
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
    now: new Date("2026-11-28T15:00:00.000Z"),
    ...overrides,
  };
}

function buildRealHistory(startDate: string, length: number) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  return Array.from({ length }, (_, index) => ({
    activityDate: new Date(start.getTime() + index * 86_400_000),
    protected: false,
    xpEarned: 10,
  }));
}

function buildCatalogRecords(): CatalogAchievementRecord[] {
  return ACHIEVEMENT_CATALOG.map((entry, idx) => ({
    id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
    code: entry.code,
    name: entry.name,
    description: entry.description,
    category: entry.category,
    icon: entry.icon,
    color: entry.color,
    rarity: entry.rarity,
    target: entry.target,
    xpReward: entry.xpReward,
  }));
}

type MemoryStoreOptions = {
  rawInputs: RawUserAchievementInputs;
  catalog?: CatalogAchievementRecord[];
  serializeByUserLock?: boolean;
  artificialAsyncYield?: boolean;
};

function createInMemorySyncStore(options: MemoryStoreOptions) {
  const catalog = options.catalog ?? buildCatalogRecords();
  const state = {
    xpPoints: options.rawInputs.xpPoints,
    level: options.rawInputs.level,
    peakOverdueTasks: options.rawInputs.peakOverdueTasks,
  };
  // Simula constraint UNIQUE ("id_usuario", "achievement_id")
  const unlockedRows = new Map<
    string,
    { userId: number; achievementId: string; code: string; unlockedAt: Date }
  >();
  const lockChains = new Map<number, Promise<void>>();
  let xpUpdateCount = 0;

  const store: AchievementSyncStore = {
    withUserLock: async (userId, fn) => {
      const execute = async () =>
        fn({
          loadMetrics: async () => {
            if (options.artificialAsyncYield) await Promise.resolve();
            return computeMetricsFromRawData({
              ...options.rawInputs,
              userId,
              xpPoints: state.xpPoints,
              level: state.level,
              peakOverdueTasks: state.peakOverdueTasks,
            });
          },
          getActiveCatalog: async () => catalog,
          getUnlockedAchievementIds: async (uid) => {
            if (options.artificialAsyncYield) await Promise.resolve();
            const ids = new Set<string>();
            for (const row of unlockedRows.values()) {
              if (row.userId === uid) ids.add(row.achievementId);
            }
            return ids;
          },
          updatePeakOverdue: async (_uid, peak) => {
            state.peakOverdueTasks = Math.max(state.peakOverdueTasks, peak);
          },
          insertAchievementsOnConflictDoNothing: async (
            uid: number,
            items: AchievementInsertInput[],
            unlockedAt: Date,
          ) => {
            if (options.artificialAsyncYield) await Promise.resolve();
            const insertedIds: string[] = [];
            for (const item of items) {
              const uniqueKey = `${uid}:${item.achievementId}`;
              if (!unlockedRows.has(uniqueKey)) {
                unlockedRows.set(uniqueKey, {
                  userId: uid,
                  achievementId: item.achievementId,
                  code: item.code,
                  unlockedAt,
                });
                insertedIds.push(item.achievementId);
              }
            }
            return insertedIds;
          },
          incrementXpAndUpdateLevel: async (_uid, xpIncrement) => {
            xpUpdateCount += 1;
            state.xpPoints += xpIncrement;
            state.level =
              Math.floor(state.xpPoints / ACHIEVEMENT_XP_PER_LEVEL) + 1;
            return { xpPoints: state.xpPoints, level: state.level };
          },
        });

      if (options.serializeByUserLock === false) {
        return execute();
      }

      const prev = lockChains.get(userId) ?? Promise.resolve();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      lockChains.set(userId, prev.then(() => gate));
      await prev;
      try {
        return await execute();
      } finally {
        release();
      }
    },
  };

  return {
    store,
    state,
    unlockedRows,
    getXpUpdateCount: () => xpUpdateCount,
  };
}

describe("Achievements Engine — Streak", () => {
  it("evaluates streak_3, streak_7, streak_14, streak_30, streak_100 and active_days_30", () => {
    const metrics = computeMetricsFromRawData(
      buildRawInputs({
        streakCount: 30,
        streakHistoryRows: buildRealHistory("2026-10-01", 30),
      }),
    );

    assert.equal(evaluateAchievementCode("streak_3", metrics).unlocked, true);
    assert.equal(evaluateAchievementCode("streak_7", metrics).unlocked, true);
    assert.equal(evaluateAchievementCode("streak_14", metrics).unlocked, true);
    assert.equal(evaluateAchievementCode("streak_30", metrics).unlocked, true);
    assert.equal(evaluateAchievementCode("streak_100", metrics).unlocked, false);
    assert.equal(
      evaluateAchievementCode("active_days_30", metrics).unlocked,
      true,
    );
  });

  it("não desbloqueia streak_* usando apenas dias protegidos", () => {
    const metrics = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: Array.from({ length: 10 }, (_, index) => ({
          activityDate: new Date(Date.UTC(2026, 10, index + 1)),
          protected: true,
          xpEarned: 0,
        })),
      }),
    );

    for (const code of [
      "streak_3",
      "streak_7",
      "streak_14",
      "streak_30",
      "streak_100",
    ]) {
      assert.deepEqual(evaluateAchievementCode(code, metrics), {
        unlocked: false,
        progress: 0,
      });
    }
    assert.equal(metrics.activeDays, 0);
  });

  it("conta proteção entre dias reais e descarta blocos nas extremidades", () => {
    const trailingProtection = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: [
          { activityDate: new Date("2026-11-01T00:00:00Z"), xpEarned: 10 },
          { activityDate: new Date("2026-11-02T00:00:00Z"), protected: true },
          { activityDate: new Date("2026-11-03T00:00:00Z"), protected: true },
          { activityDate: new Date("2026-11-04T00:00:00Z"), protected: true },
        ],
      }),
    );
    assert.equal(trailingProtection.achievementLongestStreak, 1);
    assert.equal(trailingProtection.activeDays, 1);
    assert.equal(
      evaluateAchievementCode("streak_7", trailingProtection).unlocked,
      false,
    );

    const bridge = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: [
          { activityDate: new Date("2026-11-01T00:00:00Z"), xpEarned: 10 },
          { activityDate: new Date("2026-11-02T00:00:00Z"), protected: true },
          { activityDate: new Date("2026-11-03T00:00:00Z"), xpEarned: 10 },
        ],
      }),
    );
    assert.equal(bridge.achievementLongestStreak, 3);
    assert.equal(evaluateAchievementCode("streak_3", bridge).unlocked, true);

    const edgeProtection = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: [
          { activityDate: new Date("2026-11-01T00:00:00Z"), protected: true },
          { activityDate: new Date("2026-11-02T00:00:00Z"), xpEarned: 10 },
          { activityDate: new Date("2026-11-03T00:00:00Z"), protected: true },
        ],
      }),
    );
    assert.equal(edgeProtection.achievementLongestStreak, 1);
  });

  it("considera dia protegido com XP como atividade real", () => {
    const metrics = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: Array.from({ length: 3 }, (_, index) => ({
          activityDate: new Date(Date.UTC(2026, 10, index + 1)),
          protected: true,
          xpEarned: 10,
        })),
      }),
    );

    assert.equal(metrics.achievementLongestStreak, 3);
    assert.equal(metrics.activeDays, 3);
    assert.equal(evaluateAchievementCode("streak_3", metrics).unlocked, true);
  });

  it("active_days_30 conta somente dias com atividade real", () => {
    const historyRows = [
      ...buildRealHistory("2026-10-01", 29),
      {
        activityDate: new Date("2026-10-30T00:00:00Z"),
        protected: true,
        xpEarned: 0,
      },
    ];
    const withoutRealXp = computeMetricsFromRawData(
      buildRawInputs({ streakHistoryRows: historyRows }),
    );
    assert.equal(withoutRealXp.activeDays, 29);
    assert.equal(
      evaluateAchievementCode("active_days_30", withoutRealXp).unlocked,
      false,
    );

    const withRealXp = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: historyRows.map((row, index) =>
          index === historyRows.length - 1 ? { ...row, xpEarned: 10 } : row,
        ),
      }),
    );
    assert.equal(withRealXp.activeDays, 30);
    assert.equal(
      evaluateAchievementCode("active_days_30", withRealXp).unlocked,
      true,
    );
  });

  it("phoenix não usa sequência protegida sem atividade real", () => {
    const metrics = computeMetricsFromRawData(
      buildRawInputs({
        streakHistoryRows: [
          ...Array.from({ length: 7 }, (_, index) => ({
            activityDate: new Date(Date.UTC(2026, 10, index + 1)),
            protected: true,
            xpEarned: 0,
          })),
          { activityDate: new Date("2026-11-10T00:00:00Z"), xpEarned: 10 },
        ],
      }),
    );

    assert.equal(metrics.achievementLongestStreak, 1);
    assert.equal(evaluateAchievementCode("phoenix", metrics).unlocked, false);
  });

  it("unlocks phoenix only after breaking a 7+ day streak and resuming", () => {
    // 7 dias consecutivos, depois quebra de 2 dias, depois retomou
    const brokenAfter7 = [
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
      "2026-11-07",
      // gap no dia 08 e 09
      "2026-11-10",
    ].map((d) => ({ activityDate: new Date(`${d}T00:00:00.000Z`) }));

    const mEligible = computeMetricsFromRawData(
      buildRawInputs({
        streakCount: 1,
        streakHistoryRows: brokenAfter7,
      }),
    );
    assert.equal(evaluateAchievementCode("phoenix", mEligible).unlocked, true);

    // Quebrou um streak curto de 2 dias antes de fazer o primeiro streak de 7 dias (não perdeu >= 7)
    const neverLost7 = [
      "2026-11-01",
      "2026-11-02",
      // gap
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
      "2026-11-16",
    ].map((d) => ({ activityDate: new Date(`${d}T00:00:00.000Z`) }));

    const mNotEligible = computeMetricsFromRawData(
      buildRawInputs({
        streakCount: 7,
        streakHistoryRows: neverLost7,
      }),
    );
    assert.equal(
      evaluateAchievementCode("phoenix", mNotEligible).unlocked,
      false,
    );
  });
});

describe("Achievements Engine — Level & XP Chaining", () => {
  it("evaluates level thresholds and chains level_2 when achievement XP crosses 100 XP", async () => {
    const raw = buildRawInputs({
      level: 1,
      xpPoints: 75,
      streakHistoryRows: buildRealHistory("2026-11-15", 14), // streak_14 dá +50 XP -> 125 XP -> nível 2!
    });
    const mem = createInMemorySyncStore({ rawInputs: raw });
    const { unlockedAchievements: unlocked, newlyUnlockedThemes } =
      await runAchievementSync(mem.store, 1);

    const codes = unlocked.map((a) => a.code);
    assert.ok(codes.includes("streak_14"));
    assert.ok(codes.includes("level_2"));
    assert.equal(mem.state.xpPoints, 125);
    assert.equal(mem.state.level, 2);
    assert.deepEqual(newlyUnlockedThemes, []);
  });

  it("evaluates level_5, level_10 and level_25 directly", () => {
    const m = computeMetricsFromRawData(buildRawInputs({ level: 10 }));
    assert.equal(evaluateAchievementCode("level_2", m).unlocked, true);
    assert.equal(evaluateAchievementCode("level_5", m).unlocked, true);
    assert.equal(evaluateAchievementCode("level_10", m).unlocked, true);
    assert.equal(evaluateAchievementCode("level_25", m).unlocked, false);
  });

  it("returns themes unlocked by achievement XP without repeating legacy unlocks", async () => {
    const mem = createInMemorySyncStore({
      rawInputs: buildRawInputs({
        level: 2,
        xpPoints: 175,
        streakHistoryRows: buildRealHistory("2026-11-15", 14),
      }),
    });
    const result = await runAchievementSync(mem.store, 1);

    assert.equal(mem.state.level, 3);
    assert.deepEqual(
      result.newlyUnlockedThemes.map((theme) => theme.id),
      ["dracula"],
    );

    const legacyMem = createInMemorySyncStore({
      rawInputs: buildRawInputs({
        level: 2,
        xpPoints: 175,
        streakHistoryRows: buildRealHistory("2026-11-15", 14),
        unlockedThemes: ["dracula"],
      }),
    });
    const legacyResult = await runAchievementSync(legacyMem.store, 1);
    assert.deepEqual(legacyResult.newlyUnlockedThemes, []);
  });
});

describe("Achievements Engine — Timezone rules (early_bird, night_owl, midnight)", () => {
  it("interprets completion timestamps in user timezone and rejects null data_conclusao", () => {
    // 09:30 UTC = 06:30 America/Sao_Paulo (early_bird), mas 09:30 UTC em UTC (não early_bird)
    const earlyInstant = new Date("2026-11-28T09:30:00.000Z");
    assert.equal(getHourInTimezone(earlyInstant, "America/Sao_Paulo"), 6);
    assert.equal(getHourInTimezone(earlyInstant, "UTC"), 9);

    const mEarlySp = computeMetricsFromRawData(
      buildRawInputs({
        timezone: "America/Sao_Paulo",
        completedTasksWithDate: [{ data_conclusao: earlyInstant, data_prazo: null }],
      }),
    );
    const mEarlyUtc = computeMetricsFromRawData(
      buildRawInputs({
        timezone: "UTC",
        completedTasksWithDate: [{ data_conclusao: earlyInstant, data_prazo: null }],
      }),
    );
    assert.equal(evaluateAchievementCode("early_bird", mEarlySp).unlocked, true);
    assert.equal(evaluateAchievementCode("early_bird", mEarlyUtc).unlocked, false);

    // 02:30 UTC = 23:30 America/Sao_Paulo (night_owl)
    const nightInstant = new Date("2026-11-28T02:30:00.000Z");
    const mNightSp = computeMetricsFromRawData(
      buildRawInputs({
        timezone: "America/Sao_Paulo",
        completedTasksWithDate: [{ data_conclusao: nightInstant, data_prazo: null }],
      }),
    );
    assert.equal(evaluateAchievementCode("night_owl", mNightSp).unlocked, true);
    assert.equal(evaluateAchievementCode("midnight", mNightSp).unlocked, false);

    // 03:15 UTC = 00:15 America/Sao_Paulo (midnight; garante hourCycle h23 e não "24")
    const midnightInstant = new Date("2026-11-28T03:15:00.000Z");
    assert.equal(getHourInTimezone(midnightInstant, "America/Sao_Paulo"), 0);
    const mMidnightSp = computeMetricsFromRawData(
      buildRawInputs({
        timezone: "America/Sao_Paulo",
        completedTasksWithDate: [
          { data_conclusao: midnightInstant, data_prazo: null },
        ],
      }),
    );
    assert.equal(evaluateAchievementCode("midnight", mMidnightSp).unlocked, true);
    assert.equal(evaluateAchievementCode("night_owl", mMidnightSp).unlocked, false);
    assert.equal(evaluateAchievementCode("early_bird", mMidnightSp).unlocked, false);

    // Tarefas antigas com data_conclusao null são ignoradas
    const mNull = computeMetricsFromRawData(
      buildRawInputs({
        completedTasksWithDate: [{ data_conclusao: null, data_prazo: null }],
      }),
    );
    assert.equal(evaluateAchievementCode("early_bird", mNull).unlocked, false);
    assert.equal(evaluateAchievementCode("night_owl", mNull).unlocked, false);
    assert.equal(evaluateAchievementCode("midnight", mNull).unlocked, false);
  });
});

describe("Achievements Engine — perfect_day & redemption & createdAt pre-migration", () => {
  it("unlocks perfect_day only when >= 3 tasks completed today and 0 due today or overdue pending", () => {
    const now = new Date("2026-11-28T18:00:00.000Z"); // 15:00 em Sao_Paulo (2026-11-28)
    assert.equal(getDateKeyInTimezone(now, "America/Sao_Paulo"), "2026-11-28");

    const threeToday = [
      { data_conclusao: new Date("2026-11-28T13:00:00.000Z"), data_prazo: null },
      { data_conclusao: new Date("2026-11-28T14:00:00.000Z"), data_prazo: null },
      { data_conclusao: new Date("2026-11-28T15:00:00.000Z"), data_prazo: null },
    ];

    const mPass = computeMetricsFromRawData(
      buildRawInputs({
        now,
        completedTasksWithDate: threeToday,
        pendingWithDeadline: [
          // Prazo futuro (amanhã) não bloqueia perfect_day
          { data_prazo: new Date("2026-11-29T00:00:00.000Z") },
        ],
      }),
    );
    assert.equal(evaluateAchievementCode("perfect_day", mPass).unlocked, true);

    const mFailPendingToday = computeMetricsFromRawData(
      buildRawInputs({
        now,
        completedTasksWithDate: threeToday,
        pendingWithDeadline: [{ data_prazo: new Date("2026-11-28T00:00:00.000Z") }],
      }),
    );
    assert.equal(
      evaluateAchievementCode("perfect_day", mFailPendingToday).unlocked,
      false,
    );

    const mFailOnlyTwo = computeMetricsFromRawData(
      buildRawInputs({
        now,
        completedTasksWithDate: threeToday.slice(0, 2),
        pendingWithDeadline: [],
      }),
    );
    assert.equal(
      evaluateAchievementCode("perfect_day", mFailOnlyTwo).unlocked,
      false,
    );
  });

  it("unlocks redemption only when completed >= 30 days after due date", () => {
    const m30 = computeMetricsFromRawData(
      buildRawInputs({
        completedTasksWithDate: [
          {
            data_prazo: new Date("2026-10-01T00:00:00.000Z"),
            data_conclusao: new Date("2026-10-31T15:00:00.000Z"), // 30 dias depois
          },
        ],
      }),
    );
    assert.equal(evaluateAchievementCode("redemption", m30).unlocked, true);

    const m29 = computeMetricsFromRawData(
      buildRawInputs({
        completedTasksWithDate: [
          {
            data_prazo: new Date("2026-10-01T00:00:00.000Z"),
            data_conclusao: new Date("2026-10-30T15:00:00.000Z"), // 29 dias depois
          },
        ],
      }),
    );
    assert.equal(evaluateAchievementCode("redemption", m29).unlocked, false);
  });

  it("ignores tasks created before migration (createdAt === null) in planner rule", () => {
    const legacyTasksOnly = Array.from({ length: 6 }, () => ({
      createdAt: null,
      data_prazo: new Date("2026-12-20T00:00:00.000Z"),
    }));
    const mLegacy = computeMetricsFromRawData(
      buildRawInputs({ tasksWithDeadline: legacyTasksOnly }),
    );
    assert.equal(evaluateAchievementCode("planner", mLegacy).unlocked, false);
    assert.equal(evaluateAchievementCode("planner", mLegacy).progress, 0);

    const newTasks = Array.from({ length: 5 }, () => ({
      createdAt: new Date("2026-11-28T15:00:00.000Z"),
      data_prazo: new Date("2026-12-05T00:00:00.000Z"), // +7 dias exatos
    }));
    const mNew = computeMetricsFromRawData(
      buildRawInputs({ tasksWithDeadline: [...legacyTasksOnly, ...newTasks] }),
    );
    assert.equal(evaluateAchievementCode("planner", mNew).unlocked, true);
    assert.equal(evaluateAchievementCode("planner", mNew).progress, 5);
  });
});

describe("Achievements Engine — Idempotency, Backfill Guard & Concurrency", () => {
  it("is idempotent across repeated syncAchievements calls and grants XP only once", async () => {
    const raw = buildRawInputs({
      totalAiQueries: 1, // ai_first (+10 XP)
      totalTasksCompleted: 1, // tasks_1 (+0 XP original)
    });
    const mem = createInMemorySyncStore({ rawInputs: raw });

    const first = await runAchievementSync(mem.store, 1);
    const second = await runAchievementSync(mem.store, 1);

    assert.equal(first.unlockedAchievements.length, 2);
    assert.equal(second.unlockedAchievements.length, 0);
    assert.equal(mem.state.xpPoints, 10);
    assert.equal(mem.unlockedRows.size, 2);
    assert.equal(mem.getXpUpdateCount(), 1);
  });

  it("não revoga nem repaga conquista quando o histórico deixa de ser elegível", async () => {
    const raw = buildRawInputs({
      streakHistoryRows: buildRealHistory("2026-11-01", 7),
    });
    const mem = createInMemorySyncStore({ rawInputs: raw });

    const first = await runAchievementSync(mem.store, 1);
    const unlockedBefore = new Set(mem.unlockedRows.keys());
    const xpBefore = mem.state.xpPoints;
    assert.ok(first.unlockedAchievements.length >= 2);

    raw.streakHistoryRows = Array.from({ length: 7 }, (_, index) => ({
      activityDate: new Date(Date.UTC(2026, 10, index + 1)),
      protected: true,
      xpEarned: 0,
    }));
    const second = await runAchievementSync(mem.store, 1);

    assert.deepEqual(second.unlockedAchievements, []);
    assert.deepEqual(new Set(mem.unlockedRows.keys()), unlockedBefore);
    assert.equal(mem.state.xpPoints, xpBefore);
  });

  it("backfill mode (grantXp: false) and pre-backfill flag (achievementsXpEnabled: false) never grant XP", async () => {
    const rawPreBackfill = buildRawInputs({
      totalAiQueries: 10, // ai_first (+10) + ai_10 (+25)
      achievementsXpEnabled: false,
    });
    const mem = createInMemorySyncStore({ rawInputs: rawPreBackfill });

    // Mesmo chamando com grantXp: true antes de o backfill habilitar a flag, XP permanece 0
    const preSync = await runAchievementSync(mem.store, 1, { grantXp: true });
    assert.equal(preSync.unlockedAchievements.length, 2);
    assert.equal(mem.state.xpPoints, 0);
    assert.equal(mem.getXpUpdateCount(), 0);

    // Backfill repetido com grantXp: false também é idempotente e nunca concede XP
    const memBackfill = createInMemorySyncStore({
      rawInputs: buildRawInputs({
        totalAiQueries: 10,
        achievementsXpEnabled: true,
      }),
    });
    const b1 = await runAchievementSync(memBackfill.store, 1, { grantXp: false });
    const b2 = await runAchievementSync(memBackfill.store, 1, { grantXp: false });
    assert.equal(b1.unlockedAchievements.length, 2);
    assert.equal(b2.unlockedAchievements.length, 0);
    assert.equal(memBackfill.state.xpPoints, 0);
  });

  it("prevents duplicate XP when two evaluations run concurrently (with or without user lock)", async () => {
    // Caso A: com lock por usuário (fluxo de produção)
    const memLocked = createInMemorySyncStore({
      rawInputs: buildRawInputs({ totalAiQueries: 1 }), // ai_first (+10 XP)
      serializeByUserLock: true,
      artificialAsyncYield: true,
    });
    const [resA1, resA2] = await Promise.all([
      runAchievementSync(memLocked.store, 1),
      runAchievementSync(memLocked.store, 1),
    ]);
    assert.equal(
      resA1.unlockedAchievements.length + resA2.unlockedAchievements.length,
      1,
    );
    assert.equal(memLocked.state.xpPoints, 10);
    assert.equal(memLocked.unlockedRows.size, 1);

    // Caso B: mesmo sem lock externo, ON CONFLICT (id_usuario, achievement_id) DO NOTHING RETURNING
    // garante que apenas a chamada vencedora receba o id inserido e conceda XP uma única vez
    const memRace = createInMemorySyncStore({
      rawInputs: buildRawInputs({ totalAiQueries: 1, totalShopPurchases: 1 }), // ai_first (+10) + shop_first (+10)
      serializeByUserLock: false,
      artificialAsyncYield: true,
    });
    const [resB1, resB2] = await Promise.all([
      runAchievementSync(memRace.store, 1),
      runAchievementSync(memRace.store, 1),
    ]);
    assert.equal(
      resB1.unlockedAchievements.length + resB2.unlockedAchievements.length,
      2,
    );
    assert.equal(memRace.state.xpPoints, 20);
    assert.equal(memRace.unlockedRows.size, 2);
  });
});
