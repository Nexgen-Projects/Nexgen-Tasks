import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const COINS_PER_TASK = 10;
export const COINS_PER_BACKLOG = 50;
export const COINS_PER_WEEKLY_TASK = 10;
export const COINS_PER_LEVEL_UP = 25;

export type CoinCreditType =
  | "task"
  | "backlog"
  | "weekly_task"
  | "level_up"
  | "achievement"
  | "grant_migration"
  | "pack_purchase"
  | "admin_adjust";

export type CoinDebitType = "purchase" | "admin_adjust";

export type CoinTransactionOpts = {
  referenceType?: string;
  referenceId?: string;
  description?: string;
};

export type PrismaTxClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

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

/**
 * Interface de persistência transacional para permitir testes unitários e de
 * concorrência determinísticos sem depender do banco de produção.
 */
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

export function createPrismaTxAdapter(tx: PrismaTxClient): CoinTxAdapter {
  return {
    lockUserCoins: async (userId) => {
      const rows = await tx.$queryRaw<Array<{ coins: number }>>`
        SELECT "coins" FROM "usuario" WHERE "id_usuario" = ${userId} FOR UPDATE
      `;
      return rows[0] ? rows[0].coins : null;
    },
    insertTransactionOnConflictDoNothing: async (input) => {
      const inserted = await tx.$executeRaw`
        INSERT INTO "coin_transaction" (
          "id", "id_usuario", "amount", "balance_after", "type",
          "reference_type", "reference_id", "description", "idempotency_key", "created_at"
        ) VALUES (
          gen_random_uuid(),
          ${input.userId},
          ${input.amount},
          ${input.balanceAfter},
          ${input.type},
          ${input.referenceType},
          ${input.referenceId},
          ${input.description},
          ${input.idempotencyKey},
          now()
        )
        ON CONFLICT ("idempotency_key") DO NOTHING
      `;
      return Number(inserted) > 0;
    },
    hasTransactionByKey: async (idempotencyKey) => {
      const existing = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "coin_transaction" WHERE "idempotency_key" = ${idempotencyKey} LIMIT 1
      `;
      return existing.length > 0;
    },
    updateUserCoins: async (userId, newBalance, spentIncrement) => {
      await tx.usuario.update({
        where: { id_usuario: userId },
        data: {
          coins: newBalance,
          ...(spentIncrement && spentIncrement > 0
            ? { totalCoinsSpent: { increment: spentIncrement } }
            : {}),
        },
      });
    },
  };
}

export function createPrismaCoinStore(client: PrismaClient): CoinStore {
  return {
    withUserTransaction: async (_userId, fn) =>
      client.$transaction(async (tx) => fn(createPrismaTxAdapter(tx))),
    getCoins: async (userId) => {
      const user = await client.usuario.findUnique({
        where: { id_usuario: userId },
        select: { coins: true },
      });
      return user?.coins ?? 0;
    },
  };
}

export async function creditCoinsInAdapter(
  adapter: CoinTxAdapter,
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
): Promise<number> {
  const currentCoins = await adapter.lockUserCoins(userId);
  if (currentCoins === null) {
    throw new Error("Usuário não encontrado");
  }
  if (amount <= 0) return currentCoins;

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
    return newBalance;
  }

  return currentCoins;
}

export async function debitCoinsInAdapter(
  adapter: CoinTxAdapter,
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<number> {
  const currentCoins = await adapter.lockUserCoins(userId);
  if (currentCoins === null) {
    throw new Error("Usuário não encontrado");
  }
  if (amount <= 0) return currentCoins;

  // Idempotência antes da checagem de saldo: repetição da mesma compra retorna saldo atual
  const alreadyProcessed = await adapter.hasTransactionByKey(idempotencyKey);
  if (alreadyProcessed) {
    return currentCoins;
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

  if (inserted) {
    await adapter.updateUserCoins(
      userId,
      newBalance,
      txType === "purchase" ? amount : 0,
    );
    return newBalance;
  }

  return currentCoins;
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

// ========== Helpers padrão usando o PrismaClient global ==========

const defaultStore = createPrismaCoinStore(prisma);

export async function creditCoins(
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
): Promise<number> {
  return creditCoinsWithStore(
    defaultStore,
    userId,
    amount,
    type,
    idempotencyKey,
    opts,
  );
}

export async function creditCoinsInTx(
  tx: PrismaTxClient,
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
): Promise<number> {
  return creditCoinsInAdapter(
    createPrismaTxAdapter(tx),
    userId,
    amount,
    type,
    idempotencyKey,
    opts,
  );
}

export async function debitCoins(
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<number> {
  return debitCoinsWithStore(
    defaultStore,
    userId,
    amount,
    idempotencyKey,
    opts,
  );
}

export async function debitCoinsInTx(
  tx: PrismaTxClient,
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<number> {
  return debitCoinsInAdapter(
    createPrismaTxAdapter(tx),
    userId,
    amount,
    idempotencyKey,
    opts,
  );
}

export async function grantLevelUpCoins(
  userId: number,
  prevLevel: number,
  newLevel: number,
): Promise<void> {
  return grantLevelUpCoinsWithStore(defaultStore, userId, prevLevel, newLevel);
}

export async function grantLevelUpCoinsInTx(
  tx: PrismaTxClient,
  userId: number,
  prevLevel: number,
  newLevel: number,
): Promise<number | null> {
  return grantLevelUpCoinsInAdapter(
    createPrismaTxAdapter(tx),
    userId,
    prevLevel,
    newLevel,
  );
}

export async function getCurrentCoins(userId: number): Promise<number> {
  return defaultStore.getCoins(userId);
}
