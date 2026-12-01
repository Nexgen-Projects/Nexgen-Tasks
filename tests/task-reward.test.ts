import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  COINS_PER_LEVEL_UP,
  COINS_PER_TASK,
  COINS_PER_WEEKLY_TASK,
  XP_PER_LEVEL_BASE,
  XP_PER_TASK_BASE,
} from "../src/lib/coins-engine.ts";
import {
  computeTaskCompletionStreakUpdate,
  isRealStreakDay,
} from "../src/lib/streak-utils.ts";
import {
  executeTodoUpdateWithStore,
  type TaskCompletionStore,
} from "../src/lib/task-reward-engine.ts";
import type { UnlockedAchievement } from "../src/lib/achievements-catalog.ts";
import { getNewlyUnlockedThemes } from "../src/lib/themes.ts";

type MemTask = {
  id_tarefa: number;
  id_usuario: number;
  titulo: string;
  estado_tarefa: "Pendente" | "Finalizada";
  data_conclusao: Date | null;
  rewardedAt: Date | null;
  dataPrazo?: Date | null;
  horaVencimento?: string | null;
};

type MemUser = {
  id_usuario: number;
  xpPoints: number;
  level: number;
  coins: number;
  streakCount: number;
  longestStreak: number;
  lastActiveDay: string | null;
  xpMultiplierExpiresAt: Date | null;
  totalTasksCompleted: number;
  unlockedThemes?: string[];
};

type MemWeeklySync = {
  tarefaId: number;
  weeklyTaskId: string;
  scheduledDate: Date;
};

function cloneDate(d: Date | null): Date | null {
  return d ? new Date(d.getTime()) : null;
}

/**
 * Store em memória transacional com:
 * - lock por tarefa (simulando `SELECT ... FOR UPDATE`)
 * - snapshot/rollback completo quando qualquer erro ocorre na transação
 */
