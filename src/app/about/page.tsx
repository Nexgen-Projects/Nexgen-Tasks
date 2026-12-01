import Link from "next/link";
import {
  ArrowLeft,
  BookOpenCheck,
  CalendarDays,
  Coins,
  FileText,
  Flame,
  HelpCircle,
  ListTodo,
  LogIn,
  Palette,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  StickyNote,
  Trophy,
  User,
  Users,
} from "lucide-react";

const pillars = [
  {
    title: "Foco Diário",
    subtitle: "Tarefas",
    description:
      "Crie, priorize, defina prazos com horário, filtre atrasadas e reordene com drag and drop para manter o dia sob controle.",
    icon: ListTodo,
  },
  {
    title: "Rotina Consistente",
    subtitle: "Agenda Fixa",
    description:
      "Estruture blocos semanais recorrentes com notificações inteligentes e sincronize cada ocorrência direto na lista de tarefas.",
    icon: CalendarDays,
  },
  {
    title: "Visão de Futuro",
    subtitle: "Backlog",
    description:
      "Organize metas, cursos, projetos e stacks em colunas Kanban (Não Iniciado, Em Andamento e Concluído) para evoluir no longo prazo.",
    icon: BookOpenCheck,
  },
  {
    title: "Ideias e Contexto",
    subtitle: "Anotações",
    description:
      "Registre rascunhos e referências em /notes com editor rico, listas, atalhos, fixação e cores integradas ao tema — sem interferir em XP ou moedas.",
    icon: StickyNote,
  },
  {
    title: "Evolução e Ofensiva",
    subtitle: "XP, Nível & Streak",
    description:
      "XP só sobe e define seu nível. Mantenha sua ofensiva diária com Escudo de Streak, Congelador por 7 dias e Restauração de Ofensiva para quedas de ontem.",
    icon: Flame,
  },
  {
    title: "Conquistas e Atividade",
    subtitle: "35 Conquistas",
    description:
      "Desbloqueie conquistas por tarefas, horários, consistência, nível e Loja — incluindo secretas — e acompanhe o mapa anual na aba Atividade.",
    icon: Trophy,
  },
  {
    title: "Loja, Moedas e Pacotes",
    subtitle: "Economia & Mercado Pago",
    description:
      "Ganhe moedas em atividades e conquistas ou adquira pacotes via Mercado Pago (moedas virtuais) para comprar upgrades, temas e consultar o extrato.",
    icon: ShoppingBag,
  },
  {
    title: "Rede e Identidade",
    subtitle: "Amigos & Perfil",
    description:
      "Conecte-se em /friends, acompanhe solicitações, visite vitrines de amigos e personalize seu perfil com até 6 conquistas em destaque.",
    icon: Users,
  },
];

