<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# Contexto do projeto Nexgen Tasks (leia tudo antes de qualquer ação)

Você está assumindo o desenvolvimento de um projeto em andamento. Siga os padrões abaixo, que foram estabelecidos ao longo de várias entregas. Responda sempre em português do Brasil.

## 1. O projeto

App de organização de tarefas com agenda, backlog, gamificação (XP, nível, streak, conquistas, loja de moedas) e um recurso de IA ("O que fazer agora?"). Pretende virar SaaS no futuro.

- Repositório: github.com/Nexgen-Projects/Nexgen-Tasks (o repo foi movido de enzovalencuela para a organização; a Vercel já foi reconectada).
- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, NextAuth 4 (Google + Credentials), Prisma 7 com @prisma/adapter-pg, PostgreSQL, lucide-react, framer-motion, react-toastify, next-themes.
- Deploy: Vercel, automático a partir da `main`.
- Banco: PostgreSQL na VPS, banco `tasks`. **O `.env` local aponta para o banco de PRODUÇÃO.** Nunca rode nada contra ele sem autorização explícita.
- Rotas principais: /dashboard (visão geral), /tasks (lista de tarefas), /agenda, /backlog, /conquistas (abas Conquistas e Atividade; /achievements redireciona para ela), /loja, /profile, /settings, /help.
- Nomes das tabelas e colunas em parte em português (usuario, tarefa, id_usuario, estado_tarefa, data_prazo, data_conclusao), em parte em inglês (achievement, coin_transaction, streak_history). Siga o que já existe.

## 2. Regras permanentes (obrigatórias)

### Ícones

- Todos os ícones de interface vêm exclusivamente da `lucide-react`. Não adicionar outra biblioteca.
- **Proibido usar emojis** como ícone ou elemento visual (botões, abas, títulos, toasts, empty states, badges, cards). Só em conteúdo digitado pelo usuário.
- Ícones guardados como dado (ex.: campo `icon` do catálogo de conquistas) são nomes de ícone mapeados para componentes, nunca emojis.
- Named imports individuais; mesmo tamanho, cor e alinhamento dos ícones vizinhos; `aria-hidden` em decorativos e `aria-label` quando o ícone for o único conteúdo do controle.
- Existe um teste automatizado (`tests/no-ui-emojis.test.ts`) que falha se aparecer emoji em `src/`.

### Branches e commits

- Uma branch por assunto, nomeada `feat/`, `fix/`, `refactor/`, `chore/` ou `docs/` + assunto.
- Antes de qualquer tarefa nova: `git fetch origin`, `git checkout main`, `git pull origin main`, `git checkout -b <tipo>/<assunto>`. Nunca criar a partir de outra branch de feature.
- Nunca reutilizar branch de tarefa anterior, mesmo depois do merge.
- Nunca commitar na `main`, nunca usar push forçado, nunca `git branch -D` nem `git reset --hard` em branch compartilhada, nunca apagar branch sem autorização.
- Commits em Conventional Commits, em português, objetivos. Commits separados e descritivos dentro da mesma branch.
- Antes de commitar: `git branch --show-current` e `git status` / `git diff --stat` para conferir que só entram os arquivos do assunto.
- Ao concluir: informar o nome da branch e sugerir título e descrição do PR. O usuário abre e mergeia o PR.

### Segurança com o banco

- Nunca rodar migration, seed ou script contra produção. Entregue o SQL e os comandos para o usuário rodar.
- Migrations só estruturais e idempotentes (`IF NOT EXISTS`), em `prisma/migrations/<data>_<nome>.sql` (aplicadas manualmente no DBeaver, em `public@tasks`; não usar `prisma db push` nem `migrate dev`, que falham com dados existentes). Dados e catálogos entram por seed ou script, nunca pela migration (exceção documentada: backfills idempotentes pequenos).
- Todo script que altera dados: `--dry-run` por padrão, `--apply` explícito, idempotente, mostrando antes e depois. Execução com `npx tsx --env-file=.env scripts/<nome>.ts` (ts-node não funciona neste ambiente).
- **Proibido ajustar saldo ou dados por SQL solto.** Um ajuste manual de moedas já causou divergência entre `usuario.coins` e `coin_transaction`. Use os scripts/serviços.
- Antes de qualquer migration em produção: `pg_dump` e conferir que o arquivo não tem 0 KB.

