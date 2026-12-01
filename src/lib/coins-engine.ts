export const COINS_PER_TASK = 10;
export const COINS_PER_BACKLOG = 50;
export const COINS_PER_WEEKLY_TASK = 10;
export const COINS_PER_LEVEL_UP = 25;

export const XP_PER_TASK_BASE = 10;
export const XP_PER_LEVEL_BASE = 100;

export type CoinCreditType =
  | "task"
  | "backlog"
  | "weekly_task"
  | "level_up"
  | "achievement"
  | "grant_migration"
  | "pack_purchase"
  | "admin_adjust";

export type CoinDebitType = "purchase" | "admin_adjust" | "streak_recovery";

export type CoinTransactionOpts = {
  referenceType?: string;
  referenceId?: string;
  description?: string;
};

export class InsufficientCoinsError extends Error {
  available: number;
  required: number;

  constructor(available: number, required: number) {
    super(
      `Saldo insuficiente: ${available} moedas disponíveis, ${required} necessárias`,
    );
    this.name = "InsufficientCoinsError";
    this.available = available;
    this.required = required;
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export type CoinTxAdapter = {
  lockUserCoins: (userId: number) => Promise<number | null>;
  insertTransactionOnConflictDoNothing: (input: {
    userId: number;
    amount: number;
    balanceAfter: number;
    type: string;
    referenceType: string | null;
    referenceId: string | null;
    description: string | null;
    idempotencyKey: string;
  }) => Promise<boolean>;
  hasTransactionByKey: (idempotencyKey: string) => Promise<boolean>;
  updateUserCoins: (
    userId: number,
    newBalance: number,
    spentIncrement?: number,
  ) => Promise<void>;
};

export type CoinStore = {
  withUserTransaction: <T>(
    userId: number,
    fn: (tx: CoinTxAdapter) => Promise<T>,
  ) => Promise<T>;
  getCoins: (userId: number) => Promise<number>;
};

export async function creditCoinsInAdapter(
  adapter: CoinTxAdapter,
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
): Promise<number> {
  const result = await creditCoinsInAdapterWithResult(
    adapter,
    userId,
    amount,
    type,
    idempotencyKey,
    opts,
  );
  return result.balance;
}

export type CoinCreditResult = {
  balance: number;
  applied: boolean;
};

/**
 * Igual a `creditCoinsInAdapter`, mas informa se o lançamento foi realmente
 * inserido. Permite calcular o delta sem uma leitura prévia do saldo.
 */
export async function creditCoinsInAdapterWithResult(
  adapter: CoinTxAdapter,
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
): Promise<CoinCreditResult> {
  const currentCoins = await adapter.lockUserCoins(userId);
  if (currentCoins === null) {
    throw new Error("Usuário não encontrado");
  }
  if (amount <= 0) return { balance: currentCoins, applied: false };

  const newBalance = currentCoins + amount;
  const inserted = await adapter.insertTransactionOnConflictDoNothing({
    userId,
    amount,
    balanceAfter: newBalance,
    type,
    referenceType: opts?.referenceType ?? null,
    referenceId: opts?.referenceId ?? null,
    description: opts?.description ?? null,
    idempotencyKey,
  });

  if (inserted) {
    await adapter.updateUserCoins(userId, newBalance);
    return { balance: newBalance, applied: true };
  }

  return { balance: currentCoins, applied: false };
}

export type DebitCoinsResult = {
  balance: number;
  applied: boolean;
};

export async function debitCoinsInAdapterWithResult(
  adapter: CoinTxAdapter,
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<DebitCoinsResult> {
  const currentCoins = await adapter.lockUserCoins(userId);
  if (currentCoins === null) {
    throw new Error("Usuário não encontrado");
  }
  if (amount <= 0) return { balance: currentCoins, applied: false };

  const alreadyProcessed = await adapter.hasTransactionByKey(idempotencyKey);
  if (alreadyProcessed) {
    return { balance: currentCoins, applied: false };
  }

  if (currentCoins < amount) {
    throw new InsufficientCoinsError(currentCoins, amount);
  }

  const newBalance = currentCoins - amount;
  const txType = opts?.type ?? "purchase";
  const inserted = await adapter.insertTransactionOnConflictDoNothing({
    userId,
    amount: -amount,
    balanceAfter: newBalance,
    type: txType,
    referenceType: opts?.referenceType ?? null,
    referenceId: opts?.referenceId ?? null,
    description: opts?.description ?? null,
    idempotencyKey,
  });

  if (!inserted) {
    return { balance: currentCoins, applied: false };
  }

  await adapter.updateUserCoins(
    userId,
    newBalance,
    txType === "purchase" ? amount : 0,
  );
  return { balance: newBalance, applied: true };
}

export async function debitCoinsInAdapter(
  adapter: CoinTxAdapter,
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<number> {
  const result = await debitCoinsInAdapterWithResult(
    adapter,
    userId,
    amount,
    idempotencyKey,
    opts,
  );
  return result.balance;
}

export type AdminCoinAdjustmentInput = {
  userId: number;
  amount: number;
  reason: string;
  idempotencyKey: string;
};

export type AdminCoinAdjustmentResult = {
  before: number;
  after: number;
  applied: boolean;
};

export async function applyAdminCoinAdjustmentWithStore(
  store: CoinStore,
  input: AdminCoinAdjustmentInput,
): Promise<AdminCoinAdjustmentResult> {
  if (!Number.isInteger(input.userId) || input.userId <= 0) {
    throw new Error("userId deve ser um inteiro positivo");
  }
  if (!Number.isInteger(input.amount) || input.amount === 0) {
    throw new Error("amount deve ser um inteiro diferente de zero");
  }
  if (!input.reason.trim()) {
    throw new Error("reason é obrigatório");
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error("idempotencyKey é obrigatória");
  }

  return store.withUserTransaction(input.userId, async (adapter) => {
    const before = await adapter.lockUserCoins(input.userId);
    if (before === null) {
      throw new Error("Usuário não encontrado");
    }

    const alreadyProcessed = await adapter.hasTransactionByKey(
      input.idempotencyKey,
    );
    if (alreadyProcessed) {
      return { before, after: before, applied: false };
    }

    if (input.amount < 0 && before < -input.amount) {
      throw new InsufficientCoinsError(before, -input.amount);
    }

    const opts: CoinTransactionOpts = {
      referenceType: "admin_adjust",
      referenceId: String(input.userId),
      description: input.reason,
    };

    const after =
      input.amount > 0
        ? await creditCoinsInAdapter(
            adapter,
            input.userId,
            input.amount,
            "admin_adjust",
            input.idempotencyKey,
            opts,
          )
        : await debitCoinsInAdapter(
            adapter,
            input.userId,
            -input.amount,
            input.idempotencyKey,
            { ...opts, type: "admin_adjust" },
          );

    return { before, after, applied: after !== before };
  });
}

export async function creditCoinsWithStore(
  store: CoinStore,
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
): Promise<number> {
  if (amount <= 0) return store.getCoins(userId);
  return store.withUserTransaction(userId, (adapter) =>
    creditCoinsInAdapter(adapter, userId, amount, type, idempotencyKey, opts),
  );
}

export async function debitCoinsWithStore(
  store: CoinStore,
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<number> {
  if (amount <= 0) return store.getCoins(userId);
  return store.withUserTransaction(userId, (adapter) =>
    debitCoinsInAdapter(adapter, userId, amount, idempotencyKey, opts),
  );
}

/**
 * Credita 25 moedas por cada nível alcançado entre prevLevel e newLevel.
 * Chave determinística: level:{userId}:{N}
 */
export async function grantLevelUpCoinsInAdapter(
  adapter: CoinTxAdapter,
  userId: number,
  prevLevel: number,
  newLevel: number,
): Promise<number | null> {
  if (newLevel <= prevLevel) return null;
  let lastBalance: number | null = null;
  for (let lvl = prevLevel + 1; lvl <= newLevel; lvl += 1) {
    lastBalance = await creditCoinsInAdapter(
      adapter,
      userId,
      COINS_PER_LEVEL_UP,
      "level_up",
      `level:${userId}:${lvl}`,
      {
        referenceType: "level",
        referenceId: String(lvl),
        description: `Level-up para nível ${lvl}`,
      },
    );
  }
  return lastBalance;
}

export async function grantLevelUpCoinsWithStore(
  store: CoinStore,
  userId: number,
  prevLevel: number,
  newLevel: number,
): Promise<void> {
  if (newLevel <= prevLevel) return;
  await store.withUserTransaction(userId, (adapter) =>
    grantLevelUpCoinsInAdapter(adapter, userId, prevLevel, newLevel),
  );
}

// ========== Retroativo inicial (puro / testável) ==========

export type InitialCoinsUserInput = {
  userId: number;
  email: string;
  currentCoins: number;
  currentLevel: number;
  xpPoints: number;
  totalXpSpent: number;
  totalTasksCompleted: number;
  backlogCompletedCount: number;
  unlockedAchievements: Array<{
    coinReward: number;
    xpReward: number;
  }>;
};

export type InitialCoinsGrantBreakdown = {
  userId: number;
  email: string;
  fromTasks: number;
  fromLevels: number;
  fromAchievements: number;
  fromBacklog: number;
  totalGrant: number;
  currentCoins: number;
  finalCoins: number;
  currentLevel: number;
  expectedLevelByXp: number;
  possibleLevelDemotion: boolean;
};

export function computeInitialCoinsGrant(
  input: InitialCoinsUserInput,
): InitialCoinsGrantBreakdown {
  const fromTasks = Math.max(0, input.totalTasksCompleted) * COINS_PER_TASK;
  const fromLevels = Math.max(0, input.currentLevel - 1) * COINS_PER_LEVEL_UP;
  const fromAchievements = input.unlockedAchievements.reduce(
    (sum, a) => sum + Math.max(0, a.coinReward),
    0,
  );
  const fromBacklog =
    Math.max(0, input.backlogCompletedCount) * COINS_PER_BACKLOG;
  const totalGrant = fromTasks + fromLevels + fromAchievements + fromBacklog;

  const xpFromTasksAndAchievements =
    Math.max(0, input.totalTasksCompleted) * XP_PER_TASK_BASE +
    input.unlockedAchievements.reduce(
      (sum, a) => sum + Math.max(0, a.xpReward),
      0,
    );
  const estimatedTotalXpEarned = Math.max(
    input.xpPoints + Math.max(0, input.totalXpSpent),
    xpFromTasksAndAchievements,
  );
  const expectedLevelByXp =
    Math.floor(estimatedTotalXpEarned / XP_PER_LEVEL_BASE) + 1;

  return {
    userId: input.userId,
    email: input.email,
    fromTasks,
    fromLevels,
    fromAchievements,
    fromBacklog,
    totalGrant,
    currentCoins: input.currentCoins,
    finalCoins: input.currentCoins + totalGrant,
    currentLevel: input.currentLevel,
    expectedLevelByXp,
    possibleLevelDemotion: input.currentLevel < expectedLevelByXp,
  };
}

export async function applyInitialCoinsGrantForUser(
  store: CoinStore,
  breakdown: InitialCoinsGrantBreakdown,
): Promise<number> {
  const components = [
    {
      key: `grant_migration:${breakdown.userId}:tasks`,
      amount: breakdown.fromTasks,
      description: "Migração inicial: tarefas concluídas",
    },
    {
      key: `grant_migration:${breakdown.userId}:levels`,
      amount: breakdown.fromLevels,
      description: "Migração inicial: níveis alcançados",
    },
    {
      key: `grant_migration:${breakdown.userId}:achievements`,
      amount: breakdown.fromAchievements,
      description: "Migração inicial: conquistas desbloqueadas",
    },
    {
      key: `grant_migration:${breakdown.userId}:backlog`,
      amount: breakdown.fromBacklog,
      description: "Migração inicial: metas de backlog concluídas",
    },
  ];

  let balance = breakdown.currentCoins;
  for (const item of components) {
    if (item.amount <= 0) continue;
    balance = await creditCoinsWithStore(
      store,
      breakdown.userId,
      item.amount,
      "grant_migration",
      item.key,
      {
        referenceType: "grant_migration",
        referenceId: String(breakdown.userId),
        description: item.description,
      },
    );
  }

  return balance;
}
