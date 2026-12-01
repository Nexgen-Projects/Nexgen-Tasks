import type { UnlockedAchievement } from "./achievements-catalog";
import type { AchievementSyncResult } from "./achievements-engine";
import type { GamificationStats } from "./gamification";
import type { ThemeCatalogEntry } from "./themes";
import {
  normalizeDueDateInput,
  normalizeDueTimeInput,
  TodoDueValidationError,
} from "./task-due-time.ts";

export type TodoUpdateInput = {
  id: number;
  completed?: boolean;
  title?: string;
  description?: string | null;
  priority?: string;
  dueDate?: string | null;
  dueTime?: string | null;
};

export type TodoTaskFieldsUpdate = {
  estado_tarefa?: "Finalizada" | "Pendente";
  data_conclusao?: Date | null;
  titulo?: string;
  descricao?: string | null;
  prioridade?: string;
  data_prazo?: Date | null;
  horaVencimento?: string | null;
};

export type TaskCompletionRewardOutcome = {
  stats: GamificationStats;
  xpEarned: number;
  coinsEarned: number;
  newlyUnlockedThemes: ThemeCatalogEntry[];
};

export type TaskCompletionTxAdapter = {
  findTaskForUpdate: (
    userId: number,
    taskId: number,
  ) => Promise<{
    estado_tarefa: string;
    rewardedAt: Date | null;
    dataPrazo: Date | null;
  } | null>;
  updateTaskFields: (
    userId: number,
    taskId: number,
    data: TodoTaskFieldsUpdate,
  ) => Promise<void>;
  /**
   * Executa `UPDATE tarefa SET rewarded_at = now() WHERE id_tarefa = X AND id_usuario = Y AND rewarded_at IS NULL`
   * e retorna `true` apenas se afetou exatamente 1 linha.
   */
  claimFirstCompletionReward: (
    userId: number,
    taskId: number,
  ) => Promise<boolean>;
  incrementTotalTasksCompleted: (userId: number) => Promise<void>;
  applyTaskCompletionReward: (
    userId: number,
    taskId: number,
  ) => Promise<TaskCompletionRewardOutcome | null>;
  creditWeeklyTaskCoins: (
    userId: number,
    weeklyTaskId: string,
    dateKey: string,
  ) => Promise<number>;
  syncAchievements: (userId: number) => Promise<AchievementSyncResult>;
  getFreshStats: (userId: number) => Promise<GamificationStats | null>;
};

export type TaskCompletionStore = {
  /**
   * Leitura pura de `weekly_task_todo_sync`, executada fora da transação.
   * A linha é criada junto com a ocorrência semanal e não muda durante a
   * conclusão, então não precisa do lock da tarefa.
   */
  findWeeklySync: (
    taskId: number,
  ) => Promise<{ weeklyTaskId: string; scheduledDate: Date } | null>;
  withTransaction: <T>(
    fn: (tx: TaskCompletionTxAdapter) => Promise<T>,
  ) => Promise<T>;
};

export type ExecuteTodoUpdateResult =
  | { found: false }
  | {
      found: true;
      rewardGranted: boolean;
      xpEarned: number;
      coinsEarned: number;
      gamification: GamificationStats | null;
      unlockedAchievements: UnlockedAchievement[];
      newlyUnlockedThemes: ThemeCatalogEntry[];
    };

/**
 * Orquestra atualização de tarefa + recompensa única por tarefa dentro de uma
 * única transação atômica. Reabrir nunca limpa `rewarded_at` nem reduz XP/contadores.
 */
