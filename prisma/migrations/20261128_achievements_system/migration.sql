-- Migration segura, em etapas e idempotente para o sistema completo de conquistas
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- ETAPA 0: Colunas de suporte em usuario e tarefa + backfill de contadores
-- ============================================================================
ALTER TABLE "usuario"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  ADD COLUMN IF NOT EXISTS "total_tasks_completed" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_ai_queries" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_shop_purchases" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_xp_spent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "peak_overdue_tasks" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "tarefa"
  ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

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
-- ETAPA 1: Criar catálogo `achievement` e popular (upsert idempotente por code)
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

INSERT INTO "achievement" (
  "code", "name", "description", "category", "icon", "color",
  "rarity", "target", "xp_reward", "is_secret", "sort_order", "is_active"
) VALUES
  -- 11 originais (codes, nomes, descrições, ícones e xp_reward = 0 preservados)
  ('tasks_1', 'Primeiro passo', 'Conclua sua primeira tarefa.', 'tarefas', 'check', 'emerald', 'comum', 1, 0, false, 10, true),
  ('tasks_10', 'Pegando o ritmo', 'Conclua 10 tarefas.', 'tarefas', 'check', 'emerald', 'comum', 10, 0, false, 20, true),
  ('tasks_50', 'Máquina de produtividade', 'Conclua 50 tarefas.', 'tarefas', 'trophy', 'sky', 'rara', 50, 0, false, 30, true),
  ('tasks_100', 'Centenário', 'Conclua 100 tarefas.', 'tarefas', 'trophy', 'purple', 'epica', 100, 0, false, 40, true),
  ('tasks_500', 'Lenda das tarefas', 'Conclua 500 tarefas e entre para a história.', 'tarefas', 'Crown', 'amber', 'lendaria', 500, 100, false, 50, true),

  ('streak_3', 'Aquecendo', 'Alcance um streak de 3 dias.', 'constancia', 'flame', 'orange', 'comum', 3, 0, false, 60, true),
  ('streak_7', 'Semana impecável', 'Alcance um streak de 7 dias.', 'constancia', 'flame', 'sky', 'rara', 7, 0, false, 70, true),
  ('streak_14', 'Foco de aço', 'Alcance um streak de 14 dias seguidos.', 'constancia', 'Flame', 'purple', 'epica', 14, 50, false, 80, true),
  ('streak_30', 'Hábito formado', 'Alcance um streak de 30 dias.', 'constancia', 'flame', 'purple', 'epica', 30, 0, false, 90, true),
  ('streak_100', 'Inabalável', 'Alcance um streak de 100 dias seguidos.', 'constancia', 'Award', 'amber', 'lendaria', 100, 100, false, 100, true),
  ('phoenix', 'Fênix', 'Retome o ritmo após perder um streak de 7 ou mais dias.', 'constancia', 'Bird', 'sky', 'rara', 1, 25, false, 110, true),
  ('active_days_30', 'Presença constante', 'Tenha 30 dias com atividade.', 'constancia', 'calendar', 'sky', 'rara', 30, 0, false, 120, true),

  ('level_2', 'Subindo de nível', 'Chegue ao nível 2.', 'nivel', 'star', 'yellow', 'comum', 2, 0, false, 130, true),
  ('level_5', 'Veterano', 'Chegue ao nível 5.', 'nivel', 'star', 'sky', 'rara', 5, 0, false, 140, true),
  ('level_10', 'Lenda Nexgen', 'Chegue ao nível 10.', 'nivel', 'star', 'purple', 'epica', 10, 0, false, 150, true),
  ('level_25', 'Mestre do Nexgen', 'Chegue ao nível 25.', 'nivel', 'Crown', 'amber', 'lendaria', 25, 100, false, 160, true),

  ('early_bird', 'Madrugador', 'Conclua uma tarefa antes das 7h da manhã.', 'produtividade', 'Sunrise', 'amber', 'comum', 1, 10, false, 170, true),
  ('night_owl', 'Coruja noturna', 'Conclua uma tarefa depois das 23h.', 'produtividade', 'Moon', 'indigo', 'comum', 1, 10, false, 180, true),
  ('combo_5', 'Combo x5', 'Conclua 5 tarefas no mesmo dia.', 'produtividade', 'Zap', 'sky', 'rara', 5, 25, false, 190, true),
  ('perfect_day', 'Dia perfeito', 'Conclua todas as tarefas do dia (mínimo 3).', 'produtividade', 'Sparkles', 'sky', 'rara', 3, 25, false, 200, true),
  ('on_time_10', 'Pontual', 'Conclua 10 tarefas dentro do prazo.', 'produtividade', 'Clock', 'sky', 'rara', 10, 25, false, 210, true),
  ('firefighter', 'Bombeiro', 'Conclua 10 tarefas urgentes.', 'produtividade', 'Siren', 'rose', 'rara', 10, 25, false, 220, true),
  ('redemption', 'Redenção', 'Conclua uma tarefa que estava atrasada há 30+ dias.', 'produtividade', 'RotateCcw', 'purple', 'epica', 1, 50, false, 230, true),
  ('clean_slate', 'Caixa zerada', 'Fique com 0 tarefas atrasadas após já ter tido 5 ou mais.', 'produtividade', 'CheckCheck', 'purple', 'epica', 1, 50, false, 240, true),
  ('planner', 'Planejador', 'Crie 5 tarefas com prazo de 7 ou mais dias à frente.', 'produtividade', 'CalendarPlus', 'emerald', 'comum', 5, 10, false, 250, true),

  ('backlog_goal_done', 'Sonho realizado', 'Conclua uma meta do backlog.', 'backlog', 'Target', 'purple', 'epica', 1, 50, false, 260, true),

  ('weekly_goal_1', 'Meta da semana', 'Cumpra uma tarefa semanal da agenda.', 'semanais', 'CalendarCheck2', 'emerald', 'comum', 1, 10, false, 270, true),
  ('weekly_goal_8', 'Consistência semanal', 'Cumpra tarefas semanais em 8 semanas diferentes.', 'semanais', 'Repeat', 'purple', 'epica', 8, 50, false, 280, true),

  ('ai_first', 'Oráculo consultado', 'Use "O que fazer agora?" pela 1ª vez.', 'ia', 'Sparkles', 'sky', 'comum', 1, 10, false, 290, true),
  ('ai_10', 'Dupla dinâmica', 'Use a sugestão da IA 10 vezes.', 'ia', 'BrainCircuit', 'sky', 'rara', 10, 25, false, 300, true),

  ('shop_first', 'Primeira compra', 'Compre o 1º item na Loja.', 'loja', 'ShoppingBag', 'emerald', 'comum', 1, 10, false, 310, true),
  ('shop_spend_500', 'Gastador consciente', 'Gaste 500 XP na Loja no total.', 'loja', 'Coins', 'sky', 'rara', 500, 25, false, 320, true),

  ('new_year', 'Ano novo, vida nova', 'Conclua uma tarefa em 1º de janeiro.', 'secretas', 'PartyPopper', 'purple', 'epica', 1, 50, true, 330, true),
  ('friday_13', 'Sem superstição', 'Conclua uma tarefa numa sexta-feira 13.', 'secretas', 'Ghost', 'sky', 'rara', 1, 25, true, 340, true),
  ('midnight', 'Virando a noite', 'Conclua uma tarefa entre 00h e 00h59.', 'secretas', 'MoonStar', 'sky', 'rara', 1, 25, true, 350, true)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "category" = EXCLUDED."category",
  "icon" = EXCLUDED."icon",
  "color" = EXCLUDED."color",
  "rarity" = EXCLUDED."rarity",
  "target" = EXCLUDED."target",
  "xp_reward" = EXCLUDED."xp_reward",
  "is_secret" = EXCLUDED."is_secret",
  "sort_order" = EXCLUDED."sort_order",
  "is_active" = EXCLUDED."is_active";

