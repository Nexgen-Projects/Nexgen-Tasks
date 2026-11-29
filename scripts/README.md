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

---

# Runbook — Recompensa única por tarefa (`fix/task-reward-once`)

## Ordem obrigatória de deploy

1. **Backup (`pg_dump`)**
   ```bash
   pg_dump "$DATABASE_URL" -Fc -f "backup_pre_task_reward_once_$(date +%Y%m%d_%H%M%S).dump"
   ```

2. **Aplicar Migration (estrutural + backfill inicial)**
   Aplique `prisma/migrations/20261130_task_reward_once.sql`:
   - Adiciona `tarefa.rewarded_at TIMESTAMP(3) NULL` (`IF NOT EXISTS`).
   - Executa o backfill inicial marcando `rewarded_at = COALESCE(data_conclusao, NOW())` nas tarefas já com `estado_tarefa = 'Finalizada'`.

3. **Merge e Deploy imediato**
   - Faça o merge do PR para `main` e publique a nova versão em seguida.

4. **Backfill pós-deploy (idempotente)**
   Rode novamente o comando SQL abaixo para cobrir qualquer tarefa concluída na janela entre a migration (passo 2) e o deploy concluído (passo 3):
   ```sql
   UPDATE tarefa
   SET rewarded_at = COALESCE(data_conclusao, NOW())
   WHERE estado_tarefa = 'Finalizada'
     AND rewarded_at IS NULL;
   ```

5. **Diagnóstico read-only de `total_tasks_completed` (apenas reporte, NÃO corrigir histórico)**
   Execute a query abaixo para verificar se algum usuário possui `total_tasks_completed` maior que a quantidade atual de tarefas com `rewarded_at IS NOT NULL` (indício de reconclusões antigas ou exclusão de tarefas já concluídas):
   ```sql
   SELECT
     u.id_usuario,
     u.email,
     u.total_tasks_completed,
     COUNT(t.id_tarefa) FILTER (WHERE t.rewarded_at IS NOT NULL) AS tarefas_recompensadas,
     u.total_tasks_completed - COUNT(t.id_tarefa) FILTER (WHERE t.rewarded_at IS NOT NULL) AS diferenca
   FROM usuario u
   LEFT JOIN tarefa t ON t.id_usuario = u.id_usuario
   GROUP BY u.id_usuario, u.email, u.total_tasks_completed
   HAVING u.total_tasks_completed > COUNT(t.id_tarefa) FILTER (WHERE t.rewarded_at IS NOT NULL);
   ```

---

# Ajuste administrativo de moedas

Use `scripts/admin-adjust-coins.ts` para créditos ou débitos manuais. O script grava o ajuste no livro-razão `coin_transaction` com `type = 'admin_adjust'` e atualiza `usuario.coins` na mesma transação.

**Nunca ajuste saldo com SQL solto.** Alterar somente `usuario.coins` quebra a invariante entre o saldo em cache e a soma de `coin_transaction`.

> **Atenção:** o `.env` local aponta para o banco de produção. Confira o `DATABASE_URL` antes de executar e não rode o script contra produção sem autorização explícita.

## Dry-run (padrão)

```bash
npx tsx --env-file=.env scripts/admin-adjust-coins.ts \
  --user 7 \
  --amount 50 \
  --reason "Correção autorizada de moedas" \
  --key "admin:7:2026-11-29:correcao-1"
```

- `--amount` é um inteiro com sinal: positivo credita, negativo debita.
- O dry-run mostra usuário, motivo, chave, saldo antes e saldo depois previsto, sem gravar nada.
- Um débito que deixaria o saldo negativo é recusado.

## Apply

```bash
npx tsx --env-file=.env scripts/admin-adjust-coins.ts \
  --user 7 \
  --amount 50 \
  --reason "Correção autorizada de moedas" \
  --key "admin:7:2026-11-29:correcao-1" \
  --apply
```

- Reutilizar a mesma `--key` com os mesmos dados é idempotente: o ajuste não é gravado novamente.
- Se a chave já existir com usuário, valor, motivo ou metadados diferentes, o script falha.
- O débito administrativo não incrementa `usuario.total_coins_spent`, pois não é uma compra.
