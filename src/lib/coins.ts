import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import {
  creditCoinsInAdapter,
  creditCoinsInAdapterWithResult,
  creditCoinsWithStore,
  debitCoinsInAdapter,
  debitCoinsInAdapterWithResult,
  debitCoinsWithStore,
  grantLevelUpCoinsInAdapter,
  grantLevelUpCoinsWithStore,
  type CoinCreditType,
  type CoinDebitType,
  type CoinStore,
  type CoinTransactionOpts,
  type CoinTxAdapter,
  type DebitCoinsResult,
} from "./coins-engine";

export * from "./coins-engine";

export type PrismaTxClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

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
      client.$transaction(
        async (tx) => fn(createPrismaTxAdapter(tx)),
        INTERACTIVE_TRANSACTION_OPTIONS,
      ),
    getCoins: async (userId) => {
      const user = await client.usuario.findUnique({
        where: { id_usuario: userId },
        select: { coins: true },
      });
      return user?.coins ?? 0;
    },
  };
}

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

export async function creditCoinsInTxWithResult(
  tx: PrismaTxClient,
  userId: number,
  amount: number,
  type: CoinCreditType,
  idempotencyKey: string,
  opts?: CoinTransactionOpts,
) {
  return creditCoinsInAdapterWithResult(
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

export async function debitCoinsInTxWithResult(
  tx: PrismaTxClient,
  userId: number,
  amount: number,
  idempotencyKey: string,
  opts?: CoinTransactionOpts & { type?: CoinDebitType },
): Promise<DebitCoinsResult> {
  return debitCoinsInAdapterWithResult(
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
