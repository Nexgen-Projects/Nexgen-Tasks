-- Migration: add_payment_order
-- Estrutural e idempotente. Sem dados de catálogo.
-- Aplicar manualmente no DBeaver (public@tasks) após backup.
-- NÃO usar prisma db push / migrate dev.

CREATE TABLE IF NOT EXISTS "payment_order" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" INTEGER NOT NULL,
  "package_id" TEXT NOT NULL,
  "coins_amount" INTEGER NOT NULL,
  "amount_brl_cents" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "mp_preference_id" TEXT,
  "mp_payment_id" TEXT,
  "credited_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payment_order_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_order_user_id_fkey"
    FOREIGN KEY ("user_id")
    REFERENCES "usuario"("id_usuario")
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT "payment_order_coins_amount_check"
    CHECK ("coins_amount" > 0),
  CONSTRAINT "payment_order_amount_check"
    CHECK ("amount_brl_cents" > 0),
  CONSTRAINT "payment_order_status_check"
    CHECK ("status" IN (
      'pending', 'in_process', 'authorized', 'approved', 'rejected',
      'cancelled', 'refunded', 'charged_back', 'in_mediation', 'failed'
    ))
);

-- Vários pedidos podem existir sem pagamento (NULL), mas o mesmo pagamento
-- nunca pode aparecer em dois pedidos.
CREATE UNIQUE INDEX IF NOT EXISTS "payment_order_mp_payment_id_key"
ON "payment_order" ("mp_payment_id");

-- Listagem de pedidos do usuário (mais recentes primeiro).
CREATE INDEX IF NOT EXISTS "payment_order_user_id_created_at_idx"
ON "payment_order" ("user_id", "created_at" DESC);

-- Reconciliação por status.
CREATE INDEX IF NOT EXISTS "payment_order_status_idx"
ON "payment_order" ("status");

-- Busca do pedido pela preferência criada no Mercado Pago.
CREATE INDEX IF NOT EXISTS "payment_order_mp_preference_id_idx"
ON "payment_order" ("mp_preference_id");
