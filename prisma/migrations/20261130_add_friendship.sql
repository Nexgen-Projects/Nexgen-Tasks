-- Migration: add_friendship
-- Estrutural e idempotente. Sem dados de catálogo.
-- Aplicar manualmente no DBeaver (public@tasks) após backup.
-- NÃO usar prisma db push / migrate dev.

CREATE TABLE IF NOT EXISTS "friendship" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "requester_id" INTEGER NOT NULL,
  "addressee_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "accepted_at" TIMESTAMP(3),

  CONSTRAINT "friendship_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "friendship_requester_id_fkey"
    FOREIGN KEY ("requester_id")
    REFERENCES "usuario"("id_usuario")
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT "friendship_addressee_id_fkey"
    FOREIGN KEY ("addressee_id")
    REFERENCES "usuario"("id_usuario")
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT "friendship_no_self"
    CHECK ("requester_id" <> "addressee_id"),
  CONSTRAINT "friendship_status_check"
    CHECK ("status" IN ('pending', 'accepted'))
);

-- Par direto, na ordem exata (usado pelo findUnique do Prisma).
CREATE UNIQUE INDEX IF NOT EXISTS "friendship_requester_id_addressee_id_key"
ON "friendship" ("requester_id", "addressee_id");

-- Par canônico: A->B e B->A caem no mesmo índice.
-- Bloqueia convites duplicados bidirecionais direto no banco.
CREATE UNIQUE INDEX IF NOT EXISTS "friendship_pair_key"
ON "friendship" (
  (LEAST("requester_id", "addressee_id")),
  (GREATEST("requester_id", "addressee_id"))
);

-- Consultas de solicitações recebidas/enviadas e lista de amigos.
CREATE INDEX IF NOT EXISTS "friendship_addressee_id_status_created_at_idx"
ON "friendship" ("addressee_id", "status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "friendship_requester_id_status_created_at_idx"
ON "friendship" ("requester_id", "status", "created_at" DESC);
