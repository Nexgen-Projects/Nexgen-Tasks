"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  Coins,
  FileText,
  Flame,
  Info,
  ListTodo,
  LogIn,
  Palette,
  ShieldCheck,
  ShoppingBag,
  StickyNote,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

type FaqCategory = {
  id: string;
  label: string;
  icon: LucideIcon;
  items: FaqItem[];
};

const faqCategories: FaqCategory[] = [
  {
    id: "tasks",
    label: "Tarefas do Dia",
    icon: ListTodo,
    items: [
      {
        id: "create-task",
        question: "Como criar e organizar tarefas?",
        answer:
          "Na página de Tarefas (/tasks), adicione título, descrição, prioridade e data/horário de vencimento. Você pode arrastar tarefas pendentes pelo ícone de grade, filtrar atrasadas ou pesquisar por palavra-chave.",
      },
      {
        id: "complete-task",
        question: "Quantas vezes uma tarefa recompensa XP e moedas?",
        answer:
          "Cada tarefa concede recompensas apenas na primeira conclusão (+10 XP e +10 moedas, ou o dobro com o Multiplicador ativo). Se você reabrir e concluir novamente a mesma tarefa, o histórico de progresso não é duplicado.",
      },
    ],
  },
  {
    id: "agenda",
    label: "Agenda Fixa",
    icon: CalendarDays,
    items: [
      {
        id: "agenda-blocks",
        question: "Como funcionam os blocos de tempo?",
        answer:
          "A Agenda (/agenda) fixa sua rotina semanal por dia e horário, enviando notificações push inteligentes antes do início dos blocos quando habilitado em Configurações.",
      },
      {
        id: "agenda-sync",
        question: "Posso vincular blocos da agenda às tarefas?",
        answer:
          "Sim. Ao ativar a sincronização no bloco, cada ocorrência semanal aparece na lista de Tarefas e rende +10 moedas extras quando cumprida pela primeira vez naquela data.",
      },
    ],
  },
  {
    id: "backlog",
    label: "Meu Backlog",
    icon: BookOpenCheck,
    items: [
      {
        id: "backlog-content",
        question: "Como funciona o Backlog de longo prazo?",
        answer:
          "Em /backlog você organiza cursos, projetos e stacks em colunas Kanban ('Não Iniciado', 'Em Andamento' e 'Concluído') com drag and drop. Metas concluídas rendem +50 moedas.",
      },
    ],
  },
  {
    id: "notes",
    label: "Anotações",
    icon: StickyNote,
    items: [
      {
        id: "notes-features",
        question: "O que posso fazer em Anotações?",
        answer:
          "Em /notes (ou /anotacoes) você cria notas com editor rico leve (negrito, itálico, sublinhado, maiúsculas/minúsculas, listas numeradas com atalho '1. ' e marcadores '- '), fixa notas importantes e escolhe cores adaptadas ao seu tema.",
      },
      {
        id: "notes-xp",
        question: "Anotações dão XP ou moedas?",
        answer:
          "Não. Anotações são um espaço livre de apoio e registro pessoal e não geram XP, moedas nem conquistas.",
      },
    ],
  },
  {
    id: "gamification",
    label: "XP, Nível e Ofensiva",
    icon: Flame,
    items: [
      {
        id: "xp-level",
        question: "Como funcionam XP e Nível?",
        answer:
          "O XP só sobe e nunca é gasto. Cada tarefa concluída na primeira vez rende +10 XP (+20 XP com o Multiplicador), e conquistas também concedem XP bônus. A cada 100 XP você sobe de nível e ganha +25 moedas.",
      },
      {
        id: "streak",
        question: "Como funciona a Ofensiva e a Restauração de Ofensiva?",
        answer:
          "Ao concluir ao menos uma tarefa no dia, sua ofensiva avança +1 dia. Você pode protegê-la com Escudo de Streak ou Congelador de 7 dias; se uma ofensiva de 2+ dias for interrompida ontem, é possível usar a Restauração de Ofensiva no Dashboard por 150 moedas.",
      },
    ],
  },
  {
    id: "achievements",
    label: "Conquistas e Atividade",
    icon: Trophy,
    items: [
      {
        id: "achievements-catalog",
        question: "Como funcionam as Conquistas e a aba Atividade?",
        answer:
          "São 35 conquistas (comum, rara, épica, lendária e secretas) em /conquistas que rendem moedas e XP ao desbloquear. Na aba Atividade, você acompanha seu mapa anual estilo GitHub por ano.",
      },
    ],
  },
  {
    id: "shop-coins",
    label: "Loja, Moedas e Pacotes",
    icon: ShoppingBag,
    items: [
      {
        id: "shop-items",
        question: "O que posso adquirir na Loja com moedas?",
        answer:
          "Na Loja (/loja) você compra Escudo de Streak (500 moedas), Multiplicador de recompensas por 24h (300 moedas, a partir do nível 2), Congelador de Streak por 7 dias (800 moedas), Consulta Extra de IA 'O que fazer agora?' (150 moedas) e temas exclusivos de compra.",
      },
      {
        id: "coin-packages",
        question: "Como funcionam os pacotes pagos via Mercado Pago e o extrato?",
        answer:
          "Você também pode comprar pacotes de moedas virtuais na Loja via Checkout Pro do Mercado Pago (Starter, Popular, Pro e Mega). Todas as entradas e saídas ficam registradas em /loja/historico com saldo atualizado.",
      },
    ],
  },
  {
    id: "themes",
    label: "Os 12 Temas",
    icon: Palette,
    items: [
      {
        id: "themes-how",
        question: "Quais são os 12 temas e como liberar cada um?",
        answer:
          "O tema Padrão (nível 1) possui modos Claro e Escuro alternáveis em Configurações (/settings). Por nível são liberados: Drácula (3), Esmeralda (5), Aurora Boreal (6), Cyberpunk (8), Nebulosa (10), Dourado (12) e o tema secreto Eclipse Solar (15). Já Papel (400 moedas), Floresta (600), Rubi (900) e Oceano Profundo (1.200) são comprados na Loja.",
      },
      {
        id: "themes-legacy",
        question: "Quem comprou temas antigos mantém o acesso?",
        answer:
          "Sim. Temas desbloqueados anteriormente permanecem disponíveis na sua conta. Você pode pré-visualizar temas públicos na Loja antes de equipar ou comprar.",
      },
    ],
  },
  {
    id: "social-account",
    label: "Amigos, Perfil e Conformidade",
    icon: Users,
    items: [
      {
        id: "friends",
        question: "Como funciona a aba Amigos e a vitrine do Perfil?",
        answer:
          "Em /friends você busca pessoas pelo nome, envia ou responde solicitações e acessa o perfil de amigos aceitos. Em /profile ficam seu tema ativo, métricas públicas, até 6 conquistas em destaque, alteração de senha e exclusão de conta.",
      },
      {
        id: "legal",
        question: "Onde leio os Termos de Uso e a Política de Privacidade?",
        answer:
          "Os documentos ficam sempre acessíveis sem login em /termos e /privacidade, detalhando regras da conta, moedas virtuais, pagamentos via Mercado Pago e direitos da LGPD.",
      },
    ],
  },
];

