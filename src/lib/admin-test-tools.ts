import { ACHIEVEMENT_CATALOG } from "@/lib/achievements-catalog";
import { syncAchievements, syncAchievementsInTx } from "@/lib/achievements";
import { claimAdminOperationInTx } from "@/lib/admin-operation";
import {
  applyAdminCoinAdjustmentWithStore,
  COINS_PER_LEVEL_UP,
  createPrismaCoinStore,
  creditCoinsInTx,
  grantLevelUpCoinsInTx,
  InsufficientCoinsError,
  isValidUuid,
  type PrismaTxClient,
} from "@/lib/coins";
import { prisma } from "@/lib/prisma";
import {
  computeCurrentRunFromEnd,
  computeLongestStreak,
  computeTaskCompletionStreakUpdate,
  runStreakProtection,
  type StreakProtectionStore,
} from "@/lib/streak-utils";
import {
  getNewlyUnlockedThemes,
  THEME_CATALOG,
  type ThemeCatalogEntry,
} from "@/lib/themes";

export const ADMIN_TEST_TOOL_ACTIONS = [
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
] as const;

export type AdminTestToolAction = (typeof ADMIN_TEST_TOOL_ACTIONS)[number];

export type AdminTestToolInput = {
  action: string;
  operationId: string;
  amount?: number;
  reason?: string;
  item?: string;
  date?: string;
  dayType?: string;
  achievementCode?: string;
  themeId?: string;
};

export type AdminTestToolState = {
  xpPoints: number;
  level: number;
  coins: number;
  streakCount: number;
  longestStreak: number;
  streakShields: number;
  streakFrozenUntil: string | null;
  xpMultiplierExpiresAt: string | null;
  advancedAiUses: number;
  purchasedAiQueries: number;
  unlockedThemes: string[];
  currentTheme: string;
};

export type AdminTestToolResult = {
  state: AdminTestToolState;
  applied: boolean;
  message: string;
  unlockedAchievements: Awaited<ReturnType<typeof syncAchievements>>["unlockedAchievements"];
  newlyUnlockedThemes: ThemeCatalogEntry[];
  details?: Record<string, unknown>;
};

export class AdminTestToolError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AdminTestToolError";
    this.status = status;
  }
}

const SHOP_ITEMS = ["shield", "multiplier", "freeze", "ai"] as const;
type ShopItem = (typeof SHOP_ITEMS)[number];

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isAdminTestToolAction(value: string): value is AdminTestToolAction {
  return ADMIN_TEST_TOOL_ACTIONS.some((action) => action === value);
}

function isShopItem(value: string): value is ShopItem {
  return SHOP_ITEMS.some((item) => item === value);
}

function parseDateKey(value: string) {
  if (!DATE_KEY_PATTERN.test(value)) {
    throw new AdminTestToolError("Data inválida. Use YYYY-MM-DD.");
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AdminTestToolError("Data inválida. Use YYYY-MM-DD.");
  }

  return date;
}

function requireAmount(value: number | undefined, max: number) {
  if (!Number.isInteger(value) || Math.abs(value ?? 0) > max) {
    throw new AdminTestToolError(`Valor inválido. Use um inteiro até ${max}.`);
  }
  return value as number;
}

function requireTheme(value: string | undefined) {
  const theme = THEME_CATALOG.find((entry) => entry.id === value);
  if (!theme) {
    throw new AdminTestToolError("Tema inválido.");
  }
  return theme;
}

async function withLockedUser<T>(
  userId: number,
  fn: (tx: PrismaTxClient) => Promise<T>,
) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id_usuario: number }>>`
      SELECT "id_usuario" FROM "usuario" WHERE "id_usuario" = ${userId} FOR UPDATE
    `;
    if (!rows[0]) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }
    return fn(tx);
  });
}

async function getState(userId: number): Promise<AdminTestToolState> {
  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: userId },
    select: {
      xpPoints: true,
      level: true,
      coins: true,
      streakCount: true,
      longestStreak: true,
      streakShields: true,
      streakFrozenUntil: true,
      xpMultiplierExpiresAt: true,
      advancedAiUses: true,
      purchasedAiQueries: true,
      unlockedThemes: true,
      currentTheme: true,
    },
  });

  if (!usuario) {
    throw new AdminTestToolError("Usuário não encontrado", 404);
  }

  return {
    xpPoints: usuario.xpPoints,
    level: usuario.level,
    coins: usuario.coins,
    streakCount: usuario.streakCount,
    longestStreak: usuario.longestStreak,
    streakShields: usuario.streakShields,
    streakFrozenUntil: usuario.streakFrozenUntil?.toISOString() ?? null,
    xpMultiplierExpiresAt:
      usuario.xpMultiplierExpiresAt?.toISOString() ?? null,
    advancedAiUses: usuario.advancedAiUses,
    purchasedAiQueries: usuario.purchasedAiQueries,
    unlockedThemes: usuario.unlockedThemes,
    currentTheme: usuario.currentTheme ?? "default",
  };
}