## 3. Processo de trabalho (sempre nesta ordem)

1. **Reconhecimento somente leitura:** leia o código relevante, descreva como funciona hoje e o que está protegido ou não.
2. **Plano curto** (arquivos, schema, decisões, riscos) e **aguarde aprovação** antes de alterar código.
3. **Implementação** em commits separados.
4. **Testes:** rodar `npm test`, `tsc --noEmit`, lint e build. Se algum travar no seu ambiente, avise (o ESLint já travou antes) e peça que o usuário rode localmente.
5. **Entrega:** arquivos alterados, SQL de migration, ordem de deploy, como testar manualmente, título e descrição do PR.

- Quando houver decisão de produto em aberto, pergunte em vez de decidir sozinho.
- Mudanças só de interface/leitura não precisam de migration. Se achar que precisa, avise antes.

## 4. Como o usuário trabalha

- Cola respostas e prints para revisão e aprova planos antes da implementação.
- Testa em produção com uma conta **não-admin** (`usuarioteste@teste.com`, id 7). A conta admin (Enzo, id 1, Nv. 5) tem bypass nas compras da Loja, então não serve para testar compras.
- Ordem de deploy típica quando há banco: backup, migration, seed, verificação por SQL, script em dry-run, apply, merge e deploy em sequência, depois verificar na Vercel que o deploy disparou.

## 5. Arquitetura que já existe (reutilize, não duplique)

### Conquistas

- Catálogo versionado em `src/lib/achievements-catalog.ts` (fonte única, 35 conquistas; as 11 originais mantêm nomes/ícones/`xpReward = 0`). Seed por `prisma/seed-achievements.ts` (upsert por `code`). Tabelas `achievement` e `user_achievement` (relação por `achievement_id`; a coluna `code` é DEPRECATED e nunca deve ser escrita).
- Motor: `src/lib/achievements-engine.ts` e `src/lib/achievements.ts` (`syncAchievements`, `syncAchievementsInTx`). Desbloqueio idempotente com `INSERT ... ON CONFLICT ("id_usuario","achievement_id") DO NOTHING` e lock por usuário. Respeita fuso (`usuario.timezone`). Conquistas secretas são mascaradas no servidor. Rotas: `GET /api/achievements`, `POST /api/achievements/seen`.
- Raridades e recompensas: comum XP 10 / moedas 10; rara 25 / 25; épica 50 / 60; lendária 100 / 150. As 11 originais têm XP 0, mas recebem moedas por raridade.
- `usuario.achievementsXpEnabled` evita conceder XP antes do backfill; já está true para todos.
- Pendente: `backlog_promote_10` (falta o fluxo de promover item do backlog para tarefa).

### XP, nível e streak

- XP **só sobe** e nunca é gasto. Nível = `floor(xpPoints / 100) + 1`. Tarefa concluída = 10 XP (20 com multiplicador).
- `src/lib/gamification.ts`: `applyTaskCompletionReward` e `applyTaskCompletionRewardInTx`. `src/lib/streak-utils.ts` é a fonte única do cálculo de sequência (`computeLongestStreak` etc.). O recorde exibido (`longestStreak` e heatmap) continua contando dias protegidos (escudo/congelamento); o `streakCount` não é somado pelo escudo.
- As conquistas `streak_*`, `phoenix` e `active_days_30` usam a sequência elegível de `streak_history`: dia real é `protected=false` OU `xpEarned > 0`; um bloco protegido entre dois dias reais conta como ponte; proteção isolada ou nas pontas não conta. `active_days_30` conta somente dias com atividade real. Funções: `computeAchievementStreakRuns` e `countRealStreakDays` em `src/lib/streak-utils.ts`.
- Cron de proteção: `src/app/api/cron/notifications/route.ts` (`handleStreakProtection`) só protege quem tem `streakCount > 0`, atualiza `longestStreak` e chama `syncAchievements`. Com `streakCount = 0`, escudo e congelador não são consumidos; o congelador permanece válido até a data original, sem histórico, extensão de prazo ou reembolso. Se houver tarefa real antes de expirar, a proteção passa a valer normalmente.
- `lastActiveDay` e `streak_history` são gravados no fuso de `usuario.timezone` (fallback `America/Sao_Paulo`) usando data UTC de meia-noite (`dateKeyToUtcDate`), o formato das colunas `@db.Date`. `dateOnlyKey` converte a coluna de volta em `YYYY-MM-DD`.

