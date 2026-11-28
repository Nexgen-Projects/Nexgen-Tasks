"use client";

import { useSession } from "next-auth/react";
import { Menu, User } from "lucide-react";
import NexgenLogo from "@/components/NexgenLogo";

interface MobileHeaderProps {
  onOpenSidebar: () => void;
}

/** Barra superior exibida apenas em telas menores que lg (a sidebar fica oculta). */
export default function MobileHeader({ onOpenSidebar }: MobileHeaderProps) {
  const { data: session } = useSession();

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--subbackground)]/60 bg-[var(--background)]/92 backdrop-blur-lg lg:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 lg:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <NexgenLogo className="w-8 h-8" />
          <h1 className="truncate text-lg font-bold gradient-text sm:text-xl">
            Nexgen Tasks
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 text-sm text-[var(--subText)] sm:flex">
            {session?.user?.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.user.image}
                alt=""
                className="w-7 h-7 rounded-full"
              />
            ) : (
              <User className="w-5 h-5" />
            )}
            <span>
              Olá, {session?.user?.name || session?.user?.email?.split("@")[0]}
            </span>
          </div>
          <button
            onClick={onOpenSidebar}
            aria-label="Abrir menu"
            className="rounded-full p-2 transition hover:bg-[var(--subbackground)] lg:hidden"
          >
            <Menu className="w-6 h-6 text-[var(--text)]" />
          </button>
        </div>
      </div>
    </header>
  );
}