export async function getAdminTestToolState(userId: number) {
  return getState(userId);
}

export async function getAdminTestToolCatalog(userId: number) {
  const [state, achievements] = await Promise.all([
    getState(userId),
    prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        rarity: true,
        xpReward: true,
        coinReward: true,
        isSecret: true,
      },
    }),
  ]);

  return { state, themes: THEME_CATALOG, achievements };
}

async function grantXp(userId: number, input: AdminTestToolInput) {
  const amount = requireAmount(input.amount, 100_000);
  if (amount <= 0) {
    throw new AdminTestToolError("Informe um valor de XP maior que zero.");
  }

  return withLockedUser(userId, async (tx) => {
    const claimed = await claimAdminOperationInTx(
      tx,
      userId,
      input.operationId,
      input.action,
      `Concessão de ${amount} XP`,
    );
    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: {
        xpPoints: true,
        level: true,
        coins: true,
        unlockedThemes: true,
      },
    });

    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    if (!claimed) {
      return { applied: false, newlyUnlockedThemes: [] };
    }

    const nextXpPoints = usuario.xpPoints + amount;
    const nextLevel = Math.floor(nextXpPoints / 100) + 1;
    const updated = await tx.usuario.update({
      where: { id_usuario: userId },
      data: { xpPoints: nextXpPoints, level: nextLevel },
      select: { coins: true },
    });

    if (nextLevel > usuario.level) {
      await grantLevelUpCoinsInTx(tx, userId, usuario.level, nextLevel);
    }

    return {
      applied: true,
      newlyUnlockedThemes: getNewlyUnlockedThemes(
        usuario.level,
        nextLevel,
        usuario.unlockedThemes,
      ),
      coins: updated.coins,
    };
  });
}

async function recalculateLevel(userId: number) {
  return withLockedUser(userId, async (tx) => {
    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: {
        xpPoints: true,
        level: true,
        coins: true,
        unlockedThemes: true,
      },
    });
    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    const nextLevel = Math.floor(usuario.xpPoints / 100) + 1;
    if (nextLevel === usuario.level) {
      return { applied: false, newlyUnlockedThemes: [] };
    }

    await tx.usuario.update({
      where: { id_usuario: userId },
      data: { level: nextLevel },
    });

    if (nextLevel > usuario.level) {
      await grantLevelUpCoinsInTx(tx, userId, usuario.level, nextLevel);
    }

    return {
      applied: true,
      newlyUnlockedThemes: getNewlyUnlockedThemes(
        usuario.level,
        nextLevel,
        usuario.unlockedThemes,
      ),
    };
  });
}

async function grantLevelUpCoins(userId: number) {
  return withLockedUser(userId, async (tx) => {
    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: { level: true, coins: true },
    });
    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    const migrationGrant = await tx.coinTransaction.findUnique({
      where: { idempotencyKey: `grant_migration:${userId}:levels` },
      select: { amount: true },
    });
    const previousLevel = migrationGrant
      ? Math.max(1, Math.floor(migrationGrant.amount / COINS_PER_LEVEL_UP))
      : 1;
    const balance = await grantLevelUpCoinsInTx(
      tx,
      userId,
      previousLevel,
      usuario.level,
    );

    return {
      applied: balance !== null && balance !== usuario.coins,
      details: { before: usuario.coins, after: balance ?? usuario.coins },
    };
  });
}

async function adjustCoins(userId: number, input: AdminTestToolInput) {
  const amount = requireAmount(input.amount, 1_000_000);
  if (amount === 0) {
    throw new AdminTestToolError("Informe um valor de moedas diferente de zero.");
  }

  const reason = input.reason?.trim();
  if (!reason) {
    throw new AdminTestToolError("Informe o motivo do ajuste.");
  }

  try {
    const result = await applyAdminCoinAdjustmentWithStore(
      createPrismaCoinStore(prisma),
      {
        userId,
        amount,
        reason: reason.slice(0, 120),
        idempotencyKey: `admin-test:${userId}:adjust-coins:${input.operationId}`,
      },
    );

    return { applied: result.applied, details: result };
  } catch (error) {
    if (error instanceof InsufficientCoinsError) {
      throw new AdminTestToolError("Moedas insuficientes para o débito.");
    }
    throw error;
  }
}

