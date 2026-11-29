-- Migration segura, em etapas e idempotente para a estrutura do sistema de conquistas.
-- IMPORTANTE: Esta migration cria apenas a estrutura e inicializa contadores.
-- O catálogo (`achievement`) é populado exclusivamente por `prisma/seed-achievements.ts`
-- a partir de `src/lib/achievements-catalog.ts` (fonte única de verdade), que também
-- realiza o backfill de `user_achievement.achievement_id` e aplica `NOT NULL` em `achievement_id`.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- ETAPA 0: Colunas de suporte em usuario e tarefa + inicialização de registros antigos
-- ============================================================================
ALTER TABLE "usuario"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  ADD COLUMN IF NOT EXISTS "total_tasks_completed" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_ai_queries" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_shop_purchases" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_xp_spent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "peak_overdue_tasks" INTEGER NOT NULL DEFAULT 0,
  -- Usuários antigos iniciam com false até `backfill-achievements.ts --apply` concluir;
  -- novos cadastros após a migration recebem true via ALTER DEFAULT abaixo.
  ADD COLUMN IF NOT EXISTS "achievements_xp_enabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "usuario"
  ALTER COLUMN "achievements_xp_enabled" SET DEFAULT true;

-- Adiciona `created_at` inicialmente NULLABLE e sem default para não preencher
-- tarefas antigas com a data da migration; apenas novas inserções recebem CURRENT_TIMESTAMP.
ALTER TABLE "tarefa"
  ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3);

ALTER TABLE "tarefa"
  ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;

-- Backfill idempotente dos contadores acumulativos em usuario
UPDATE "usuario" u
SET
  "total_tasks_completed" = GREATEST(
    u."total_tasks_completed",
    COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM "tarefa" t
      WHERE t."id_usuario" = u."id_usuario"
        AND t."estado_tarefa" = 'Finalizada'
    ), 0)
  ),
  "total_ai_queries" = GREATEST(
    u."total_ai_queries",
    COALESCE(u."advanced_ai_uses", 0) +
    CASE
      WHEN u."last_ai_query_at" IS NOT NULL OR u."free_ai_queries_used_today" > 0 THEN 1
      ELSE 0
    END
  ),
  "peak_overdue_tasks" = GREATEST(
    u."peak_overdue_tasks",
    COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM "tarefa" t
      WHERE t."id_usuario" = u."id_usuario"
        AND t."estado_tarefa" <> 'Finalizada'
        AND t."data_prazo" IS NOT NULL
        AND t."data_prazo" < (NOW() AT TIME ZONE COALESCE(NULLIF(u."timezone", ''), 'America/Sao_Paulo'))::date
    ), 0)
  );

-- ============================================================================
-- ETAPA 1: Criar tabela de catálogo `achievement` (populada via seed-achievements.ts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "achievement" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "color" TEXT,
  "rarity" TEXT NOT NULL,
  "target" INTEGER NOT NULL DEFAULT 1,
  "xp_reward" INTEGER NOT NULL DEFAULT 0,
  "is_secret" BOOLEAN NOT NULL DEFAULT false,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "achievement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "achievement_code_key" ON "achievement"("code");
CREATE INDEX IF NOT EXISTS "achievement_category_sort_order_idx" ON "achievement"("category", "sort_order");
CREATE INDEX IF NOT EXISTS "achievement_is_active_sort_order_idx" ON "achievement"("is_active", "sort_order");

-- ============================================================================
-- ETAPA 2: Garantir `user_achievement`, verificar órfãos e adicionar colunas/constraints
-- ============================================================================
CREATE TABLE IF NOT EXISTS "user_achievement" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "id_usuario" INTEGER NOT NULL,
  "code" TEXT,
  "unlocked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "user_achievement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "user_achievement"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

DO $$
DECLARE
  orphan_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO orphan_count
  FROM "user_achievement" ua
  LEFT JOIN "usuario" u ON u."id_usuario" = ua."id_usuario"
  WHERE u."id_usuario" IS NULL;

  IF orphan_count > 0 THEN
    RAISE EXCEPTION 'Migração abortada: existem % registro(s) órfão(s) em user_achievement sem usuario correspondente.', orphan_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_achievement_id_usuario_fkey'
  ) THEN
    ALTER TABLE "user_achievement"
      ADD CONSTRAINT "user_achievement_id_usuario_fkey"
      FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id_usuario")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "user_achievement"
  ADD COLUMN IF NOT EXISTS "achievement_id" UUID,
  ADD COLUMN IF NOT EXISTS "seen_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "progress_snapshot" INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS "user_achievement_id_usuario_achievement_id_key"
  ON "user_achievement"("id_usuario", "achievement_id");

CREATE INDEX IF NOT EXISTS "user_achievement_id_usuario_idx"
  ON "user_achievement"("id_usuario");

CREATE INDEX IF NOT EXISTS "user_achievement_id_usuario_unlocked_at_idx"
  ON "user_achievement"("id_usuario", "unlocked_at");

CREATE UNIQUE INDEX IF NOT EXISTS "user_achievement_id_usuario_code_key"
  ON "user_achievement"("id_usuario", "code");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_achievement_achievement_id_fkey'
  ) THEN
    ALTER TABLE "user_achievement"
      ADD CONSTRAINT "user_achievement_achievement_id_fkey"
      FOREIGN KEY ("achievement_id") REFERENCES "achievement"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ============================================================================
-- ETAPA 3: Manter `code` como deprecated e nullable; `seed-achievements.ts`
-- faz o backfill de `achievement_id` e aplica `SET NOT NULL` logo após o seed.
-- ============================================================================
ALTER TABLE "user_achievement"
  ALTER COLUMN "code" DROP NOT NULL;

COMMENT ON COLUMN "user_achievement"."code" IS
  'DEPRECATED: mantido temporariamente para validação pós-migração; usar achievement_id.';
