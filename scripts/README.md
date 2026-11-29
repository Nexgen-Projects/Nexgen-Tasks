# Runbook — Sistema de Conquistas

## Ordem obrigatória de deploy

> **IMPORTANTE:** Os passos **2 a 6** (`migration`, `verificação/seed`, `backfill --apply` e `deploy`) devem rodar **em sequência, com o app antigo parado ou em modo manutenção durante esse intervalo**. Não sirva tráfego de usuários entre a `migration` e a conclusão do `seed` + `backfill --apply`.

1. **Backup**
   Faça backup completo do banco PostgreSQL antes de qualquer alteração.

2. **Parar o app / ativar manutenção + aplicar Migration (apenas estrutura)**
   Com o app antigo parado ou em manutenção, aplique `prisma/migrations/20261128_achievements_system/migration.sql`.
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

4. **Verificação pós-seed (obrigatória)**
   Execute a query abaixo no banco e confirme que retorna **`0`** antes de prosseguir:
   ```sql
   SELECT COUNT(*) FROM user_achievement WHERE achievement_id IS NULL;
   ```
   Se retornar qualquer valor maior que `0`, **pare** e investigue antes de continuar.

5. **Backfill — Dry-Run**
   ```bash
   npx ts-node --project tsconfig.json scripts/backfill-achievements.ts
   ```
   - Simula todas as conquistas históricas elegíveis sem gravar nada e sem conceder XP.

6. **Backfill — Apply**
   ```bash
   npx ts-node --project tsconfig.json scripts/backfill-achievements.ts --apply
   ```
   - Grava as conquistas históricas apenas com `achievement_id` (sem escrever na coluna `code`) usando `ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING`, **sem conceder XP retroativo**.
   - Marca `achievements_xp_enabled = true` nos usuários processados para liberar XP apenas em desbloqueios futuros.

7. **Deploy da aplicação (e sair da manutenção)**
   - Publique a nova versão do app e reabra o tráfego.
   - *(Proteção extra)* Caso precise pausar recompensas em XP temporariamente em qualquer ambiente, defina `ACHIEVEMENTS_DISABLE_XP=true`.
   - Após validar tudo em produção, a coluna deprecated `user_achievement.code` poderá ser removida em uma migration futura.

---

# Runbook — Economia de Moedas (`feat/coins-economy`)

## Ordem obrigatória de deploy

> **IMPORTANTE:** Execute os passos abaixo em sequência rápida, mantendo o app antigo fora do ar (ou em modo manutenção) entre a migration e o deploy da nova versão, porque o app antigo ainda debita `xp_points` e ignora `coins`.

1. **Backup (`pg_dump`)**
   ```bash
   pg_dump "$DATABASE_URL" -Fc -f "backup_pre_coins_$(date +%Y%m%d_%H%M%S).dump"
   ```

2. **Parar app antigo + aplicar Migration estrutural**
   Aplique `prisma/migrations/20261129_coins_economy.sql` (somente DDL idempotente):
   - Cria `usuario.coins` (`DEFAULT 0`, `CHECK (coins >= 0)`)
   - Cria `usuario.total_coins_spent` (`DEFAULT 0`)
   - Cria `achievement.coin_reward` (`DEFAULT 0`)
   - Cria a tabela `coin_transaction` e seu índice `(id_usuario, created_at DESC)`

3. **Seed do catálogo (`coin_reward` + descrição de `shop_spend_500`)**
   ```bash
   npx tsx --env-file=.env prisma/seed-achievements.ts
   ```

4. **Retroativo — Dry-Run (ler o resumo antes de aplicar)**
   ```bash
   npx tsx --env-file=.env scripts/grant-initial-coins.ts
   ```
   Verifique os valores por usuário (`tasks`, `levels`, `achievements`, `backlog`, saldo final) e eventuais alertas de rebaixamento de nível por compras antigas com XP.

5. **Retroativo — Apply**
   ```bash
   npx tsx --env-file=.env scripts/grant-initial-coins.ts --apply
   ```

6. **Verificações SQL pós-etapa**
   ```sql
   -- 1. Todas as conquistas ativas com coin_reward preenchido
   SELECT COUNT(*) AS sem_coin_reward FROM achievement WHERE is_active = true AND coin_reward <= 0;

   -- 2. Integridade do livro-razão: soma de coin_transaction deve bater 100% com usuario.coins
   SELECT
     u.id_usuario,
     u.coins AS saldo_cache,
     COALESCE(SUM(ct.amount), 0) AS soma_ledger
   FROM usuario u
   LEFT JOIN coin_transaction ct ON ct.id_usuario = u.id_usuario
   GROUP BY u.id_usuario, u.coins
   HAVING u.coins <> COALESCE(SUM(ct.amount), 0);
   ```
   As duas queries devem retornar **0 linhas / 0** antes de reabrir o tráfego.

7. **Merge e Deploy imediato**
   - Faça o merge do PR para `main` e publique a nova versão imediatamente em seguida.
