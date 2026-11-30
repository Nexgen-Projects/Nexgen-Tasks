import type { PrismaTxClient } from "@/lib/coins";

export async function claimAdminOperationInTx(
  tx: PrismaTxClient,
  userId: number,
  operationId: string,
  action: string,
  description: string,
) {
  // O ledger funciona como marcador transacional idempotente sem mover moedas.
  const inserted = await tx.$executeRaw`
    INSERT INTO "coin_transaction" (
      "id", "id_usuario", "amount", "balance_after", "type",
      "reference_type", "reference_id", "description", "idempotency_key", "created_at"
    ) VALUES (
      gen_random_uuid(),
      ${userId},
      0,
      (SELECT "coins" FROM "usuario" WHERE "id_usuario" = ${userId}),
      'admin_test',
      'admin_test_tools',
      ${operationId},
      ${description},
      ${`admin-test:${userId}:${action}:${operationId}`},
      now()
    )
    ON CONFLICT ("idempotency_key") DO NOTHING
  `;

  return Number(inserted) > 0;
}
