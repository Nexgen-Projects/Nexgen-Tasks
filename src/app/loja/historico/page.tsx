import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, Coins } from "lucide-react";
import { authOptions } from "@/lib/auth";
import {
  COIN_HISTORY_PAGE_SIZE,
  resolveCoinHistoryTimezone,
} from "@/lib/coin-history";
import { fetchCoinHistoryPage } from "@/lib/coin-history-query";
import { prisma } from "@/lib/prisma";
import MobileNavigation from "@/components/MobileNavigation";
import CoinHistory from "./_components/CoinHistory";

export const dynamic = "force-dynamic";

export default async function CoinHistoryPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: {
      id_usuario: true,
      coins: true,
      timezone: true,
    },
  });

  if (!usuario) {
    redirect("/login");
  }

  const timezone = resolveCoinHistoryTimezone(usuario.timezone);
  const initialPage = await fetchCoinHistoryPage(usuario.id_usuario, {
    filter: "all",
    limit: COIN_HISTORY_PAGE_SIZE,
    cursor: null,
  });

  return (
    <>
      <MobileNavigation />
      <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 lg:ml-[290px] lg:px-8 lg:py-8">
          <Link
            href="/loja"
            className="inline-flex w-fit min-h-[36px] items-center gap-2 text-sm font-semibold text-[var(--secondary)] transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Voltar para a Loja
          </Link>

          <header className="rounded-3xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-[var(--text)]">
                  Histórico de moedas
                </h1>
                <p className="mt-1 text-sm text-[var(--subText)]">
                  Acompanhe cada ganho e gasto do seu saldo.
                </p>
              </div>

              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--background)] px-4 py-2 text-sm font-semibold text-[var(--text)]">
                <Coins className="h-4 w-4 text-amber-500" aria-hidden />
                <span>
                  Saldo atual:{" "}
                  <strong className="tabular-nums">{usuario.coins}</strong>{" "}
                  moedas
                </span>
              </div>
            </div>
          </header>

          <CoinHistory
            timezone={timezone}
            initialItems={initialPage.items}
            initialNextCursor={initialPage.nextCursor}
          />
        </main>
      </div>
    </>
  );
}