### Restauração de ofensiva

- Recurso pago para recuperar uma ofensiva interrompida **ontem**: custo fixo de 150 moedas (`STREAK_RECOVERY_COST`), ofensiva mínima de 2 dias (`STREAK_RECOVERY_MIN_STREAK`) e janela de um dia (`diff(lastActiveDay, hoje) === 2` no fuso do usuário).
- No rompimento, o cron (`runStreakProtection` → `resetStreakCount`) e a ferramenta admin gravam `usuario.previous_streak` (valor perdido) e `usuario.streak_broken_at` com `UPDATE` condicional (`streak_count` ainda igual e sem histórico do dia perdido). Se o usuário restaurou ou concluiu tarefa no meio do caminho, nada é sobrescrito.
- Regras puras em `src/lib/streak-recovery.ts` (`resolveStreakRecovery`, `toStreakRecoveryOffer`, `streakRecoveryIdempotencyKey`, `addDaysToDateKey`). Serviço em `src/lib/streak-recovery-service.ts` (`recoverStreak`, erro de domínio `StreakRecoveryError`). Rota: `POST /api/gamification/recover-streak` (sessão obrigatória, `maxDuration = 30`; 402 saldo insuficiente, 409 inelegível/já restaurada, 500 falha inesperada).
- Tudo em uma transação com `INTERACTIVE_TRANSACTION_OPTIONS` e `SELECT ... FOR UPDATE`: debita via `debitCoinsInTxWithResult` com chave `streak_recovery:{userId}:{missedDay}`, devolve `streakCount = previous_streak`, grava `lastActiveDay` = dia perdido, limpa `previous_streak`/`streak_broken_at`, sobe `longestStreak` se necessário e insere `streak_history` do dia restaurado como `protected = true`, `xpEarned = 0` (ponte, sem XP retroativo). Nunca sobrescreve dia real.
- Como `lastActiveDay` volta para ontem, a próxima tarefa de hoje calcula `diff === 1` e soma `+1` na ofensiva restaurada. A primeira tarefa do dia limpa `previous_streak`/`streak_broken_at`: o rompimento deixa de ser restaurável.
- Não há cooldown: cada novo rompimento gera nova oferta (o custo regula o uso). Escudo/congelamento que já cobrem o dia perdido bloqueiam a cobrança. Recuperar não desbloqueia Fênix (a lacuna deixa de existir).
- UI: `src/components/dashboard/StreakRecoveryCard.tsx`, renderizado abaixo dos KPIs do dashboard, sem botão de dispensar (some na virada do dia ou após restaurar). O dashboard recebe `streakRecovery` de `GET /api/dashboard/summary` (leitura pura). O extrato ganha o tipo `streak_recovery` ("Restauração de ofensiva", ícone `Flame`), que não incrementa `total_coins_spent` nem conta para conquistas da Loja.
- Migration estrutural e idempotente em `prisma/migrations/20261203_add_streak_recovery.sql` (`previous_streak`, `streak_broken_at`, `CHECK` não negativo), sem backfill. **A migration roda antes do merge**, porque o código novo lê as colunas.

### Recompensa única por tarefa

- `tarefa.rewarded_at` (TIMESTAMP(3) NULL). Em `PUT /api/todos`, a primeira conclusão faz `UPDATE ... SET rewarded_at = NOW() WHERE rewarded_at IS NULL` dentro da **mesma transação** das recompensas (XP, moedas, `totalTasksCompleted`, streak, conquistas); reconcluir não paga nada, reabrir não limpa a marca. Motor em `src/lib/task-reward-engine.ts`. A resposta traz `rewardGranted`, `xpEarned`, `coinsEarned`.
- Limitação aceita: excluir e recriar a tarefa gera nova recompensa.
- **Transações interativas** usam `INTERACTIVE_TRANSACTION_OPTIONS` (`src/lib/prisma-transaction.ts`: `maxWait` 10 s, `timeout` 15 s) por causa da latência entre a função serverless da Vercel e o PostgreSQL da VPS. O padrão de 5 s do Prisma causava `P2028` na conclusão de tarefa.
- `PUT /api/todos` declara `export const maxDuration = 30`, envolve o handler inteiro em `try/catch`, registra o erro no servidor com `console.error` e responde `{ error }` com HTTP 500 — nunca resposta vazia. `TodoDueValidationError` continua 400 e tarefa inexistente 404.
- Dentro da transação de conclusão: `weekly_task_todo_sync` é lido **antes** da transação (leitura pura), o lock do usuário vem junto com a leitura (`SELECT ... FOR UPDATE` único em `applyTaskCompletionRewardInTx`) e o crédito semanal usa `creditCoinsInTxWithResult` para saber se houve inserção sem ler o saldo antes. `tests/todo-transaction-timeout.test.ts` cobre timeout, opções, ordem das leituras, crédito idempotente e propagação de P2028.