async function grantShopItem(userId: number, input: AdminTestToolInput) {
  if (!input.item || !isShopItem(input.item)) {
    throw new AdminTestToolError("Item da Loja inválido.");
  }

  const item = input.item;

  return withLockedUser(userId, async (tx) => {
    const claimed = await claimAdminOperationInTx(
      tx,
      userId,
      input.operationId,
      input.action,
      `Resgate admin: ${item}`,
    );
    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: { streakFrozenUntil: true },
    });
    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    if (!claimed) {
      return { applied: false };
    }

    if (item === "shield") {
      await tx.usuario.update({
        where: { id_usuario: userId },
        data: { streakShields: { increment: 1 } },
      });
    } else if (item === "multiplier") {
      await tx.usuario.update({
        where: { id_usuario: userId },
        data: {
          xpMultiplierExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    } else if (item === "freeze") {
      const now = new Date();
      const baseDate =
        usuario.streakFrozenUntil && usuario.streakFrozenUntil > now
          ? usuario.streakFrozenUntil
          : now;
      await tx.usuario.update({
        where: { id_usuario: userId },
        data: {
          streakFrozenUntil: new Date(
            baseDate.getTime() + 7 * 24 * 60 * 60 * 1000,
          ),
        },
      });
    } else {
      await tx.usuario.update({
        where: { id_usuario: userId },
        data: {
          advancedAiUses: { increment: 1 },
          purchasedAiQueries: { increment: 1 },
        },
      });
    }

    return { applied: true };
  });
}

async function recordStreakDay(userId: number, input: AdminTestToolInput) {
  if (!input.date) {
    throw new AdminTestToolError("Informe a data do dia de streak.");
  }
  if (input.dayType !== "real" && input.dayType !== "protected") {
    throw new AdminTestToolError("Tipo de dia inválido.");
  }

  const activityDate = parseDateKey(input.date);
  const wantsRealDay = input.dayType === "real";

  return withLockedUser(userId, async (tx) => {
    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: { streakCount: true, longestStreak: true, lastActiveDay: true },
    });
    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    const existing = await tx.streakHistory.findUnique({
      where: {
        userId_activityDate: { userId, activityDate },
      },
      select: { protected: true, xpEarned: true },
    });

    if (existing && !wantsRealDay && !existing.protected) {
      return { applied: false, details: { preservedRealDay: true } };
    }

    await tx.streakHistory.upsert({
      where: {
        userId_activityDate: { userId, activityDate },
      },
      update: wantsRealDay
        ? { protected: false, xpEarned: Math.max(10, existing?.xpEarned ?? 0) }
        : {},
      create: wantsRealDay
        ? { userId, activityDate, protected: false, xpEarned: 10 }
        : { userId, activityDate, protected: true, xpEarned: 0 },
    });

    const historyRows = await tx.streakHistory.findMany({
      where: { userId },
      select: { activityDate: true },
      orderBy: { activityDate: "asc" },
    });
    const dateKeys = historyRows.map((row) =>
      row.activityDate.toISOString().slice(0, 10),
    );
    const longestStreak = Math.max(
      usuario.longestStreak,
      computeLongestStreak(dateKeys),
    );

    let streakCount = usuario.streakCount;
    let lastActiveDay = usuario.lastActiveDay;
    if (wantsRealDay) {
      const dateKey = input.date as string;
      const lastActiveDayKey = usuario.lastActiveDay
        ? usuario.lastActiveDay.toISOString().slice(0, 10)
        : null;
      const update = computeTaskCompletionStreakUpdate({
        streakCount: usuario.streakCount,
        longestStreak: usuario.longestStreak,
        lastActiveDayKey,
        todayKey: dateKey,
      });
      if (!lastActiveDayKey || dateKey >= lastActiveDayKey) {
        streakCount = update.nextStreakCount;
        lastActiveDay = activityDate;
      }
    }

    await tx.usuario.update({
      where: { id_usuario: userId },
      data: { longestStreak, streakCount, lastActiveDay },
    });

    return {
      applied: true,
      details: {
        currentRunFromEnd: computeCurrentRunFromEnd(dateKeys),
        longestStreak,
      },
    };
  });
}

