/**
 * tests/streak-utils.test.ts
 *
 * Testes unitários para src/lib/streak-utils.ts (node:test + node:assert/strict).
 *
 * Cobertura:
 *   - computeLongestStreak: array vazio, 1 dia, N consecutivos, lacuna, dia
 *     protegido, virada de mês, ano bissexto, virada de ano, duplicatas.
 *   - Fuso horário e DST: getDateKeyInTimezone na virada de dia/ano e diferença
 *     de dias calendário atravessando transição de horário de verão.
 *   - Regressão: computeBestStreakInDates (heatmap.ts) e
 *     computeTaskCompletionStreakUpdate (gamification.ts).
 *   - runStreakProtection (lógica do cron): atualiza longestStreak SEM alterar
 *     streakCount, dispara avaliação de conquistas quando longestStreak sobe,
 *     preserva quando já há atividade e reseta streakCount sem escudo.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeAchievementStreakRuns,
  computeCurrentRunFromEnd,
  computeLongestStreak,
  computeStreakRuns,
  computeTaskCompletionStreakUpdate,
  countRealStreakDays,
  differenceInCalendarDaysUtc,
  getDateKeyInTimezone,
  isRealStreakDay,
  runStreakProtection,
  type StreakHistoryDay,
  type StreakProtectionCandidate,
  type StreakProtectionStore,
} from "../src/lib/streak-utils.ts";
import { computeBestStreakInDates } from "../src/lib/heatmap.ts";

function makeStreakDay(
  date: string,
  protectedDay = false,
  xpEarned = 0,
): StreakHistoryDay {
  return { date, protected: protectedDay, xpEarned };
}

// ---------------------------------------------------------------------------
// 1. computeLongestStreak & computeCurrentRunFromEnd
// ---------------------------------------------------------------------------

describe("computeLongestStreak — sequência de dias", () => {
  it("retorna 0 para array vazio e 1 para um único dia", () => {
    assert.equal(computeLongestStreak([]), 0);
    assert.equal(computeLongestStreak(["2026-08-01"]), 1);
  });

  it("conta dias consecutivos", () => {
    assert.equal(
      computeLongestStreak([
        "2026-08-03",
        "2026-08-04",
        "2026-08-05",
        "2026-08-06",
      ]),
      4,
    );
  });

  it("interrompe na lacuna e retorna a maior sequência", () => {
    assert.equal(
      computeLongestStreak([
        "2026-08-01",
        "2026-08-02",
        "2026-08-03",
        "2026-08-05", // lacuna em 08-04
        "2026-08-06",
      ]),
      3,
    );

    assert.equal(
      computeLongestStreak([
        "2026-01-01",
        "2026-01-05", // lacuna de 4 dias
        "2026-01-06",
        "2026-01-07",
      ]),
      3,
    );
  });

  it("dia protegido conta na sequência (caso real: 3 dias de tarefa + 1 protegido = 4)", () => {
    // 08-03, 08-04, 08-05 (tarefas) + 08-06 (protected=true, xp=0)
    assert.equal(
      computeLongestStreak([
        "2026-08-03",
        "2026-08-04",
        "2026-08-05",
        "2026-08-06",
      ]),
      4,
    );
  });

  it("trata virada de mês corretamente (31/jan → 01/fev e ano bissexto 28/fev → 29/fev → 01/mar)", () => {
    assert.equal(computeLongestStreak(["2026-01-31", "2026-02-01"]), 2);
    assert.equal(computeLongestStreak(["2026-02-28", "2026-03-01"]), 2);
    assert.equal(
      computeLongestStreak(["2024-02-28", "2024-02-29", "2024-03-01"]),
      3,
    );
  });

  it("trata virada de ano corretamente (31/dez → 01/jan e sequência longa)", () => {
    assert.equal(computeLongestStreak(["2025-12-31", "2026-01-01"]), 2);

    const dates: string[] = [];
    for (let d = 29; d <= 31; d++) dates.push(`2025-12-${d}`);
    for (let d = 1; d <= 15; d++) {
      dates.push(`2026-01-${String(d).padStart(2, "0")}`);
    }
    assert.equal(computeLongestStreak(dates), 18);
  });

  it("ignora duplicatas no mesmo dia sem quebrar nem inflar a sequência", () => {
    assert.equal(
      computeLongestStreak([
        "2026-08-01",
        "2026-08-01",
        "2026-08-02",
        "2026-08-03",
      ]),
      3,
    );
  });
});

describe("computeCurrentRunFromEnd & computeStreakRuns", () => {
  it("retorna sequência atual terminando no último dia após lacuna", () => {
    const runs = computeStreakRuns([
      "2026-08-01",
      "2026-08-02",
      "2026-08-03",
      "2026-08-04", // 4 dias
      "2026-08-06", // lacuna em 08-05
      "2026-08-07", // 2 dias atuais
    ]);
    assert.equal(runs.longestStreak, 4);
    assert.equal(runs.currentRunFromEnd, 2);
    assert.equal(
      computeCurrentRunFromEnd([
        "2026-08-03",
        "2026-08-04",
        "2026-08-05",
        "2026-08-06",
      ]),
      4,
    );
  });
});

describe("computeAchievementStreakRuns — proteção elegível", () => {
  it("conta dia protegido apenas como ponte entre dias reais", () => {
    assert.equal(
      computeAchievementStreakRuns([
        makeStreakDay("2026-11-01", false, 10),
        makeStreakDay("2026-11-02", true),
        makeStreakDay("2026-11-03", false, 10),
      ]).longestEligibleStreak,
      3,
    );

    assert.equal(
      computeAchievementStreakRuns([
        makeStreakDay("2026-11-01", true),
        makeStreakDay("2026-11-02", true),
        makeStreakDay("2026-11-03", true),
      ]).longestEligibleStreak,
      0,
    );

    assert.equal(
      computeAchievementStreakRuns([
        makeStreakDay("2026-11-01", true),
        makeStreakDay("2026-11-02", false, 10),
        makeStreakDay("2026-11-03", true),
      ]).longestEligibleStreak,
      1,
    );

    assert.equal(
      computeAchievementStreakRuns([
        makeStreakDay("2026-11-01", false, 10),
        makeStreakDay("2026-11-02", true),
        makeStreakDay("2026-11-03", true),
        makeStreakDay("2026-11-04", false, 10),
      ]).longestEligibleStreak,
      4,
    );
  });

  it("descarta proteção nas extremidades sem alterar o recorde exibido", () => {
    const days = [
      makeStreakDay("2026-11-01", false, 10),
      makeStreakDay("2026-11-02", true),
      makeStreakDay("2026-11-03", true),
      makeStreakDay("2026-11-04", true),
    ];

    assert.equal(computeLongestStreak(days.map((day) => day.date)), 4);
    assert.equal(
      computeAchievementStreakRuns(days).longestEligibleStreak,
      1,
    );

    const leadingProtection = [
      makeStreakDay("2026-11-01", true),
      makeStreakDay("2026-11-02", true),
      makeStreakDay("2026-11-03", false, 10),
    ];
    assert.equal(
      computeAchievementStreakRuns(leadingProtection).longestEligibleStreak,
      1,
    );
  });

  it("trata dia protegido com XP como real e consolida datas duplicadas", () => {
    const protectedWithXp = makeStreakDay("2026-11-01", true, 10);
    assert.equal(isRealStreakDay(protectedWithXp), true);

    const duplicateDates = [
      makeStreakDay("2026-11-01", true),
      makeStreakDay("2026-11-01", false, 10),
      makeStreakDay("2026-11-02", true),
      makeStreakDay("2026-11-03", false, 10),
    ];
    assert.equal(countRealStreakDays(duplicateDates), 2);
    assert.equal(
      computeAchievementStreakRuns(duplicateDates).longestEligibleStreak,
      3,
    );
  });

  it("quebra a sequência elegível quando há lacuna de calendário", () => {
    const result = computeAchievementStreakRuns([
      makeStreakDay("2026-10-31", false, 10),
      makeStreakDay("2026-11-01", true),
      makeStreakDay("2026-11-02", false, 10),
      makeStreakDay("2026-11-04", false, 10),
    ]);

    assert.equal(result.longestEligibleStreak, 3);
    assert.deepEqual(result.eligibleRuns, [3, 1]);
  });

  it("real-prot hoje = 1 e tarefa real no dia seguinte forma sequência 3", () => {
    const history = [
      makeStreakDay("2026-11-01", false, 10),
      makeStreakDay("2026-11-02", true),
    ];
    assert.equal(
      computeAchievementStreakRuns(history).longestEligibleStreak,
      1,
    );

    history.push(makeStreakDay("2026-11-03", false, 10));
    assert.equal(
      computeAchievementStreakRuns(history).longestEligibleStreak,
      3,
    );
  });
});

// ---------------------------------------------------------------------------
// 2. Fuso horário e DST
// ---------------------------------------------------------------------------

describe("Fuso horário e horário de verão (DST)", () => {
  it("converte o mesmo instante UTC em dias diferentes conforme o fuso na virada de ano", () => {
    // 2027-01-01T01:30:00Z → 2026-12-31 22:30 em America/Sao_Paulo (-03:00)
    //                       → 2027-01-01 01:30 em UTC
    //                       → 2027-01-01 10:30 em Asia/Tokyo (+09:00)
    const instant = new Date("2027-01-01T01:30:00.000Z");

    const spKey = getDateKeyInTimezone(instant, "America/Sao_Paulo");
    const utcKey = getDateKeyInTimezone(instant, "UTC");
    const tokyoKey = getDateKeyInTimezone(instant, "Asia/Tokyo");

    assert.equal(spKey, "2026-12-31");
    assert.equal(utcKey, "2027-01-01");
    assert.equal(tokyoKey, "2027-01-01");

    // Em São Paulo, atividade nesse instante fecha sequência com 2026-12-30
    assert.equal(computeLongestStreak(["2026-12-30", spKey]), 2);
    // Já se comparada erradamente como 2027-01-01, criaria falsa lacuna com 12-30
    assert.equal(computeLongestStreak(["2026-12-30", utcKey]), 1);
  });

  it("mantém diferença exata de 1 dia através de transição de DST (23h e 25h)", () => {
    // 2026-03-08 (spring forward EUA, 23h) e 2026-11-01 (fall back EUA, 25h)
    const springStart = getDateKeyInTimezone(
      new Date("2026-03-08T12:00:00.000Z"),
      "America/New_York",
    );
    const springEnd = getDateKeyInTimezone(
      new Date("2026-03-09T12:00:00.000Z"),
      "America/New_York",
    );
    assert.equal(differenceInCalendarDaysUtc(springStart, springEnd), 1);

    const fallStart = getDateKeyInTimezone(
      new Date("2026-11-01T12:00:00.000Z"),
      "America/New_York",
    );
    const fallEnd = getDateKeyInTimezone(
      new Date("2026-11-02T12:00:00.000Z"),
      "America/New_York",
    );
    assert.equal(differenceInCalendarDaysUtc(fallStart, fallEnd), 1);
    assert.equal(
      computeLongestStreak([springStart, springEnd]),
      2,
    );
    assert.equal(
      computeLongestStreak([fallStart, fallEnd]),
      2,
    );
  });
});

// ---------------------------------------------------------------------------
// 3. Regressão — heatmap e applyTaskCompletionReward
// ---------------------------------------------------------------------------

describe("Regressão — computeBestStreakInDates e applyTaskCompletionReward", () => {
  it("computeBestStreakInDates coincide exatamente com computeLongestStreak", () => {
    const cases: string[][] = [
      [],
      ["2026-08-01"],
      ["2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06"],
      ["2026-01-31", "2026-02-01"],
      ["2025-12-31", "2026-01-01"],
    ];
    for (const dates of cases) {
      assert.equal(
        computeBestStreakInDates(dates),
        computeLongestStreak(dates),
      );
    }
  });

  it("computeTaskCompletionStreakUpdate preserva comportamento exato de applyTaskCompletionReward", () => {
    // 1. Primeiro dia de atividade
    assert.deepEqual(
      computeTaskCompletionStreakUpdate({
        streakCount: 0,
        longestStreak: 0,
        lastActiveDayKey: null,
        todayKey: "2026-08-03",
      }),
      {
        daysSinceLastActivity: null,
        isFirstTaskOfDay: true,
        nextStreakCount: 1,
        nextLongestStreak: 1,
      },
    );

    // 2. Segunda tarefa no mesmo dia (streakCount = 0 edge case vira Math.max(1, 0) = 1)
    assert.deepEqual(
      computeTaskCompletionStreakUpdate({
        streakCount: 0,
        longestStreak: 3,
        lastActiveDayKey: "2026-08-03",
        todayKey: "2026-08-03",
      }),
      {
        daysSinceLastActivity: 0,
        isFirstTaskOfDay: false,
        nextStreakCount: 1,
        nextLongestStreak: 3,
      },
    );

    // 3. Dia seguinte consecutivo incrementa streakCount e atualiza longestStreak
    assert.deepEqual(
      computeTaskCompletionStreakUpdate({
        streakCount: 3,
        longestStreak: 3,
        lastActiveDayKey: "2026-08-05",
        todayKey: "2026-08-06",
      }),
      {
        daysSinceLastActivity: 1,
        isFirstTaskOfDay: true,
        nextStreakCount: 4,
        nextLongestStreak: 4,
      },
    );

    // 4. Lacuna > 1 dia reseta streakCount para 1 e mantém longestStreak anterior
    assert.deepEqual(
      computeTaskCompletionStreakUpdate({
        streakCount: 4,
        longestStreak: 7,
        lastActiveDayKey: "2026-08-06",
        todayKey: "2026-08-08",
      }),
      {
        daysSinceLastActivity: 2,
        isFirstTaskOfDay: true,
        nextStreakCount: 1,
        nextLongestStreak: 7,
      },
    );
  });
});

// ---------------------------------------------------------------------------
// 4. Cron handleStreakProtection (runStreakProtection)
// ---------------------------------------------------------------------------

function makeInMemoryProtectionStore(initial: {
  users: StreakProtectionCandidate[];
  historyByUser: Map<number, Array<{ date: string; protected: boolean; xp: number }>>;
}) {
  const users = new Map(initial.users.map((u) => [u.id_usuario, { ...u }]));
  const history = new Map(
    Array.from(initial.historyByUser.entries()).map(([k, v]) => [k, [...v]]),
  );
  const syncedAchievementUsers: number[] = [];
  const resetEvents: Array<{
    userId: number;
    lostStreakCount: number;
    missedDate: Date;
  }> = [];

  function toKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const store: StreakProtectionStore = {
    findCandidateUsers: async () =>
      Array.from(users.values()).filter(
        (u) => u.streakCount > 0 || u.streakShields > 0,
      ),
    hasHistoryForDate: async (userId, date) => {
      const key = toKey(date);
      return (history.get(userId) ?? []).some((h) => h.date === key);
    },
    createProtectedHistoryFreeze: async (userId, date) => {
      const key = toKey(date);
      const list = history.get(userId) ?? [];
      list.push({ date: key, protected: true, xp: 0 });
      list.sort((a, b) => a.date.localeCompare(b.date));
      history.set(userId, list);
    },
    consumeShieldAndCreateProtectedHistory: async (userId, date) => {
      const u = users.get(userId)!;
      u.streakShields -= 1;
      const key = toKey(date);
      const list = history.get(userId) ?? [];
      list.push({ date: key, protected: true, xp: 0 });
      list.sort((a, b) => a.date.localeCompare(b.date));
      history.set(userId, list);
    },
    getSortedHistoryDateKeys: async (userId) =>
      (history.get(userId) ?? []).map((h) => h.date).sort(),
    updateLongestStreak: async (userId, longestStreak) => {
      users.get(userId)!.longestStreak = longestStreak;
    },
    resetStreakCount: async (userId, lostStreakCount, missedDate) => {
      users.get(userId)!.streakCount = 0;
      resetEvents.push({ userId, lostStreakCount, missedDate });
    },
    syncAchievementsForUser: async (userId) => {
      syncedAchievementUsers.push(userId);
    },
  };

  return { store, users, history, syncedAchievementUsers, resetEvents };
}

describe("Cron runStreakProtection — longestStreak e streakCount", () => {
  it("atualiza longestStreak ao proteger dia com escudo SEM alterar streakCount e chama syncAchievements", async () => {
    // Cenário exato do userId=1: 08-03, 08-04, 08-05 com tarefas;
    // cron roda em 2026-08-07 (yesterday = 2026-08-06), usa escudo.
    const { store, users, history, syncedAchievementUsers } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 1,
            streakCount: 3,
            longestStreak: 3,
            streakShields: 1,
            streakFrozenUntil: null,
          },
        ],
        historyByUser: new Map([
          [
            1,
            [
              { date: "2026-08-03", protected: false, xp: 10 },
              { date: "2026-08-04", protected: false, xp: 10 },
              { date: "2026-08-05", protected: false, xp: 10 },
            ],
          ],
        ]),
      });

    const now = new Date(2026, 7, 7, 8, 0, 0); // 2026-08-07
    const result = await runStreakProtection(store, now);

    assert.deepEqual(result, {
      protectedDays: 1,
      resetStreaks: 0,
      longestStreakUpdated: 1,
    });

    const user = users.get(1)!;
    assert.equal(user.streakCount, 3, "streakCount deve permanecer inalterado");
    assert.equal(user.longestStreak, 4, "longestStreak deve subir para 4");
    assert.equal(user.streakShields, 0, "escudo deve ter sido consumido");
    assert.deepEqual(syncedAchievementUsers, [1]);

    const inserted = history.get(1)!.find((h) => h.date === "2026-08-06");
    assert.deepEqual(inserted, { date: "2026-08-06", protected: true, xp: 0 });
  });

  it("funciona também com streakFrozenUntil >= yesterday sem alterar streakCount", async () => {
    const { store, users, syncedAchievementUsers } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 2,
            streakCount: 6,
            longestStreak: 6,
            streakShields: 0,
            streakFrozenUntil: new Date(2026, 7, 10, 0, 0, 0),
          },
        ],
        historyByUser: new Map([
          [
            2,
            [
              { date: "2026-08-01", protected: false, xp: 10 },
              { date: "2026-08-02", protected: false, xp: 10 },
              { date: "2026-08-03", protected: false, xp: 10 },
              { date: "2026-08-04", protected: false, xp: 10 },
              { date: "2026-08-05", protected: false, xp: 10 },
              { date: "2026-08-06", protected: false, xp: 10 },
            ],
          ],
        ]),
      });

    const now = new Date(2026, 7, 8, 8, 0, 0); // yesterday = 2026-08-07
    const result = await runStreakProtection(store, now);

    assert.equal(result.protectedDays, 1);
    assert.equal(result.longestStreakUpdated, 1);
    assert.equal(users.get(2)!.streakCount, 6);
    assert.equal(users.get(2)!.longestStreak, 7);
    assert.deepEqual(syncedAchievementUsers, [2]);
  });

  it("não reduz longestStreak nem chama syncAchievements se o recorde histórico for maior", async () => {
    const { store, users, syncedAchievementUsers } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 3,
            streakCount: 2,
            longestStreak: 10,
            streakShields: 2,
            streakFrozenUntil: null,
          },
        ],
        historyByUser: new Map([
          [
            3,
            [
              { date: "2026-08-04", protected: false, xp: 10 },
              { date: "2026-08-05", protected: false, xp: 10 },
            ],
          ],
        ]),
      });

    const now = new Date(2026, 7, 7, 8, 0, 0); // yesterday = 2026-08-06 (run = 3 < 10)
    const result = await runStreakProtection(store, now);

    assert.equal(result.protectedDays, 1);
    assert.equal(result.longestStreakUpdated, 0);
    assert.equal(users.get(3)!.longestStreak, 10);
    assert.equal(users.get(3)!.streakCount, 2);
    assert.deepEqual(syncedAchievementUsers, []);
  });

  it("zera streakCount quando não há escudo nem congelamento", async () => {
    const { store, users, syncedAchievementUsers, resetEvents } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 4,
            streakCount: 5,
            longestStreak: 5,
            streakShields: 0,
            streakFrozenUntil: null,
          },
        ],
        historyByUser: new Map([
          [4, [{ date: "2026-08-05", protected: false, xp: 10 }]],
        ]),
      });

    const now = new Date(2026, 7, 7, 8, 0, 0); // yesterday = 2026-08-06
    const result = await runStreakProtection(store, now);

    assert.deepEqual(result, {
      protectedDays: 0,
      resetStreaks: 1,
      longestStreakUpdated: 0,
    });
    assert.equal(users.get(4)!.streakCount, 0);
    assert.equal(users.get(4)!.longestStreak, 5);
    assert.deepEqual(syncedAchievementUsers, []);
    assert.equal(resetEvents.length, 1);
    assert.equal(resetEvents[0].userId, 4);
    assert.equal(resetEvents[0].lostStreakCount, 5);
    assert.equal(
      resetEvents[0].missedDate.toISOString().slice(0, 10),
      "2026-08-06",
    );
  });

  it("não protege nem consome escudo quando streakCount = 0", async () => {
    const { store, users, history, syncedAchievementUsers } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 6,
            streakCount: 0,
            longestStreak: 0,
            streakShields: 1,
            streakFrozenUntil: null,
          },
        ],
        historyByUser: new Map(),
      });

    const result = await runStreakProtection(
      store,
      new Date(2026, 7, 7, 8, 0, 0),
    );

    assert.deepEqual(result, {
      protectedDays: 0,
      resetStreaks: 0,
      longestStreakUpdated: 0,
    });
    assert.equal(users.get(6)!.streakShields, 1);
    assert.equal(history.get(6)?.length ?? 0, 0);
    assert.deepEqual(syncedAchievementUsers, []);
  });

  it("não cria histórico de congelamento quando streakCount = 0", async () => {
    const frozenUntil = new Date(2026, 7, 10, 0, 0, 0);
    const { store, users, history, syncedAchievementUsers } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 7,
            streakCount: 0,
            longestStreak: 0,
            streakShields: 0,
            streakFrozenUntil: frozenUntil,
          },
        ],
        historyByUser: new Map(),
      });
    const guardedStore: StreakProtectionStore = {
      ...store,
      findCandidateUsers: async () => [users.get(7)!],
    };

    const result = await runStreakProtection(
      guardedStore,
      new Date(2026, 7, 7, 8, 0, 0),
    );

    assert.deepEqual(result, {
      protectedDays: 0,
      resetStreaks: 0,
      longestStreakUpdated: 0,
    });
    assert.equal(history.get(7)?.length ?? 0, 0);
    assert.deepEqual(syncedAchievementUsers, []);
  });

  it("mantém o congelador ativo sem gerar proteção quando streakCount = 0", async () => {
    const frozenUntil = new Date(2026, 7, 10, 0, 0, 0);
    const { store, users } = makeInMemoryProtectionStore({
      users: [
        {
          id_usuario: 8,
          streakCount: 0,
          longestStreak: 0,
          streakShields: 0,
          streakFrozenUntil: frozenUntil,
        },
      ],
      historyByUser: new Map(),
    });
    const guardedStore: StreakProtectionStore = {
      ...store,
      findCandidateUsers: async () => [users.get(8)!],
    };

    await runStreakProtection(guardedStore, new Date(2026, 7, 7, 8, 0, 0));

    assert.equal(users.get(8)!.streakFrozenUntil?.getTime(), frozenUntil.getTime());
  });

  it("não faz nada quando ontem já tem registro em streak_history", async () => {
    const { store, users, syncedAchievementUsers } =
      makeInMemoryProtectionStore({
        users: [
          {
            id_usuario: 5,
            streakCount: 2,
            longestStreak: 2,
            streakShields: 1,
            streakFrozenUntil: null,
          },
        ],
        historyByUser: new Map([
          [
            5,
            [
              { date: "2026-08-05", protected: false, xp: 10 },
              { date: "2026-08-06", protected: false, xp: 10 },
            ],
          ],
        ]),
      });

    const now = new Date(2026, 7, 7, 8, 0, 0); // yesterday = 2026-08-06
    const result = await runStreakProtection(store, now);

    assert.deepEqual(result, {
      protectedDays: 0,
      resetStreaks: 0,
      longestStreakUpdated: 0,
    });
    assert.equal(users.get(5)!.streakShields, 1);
    assert.equal(users.get(5)!.streakCount, 2);
    assert.deepEqual(syncedAchievementUsers, []);
  });
});