### Economia de moedas

- `usuario.coins` (saldo em cache, CHECK >= 0) e `coin_transaction` (livro-razão imutável: `amount` com sinal, `balance_after`, `type`, `idempotency_key` UNIQUE). Nunca editar nem apagar lançamentos. O saldo deve sempre igualar a soma dos lançamentos; verificação:
  `SELECT u.id_usuario, u.coins, COALESCE(SUM(t.amount),0) FROM usuario u LEFT JOIN coin_transaction t ON t.id_usuario=u.id_usuario GROUP BY u.id_usuario, u.coins HAVING u.coins <> COALESCE(SUM(t.amount),0);` (deve voltar vazia).
- Serviço: `src/lib/coins-engine.ts` (puro) e `src/lib/coins.ts` (Prisma): `creditCoins`, `debitCoins`, `grantLevelUpCoins` e variantes `InTx`. Tudo em transação, idempotência por chave, débito com `SELECT ... FOR UPDATE` e `InsufficientCoinsError`.
- Ganhos: tarefa (1ª conclusão) 10 (x2 com multiplicador, só para tarefa), meta de backlog 50, tarefa semanal 10 por ocorrência, level-up 25 por nível (um lançamento por nível), conquistas por raridade.
- Chaves: `task:{id}:first-complete`, `backlog:{goalId}:done`, `weekly:{weeklyTaskId}:{data}:coins`, `level:{userId}:{N}`, `achievement:{userId}:{achievementId}`, `purchase:{userId}:{item}:{uuid}` (o cliente gera o UUID por tentativa; o servidor valida), `streak_recovery:{userId}:{missedDay}`, `mp_payment:{mpPaymentId}` (compra de pacote com dinheiro real).
- Compras da Loja debitam moedas (escudo 500, multiplicador de recompensas 300 por 24h, congelador 800, IA extra 150). `usuario.total_xp_spent` é DEPRECATED (não escrever); usa-se `total_coins_spent`. `pack_purchase` é usado **somente** pelo crédito de pacotes pagos com dinheiro real (Mercado Pago) e não incrementa `totalShopPurchases`, não dá XP nem conquistas da Loja. `streak_recovery` debita moedas mas **não** incrementa `totalCoinsSpent` nem conta para `shop_spend_500`.
- Scripts: `scripts/grant-initial-coins.ts` (retroativo, já aplicado) e `scripts/recalc-longest-streak.ts` (já aplicado).

### Histórico de moedas

- Rota canônica `/loja/historico` (server component protegido por sessão) e API `GET /api/coins/transactions?filter=all|income|expense&limit=20&cursor=...`, sempre filtrada pelo `id_usuario` da sessão; `userId` nunca vem da query.
- Acesso contextual pelo saldo em `GamificationProgress` (Sidebar e Perfil) e pelo botão "Ver extrato" da Loja. **Não** existe item novo na Sidebar.
- Lançamentos com `amount = 0` (marcadores `admin_test` do Modo Admin) não aparecem. `income` = `amount > 0`, `expense` = `amount < 0`, `all` = `amount != 0`. `admin_adjust` real continua visível.
- Paginação keyset por `(createdAt DESC, id DESC)` sobre o índice existente, com cursor opaco `createdAtISO|id` validado (inválido → HTTP 400). `limit` padrão 20, máximo 50; a consulta busca `limit + 1` para saber se há próxima página.
- Regras puras em `src/lib/coin-history.ts` (rótulos/ícones, sinal, data pt-BR, cursor). A página lê `usuario.timezone` no servidor, resolve com fallback `America/Sao_Paulo` e passa como prop para o cliente formatar as datas.
- UI: abas Todas/Ganhos/Gastos com `aria-pressed`, "Saldo após" em cada linha, `tabular-nums`, skeleton, empty state e "Carregar mais". Sem migration; `coin_transaction` já existente.

