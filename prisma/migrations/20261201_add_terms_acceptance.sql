-- 20261201_add_terms_acceptance.sql
-- Registra o aceite dos Termos de Uso e da Politica de Privacidade.
--
-- Estrutural e idempotente: pode ser executada manualmente no DBeaver
-- (public@tasks) sem risco de duplicar colunas.
--
-- Nao faz backfill. Contas existentes permanecem com NULL e continuam
-- acessando normalmente; o aceite e gravado em novos cadastros e no
-- primeiro acesso de novas contas.

ALTER TABLE public.usuario
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP(3) NULL,
  ADD COLUMN IF NOT EXISTS terms_version TEXT NULL;

COMMENT ON COLUMN public.usuario.terms_accepted_at
  IS 'Momento do aceite dos Termos de Uso e da Politica de Privacidade';

COMMENT ON COLUMN public.usuario.terms_version
  IS 'Versao do documento legal aceito no momento do aceite';
