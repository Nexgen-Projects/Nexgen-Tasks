-- 20261203_add_streak_recovery.sql
-- Preserva a ofensiva perdida para a Restauracao de Ofensiva (custo em moedas).
--
-- Estrutural e idempotente: pode ser executada manualmente no DBeaver
-- (public@tasks) varias vezes sem duplicar colunas.
-- Sem backfill: contas existentes ficam com NULL e o recurso so aparece
-- quando acontecer o proximo rompimento.
--
-- NAO usar prisma db push / migrate dev.

ALTER TABLE public.usuario
  ADD COLUMN IF NOT EXISTS previous_streak INTEGER NULL,
  ADD COLUMN IF NOT EXISTS streak_broken_at TIMESTAMP(3) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'usuario_previous_streak_check'
  ) THEN
    ALTER TABLE public.usuario
      ADD CONSTRAINT usuario_previous_streak_check
      CHECK (previous_streak IS NULL OR previous_streak >= 0);
  END IF;
END $$;

COMMENT ON COLUMN public.usuario.previous_streak
  IS 'Ofensiva perdida no ultimo rompimento; usada na restauracao paga';

COMMENT ON COLUMN public.usuario.streak_broken_at
  IS 'Momento em que o rompimento da ofensiva foi registrado';