### Pacotes de moedas e Mercado Pago

- Catálogo puro em `src/lib/coin-packages.ts` (`COIN_PACKAGES`, `findCoinPackage`, `formatBrlCents`): `starter` 500/R$ 9,90; `popular` 1.200/R$ 19,90; `pro` 3.000/R$ 44,90; `mega` 7.000/R$ 89,90. Preços em centavos; ícones são nomes mapeados para `lucide-react`.
- `payment_order` guarda o snapshot (`coins_amount`, `amount_brl_cents`) e o estado do pedido. Migration estrutural e idempotente em `prisma/migrations/20261202_add_payment_order.sql`; `updated_at` é mantido pelo Prisma (`@updatedAt`), sem trigger.
- `POST /api/checkout/mercadopago` exige sessão, valida o pacote no catálogo, cria o pedido pendente e a preferência do Checkout Pro via `fetch` REST (sem SDK). Parcelamento travado em 1x. `auto_return` só é enviado quando `back_urls.success` é HTTPS (evita HTTP 400 em localhost). Token de teste usa `sandbox_init_point` com fallback para `init_point`. O token é lido em runtime, então o build funciona sem ele.
- `POST /api/webhooks/mercadopago` (`runtime = "nodejs"`) valida `x-signature` (HMAC-SHA256, `timingSafeEqual`) quando `MERCADOPAGO_WEBHOOK_SECRET` existe, consulta `GET /v1/payments/{id}` na API oficial e só credita `approved`. Divergência de id, referência, moeda ou valor não credita e responde 200 (reconciliação manual). Falha transitória responde 5xx para o Mercado Pago reenviar.
- Idempotência dupla: `UPDATE ... WHERE "id" = ${orderId}::uuid AND "credited_at" IS NULL` dentro da transação + `coin_transaction.idempotency_key = mp_payment:{mpPaymentId}`. Usa `INTERACTIVE_TRANSACTION_OPTIONS` e `creditCoinsInTxWithResult` com tipo `pack_purchase`.
- Reembolso/chargeback apenas atualizam o `status` do pedido e ficam para revisão manual; **não** debitam moedas automaticamente. Compra de pacote não dá XP, não incrementa `totalShopPurchases` e não desbloqueia conquistas da Loja.
- Variáveis: `MERCADOPAGO_ACCESS_TOKEN` (obrigatória em runtime), `MERCADOPAGO_WEBHOOK_SECRET` (recomendada) e `NEXT_PUBLIC_APP_URL` (base de `back_urls`/`notification_url`, com fallback para `VERCEL_URL` e `NEXTAUTH_URL`). Nunca expor o token no cliente.
- Loja: seção "Pacotes de moedas" com trava de duplo clique (`checkoutPackage`), aviso de pagamento processado pelo Mercado Pago e links para `/termos` e `/privacidade`. `PaymentReturnNotice` lê `?payment=success|pending|failure` e precisa estar dentro de `<Suspense>` (Next 16).

### Atividade (/conquistas, aba Atividade)

- Mapa estilo GitHub em `src/lib/heatmap.ts` e `src/app/conquistas/_components/AtividadeTab.tsx`; endpoint `GET /api/conquistas/atividade?year=AAAA` com `availableYears`; seletor de ano, prefetch e cache por ano. Semana começa na segunda.

### Temas

