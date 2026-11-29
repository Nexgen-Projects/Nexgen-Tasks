-- Migration: 20261130_task_reward_once
-- Propósito: adiciona rewarded_at à tabela tarefa para garantir que XP e moedas
--            sejam concedidos apenas na PRIMEIRA conclusão de cada tarefa.
-- Padrão: TIMESTAMP(3) NULL (sem timezone, consistente com o resto do schema).
-- Esta migration é idempotente e segura para rodar múltiplas vezes.

-- 1. Adiciona a coluna (DDL idempotente).
ALTER TABLE tarefa
  ADD COLUMN IF NOT EXISTS rewarded_at TIMESTAMP(3) NULL;

-- 2. Backfill: marca todas as tarefas já finalizadas que ainda não têm rewarded_at.
--    Usa COALESCE(data_conclusao, NOW()) para preservar a data original quando disponível.
--    Idempotente: WHERE rewarded_at IS NULL garante que re-execuções não alteram nada.
UPDATE tarefa
SET rewarded_at = COALESCE(data_conclusao, NOW())
WHERE estado_tarefa = 'Finalizada'
  AND rewarded_at IS NULL;