-- ============================================================================
-- ETAPA 2: Garantir user_achievement defensivamente e adicionar colunas nullable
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

-- ============================================================================
-- ETAPA 3: Backfill de achievement_id a partir de code (sem alterar unlocked_at)
-- ============================================================================
UPDATE "user_achievement" ua
SET "achievement_id" = a."id"
FROM "achievement" a
WHERE ua."achievement_id" IS NULL
  AND ua."code" = a."code";

DO $$
DECLARE
  unmatched_codes TEXT;
BEGIN
  SELECT string_agg(DISTINCT COALESCE(ua."code", '<NULL>'), ', ')
  INTO unmatched_codes
  FROM "user_achievement" ua
  WHERE ua."achievement_id" IS NULL;

  IF unmatched_codes IS NOT NULL THEN
    RAISE EXCEPTION 'Backfill de user_achievement falhou: code(s) não encontrado(s) no catálogo achievement: %', unmatched_codes;
  END IF;
END $$;

-- ============================================================================
-- ETAPA 4: Tornar achievement_id NOT NULL, criar unique constraint, índices e FK
-- ============================================================================
ALTER TABLE "user_achievement"
  ALTER COLUMN "achievement_id" SET NOT NULL;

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
-- ETAPA 5: Manter coluna `code` como deprecated e nullable até validação final
-- ============================================================================
ALTER TABLE "user_achievement"
  ALTER COLUMN "code" DROP NOT NULL;

COMMENT ON COLUMN "user_achievement"."code" IS
  'DEPRECATED: mantido temporariamente para validação pós-migração; usar achievement_id.';