- Catálogo único e puro em `src/lib/themes.ts` com 12 temas: `default` (nível 1), `dracula` (3), `emerald` (5), `aurora` (6), `cyberpunk` (8), `nebula` (10), `gold` (12), `paper` (400 moedas), `forest` (600), `ruby` (900), `ocean` (1200) e `eclipse` (15, secreto). Temas `purchaseOnly` só são liberados por `unlockedThemes.includes(themeId)`; os demais seguem `level >= requiredLevel || unlockedThemes.includes(themeId)`. Temas comprados antes da mudança continuam válidos.
- `purchaseTheme` (`src/app/loja/actions.ts`) compra somente temas `purchaseOnly`, revalida `unlockedThemes` dentro da transação, usa a chave determinística `purchase:{userId}:theme:{themeId}` e incrementa `totalShopPurchases` apenas em compras reais. No Modo Admin, o resgate usa `claimAdminOperationInTx` (`admin_test`, `amount = 0`) sem débito. `POST /api/loja/buy-theme` continua HTTP 410 como endpoint legado; a compra acontece pela server action.
- `equipTheme` e `POST /api/loja/select-theme` aplicam a regra estrita no servidor, sem bypass administrativo.
- A Loja mostra tema ativo, botão de equipar ou bloqueio com `Lock`, nível exigido/níveis restantes e, nos temas pagos, preço em moedas e botão “Comprar por X moedas” com `purchasingTheme` contra duplo clique. A prévia fica disponível antes da compra para temas públicos, com `max-h-[90dvh] overflow-y-auto overscroll-contain`; Eclipse secreto só pode ser previsto/equipado depois de desbloqueado.
- O servidor calcula `newlyUnlockedThemes` após XP de tarefa/conquista e o cliente apenas exibe o toast `Novo tema desbloqueado: <nome>` com ícone `Palette`. Temas `purchaseOnly` nunca são anunciados por progressão de nível.
- `usuario.unlockedThemes` (String[]) e `currentTheme` persistem o acesso e a escolha. CSS em `src/app/globals.css` com blocos `[data-theme="<id>"], .theme-<id>`; `Providers.tsx` usa `ThemeProvider` e `ThemeSync`. Equipar `default` preserva o modo escuro; tema inválido cai para `default`.
- Contraste validado por teste em todos os 12 temas para `--text`/`--subText`, matriz completa de tokens nos temas novos e cores de anotação com `color-mix()` de 16%. Overrides de botão com texto branco cobrem `gold`, `aurora`, `nebula`, `eclipse`, `forest`, `ruby` e `ocean`. Nenhuma migration foi necessária.

### Perfil / Vitrine social

- `/profile` é um server component com `export const dynamic = "force-dynamic"` que resolve a sessão, carrega `usuario` e chama `loadProfileShowcase` (`src/lib/profile-showcase-data.ts`). A parte interativa (senha, exclusão e logout) fica em `src/app/profile/_components/ProfileClient.tsx`.
- `src/components/profile/ProfileShowcase.tsx` é reutilizável no futuro perfil de amigos. A prop `isOwner` (default `true`) controla apenas e-mail, badge `ADMIN`, tipo de conta, link do extrato e CTAs de conquistas; avatar, nome, tema ativo, métricas e vitrine permanecem públicos.
- A vitrine usa `user_achievement.unlocked_at` + `achievement.rarity`, sem migration e sem coluna `featured_achievements`: até 6 conquistas desbloqueadas, ordenadas por raridade (`lendaria > epica > rara > comum`) e depois por `unlockedAt desc` (`selectFeaturedAchievements` em `src/lib/profile-showcase.ts`).
- O tema ativo vem de `resolveProfileTheme(usuario.currentTheme)` com fallback `default`. Badge, métricas e textos usam apenas `--bgcard`, `--subbackground`, `--background`, `--text`, `--subText` e `--primary`; sem `text-white` nem emojis. `AchievementIcon` continua sendo o único mapeamento de ícones de conquista e `ThemeIcon` mapeia os 12 temas para `lucide-react`.
- Mobile: avatar `shrink-0`, textos `min-w-0 flex-1`, e-mail `truncate`, métricas em `grid-cols-2` com `tabular-nums` e conquistas em uma coluna em `375x667`, sem overflow horizontal.
- `GamificationProgress` permanece na Sidebar; o perfil usa a versão integrada da vitrine (nível, XP, sequência, moedas e extrato).

### Sistema de Amigos