export async function executeTodoUpdateWithStore(
  store: TaskCompletionStore,
  userId: number,
  input: TodoUpdateInput,
): Promise<ExecuteTodoUpdateResult> {
  // Leitura pura feita antes da transação: evita um round trip dentro do lock.
  const weeklySync =
    input.completed === true ? await store.findWeeklySync(input.id) : null;

  return store.withTransaction(async (tx) => {
    const existingTask = await tx.findTaskForUpdate(userId, input.id);
    if (!existingTask) {
      return { found: false };
    }

    const updateData: TodoTaskFieldsUpdate = {};
    if (input.completed !== undefined) {
      updateData.estado_tarefa = input.completed ? "Finalizada" : "Pendente";
    }
    if (input.completed === false) {
      updateData.data_conclusao = null;
    }
    if (input.title !== undefined) updateData.titulo = input.title;
    if (input.description !== undefined) updateData.descricao = input.description;
    if (input.priority !== undefined) updateData.prioridade = input.priority;

    const normalizedDueDate = normalizeDueDateInput(input.dueDate);
    const normalizedDueTime = normalizeDueTimeInput(input.dueTime);

    if (normalizedDueDate !== undefined) {
      updateData.data_prazo = normalizedDueDate;
      if (normalizedDueDate === null) {
        updateData.horaVencimento = null;
      }
    }

    if (normalizedDueTime !== undefined) {
      const effectiveDueDate =
        normalizedDueDate !== undefined
          ? normalizedDueDate
          : existingTask.dataPrazo;

      if (normalizedDueTime !== null && !effectiveDueDate) {
        throw new TodoDueValidationError(
          "Informe também a data do prazo",
        );
      }

      updateData.horaVencimento = normalizedDueTime;
    }

    const justTransitionedToCompleted =
      input.completed === true && existingTask.estado_tarefa !== "Finalizada";

    if (justTransitionedToCompleted) {
      updateData.data_conclusao = new Date();
    }

    await tx.updateTaskFields(userId, input.id, updateData);

    const rewardGranted = justTransitionedToCompleted
      ? await tx.claimFirstCompletionReward(userId, input.id)
      : false;

    let xpEarned = 0;
    let coinsEarned = 0;
    let gamification: GamificationStats | null = null;
    const newlyUnlockedThemes: ThemeCatalogEntry[] = [];

    if (rewardGranted) {
      await tx.incrementTotalTasksCompleted(userId);

      const taskReward = await tx.applyTaskCompletionReward(userId, input.id);
      if (taskReward) {
        xpEarned = taskReward.xpEarned;
        coinsEarned = taskReward.coinsEarned;
        gamification = taskReward.stats;
        newlyUnlockedThemes.push(...taskReward.newlyUnlockedThemes);
      }

      if (weeklySync) {
        const dateKey = weeklySync.scheduledDate.toISOString().slice(0, 10);
        const weeklyCoins = await tx.creditWeeklyTaskCoins(
          userId,
          weeklySync.weeklyTaskId,
          dateKey,
        );
        coinsEarned += weeklyCoins;
      }
    }

    const shouldSyncAchievements =
      rewardGranted ||
      input.dueDate !== undefined ||
      input.completed !== undefined;

    const achievementResult: AchievementSyncResult = shouldSyncAchievements
      ? await tx.syncAchievements(userId)
      : { unlockedAchievements: [], newlyUnlockedThemes: [] };
    const unlockedAchievements = achievementResult.unlockedAchievements;
    newlyUnlockedThemes.push(...achievementResult.newlyUnlockedThemes);

    if (
      gamification &&
      (unlockedAchievements.some(
        (achievement) => achievement.xpReward > 0 || achievement.coinReward > 0,
      ) ||
        rewardGranted)
    ) {
      const freshStats = await tx.getFreshStats(userId);
      if (freshStats) {
        gamification = freshStats;
      }
    }

    const uniqueNewlyUnlockedThemes = Array.from(
      new Map(newlyUnlockedThemes.map((theme) => [theme.id, theme])).values(),
    );

    return {
      found: true,
      rewardGranted,
      xpEarned,
      coinsEarned,
      gamification,
      unlockedAchievements,
      newlyUnlockedThemes: uniqueNewlyUnlockedThemes,
    };
  });
}
