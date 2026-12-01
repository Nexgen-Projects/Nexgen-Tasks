/**
 * streak-recovery.ts — Regras puras da Restauração de Ofensiva.
 *
 * Quando o usuário tinha uma ofensiva ativa, deixou passar exatamente um dia
 * sem concluir tarefas e o contador foi zerado, ele pode pagar
 * `STREAK_RECOVERY_COST` moedas para restaurar a ofensiva durante o dia
 * seguinte ao dia perdido.
 *
 * Sem React, Prisma ou DOM: o mesmo módulo é usado pelo dashboard, pelo
 * serviço de restauração e pelos testes.
 *
 * Regras centrais:
 *   - janela: dia de calendário seguinte ao dia perdido, no fuso do usuário;
 *   - `previousStreak = previousStreak ?? streakCount` (o cron preserva o valor
 *     perdido; quando ainda não rodou, o próprio `streakCount` é o valor);
 *   - escudo/congelamento já resolvem a lacuna -> não faz sentido cobrar;
 *   - o dia restaurado entra como `protected`, nunca como dia real, e não rende
 *     XP.
 */

import {
  dateKeyToUtcDate,
  differenceInCalendarDaysUtc,
} from "./streak-utils.ts";

/** Custo fixo da restauração (aprovado em produto). */
export const STREAK_RECOVERY_COST = 150;

/** Ofensiva mínima elegível (um dia perdido não é ofensiva). */
export const STREAK_RECOVERY_MIN_STREAK = 2;

const MS_PER_DAY = 86_400_000;

/** Motivos de bloqueio calculados apenas com o estado do usuário. */
export type StreakRecoveryBlockReason =
  | "sem-atividade"
  | "ofensiva-ativa"
  | "muito-tarde"
  | "protegida"
  | "sem-ofensiva"
  | "estado-inconsistente";

export type StreakRecoveryDecision =
  | {
      eligible: true;
      previousStreak: number;
      /** Dia perdido (`lastActiveDay + 1`), no fuso do usuário. */
      missedDayKey: string;
      cost: number;
      canAfford: boolean;
      /** Último dia da janela (hoje, no fuso do usuário). */
      expiresOn: string;
    }
  | { eligible: false; reason: StreakRecoveryBlockReason };

/** Oferta exibida na UI (só existe quando a restauração é elegível). */
export type StreakRecoveryOffer = {
  previousStreak: number;
  cost: number;
  coins: number;
  canAfford: boolean;
  expiresOn: string;
};

export type StreakRecoverySnapshot = {
  /** `YYYY-MM-DD` no fuso do usuário. */
  todayKey: string;
  /** `YYYY-MM-DD` do último dia com tarefa concluída (coluna @db.Date). */
  lastActiveDayKey: string | null;
  streakCount: number;
  /** Valor preservado pelo cron no momento do rompimento. */
  previousStreak: number | null;
  /** Já existe linha em `streak_history` para o dia perdido. */
  hasHistoryForMissedDay: boolean;
  streakShields: number;
  /** `YYYY-MM-DD` do fim do congelamento, quando houver. */
  streakFrozenUntilKey: string | null;
  coins: number;
};

/** Soma dias de calendário a uma chave `YYYY-MM-DD` sem depender do fuso. */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const base = dateKeyToUtcDate(dateKey);
  return new Date(base.getTime() + days * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

/**
 * Decide se o usuário pode restaurar a ofensiva e por quanto.
 *
 * A janela é o dia seguinte ao perdido: `diff(lastActiveDay, hoje) === 2`.
 * Concluir a primeira tarefa do dia zera a oferta (`diff === 0`) porque a
 * ofensiva já recomeçou; restaurar muda `lastActiveDay` para ontem
 * (`diff === 1`), impedindo cobrança dupla.
 */
export function resolveStreakRecovery(
  snapshot: StreakRecoverySnapshot,
): StreakRecoveryDecision {
  const { lastActiveDayKey, todayKey } = snapshot;

  if (!lastActiveDayKey) {
    return { eligible: false, reason: "sem-atividade" };
  }

  const daysSinceLastActivity = differenceInCalendarDaysUtc(
    lastActiveDayKey,
    todayKey,
  );

  // 0 = tarefa hoje; 1 = tarefa ontem ou ofensiva já restaurada.
  if (daysSinceLastActivity <= 1) {
    return { eligible: false, reason: "ofensiva-ativa" };
  }

  // 3+ dias: perdeu mais de um dia, a oferta expirou.
  if (daysSinceLastActivity > 2) {
    return { eligible: false, reason: "muito-tarde" };
  }

  const missedDayKey = addDaysToDateKey(lastActiveDayKey, 1);

  // Escudo/congelamento já cobrem a lacuna (o cron transforma em dia protegido).
  if (snapshot.hasHistoryForMissedDay) {
    return { eligible: false, reason: "protegida" };
  }
  if (snapshot.streakShields > 0) {
    return { eligible: false, reason: "protegida" };
  }
  if (
    snapshot.streakFrozenUntilKey !== null &&
    snapshot.streakFrozenUntilKey >= missedDayKey
  ) {
    return { eligible: false, reason: "protegida" };
  }

  const previousStreak = snapshot.previousStreak ?? snapshot.streakCount;
  if (previousStreak < STREAK_RECOVERY_MIN_STREAK) {
    return { eligible: false, reason: "sem-ofensiva" };
  }

  // O contador precisa estar zerado (cron rodou) ou intacto (cron ainda não
  // rodou). Qualquer outro valor indica estado inconsistente.
  if (snapshot.streakCount !== 0 && snapshot.streakCount !== previousStreak) {
    return { eligible: false, reason: "estado-inconsistente" };
  }

  return {
    eligible: true,
    previousStreak,
    missedDayKey,
    cost: STREAK_RECOVERY_COST,
    canAfford: snapshot.coins >= STREAK_RECOVERY_COST,
    expiresOn: todayKey,
  };
}

/**
 * Chave determinística do débito: uma restauração por dia perdido.
 * Um duplo clique ou retry reusa a mesma chave e não debita duas vezes.
 */
export function streakRecoveryIdempotencyKey(
  userId: number,
  missedDayKey: string,
): string {
  return `streak_recovery:${userId}:${missedDayKey}`;
}

/** Converte a decisão em oferta para a UI (ou `null` quando inelegível). */
export function toStreakRecoveryOffer(
  decision: StreakRecoveryDecision,
  coins: number,
): StreakRecoveryOffer | null {
  if (!decision.eligible) return null;

  return {
    previousStreak: decision.previousStreak,
    cost: decision.cost,
    coins,
    canAfford: decision.canAfford,
    expiresOn: decision.expiresOn,
  };
}
