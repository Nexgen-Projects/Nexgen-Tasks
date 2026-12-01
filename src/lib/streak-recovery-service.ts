import { syncAchievementsInTx } from "@/lib/achievements";
import {
  debitCoinsInTxWithResult,
  InsufficientCoinsError,
  type DebitCoinsResult,
} from "@/lib/coins";
import {
  buildGamificationStats,
  type GamificationStats,
} from "@/lib/gamification";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import {
  addDaysToDateKey,
  resolveStreakRecovery,
  streakRecoveryIdempotencyKey,
  type StreakRecoveryBlockReason,
} from "@/lib/streak-recovery";
import {
  dateKeyToUtcDate,
  dateOnlyKey,
  differenceInCalendarDaysUtc,
  getDateKeyInTimezone,
} from "@/lib/streak-utils";

/**
 * streak-recovery-service.ts — Restauração de Ofensiva no servidor.
 *
 * Fluxo atômico: trava o usuário, revalida a elegibilidade com o estado mais
 * recente, debita as moedas no ledger de forma idempotente, devolve a ofensiva
 * (`streakCount` e `lastActiveDay`) e registra o dia perdido como protegido
 * (sem XP) para que a próxima tarefa de hoje calcule `diff === 1` e some +1.
 *
 * O serviço nunca aceita `userId` do cliente: a rota resolve pela sessão.
 */

export type StreakRecoveryErrorCode =
  | StreakRecoveryBlockReason
  | "ja-restaurada"
  | "saldo-insuficiente"
  | "usuario-nao-encontrado";

const ERROR_MESSAGES: Record<StreakRecoveryErrorCode, string> = {
  "sem-atividade": "Nenhuma ofensiva recente para restaurar",
  "ofensiva-ativa": "Sua ofensiva não foi interrompida",
  "muito-tarde": "O prazo para restaurar essa ofensiva expirou",
  protegida: "Sua ofensiva já está protegida por escudo ou congelamento",
  "sem-ofensiva": "A ofensiva perdida é curta demais para restauração",
  "estado-inconsistente": "Não foi possível restaurar a ofensiva agora",
  "ja-restaurada": "Essa ofensiva já foi restaurada",
  "saldo-insuficiente": "Saldo insuficiente para restaurar a ofensiva",
  "usuario-nao-encontrado": "Usuário não encontrado",
};

export class StreakRecoveryError extends Error {
  readonly code: StreakRecoveryErrorCode;
  readonly status: number;
  readonly available?: number;
  readonly required?: number;

  constructor(
    code: StreakRecoveryErrorCode,
    options: { available?: number; required?: number } = {},
  ) {
    super(ERROR_MESSAGES[code]);
    this.name = "StreakRecoveryError";
    this.code = code;
    this.available = options.available;
    this.required = options.required;
    this.status =
      code === "saldo-insuficiente"
        ? 402
        : code === "usuario-nao-encontrado"
          ? 404
          : 409;
  }
}

export type StreakRecoveryResult = {
  restored: true;
  previousStreak: number;
  streakCount: number;
  coins: number;
  cost: number;
  gamification: GamificationStats;
};

type LockedUserRow = {
  streak_count: number;
  longest_streak: number;
  xp_points: number;
  level: number;
  coins: number;
  last_active_day: Date | null;
  previous_streak: number | null;
  streak_broken_at: Date | null;
  streak_shields: number;
  streak_frozen_until: Date | null;
  timezone: string;
};