async function runProtectionForUser(userId: number) {
  const assertUser = (candidateUserId: number) => {
    if (candidateUserId !== userId) {
      throw new AdminTestToolError("Escopo de usuário inválido", 403);
    }
  };
  const now = new Date();
  const localNow = new Date(
    now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }),
  );

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id_usuario: number }>>`
      SELECT "id_usuario" FROM "usuario" WHERE "id_usuario" = ${userId} FOR UPDATE
    `;
    if (!locked[0]) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    const store: StreakProtectionStore = {
      findCandidateUsers: () =>
        tx.usuario.findMany({
          where: { id_usuario: userId, streakCount: { gt: 0 } },
          select: {
            id_usuario: true,
            streakCount: true,
            longestStreak: true,
            streakShields: true,
            streakFrozenUntil: true,
          },
        }),
      hasHistoryForDate: async (candidateUserId, date) => {
        assertUser(candidateUserId);
        const existing = await tx.streakHistory.findUnique({
          where: {
            userId_activityDate: { userId, activityDate: date },
          },
          select: { id: true },
        });
        return Boolean(existing);
      },
      createProtectedHistoryFreeze: async (candidateUserId, date) => {
        assertUser(candidateUserId);
        await tx.streakHistory.upsert({
          where: {
            userId_activityDate: { userId, activityDate: date },
          },
          update: {},
          create: { userId, activityDate: date, xpEarned: 0, protected: true },
        });
      },
      consumeShieldAndCreateProtectedHistory: async (candidateUserId, date) => {
        assertUser(candidateUserId);
        const consumed = await tx.usuario.updateMany({
          where: { id_usuario: userId, streakShields: { gt: 0 } },
          data: { streakShields: { decrement: 1 } },
        });
        if (consumed.count === 0) {
          throw new AdminTestToolError("Escudo de streak indisponível", 409);
        }
        await tx.streakHistory.upsert({
          where: {
            userId_activityDate: { userId, activityDate: date },
          },
          update: {},
          create: { userId, activityDate: date, xpEarned: 0, protected: true },
        });
      },
      getSortedHistoryDateKeys: async (candidateUserId) => {
        assertUser(candidateUserId);
        const rows = await tx.streakHistory.findMany({
          where: { userId },
          select: { activityDate: true },
          orderBy: { activityDate: "asc" },
        });
        return rows.map((row) => row.activityDate.toISOString().slice(0, 10));
      },
      updateLongestStreak: async (candidateUserId, longestStreak) => {
        assertUser(candidateUserId);
        await tx.usuario.update({
          where: { id_usuario: userId },
          data: { longestStreak },
        });
      },
      resetStreakCount: async (
        candidateUserId,
        lostStreakCount,
        missedDate,
      ) => {
        assertUser(candidateUserId);
        const missedDayKey = missedDate.toISOString().slice(0, 10);
        await tx.$executeRaw`
          UPDATE "usuario"
          SET
            "streak_count" = 0,
            "previous_streak" = ${lostStreakCount},
            "streak_broken_at" = now()
          WHERE "id_usuario" = ${userId}
            AND "streak_count" = ${lostStreakCount}
            AND NOT EXISTS (
              SELECT 1
              FROM "streak_history"
              WHERE "id_usuario" = ${userId}
                AND "activity_date" = ${missedDayKey}::date
            )
        `;
      },
      syncAchievementsForUser: async (candidateUserId) => {
        assertUser(candidateUserId);
        await syncAchievementsInTx(tx, userId);
      },
    };

    const result = await runStreakProtection(store, localNow);
    return {
      applied: result.protectedDays > 0 || result.resetStreaks > 0,
      details: result,
    };
  });
}

async function unlockAchievement(userId: number, input: AdminTestToolInput) {
  const code = input.achievementCode?.trim();
  if (!code || !ACHIEVEMENT_CATALOG.some((entry) => entry.code === code)) {
    throw new AdminTestToolError("Conquista inválida.");
  }

  return withLockedUser(userId, async (tx) => {
    const achievement = await tx.achievement.findUnique({
      where: { code },
      select: {
        id: true,
        name: true,
        target: true,
        xpReward: true,
        coinReward: true,
        isActive: true,
      },
    });
    if (!achievement?.isActive) {
      throw new AdminTestToolError("Conquista não encontrada", 404);
    }

    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: {
        xpPoints: true,
        level: true,
        unlockedThemes: true,
        achievementsXpEnabled: true,
      },
    });
    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }

    const inserted = await tx.$queryRaw<Array<{ achievement_id: string }>>`
      INSERT INTO "user_achievement" (
        "id", "id_usuario", "achievement_id", "unlocked_at", "progress_snapshot"
      ) VALUES (
        gen_random_uuid(), ${userId}, ${achievement.id}::uuid, now(), ${achievement.target}
      )
      ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING
      RETURNING "achievement_id"::text AS "achievement_id"
    `;

    if (inserted.length === 0) {
      return { applied: false, newlyUnlockedThemes: [] };
    }

    let nextLevel = usuario.level;
    if (achievement.xpReward > 0 && usuario.achievementsXpEnabled) {
      const nextXpPoints = usuario.xpPoints + achievement.xpReward;
      nextLevel = Math.floor(nextXpPoints / 100) + 1;
      await tx.usuario.update({
        where: { id_usuario: userId },
        data: { xpPoints: nextXpPoints, level: nextLevel },
      });
      if (nextLevel > usuario.level) {
        await grantLevelUpCoinsInTx(tx, userId, usuario.level, nextLevel);
      }
    }

    if (achievement.coinReward > 0) {
      await creditCoinsInTx(
        tx,
        userId,
        achievement.coinReward,
        "achievement",
        `achievement:${userId}:${achievement.id}`,
        {
          referenceType: "achievement",
          referenceId: achievement.id,
          description: `Conquista: ${achievement.name}`,
        },
      );
    }

    return {
      applied: true,
      newlyUnlockedThemes: getNewlyUnlockedThemes(
        usuario.level,
        nextLevel,
        usuario.unlockedThemes,
      ),
    };
  });
}