const themeGroups = [
  {
    label: "Padrão (Nível 1)",
    detail:
      "Tema Padrão com modos Claro e Escuro selecionáveis livremente em Configurações.",
  },
  {
    label: "Desbloqueados por nível",
    detail:
      "Drácula (Nv. 3), Esmeralda (Nv. 5), Aurora Boreal (Nv. 6), Cyberpunk (Nv. 8), Nebulosa (Nv. 10) e Dourado (Nv. 12).",
  },
  {
    label: "Temas compráveis na Loja",
    detail:
      "Papel (400 moedas), Floresta (600 moedas), Rubi (900 moedas) e Oceano Profundo (1.200 moedas).",
  },
  {
    label: "Tema secreto",
    detail:
      "Eclipse Solar (Nível 15), revelado e liberado automaticamente ao atingir o marco.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="border-b border-[var(--subbackground)] bg-[var(--bgcard)]">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full px-2 py-1 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--subbackground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            Ir ao painel
          </Link>

          <nav
            aria-label="Páginas informativas"
            className="flex flex-wrap items-center gap-2 text-sm font-semibold"
          >
            <Link
              href="/about"
              aria-current="page"
              className="rounded-full bg-[var(--subbackground)] px-3 py-1.5 text-[var(--text)]"
            >
              Sobre
            </Link>
            <Link
              href="/help"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[var(--subText)] transition hover:bg-[var(--subbackground)] hover:text-[var(--text)]"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Ajuda
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[var(--primary)] transition hover:bg-[var(--subbackground)]"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Entrar
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--bgcard)] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[var(--primary)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Ecossistema Nexgen
          </div>
          <h1 className="mb-4 text-3xl font-bold text-[var(--text)] sm:text-4xl">
            Sobre o Nexgen Tasks
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-[var(--subText)] sm:text-lg">
            O <strong className="text-[var(--text)]">Nexgen Tasks</strong> é um
            ecossistema completo de produtividade pessoal que conecta{" "}
            <strong className="text-[var(--text)]">
              execução diária, rotina semanal, anotações e metas de longo prazo
            </strong>{" "}
            a um sistema de evolução com XP, nível, ofensiva, conquistas, Loja,
            12 temas visuais e rede de amigos.
          </p>
        </div>

        <section className="mb-10">
          <h2 className="mb-3 text-xl font-bold text-[var(--text)]">
            Nossa proposta
          </h2>
          <div className="rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm sm:p-7">
            <p className="text-sm leading-relaxed text-[var(--subText)] sm:text-base">
              Produtividade sustentável nasce do equilíbrio entre foco no presente
              e constância ao longo das semanas. No Nexgen Tasks, o seu{" "}
              <strong className="text-[var(--text)]">XP só sobe</strong> para
              refletir sua jornada real, enquanto as{" "}
              <strong className="text-[var(--text)]">moedas</strong> funcionam
              como economia própria para upgrades, recuperação de ofensiva e
              temas especiais — tudo integrado com recomendação inteligente por
              IA e acompanhamento social com amigos.
            </p>
          </div>
        </section>

        <section className="mb-10">
          <h2 className="mb-5 text-xl font-bold text-[var(--text)]">
            Pilares do ecossistema
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {pillars.map((pillar) => (
              <article
                key={pillar.title}
                className="min-w-0 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
                      {pillar.subtitle}
                    </p>
                    <h3 className="text-lg font-bold text-[var(--text)]">
                      {pillar.title}
                    </h3>
                  </div>
                  <div className="shrink-0 rounded-2xl bg-[var(--subbackground)] p-2.5 text-[var(--primary)]">
                    <pillar.icon className="h-5 w-5" aria-hidden />
                  </div>
                </div>
                <p className="break-words text-sm leading-relaxed text-[var(--subText)]">
                  {pillar.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mb-10 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm sm:p-6">
          <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-[var(--text)]">
            <Palette className="h-5 w-5 shrink-0 text-[var(--primary)]" aria-hidden />
            12 temas visuais e personalização
          </h2>
          <p className="mb-4 text-sm leading-relaxed text-[var(--subText)]">
            Personalize toda a interface em{" "}
            <Link
              href="/loja"
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              Loja
            </Link>{" "}
            e{" "}
            <Link
              href="/settings"
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              Configurações
            </Link>
            , com pré-visualização antes de equipar:
          </p>
          <ul className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {themeGroups.map((group) => (
              <li
                key={group.label}
                className="rounded-xl border border-[var(--subbackground)] bg-[var(--background)] p-3.5"
              >
                <p className="font-bold text-[var(--text)]">{group.label}</p>
                <p className="mt-1 break-words leading-relaxed text-[var(--subText)]">
                  {group.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm">
            <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-[var(--text)]">
              <Coins className="h-5 w-5 shrink-0 text-[var(--primary)]" aria-hidden />
              Economia e Mercado Pago
            </h2>
            <p className="break-words text-sm leading-relaxed text-[var(--subText)]">
              As moedas podem ser conquistadas gratuitamente na rotina diária ou
              adquiridas em pacotes via Checkout Pro do{" "}
              <strong className="text-[var(--text)]">Mercado Pago</strong>. Todo
              crédito e débito é auditado no extrato da conta e possui natureza
              exclusivamente virtual.
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm">
            <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-[var(--text)]">
              <User className="h-5 w-5 shrink-0 text-[var(--primary)]" aria-hidden />
              Perfil e Privacidade
            </h2>
            <p className="break-words text-sm leading-relaxed text-[var(--subText)]">
              Em <strong className="text-[var(--text)]">Perfil</strong> você
              gerencia senha, vitrine pública compartilhada apenas com amigos
              aceitos e exclusão permanente da conta, com total transparência nos
              termos legais.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm sm:p-6">
          <h2 className="mb-2 text-lg font-bold text-[var(--text)]">
            Conformidade e transparência
          </h2>
          <p className="text-sm leading-relaxed text-[var(--subText)]">
            Conheça as regras de uso da conta, os detalhes sobre moedas virtuais e
            pacotes via Mercado Pago, e como tratamos seus dados pessoais conforme
            a LGPD.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/termos"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--subbackground)] px-4 py-2 text-sm font-bold text-[var(--text)] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              <FileText className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden />
              Termos de Uso
            </Link>
            <Link
              href="/privacidade"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--subbackground)] px-4 py-2 text-sm font-bold text-[var(--text)] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden />
              Política de Privacidade
            </Link>
            <Link
              href="/help"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--background)] px-4 py-2 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--subbackground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden />
              Central de Ajuda
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