function FaqAccordion({
  item,
  isOpen,
  onToggle,
}: {
  item: FaqItem;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--subbackground)] bg-[var(--bgcard)] shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[var(--subbackground)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
      >
        <span className="min-w-0 font-semibold text-[var(--text)]">
          {item.question}
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-[var(--subText)] transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden
        />
      </button>
      <div
        className={`grid transition-all duration-200 ${
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <p className="break-words px-5 pb-4 text-sm leading-relaxed text-[var(--subText)]">
            {item.answer}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function HelpPage() {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="border-b border-[var(--subbackground)] bg-[var(--bgcard)]">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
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
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[var(--subText)] transition hover:bg-[var(--subbackground)] hover:text-[var(--text)]"
            >
              <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Sobre
            </Link>
            <Link
              href="/help"
              aria-current="page"
              className="rounded-full bg-[var(--subbackground)] px-3 py-1.5 text-[var(--text)]"
            >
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

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-8">
          <h1 className="mb-3 text-3xl font-bold text-[var(--text)]">
            Central de Ajuda
          </h1>
          <p className="leading-relaxed text-[var(--subText)]">
            Respostas rápidas sobre Tarefas, Agenda, Backlog, Anotações,
            XP/Nível, Ofensiva, Conquistas, Loja, Moedas, os 12 temas, Amigos e
            Perfil.
          </p>
        </div>

        <div className="space-y-8">
          {faqCategories.map((category) => (
            <section key={category.id}>
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-[var(--text)]">
                <category.icon
                  className="h-5 w-5 shrink-0 text-[var(--primary)]"
                  aria-hidden
                />
                {category.label}
              </h2>
              <div className="space-y-2">
                {category.items.map((item) => (
                  <FaqAccordion
                    key={item.id}
                    item={item}
                    isOpen={openId === item.id}
                    onToggle={() =>
                      setOpenId(openId === item.id ? null : item.id)
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--subbackground)] pt-6 text-sm text-[var(--subText)]">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/termos"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden />
              Termos de Uso
            </Link>
            <Link
              href="/privacidade"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
              Política de Privacidade
            </Link>
          </div>
          <Link
            href="/loja"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
          >
            <Coins className="h-4 w-4 shrink-0" aria-hidden />
            Ir para a Loja
          </Link>
        </footer>
      </main>
    </div>
  );
}
