import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, Trophy } from "lucide-react";
import { authOptions } from "@/lib/auth";
import {
  getAchievementsCatalogForUser,
  syncAchievements,
} from "@/lib/achievements";
import { prisma } from "@/lib/prisma";
import { TabBar } from "./_components/TabBar";
import { MarkSeen } from "./_components/MarkSeen";
import { AtividadeTab } from "./_components/AtividadeTab";
import { AchievementGrid } from "./_components/AchievementGrid";

export const dynamic = "force-dynamic";

export default async function ConquistasPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { tab = "conquistas" } = await searchParams;
  const activeTab = tab === "atividade" ? "atividade" : "conquistas";

  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: {
      id_usuario: true,
      name: true,
      level: true,
      xpPoints: true,
      streakCount: true,
      longestStreak: true,
    },
  });

  if (!usuario) {
    redirect("/login");
  }

  // Avalia conquistas pendentes ao abrir a página
  await syncAchievements(usuario.id_usuario).catch(() => []);

  const [catalogData, historyRecords] = await Promise.all([
    getAchievementsCatalogForUser(usuario.id_usuario),
    prisma.streakHistory.findMany({
      where: { userId: usuario.id_usuario },
      orderBy: { activityDate: "asc" },
      select: { activityDate: true, xpEarned: true, protected: true },
    }),
  ]);

  const xpInCurrentLevel = usuario.xpPoints % 100;
  const progressPercent = Math.min(
    100,
    Math.round((xpInCurrentLevel / 100) * 100),
  );

  return (
    <div className="min-h-screen bg-[var(--background)] px-4 py-8 text-[var(--text)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 mb-6 gradient-text font-bold hover:underline"
        >
          <ArrowLeft className="w-5 h-5" /> Voltar
        </Link>

        <header className="rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--subbackground)] px-3 py-1 text-sm font-semibold text-[var(--primary)]">
                <Trophy className="h-4 w-4" />
                Conquistas e consistência
                {catalogData.unseenCount > 0 && (
                  <span className="ml-1 rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold text-black">
                    {catalogData.unseenCount} nova
                    {catalogData.unseenCount > 1 ? "s" : ""}!
                  </span>
                )}
              </div>
              <div>
                <h1 className="text-3xl font-black sm:text-4xl">
                  Seu progresso no Nexgen
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-[var(--subText)] sm:text-base">
                  Desbloqueie conquistas completando tarefas e mantendo sua
                  consistência. Cada conquista nova rende XP bônus.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--subbackground)] px-4 py-3 text-sm font-semibold">
              <p className="text-[var(--subText)]">Nível atual</p>
              <p className="text-xl text-[var(--text)]">Nv. {usuario.level}</p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-4">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>XP no nível atual</span>
              <span>{xpInCurrentLevel} / 100 XP</span>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--subbackground)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </header>

        <Suspense>
          <TabBar />
        </Suspense>

        {activeTab === "conquistas" ? (
          <>
            <MarkSeen />
            <AchievementGrid
              achievements={catalogData.achievements}
              totalXpEarned={catalogData.totalXpEarned}
            />
          </>
        ) : (
          <AtividadeTab
            streakCount={usuario.streakCount}
            longestStreak={usuario.longestStreak}
            historyRecords={historyRecords}
          />
        )}
      </div>
    </div>
  );
}
