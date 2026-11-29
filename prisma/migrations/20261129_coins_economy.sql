-- Migration: coins_economy
-- Apenas estrutural. Dados via seed e scripts separados.

-- 1. Coluna coins em usuario
ALTER TABLE "usuario"
  ADD COLUMN IF NOT EXISTS "coins" INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "usuario_coins_check" CHECK ("coins" >= 0);

-- 2. Coluna total_coins_spent em usuario
ALTER TABLE "usuario"
  ADD COLUMN IF NOT EXISTS "total_coins_spent" INTEGER NOT NULL DEFAULT 0;

-- 3. Coluna coin_reward em achievement
ALTER TABLE "achievement"
  ADD COLUMN IF NOT EXISTS "coin_reward" INTEGER NOT NULL DEFAULT 0;

-- 4. Tabela coin_transaction (livro-razão imutável — nunca UPDATE nem DELETE)
CREATE TABLE IF NOT EXISTS "coin_transaction" (
  "id"               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  "id_usuario"       INTEGER      NOT NULL REFERENCES "usuario"("id_usuario") ON DELETE CASCADE,
  "amount"           INTEGER      NOT NULL,
  "balance_after"    INTEGER      NOT NULL,
  "type"             TEXT         NOT NULL,
  "reference_type"   TEXT,
  "reference_id"     TEXT,
  "description"      TEXT,
  "idempotency_key"  TEXT         NOT NULL,
  "created_at"       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT "coin_transaction_idempotency_key_key" UNIQUE ("idempotency_key")
);

CREATE INDEX IF NOT EXISTS "coin_transaction_id_usuario_created_at_idx"
  ON "coin_transaction"("id_usuario", "created_at" DESC);