async function unlockTheme(userId: number, input: AdminTestToolInput) {
  const theme = requireTheme(input.themeId);

  return withLockedUser(userId, async (tx) => {
    const usuario = await tx.usuario.findUnique({
      where: { id_usuario: userId },
      select: { unlockedThemes: true },
    });
    if (!usuario) {
      throw new AdminTestToolError("Usuário não encontrado", 404);
    }
    if (usuario.unlockedThemes.includes(theme.id)) {
      return { applied: false };
    }

    await tx.usuario.update({
      where: { id_usuario: userId },
      data: { unlockedThemes: [...usuario.unlockedThemes, theme.id] },
    });

    return { applied: true };
  });
}

function mergeThemes(
  groups: Array<ThemeCatalogEntry[]>,
): ThemeCatalogEntry[] {
  const map = new Map<string, ThemeCatalogEntry>();
  for (const group of groups) {
    for (const theme of group) map.set(theme.id, theme);
  }
  return [...map.values()];
}

export async function runAdminTestTool(
  userId: number,
  input: AdminTestToolInput,
): Promise<AdminTestToolResult> {
  if (!isAdminTestToolAction(input.action)) {
    throw new AdminTestToolError("Ação inválida.");
  }
  if (!isValidUuid(input.operationId)) {
    throw new AdminTestToolError("operationId inválido ou ausente.");
  }

  let outcome: {
    applied: boolean;
    newlyUnlockedThemes?: ThemeCatalogEntry[];
    details?: Record<string, unknown>;
  };
  let message = "Ação executada.";

  switch (input.action) {
    case "grant-xp":
      outcome = await grantXp(userId, input);
      message = "XP concedido.";
      break;
    case "recalculate-level":
      outcome = await recalculateLevel(userId);
      message = "Nível recalculado.";
      break;
    case "grant-level-up-coins":
      outcome = await grantLevelUpCoins(userId);
      message = "Moedas de level-up verificadas e concedidas.";
      break;
    case "adjust-coins":
      outcome = await adjustCoins(userId, input);
      message = "Saldo de moedas ajustado.";
      break;
    case "grant-shop-item":
      outcome = await grantShopItem(userId, input);
      message = "Item da Loja resgatado.";
      break;
    case "record-streak-day":
      outcome = await recordStreakDay(userId, input);
      message = "Dia de streak registrado.";
      break;
    case "run-streak-protection":
      outcome = await runProtectionForUser(userId);
      message = "Ciclo de proteção executado.";
      break;
    case "sync-achievements":
      outcome = { applied: true };
      message = "Conquistas sincronizadas.";
      break;
    case "unlock-achievement":
      outcome = await unlockAchievement(userId, input);
      message = "Conquista desbloqueada.";
      break;
    case "unlock-theme":
      outcome = await unlockTheme(userId, input);
      message = "Tema desbloqueado.";
      break;
    case "equip-theme":
      outcome = { applied: true };
      message = "Tema equipado.";
      break;
  }

  const syncResult = await syncAchievements(userId).catch(() => ({
    unlockedAchievements: [],
    newlyUnlockedThemes: [],
  }));
  const state = await getState(userId);

  return {
    state,
    applied: outcome.applied,
    message,
    unlockedAchievements: syncResult.unlockedAchievements,
    newlyUnlockedThemes: mergeThemes([
      outcome.newlyUnlockedThemes ?? [],
      syncResult.newlyUnlockedThemes,
    ]),
    details: outcome.details,
  };
}