function createInMemoryTaskStore(opts: {
  users: MemUser[];
  tasks: MemTask[];
  weeklySyncs?: MemWeeklySync[];
  streakHistory?: Array<{
    userId: number;
    date: string;
    xp: number;
    protected: boolean;
  }>;
  now?: () => Date;
  failOnStep?: "applyReward" | "weeklyCoins" | "syncAchievements";
  achievementsOnSync?: (user: MemUser) => UnlockedAchievement[];
}) {
  const nowFn = opts.now ?? (() => new Date("2026-11-29T12:00:00Z"));
  let failOnStep = opts.failOnStep;

  let state = {
    users: new Map(
      opts.users.map((u) => [
        u.id_usuario,
        { ...u, xpMultiplierExpiresAt: cloneDate(u.xpMultiplierExpiresAt) },
      ]),
    ),
    tasks: new Map(
      opts.tasks.map((t) => [
        t.id_tarefa,
        {
          ...t,
          data_conclusao: cloneDate(t.data_conclusao),
          rewardedAt: cloneDate(t.rewardedAt),
          dataPrazo: cloneDate(t.dataPrazo ?? null),
        },
      ]),
    ),
    usedCoinKeys: new Set<string>(),
    streakHistory: new Map<string, { xp: number; protected: boolean }>(
      (opts.streakHistory ?? []).map((row) => [
        `${row.userId}:${row.date}`,
        { xp: row.xp, protected: row.protected },
      ]),
    ),
    unlockedAchievementCodes: new Set<string>(),
  };

  // Mutex global de transação por usuário/tarefa para simular row locks reais no Postgres
  let txQueue: Promise<void> = Promise.resolve();

  function cloneState(src: typeof state): typeof state {
    return {
      users: new Map(
        Array.from(src.users.entries()).map(([k, u]) => [
          k,
          { ...u, xpMultiplierExpiresAt: cloneDate(u.xpMultiplierExpiresAt) },
        ]),
      ),
      tasks: new Map(
        Array.from(src.tasks.entries()).map(([k, t]) => [
          k,
          {
            ...t,
            data_conclusao: cloneDate(t.data_conclusao),
            rewardedAt: cloneDate(t.rewardedAt),
            dataPrazo: cloneDate(t.dataPrazo ?? null),
          },
        ]),
      ),
      usedCoinKeys: new Set(src.usedCoinKeys),
      streakHistory: new Map(src.streakHistory),
      unlockedAchievementCodes: new Set(src.unlockedAchievementCodes),
    };
  }

  const store: TaskCompletionStore = {
    findWeeklySync: async (taskId) => {
      const found = (opts.weeklySyncs ?? []).find((w) => w.tarefaId === taskId);
      return found
        ? {
            weeklyTaskId: found.weeklyTaskId,
            scheduledDate: found.scheduledDate,
          }
        : null;
    },
    withTransaction: async (fn) => {
      const prev = txQueue;
      let release!: () => void;
      txQueue = prev.then(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      );
      await prev;

      const snapshot = cloneState(state);
      try {
        const creditCoinsInMem = (userId: number, amount: number, key: string) => {
          const user = state.users.get(userId);
          if (!user) throw new Error("Usuário não encontrado");
          if (amount <= 0 || state.usedCoinKeys.has(key)) return user.coins;
          state.usedCoinKeys.add(key);
          user.coins += amount;
          return user.coins;
        };

        const buildStats = (user: MemUser) => {
          const xpInCurrentLevel = user.xpPoints % XP_PER_LEVEL_BASE;
          return {
            streakCount: user.streakCount,
            longestStreak: user.longestStreak,
            xpPoints: user.xpPoints,
            level: user.level,
            coins: user.coins,
            xpInCurrentLevel,
            xpForNextLevel: XP_PER_LEVEL_BASE,
            progressPercent: Math.min(
              100,
              Math.round((xpInCurrentLevel / XP_PER_LEVEL_BASE) * 100),
            ),
          };
        };

        const result = await fn({
          findTaskForUpdate: async (userId, taskId) => {
            await new Promise((r) => setTimeout(r, 2));
            const task = state.tasks.get(taskId);
            if (!task || task.id_usuario !== userId) return null;
            return {
              estado_tarefa: task.estado_tarefa,
              rewardedAt: cloneDate(task.rewardedAt),
              dataPrazo: cloneDate(task.dataPrazo ?? null),
            };
          },
          updateTaskFields: async (userId, taskId, data) => {
            const task = state.tasks.get(taskId);
            if (!task || task.id_usuario !== userId) return;
            if (data.estado_tarefa !== undefined) {
              task.estado_tarefa = data.estado_tarefa;
            }
            if (data.data_conclusao !== undefined) {
              task.data_conclusao = cloneDate(data.data_conclusao);
            }
            if (data.titulo !== undefined) task.titulo = data.titulo;
            if (data.data_prazo !== undefined) {
              task.dataPrazo = cloneDate(data.data_prazo);
            }
            if (data.horaVencimento !== undefined) {
              task.horaVencimento = data.horaVencimento;
            }
          },
          claimFirstCompletionReward: async (userId, taskId) => {
            const task = state.tasks.get(taskId);
            if (!task || task.id_usuario !== userId) return false;
            if (task.rewardedAt !== null) return false;
            task.rewardedAt = nowFn();
            return true;
          },
          incrementTotalTasksCompleted: async (userId) => {
            const user = state.users.get(userId);
            if (user) user.totalTasksCompleted += 1;
          },
          applyTaskCompletionReward: async (userId, taskId) => {
            if (failOnStep === "applyReward") {
              throw new Error("Falha simulada em applyTaskCompletionReward");
            }
            const user = state.users.get(userId);
            if (!user) return null;

            const now = nowFn();
            const todayKey = now.toISOString().slice(0, 10);
            const { isFirstTaskOfDay, nextStreakCount, nextLongestStreak } =
              computeTaskCompletionStreakUpdate({
                streakCount: user.streakCount,
                longestStreak: user.longestStreak,
                lastActiveDayKey: user.lastActiveDay,
                todayKey,
              });

            const hasMult =
              user.xpMultiplierExpiresAt instanceof Date &&
              user.xpMultiplierExpiresAt > now;
            const rewardXp = hasMult
              ? XP_PER_TASK_BASE * 2
              : XP_PER_TASK_BASE;
            const rewardCoins = hasMult
              ? COINS_PER_TASK * 2
              : COINS_PER_TASK;

            const prevLevel = user.level;
            const nextXp = user.xpPoints + rewardXp;
            const nextLevel = Math.floor(nextXp / XP_PER_LEVEL_BASE) + 1;
            const initialCoins = user.coins;

            user.streakCount = nextStreakCount;
            user.longestStreak = nextLongestStreak;
            user.xpPoints = nextXp;
            user.level = nextLevel;
            user.lastActiveDay = todayKey;

            creditCoinsInMem(userId, rewardCoins, `task:${taskId}:first-complete`);

            if (nextLevel > prevLevel) {
              for (let lvl = prevLevel + 1; lvl <= nextLevel; lvl += 1) {
                creditCoinsInMem(
                  userId,
                  COINS_PER_LEVEL_UP,
                  `level:${userId}:${lvl}`,
                );
              }
            }

            if (isFirstTaskOfDay) {
              const histKey = `${userId}:${todayKey}`;
              const existing = state.streakHistory.get(histKey);
              state.streakHistory.set(histKey, {
                xp: (existing?.xp ?? 0) + rewardXp,
                protected: existing?.protected ?? false,
              });
            }

            return {
              stats: buildStats(user),
              xpEarned: rewardXp,
              coinsEarned: Math.max(0, user.coins - initialCoins),
              newlyUnlockedThemes: getNewlyUnlockedThemes(
                prevLevel,
                nextLevel,
                user.unlockedThemes ?? [],
              ),
            };
          },
          creditWeeklyTaskCoins: async (userId, weeklyTaskId, dateKey) => {
            if (failOnStep === "weeklyCoins") {
              throw new Error("Falha simulada em weeklyCoins");
            }
            const user = state.users.get(userId);
            const before = user?.coins ?? 0;
            const after = creditCoinsInMem(
              userId,
              COINS_PER_WEEKLY_TASK,
              `weekly:${weeklyTaskId}:${dateKey}:coins`,
            );
            return Math.max(0, after - before);
          },
          syncAchievements: async (userId) => {
            if (failOnStep === "syncAchievements") {
              throw new Error("Falha simulada em syncAchievements");
            }
            const user = state.users.get(userId);
            if (!user || !opts.achievementsOnSync) {
              return { unlockedAchievements: [], newlyUnlockedThemes: [] };
            }
            const previousLevel = user.level;
            const candidates = opts.achievementsOnSync(user);
            const newlyUnlocked: UnlockedAchievement[] = [];
            for (const ach of candidates) {
              if (state.unlockedAchievementCodes.has(ach.code)) continue;
              state.unlockedAchievementCodes.add(ach.code);
              if (ach.xpReward > 0) {
                user.xpPoints += ach.xpReward;
                user.level = Math.floor(user.xpPoints / XP_PER_LEVEL_BASE) + 1;
              }
              if (ach.coinReward > 0) {
                creditCoinsInMem(
                  userId,
                  ach.coinReward,
                  `achievement:${userId}:${ach.id}`,
                );
              }
              newlyUnlocked.push(ach);
            }
            return {
              unlockedAchievements: newlyUnlocked,
              newlyUnlockedThemes: getNewlyUnlockedThemes(
                previousLevel,
                user.level,
                user.unlockedThemes ?? [],
              ),
            };
          },
          getFreshStats: async (userId) => {
            const user = state.users.get(userId);
            return user ? buildStats(user) : null;
          },
        });

        return result;
      } catch (err) {
        // Rollback completo em qualquer falha dentro da transação
        state = snapshot;
        throw err;
      } finally {
        release();
      }
    },
  };

  return {
    store,
    getUser: (userId: number) => state.users.get(userId)!,
    getTask: (taskId: number) => state.tasks.get(taskId)!,
    getStreakHistoryCount: () => state.streakHistory.size,
    getStreakHistory: (userId: number, date: string) =>
      state.streakHistory.get(`${userId}:${date}`),
    setFailOnStep: (step: typeof failOnStep) => {
      failOnStep = step;
    },
  };
}

