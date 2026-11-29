@AGENTS.md

### Ícones
- Todos os ícones de interface vêm exclusivamente da biblioteca lucide-react (já instalada). Não adicionar outra biblioteca de ícones.
- Proibido usar emojis como ícones ou elementos visuais de interface (botões, abas, títulos, toasts, empty states, badges, cards, notificações). Emojis só são aceitáveis em conteúdo digitado pelo usuário.
- Ícones guardados como dado (ex.: campo icon do catálogo de conquistas) são nomes de ícones da lucide-react mapeados para componentes, nunca emojis.
- Siga o padrão visual existente: tamanho, cor e alinhamento iguais aos ícones vizinhos; aria-hidden em ícones decorativos e aria-label quando o ícone for o único conteúdo do controle.
- Antes de entregar qualquer feature, verifique que não foram introduzidos emojis na UI.

### Branches e commits
- Uma branch por assunto. O nome descreve o trabalho: feat/<assunto>, fix/<assunto>, refactor/<assunto>, chore/<assunto>, docs/<assunto> (ex.: feat/activity-heatmap, fix/longest-streak-shield, refactor/lucide-icons).
- Antes de começar qualquer tarefa nova: git fetch origin, git checkout main, git pull origin main, e então git checkout -b <tipo>/<assunto>. Nunca crie a branch a partir de outra branch de feature.
- Nunca reutilize uma branch de tarefa anterior para uma tarefa nova, nem depois de o PR ter sido mergeado. Se o trabalho novo não faz parte do escopo da branch atual, crie outra.
- Se uma tarefa tocar em assuntos independentes, separe em branches e PRs distintos. Mudanças dependentes entre si podem ficar na mesma branch, em commits separados e descritivos.
- Nunca commitar direto na main nem fazer push forçado em branches compartilhadas.
- Commits seguem Conventional Commits (feat, fix, refactor, chore, docs, test), em português, com mensagem objetiva e corpo opcional explicando o porquê.
- Ao concluir, informe o nome da branch criada e sugira título e descrição do PR.
- Antes de qualquer commit, verifique a branch atual (git branch --show-current) e confirme que ela corresponde ao assunto do trabalho.
