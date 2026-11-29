# Runbook — Sistema de Conquistas

## Ordem obrigatória de deploy

Execute exatamente nesta sequência para evitar concessão indevida de XP a usuários que já cumpriam critérios antes do lançamento:

1. **Backup**
   Faça backup completo do banco PostgreSQL antes de qualquer alteração.

2. **Migration (apenas estrutura)**
   Aplique `prisma/migrations/20261128_achievements_system/migration.sql`.
   - Cria `achievement` (vazia) e prepara `user_achievement`, `usuario` e `tarefa`.
   - Usuários existentes recebem `achievements_xp_enabled = false` (o motor **não concede XP** enquanto essa flag for `false`).
   - Novos cadastros após a migration recebem `achievements_xp_enabled = true`.
   - `tarefa.created_at` permanece `NULL` para tarefas antigas (apenas novas inserções recebem `CURRENT_TIMESTAMP`).
   - `usuario.peak_overdue_tasks` é inicializado com a contagem atual de tarefas atrasadas de cada usuário na data da migration.

3. **Seed (catálogo único + finalize de `achievement_id`)**
   ```bash
   npx ts-node --project tsconfig.json prisma/seed-achievements.ts
   ```
   - Popula/atualiza `achievement` a partir de `src/lib/achievements-catalog.ts` (fonte única de verdade).
   - Faz o backfill de `user_achievement.achievement_id` a partir de `code` (falhando com erro claro se algum `code` não existir no catálogo) e aplica `ALTER COLUMN "achievement_id" SET NOT NULL`.

4. **Backfill — Dry-Run**
   ```bash
   npx ts-node --project tsconfig.json scripts/backfill-achievements.ts
   ```
   - Simula todas as conquistas históricas elegíveis sem gravar nada e sem conceder XP.

5. **Backfill — Apply**
   ```bash
   npx ts-node --project tsconfig.json scripts/backfill-achievements.ts --apply
   ```
   - Grava as conquistas históricas com `ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING`, **sem conceder XP retroativo**.
   - Marca `achievements_xp_enabled = true` nos usuários processados para liberar XP apenas em desbloqueios futuros.

6. **Deploy da aplicação**
   - Publique a nova versão do app.
   - *(Proteção extra)* Caso precise pausar recompensas em XP temporariamente em qualquer ambiente, defina `ACHIEVEMENTS_DISABLE_XP=true`.
   - Após validar tudo em produção, a coluna deprecated `user_achievement.code` poderá ser removida em uma migration futura.
