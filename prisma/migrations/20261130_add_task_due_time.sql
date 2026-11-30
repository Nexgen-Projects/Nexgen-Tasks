-- Migration: 20261130_add_task_due_time
-- Adiciona o horário opcional do prazo sem alterar data_prazo (@db.Date).
-- Idempotente: segura para execução manual múltiplas vezes.

ALTER TABLE tarefa
  ADD COLUMN IF NOT EXISTS hora_vencimento TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'tarefa_hora_vencimento_check'
  ) THEN
    ALTER TABLE tarefa
      ADD CONSTRAINT tarefa_hora_vencimento_check
      CHECK (
        hora_vencimento IS NULL
        OR hora_vencimento ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      );
  END IF;
END $$;
