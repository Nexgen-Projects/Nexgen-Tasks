"use client";

import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { Menu, User } from "lucide-react";
import NexgenLogo from "@/components/NexgenLogo";

interface MobileHeaderProps {
  onOpenSidebar: () => void;
}

const pageHeaders: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": {
    title: "Dashboard",
    subtitle: "Sua visão geral do dia",
  },
  "/tasks": {
    title: "Minhas Tarefas",
    subtitle: "Organize e conclua suas atividades",
  },
  "/agenda": {
    title: "Agenda Semanal",
    subtitle: "Blocos fixos da sua rotina",
  },
  "/backlog": {
    title: "Meu Backlog",
    subtitle: "Cursos, projetos e stacks",
  },
  "/notes": {
    title: "Anotações",
    subtitle: "Ideias e lembretes em um só lugar",
  },
  "/conquistas": {
    title: "Conquistas",
    subtitle: "Seu progresso e atividade",
  },
  "/loja": {
    title: "Loja",
    subtitle: "Itens e upgrades com moedas",
  },
  "/loja/historico": {
    title: "Histórico de moedas",
    subtitle: "Seus ganhos e gastos",
  },
  "/profile": {
    title: "Meu Perfil",
    subtitle: "Sua conta e progresso",
  },
  "/friends": {
    title: "Amigos",
    subtitle: "Sua rede e solicitações",
  },
  "/settings": {
    title: "Configurações",
    subtitle: "Preferências da sua conta",
  },
};

const dynamicPageHeaders: Array<{
  pattern: RegExp;
  header: { title: string; subtitle: string };
}> = [
  {
    pattern: /^\/notes\/new\/?$/,
    header: {
      title: "Nova anotação",
      subtitle: "Escreva e formate seu texto",
    },
  },
  {
    pattern: /^\/notes\/[^/]+\/?$/,
    header: {
      title: "Editar anotação",
      subtitle: "Ajuste o conteúdo e as cores",
    },
  },
  {
    pattern: /^\/friends\/[^/]+\/?$/,
    header: {
      title: "Perfil do amigo",
      subtitle: "Conquistas e progresso",
    },
  },
];

export default function MobileHeader({ onOpenSidebar }: MobileHeaderProps) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const pageHeader =
    pageHeaders[pathname] ??
    dynamicPageHeaders.find(({ pattern }) => pattern.test(pathname))?.header ??
    Object.entries(pageHeaders).find(([route]) =>
      pathname.startsWith(`${route}/`),
    )?.[1] ?? {
      title: "Nexgen Tasks",
      subtitle: "Organize melhor seu dia",
    };

  return (
    <header
      className="sticky top-0 z-20 border-b border-[var(--subbackground)]/60 bg-[var(--background)]/92 backdrop-blur-lg lg:hidden"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <NexgenLogo className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-[var(--text)] sm:text-xl">
              {pageHeader.title}
            </h1>
            <p className="truncate text-xs text-[var(--subText)]">
              {pageHeader.subtitle}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden min-w-0 max-w-56 items-center gap-2 text-sm text-[var(--subText)] sm:flex">
            {session?.user?.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.user.image}
                alt=""
                className="h-7 w-7 shrink-0 rounded-full object-cover"
              />
            ) : (
              <User className="h-5 w-5 shrink-0" aria-hidden />
            )}
            <span className="truncate">
              Olá, {session?.user?.name || session?.user?.email?.split("@")[0]}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Abrir menu"
            className="shrink-0 rounded-full p-2 transition hover:bg-[var(--subbackground)] lg:hidden"
          >
            <Menu className="h-6 w-6 text-[var(--text)]" aria-hidden />
          </button>
        </div>
      </div>
    </header>
  );
}