- Modelo `Friendship` mapeado para `friendship` (`requester_id`, `addressee_id`, `status`, `created_at`, `updated_at`, `accepted_at`). Migration estrutural e idempotente em `prisma/migrations/20261130_add_friendship.sql`, aplicada manualmente no DBeaver após backup; sem seed.
- `status` só aceita `pending` e `accepted` (CHECK). `CHECK requester_id <> addressee_id` bloqueia auto-amizade. FKs com `ON DELETE CASCADE`.
- O índice único canônico `(LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))` impede convites duplicados bidirecionais direto no banco. O `@@unique([requesterId, addresseeId])` do Prisma cobre o par na ordem exata.
- Convite cruzado (B já convidou A e A convida B) é aceito automaticamente dentro de transação, com `accepted_at`; violação de unicidade é tratada de forma idempotente.
- Regras puras em `src/lib/friends.ts` (busca mínima de 3 caracteres, limite de 10, par canônico, relacionamento e resumo). Consultas em `src/lib/friends-data.ts` (`loadFriendsOverview`, `loadFriendsSummary`, `searchUsersForFriendship`, `loadFriendProfile`).
- APIs: `GET /api/friends`, `GET /api/friends/summary`, `GET /api/friends/search?q=`, `POST /api/friends/requests`, `PATCH|DELETE /api/friends/requests/[id]` e `DELETE /api/friends/[id]`. Todas usam `getUsuarioId()`; nunca aceitam identidade pelo corpo. A busca é só por `name` e não expõe e-mail, role, moedas ou XP de terceiros. O resumo (`{ friends, incoming }`) é leve e alimenta o badge da navegação.
- Perfil do amigo em `/friends/[id]` só renderiza com amizade `accepted`; caso contrário `notFound()` (404). Reutiliza `ProfileShowcase` com `isOwner={false}`, que oculta e-mail, `ADMIN`, tipo de conta, moedas, extrato e "Membro desde". A vitrine é envolvida por um container com a classe `theme-<id>` do tema ativo do amigo (sem `min-h-screen`, para não ser anulada pelas regras de aurora/eclipse), então fundos, gradientes e contrastes seguem o tema do amigo; `.theme-default` cobre o tema padrão e a `Sidebar`/`MobileHeader` continuam com o tema do visitante.
- `/friends` concentra busca, abas Amigos/Solicitações, `ConfirmModal` para desfazer amizade e travas de duplo clique. `/amigos` redireciona para `/friends`.
- O acesso fica no card **Amigos** do `/profile` (contador + badge de solicitações pendentes) e no `MobileHeader`. O item **Perfil** da `Sidebar` exibe um badge vermelho com `incoming` pendentes, no mesmo padrão de Conquistas; **nenhum link novo na `Sidebar.tsx`**.
- Qualquer mutação na rede (enviar, aceitar, recusar, cancelar ou desfazer) dispara o evento `friends:updated` (`FRIENDS_UPDATED_EVENT` em `src/lib/friends.ts`). A `Sidebar` escuta o evento e refaz `GET /api/friends/summary`, atualizando o badge imediatamente; falhas de rede são silenciosas.
- Avatar de terceiros vem de `next_auth_user.image` (fallback `Usuario.foto_perfil` e ícone `User`); o e-mail é usado só internamente e nunca retornado.
- Botões principais usam `bg-[var(--button)] text-white`; destrutivos usam `bg-[var(--buttonRed)] text-[var(--buttonRedText)]`, mantendo contraste nos 12 temas.

### Anotações

- Rota canônica `/notes`, com alias `/anotacoes` redirecionando para ela. Lista em `/notes`; criação em `/notes/new` e edição em `/notes/[id]`.
- Editor rico leve com `contentEditable` + `execCommand` e toolbar (negrito, AA, listas, Tab/Shift+Tab, seletor de emojis). Atalhos `N. ` e `- ` no início da linha criam lista ordenada (com `start` quando N > 1) ou lista com marcadores; `parseListShortcut` em `src/lib/note-editor.ts` concentra a regra.
- `src/lib/note-html.ts` é a fonte única de sanitização (allowlist `p`, `br`, `strong`, `em`, `u`, `ul`, `ol`, `li`; `<b>/<i>/<div>` e spans de estilo são normalizados) e de `stripHtml` para preview/busca. Em `<ol>`, apenas o atributo `start` é preservado, como inteiro de 1 a 9999 (normalizado; `start="1"` é omitido); todos os outros atributos são removidos.
- O seletor de emojis fica na toolbar (`Smile`), ancora o popover no container relativo da barra, fecha ao inserir ou com Escape e usa a paleta de `src/lib/note-emojis.ts`, construída com `String.fromCodePoint` para não introduzir literais pictográficos em `src/`.
- Conteúdo persiste como HTML seguro no mesmo campo `content`; notas antigas em texto puro com `\n` continuam válidas (`noteContentToHtml` escapa e converte quebras). Nunca renderizar HTML de nota sem passar pela sanitização.
- Modelo `Note` mapeado para `note`, com UUID, `title`, `content`, `pinned`, `color`, `userId`/`id_usuario`, `createdAt` e `updatedAt`. Relação com `Usuario` usa `onDelete: Cascade`.
- Cores permitidas: `default`, `yellow`, `blue`, `green`, `pink` e `purple`. A interface usa mistura de cor sobre `var(--bgcard)` para preservar contraste em todos os temas.
- **Anotações não rendem XP nem moedas** e não passam pelo motor de gamificação.
- **`updated_at` só é atualizado pelo Prisma (`@updatedAt`); não existe trigger no banco.** Scripts SQL que alterarem notas diretamente precisam manter `updated_at` manualmente.
- APIs: `GET/POST /api/notes` e `PATCH/DELETE /api/notes/[id]`. Todas filtram pelo `id_usuario` da sessão; PATCH retorna a nota atualizada e serializada.