describe("Recompensa única por tarefa (rewarded_at)", () => {
  it("primeira conclusão paga XP, moedas, incrementa totalTasksCompleted e marca rewardedAt", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 10,
          id_usuario: 1,
          titulo: "Primeira tarefa",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
    });

    const res = await executeTodoUpdateWithStore(env.store, 1, {
      id: 10,
      completed: true,
    });

    assert.equal(res.found, true);
    if (!res.found) return;
    assert.equal(res.rewardGranted, true);
    assert.equal(res.xpEarned, 10);
    assert.equal(res.coinsEarned, 10);
    assert.equal(env.getUser(1).xpPoints, 10);
    assert.equal(env.getUser(1).coins, 10);
    assert.equal(env.getUser(1).totalTasksCompleted, 1);
    assert.equal(env.getStreakHistoryCount(), 1);
    assert.ok(env.getTask(10).rewardedAt instanceof Date);
    assert.equal(env.getTask(10).estado_tarefa, "Finalizada");
  });

  it("tarefa real no dia já protegido acumula XP e torna o dia elegível", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 10,
          level: 1,
          coins: 0,
          streakCount: 1,
          longestStreak: 1,
          lastActiveDay: "2026-11-28",
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 1,
        },
      ],
      tasks: [
        {
          id_tarefa: 12,
          id_usuario: 1,
          titulo: "Tarefa após proteção",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
      streakHistory: [
        { userId: 1, date: "2026-11-29", xp: 0, protected: true },
      ],
    });

    const res = await executeTodoUpdateWithStore(env.store, 1, {
      id: 12,
      completed: true,
    });

    assert.equal(res.found && res.rewardGranted, true);
    const history = env.getStreakHistory(1, "2026-11-29");
    assert.deepEqual(history, { xp: 10, protected: true });
    assert.equal(
      isRealStreakDay({
        protected: history?.protected ?? false,
        xpEarned: history?.xp ?? 0,
      }),
      true,
    );
  });

  it("gamificação preserva a proteção existente ao registrar XP com upsert", () => {
    const gamification = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/gamification.ts"),
      "utf8",
    );

    assert.match(gamification, /streakHistory\.upsert/);
    assert.match(
      gamification,
      /xpEarned:\s*\{\s*increment:\s*rewardXp/,
    );
  });

  it("retorna o tema desbloqueado quando a tarefa causa level-up", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 190,
          level: 2,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 11,
          id_usuario: 1,
          titulo: "Tarefa de level-up",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
    });

    const res = await executeTodoUpdateWithStore(env.store, 1, {
      id: 11,
      completed: true,
    });

    assert.equal(res.found, true);
    if (!res.found) return;
    assert.equal(env.getUser(1).level, 3);
    assert.deepEqual(
      res.newlyUnlockedThemes.map((theme) => theme.id),
      ["dracula"],
    );
  });

  it("conclusão que desbloqueia conquista credita moedas e devolve stats atualizados", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 60,
          id_usuario: 1,
          titulo: "Primeira tarefa",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
      achievementsOnSync: () => [
        {
          id: "ach-tasks-1",
          code: "tasks_1",
          name: "Primeira tarefa",
          title: "Primeira tarefa",
          description: "Conclua 1 tarefa",
          category: "tarefas",
          icon: "check",
          color: null,
          rarity: "comum",
          xpReward: 50,
          coinReward: 60,
          unlockedAt: "2026-11-29T12:00:00.000Z",
        },
      ],
    });

    const res = await executeTodoUpdateWithStore(env.store, 1, {
      id: 60,
      completed: true,
    });

    assert.equal(res.found, true);
    if (!res.found) return;
    assert.equal(res.rewardGranted, true);
    assert.equal(res.unlockedAchievements.length, 1);
    assert.equal(res.unlockedAchievements[0].coinReward, 60);
    // 10 de moedas da tarefa + 60 da conquista
    assert.equal(env.getUser(1).coins, 70);
    assert.equal(env.getUser(1).xpPoints, 60);
    // getFreshStats roda após o crédito de conquista para a resposta não ficar defasada
    assert.equal(res.gamification?.coins, 70);
    assert.equal(res.gamification?.xpPoints, 60);
  });

  it("reabrir e reconcluir a mesma tarefa NÃO paga XP/moedas e NÃO altera totalTasksCompleted", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 10,
          id_usuario: 1,
          titulo: "Tarefa repetida",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
    });

    // 1. Primeira conclusão
    const first = await executeTodoUpdateWithStore(env.store, 1, {
      id: 10,
      completed: true,
    });
    assert.equal(first.found && first.rewardGranted, true);
    const rewardedAtAfterFirst = env.getTask(10).rewardedAt;

    // 2. Reabrir (não limpa rewardedAt e não reduz XP/moedas/totalTasksCompleted)
    const reopen = await executeTodoUpdateWithStore(env.store, 1, {
      id: 10,
      completed: false,
    });
    assert.equal(reopen.found && reopen.rewardGranted, false);
    assert.equal(env.getTask(10).estado_tarefa, "Pendente");
    assert.equal(env.getTask(10).data_conclusao, null);
    assert.equal(
      env.getTask(10).rewardedAt?.getTime(),
      rewardedAtAfterFirst?.getTime(),
    );
    assert.equal(env.getUser(1).xpPoints, 10);
    assert.equal(env.getUser(1).coins, 10);
    assert.equal(env.getUser(1).totalTasksCompleted, 1);

    // 3. Reconcluir (atualiza estado e data_conclusao, sem nenhuma recompensa)
    const second = await executeTodoUpdateWithStore(env.store, 1, {
      id: 10,
      completed: true,
    });
    assert.equal(second.found, true);
    if (!second.found) return;
    assert.equal(second.rewardGranted, false);
    assert.equal(second.xpEarned, 0);
    assert.equal(second.coinsEarned, 0);
    assert.equal(second.gamification, null);
    assert.equal(env.getTask(10).estado_tarefa, "Finalizada");
    assert.ok(env.getTask(10).data_conclusao instanceof Date);
    assert.equal(env.getUser(1).xpPoints, 10);
    assert.equal(env.getUser(1).coins, 10);
    assert.equal(env.getUser(1).totalTasksCompleted, 1);
  });

  it("duas conclusões simultâneas da mesma tarefa pagam apenas uma vez", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 20,
          id_usuario: 1,
          titulo: "Concorrente",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
    });

    const [a, b] = await Promise.all([
      executeTodoUpdateWithStore(env.store, 1, { id: 20, completed: true }),
      executeTodoUpdateWithStore(env.store, 1, { id: 20, completed: true }),
    ]);

    const grantedCount = [a, b].filter((r) => r.found && r.rewardGranted).length;
    assert.equal(grantedCount, 1);
    assert.equal(env.getUser(1).xpPoints, 10);
    assert.equal(env.getUser(1).coins, 10);
    assert.equal(env.getUser(1).totalTasksCompleted, 1);
  });

  it("tarefa antiga marcada pelo backfill não paga nem XP nem moedas ao reabrir e reconcluir", async () => {
    const oldCompletion = new Date("2026-10-01T10:00:00Z");
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 150,
          level: 2,
          coins: 50,
          streakCount: 2,
          longestStreak: 5,
          lastActiveDay: "2026-11-28",
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 15,
        },
      ],
      tasks: [
        {
          id_tarefa: 99,
          id_usuario: 1,
          titulo: "Tarefa antiga do backfill",
          estado_tarefa: "Finalizada",
          data_conclusao: oldCompletion,
          rewardedAt: oldCompletion, // preenchido pelo UPDATE de backfill
        },
      ],
    });

    await executeTodoUpdateWithStore(env.store, 1, { id: 99, completed: false });
    const recompleted = await executeTodoUpdateWithStore(env.store, 1, {
      id: 99,
      completed: true,
    });

    assert.equal(recompleted.found && recompleted.rewardGranted, false);
    assert.equal(env.getUser(1).xpPoints, 150);
    assert.equal(env.getUser(1).coins, 50);
    assert.equal(env.getUser(1).totalTasksCompleted, 15);
  });

  it("falha na concessão no meio da transação faz rollback completo e NÃO deixa rewardedAt marcado", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 90,
          level: 1,
          coins: 20,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 4,
        },
      ],
      tasks: [
        {
          id_tarefa: 30,
          id_usuario: 1,
          titulo: "Falha transacional",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
      failOnStep: "syncAchievements",
    });

    await assert.rejects(
      () => executeTodoUpdateWithStore(env.store, 1, { id: 30, completed: true }),
      /Falha simulada em syncAchievements/,
    );

    // Rollback total: rewardedAt voltou a null e nenhum dado de usuário mudou
    assert.equal(env.getTask(30).rewardedAt, null);
    assert.equal(env.getTask(30).estado_tarefa, "Pendente");
    assert.equal(env.getUser(1).xpPoints, 90);
    assert.equal(env.getUser(1).coins, 20);
    assert.equal(env.getUser(1).totalTasksCompleted, 4);
    assert.equal(env.getStreakHistoryCount(), 0);

    // Após recuperar do erro, nova tentativa concede normalmente (inclusive level-up)
    env.setFailOnStep(undefined);
    const retry = await executeTodoUpdateWithStore(env.store, 1, {
      id: 30,
      completed: true,
    });
    assert.equal(retry.found && retry.rewardGranted, true);
    if (!retry.found) return;
    assert.equal(retry.xpEarned, 10);
    assert.equal(retry.coinsEarned, 10 + COINS_PER_LEVEL_UP);
    assert.equal(env.getUser(1).xpPoints, 100);
    assert.equal(env.getUser(1).level, 2);
    assert.equal(env.getUser(1).coins, 20 + 10 + COINS_PER_LEVEL_UP);
    assert.equal(env.getUser(1).totalTasksCompleted, 5);
    assert.ok(env.getTask(30).rewardedAt instanceof Date);
  });

  it("multiplicador vale apenas na primeira conclusão e não re-paga após expiração ou ativação posterior", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: new Date("2026-11-30T12:00:00Z"),
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 40,
          id_usuario: 1,
          titulo: "Com multiplicador",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
    });

    const first = await executeTodoUpdateWithStore(env.store, 1, {
      id: 40,
      completed: true,
    });
    assert.equal(first.found, true);
    if (!first.found) return;
    assert.equal(first.rewardGranted, true);
    assert.equal(first.xpEarned, 20);
    assert.equal(first.coinsEarned, 20);
    assert.equal(env.getUser(1).xpPoints, 20);
    assert.equal(env.getUser(1).coins, 20);

    await executeTodoUpdateWithStore(env.store, 1, { id: 40, completed: false });
    const second = await executeTodoUpdateWithStore(env.store, 1, {
      id: 40,
      completed: true,
    });
    assert.equal(second.found && second.rewardGranted, false);
    assert.equal(env.getUser(1).xpPoints, 20);
    assert.equal(env.getUser(1).coins, 20);
  });

  it("ocorrências semanais distintas geram tarefas distintas com rewardedAt próprio e pagam por ocorrência", async () => {
    const env = createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 101,
          id_usuario: 1,
          titulo: "Revisar metas (semana 1)",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
        {
          id_tarefa: 102,
          id_usuario: 1,
          titulo: "Revisar metas (semana 2)",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
        },
      ],
      weeklySyncs: [
        {
          tarefaId: 101,
          weeklyTaskId: "wk-1",
          scheduledDate: new Date("2026-11-22T00:00:00Z"),
        },
        {
          tarefaId: 102,
          weeklyTaskId: "wk-1",
          scheduledDate: new Date("2026-11-29T00:00:00Z"),
        },
      ],
    });

    const w1 = await executeTodoUpdateWithStore(env.store, 1, {
      id: 101,
      completed: true,
    });
    assert.equal(w1.found && w1.rewardGranted, true);
    if (!w1.found) return;
    assert.equal(w1.coinsEarned, COINS_PER_TASK + COINS_PER_WEEKLY_TASK);

    // Reabrir e reconcluir ocorrência 1 não paga de novo
    await executeTodoUpdateWithStore(env.store, 1, { id: 101, completed: false });
    const w1Again = await executeTodoUpdateWithStore(env.store, 1, {
      id: 101,
      completed: true,
    });
    assert.equal(w1Again.found && w1Again.rewardGranted, false);

    // Ocorrência 2 (nova tarefa) paga normalmente
    const w2 = await executeTodoUpdateWithStore(env.store, 1, {
      id: 102,
      completed: true,
    });
    assert.equal(w2.found && w2.rewardGranted, true);
    assert.equal(env.getUser(1).xpPoints, 20);
    assert.equal(
      env.getUser(1).coins,
      2 * (COINS_PER_TASK + COINS_PER_WEEKLY_TASK),
    );
    assert.equal(env.getUser(1).totalTasksCompleted, 2);
  });

  it("invariantes de código: transação única, rewarded_at nunca limpo e XP nunca decresce", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const todosRoute = fs.readFileSync(
      path.join(root, "src/app/api/todos/route.ts"),
      "utf8",
    );
    const gamification = fs.readFileSync(
      path.join(root, "src/lib/gamification.ts"),
      "utf8",
    );
    const tasksPage = fs.readFileSync(
      path.join(root, "src/app/tasks/page.tsx"),
      "utf8",
    );

    assert.match(todosRoute, /\$transaction/);
    assert.match(todosRoute, /rewarded_at/);
    assert.match(todosRoute, /syncAchievementsInTx/);
    assert.match(todosRoute, /applyTaskCompletionRewardInTx/);
    assert.doesNotMatch(todosRoute, /rewarded_at\s*=\s*null/i);
    assert.doesNotMatch(todosRoute, /rewardedAt:\s*null/);
    assert.doesNotMatch(todosRoute, /xpPoints.*decrement/);
    assert.doesNotMatch(gamification, /xpPoints.*decrement/);

    assert.match(tasksPage, /data\.rewardGranted/);
    assert.match(tasksPage, /<Star\b/);
    assert.match(tasksPage, /<Coins\b/);
    assert.doesNotMatch(tasksPage, /toast\.success\(`\+10 XP/);
  });
});

describe("Horário opcional do prazo", () => {
  function createDueTimeStore(task: Partial<MemTask> = {}) {
    return createInMemoryTaskStore({
      users: [
        {
          id_usuario: 1,
          xpPoints: 0,
          level: 1,
          coins: 0,
          streakCount: 0,
          longestStreak: 0,
          lastActiveDay: null,
          xpMultiplierExpiresAt: null,
          totalTasksCompleted: 0,
        },
      ],
      tasks: [
        {
          id_tarefa: 50,
          id_usuario: 1,
          titulo: "Tarefa com prazo",
          estado_tarefa: "Pendente",
          data_conclusao: null,
          rewardedAt: null,
          dataPrazo: null,
          horaVencimento: null,
          ...task,
        },
      ],
    });
  }

  it("atualiza o horário e preserva quando omitido", async () => {
    const env = createDueTimeStore({
      dataPrazo: new Date("2026-12-01T00:00:00.000Z"),
    });

    await executeTodoUpdateWithStore(env.store, 1, {
      id: 50,
      dueTime: "14:30",
    });
    assert.equal(env.getTask(50).horaVencimento, "14:30");

    await executeTodoUpdateWithStore(env.store, 1, {
      id: 50,
      title: "Título alterado",
    });
    assert.equal(env.getTask(50).horaVencimento, "14:30");
  });

  it("alterar apenas a data preserva o horário; limpar a data limpa o horário", async () => {
    const env = createDueTimeStore({
      dataPrazo: new Date("2026-12-01T00:00:00.000Z"),
      horaVencimento: "14:30",
    });

    await executeTodoUpdateWithStore(env.store, 1, {
      id: 50,
      dueDate: "2026-12-02",
    });
    assert.equal(
      env.getTask(50).dataPrazo?.toISOString().slice(0, 10),
      "2026-12-02",
    );
    assert.equal(env.getTask(50).horaVencimento, "14:30");

    await executeTodoUpdateWithStore(env.store, 1, {
      id: 50,
      dueDate: null,
    });
    assert.equal(env.getTask(50).dataPrazo, null);
    assert.equal(env.getTask(50).horaVencimento, null);
  });

  it("rejeita horário inválido e horário sem data sem alterar a tarefa", async () => {
    const env = createDueTimeStore();

    await assert.rejects(
      () =>
        executeTodoUpdateWithStore(env.store, 1, {
          id: 50,
          dueTime: "25:30",
        }),
      /Horário de prazo inválido/,
    );
    await assert.rejects(
      () =>
        executeTodoUpdateWithStore(env.store, 1, {
          id: 50,
          dueTime: "14:30",
        }),
      /Informe também a data do prazo/,
    );

    assert.equal(env.getTask(50).dataPrazo, null);
    assert.equal(env.getTask(50).horaVencimento, null);
  });
});