export async function recoverStreak(
  userId: number,
): Promise<StreakRecoveryResult> {
  return prisma.$transaction(async (tx) => {
    // Mesmo padrão de `applyTaskCompletionRewardInTx`: lock + leitura em uma
    // única consulta para evitar corrida com o cron e com outra restauração.
    const rows = await tx.$queryRaw<LockedUserRow[]>`
      SELECT
        "streak_count",
        "longest_streak",
        "xp_points",
        "level",
        "coins",
        "last_active_day",
        "previous_streak",
        "streak_broken_at",
        "streak_shields",
        "streak_frozen_until",
        "timezone"
      FROM "usuario"
      WHERE "id_usuario" = ${userId}
      FOR UPDATE
    `;

    const locked = rows[0];
    if (!locked) {
      throw new StreakRecoveryError("usuario-nao-encontrado");
    }

    const todayKey = getDateKeyInTimezone(new Date(), locked.timezone);
    const lastActiveDayKey = locked.last_active_day
      ? dateOnlyKey(locked.last_active_day)
      : null;

    let hasHistoryForMissedDay = false;
    if (
      lastActiveDayKey &&
      differenceInCalendarDaysUtc(lastActiveDayKey, todayKey) === 2
    ) {
      const missedDayKey = addDaysToDateKey(lastActiveDayKey, 1);
      const existing = await tx.streakHistory.findUnique({
        where: {
          userId_activityDate: {
            userId,
            activityDate: dateKeyToUtcDate(missedDayKey),
          },
        },
        select: { id: true },
      });
      hasHistoryForMissedDay = Boolean(existing);
    }

    const decision = resolveStreakRecovery({
      todayKey,
      lastActiveDayKey,
      streakCount: locked.streak_count,
      previousStreak: locked.previous_streak,
      hasHistoryForMissedDay,
      streakShields: locked.streak_shields,
      streakFrozenUntilKey: locked.streak_frozen_until
        ? dateOnlyKey(locked.streak_frozen_until)
        : null,
      coins: locked.coins,
    });

    if (!decision.eligible) {
      throw new StreakRecoveryError(decision.reason);
    }

    let debit: DebitCoinsResult;
    try {
      debit = await debitCoinsInTxWithResult(
        tx,
        userId,
        decision.cost,
        streakRecoveryIdempotencyKey(userId, decision.missedDayKey),
        {
          type: "streak_recovery",
          referenceType: "streak_recovery",
          referenceId: decision.missedDayKey,
          description: `Restauração de ofensiva de ${decision.previousStreak} dias`,
        },
      );
    } catch (error) {
      if (error instanceof InsufficientCoinsError) {
        throw new StreakRecoveryError("saldo-insuficiente", {
          available: error.available,
          required: error.required,
        });
      }
      throw error;
    }

    // Chave já usada (duplo clique ou retry): nada muda no banco.
    if (!debit.applied) {
      throw new StreakRecoveryError("ja-restaurada");
    }

    const missedDate = dateKeyToUtcDate(decision.missedDayKey);
    const nextLongestStreak = Math.max(
      locked.longest_streak,
      decision.previousStreak,
    );

    await tx.usuario.update({
      where: { id_usuario: userId },
      data: {
        streakCount: decision.previousStreak,
        longestStreak: nextLongestStreak,
        // Volta para ontem: a tarefa de hoje calcula diff === 1 e soma +1.
        lastActiveDay: missedDate,
        previousStreak: null,
        streakBrokenAt: null,
      },
    });

    // Dia restaurado entra como protegido e sem XP: nunca sobrescreve dia real.
    await tx.streakHistory.upsert({
      where: {
        userId_activityDate: { userId, activityDate: missedDate },
      },
      update: {},
      create: {
        userId,
        activityDate: missedDate,
        xpEarned: 0,
        protected: true,
      },
    });

    // Idempotente e sem XP pela restauração em si.
    await syncAchievementsInTx(tx, userId);

    const fresh = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: {
        streakCount: true,
        longestStreak: true,
        xpPoints: true,
        level: true,
        coins: true,
      },
    });

    const gamification = buildGamificationStats(
      fresh ?? {
        streakCount: decision.previousStreak,
        longestStreak: nextLongestStreak,
        xpPoints: locked.xp_points,
        level: locked.level,
        coins: debit.balance,
      },
    );

    return {
      restored: true,
      previousStreak: decision.previousStreak,
      streakCount: gamification.streakCount,
      coins: gamification.coins ?? debit.balance,
      cost: decision.cost,
      gamification,
    };
  }, INTERACTIVE_TRANSACTION_OPTIONS);
}