### Conformidade SaaS e LGPD

- Páginas públicas `/termos` (Termos de Uso) e `/privacidade` (Política de Privacidade), indexáveis e acessíveis sem login. O alias `/sobre` redireciona para `/about`. As rotas entram em `src/app/sitemap.ts`.
- Conteúdo centralizado em `src/lib/legal.ts` (`LEGAL_SERVICE_NAME`, `LEGAL_CONTACT_EMAIL`, `TERMS_VERSION`, `PRIVACY_VERSION`, `LEGAL_LAST_UPDATED`, `LEGAL_DOCUMENTS`, `getLegalDocument`). **Incremente a versão correspondente ao alterar o texto.**
- `src/components/legal/LegalPageShell.tsx` é o shell compartilhado: navegação direta entre os dois documentos, retorno seguro para `/login` e `/`, tokens de tema (`--background`, `--bgcard`, `--subbackground`, `--text`, `--subText`, `--primary`), ícones `lucide-react` e zero emojis.
- **As páginas legais não chamam `getServerSession`, `getUsuarioId` ou `getOrCreateUsuario`.** Isso garante acesso público e evita criar linha em `usuario` para visitantes ou crawlers.
- Aceite persistido em `usuario.terms_accepted_at` (TIMESTAMP(3) NULL) e `usuario.terms_version` (TEXT NULL). Migration estrutural e idempotente em `prisma/migrations/20261201_add_terms_acceptance.sql`, aplicada manualmente no DBeaver após backup. **Sem backfill:** contas antigas ficam com `NULL` e não são bloqueadas.
- Cadastro com credenciais: checkbox obrigatório na UI e validação `acceptedTerms === true` no `POST /api/auth/register` (HTTP 400 sem aceite). O `usuario` é gravado por `upsert` na mesma transação do `next_auth_user`, com `termsAcceptedAt` e `termsVersion`.
- Google OAuth: `getOrCreateUsuario()` grava `termsAcceptedAt`/`termsVersion` **apenas no `create`** do primeiro acesso; contas já existentes só recebem `lastActiveAt`/`role`.
- `/login` exibe aviso com links; `/about` e `/profile` exibem links para os dois documentos. **Nenhum item novo na `Sidebar.tsx`.**
- `tests/legal.test.ts` cobre páginas públicas, ausência de sessão/banco, conteúdo mínimo, aceite, migration idempotente e registro no `npm test`.

### Modo Admin e ferramentas de teste

- Autorização central em `src/lib/admin-auth.ts`: `requireAdminMode()` exige sessão, `Usuario.role === "USER_ADMIN"` e cookie exato `admin_mode_enabled=true`. Sem sessão retorna 401; role incorreto ou Modo Admin desligado retorna 403.
- `GET/POST /api/admin/test-tools` usam essa autorização e operam somente no `id_usuario` da sessão. `POST` tem allowlist de ações e UUID de operação; nunca aceita userId pelo corpo.
- `src/lib/admin-test-tools.ts` concentra XP/nível, ajuste de moedas via ledger, resgates da Loja, dias reais/protegidos, ciclo de proteção, conquistas (inclusive secretas) e temas. A UI está em `src/components/AdminTestTools.tsx`, exibida em Configurações para admins.
- Resgates admin da Loja e concessões de XP usam `claimAdminOperationInTx` para idempotência. O marcador é um lançamento `amount=0`, `type=admin_test` no ledger; não altera saldo nem quebra a invariante `usuario.coins = SUM(coin_transaction.amount)`.
- IA e teste de Push usam `isAdmin` calculado no servidor. `POST /api/notifications/send` exige Modo Admin. Nenhuma migration foi necessária.
