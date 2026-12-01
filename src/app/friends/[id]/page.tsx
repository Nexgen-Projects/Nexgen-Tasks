import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft } from "lucide-react";
import MobileNavigation from "@/components/MobileNavigation";
import ProfileShowcase from "@/components/profile/ProfileShowcase";
import { authOptions } from "@/lib/auth";
import { loadFriendProfile } from "@/lib/friends-data";
import { buildGamificationStats } from "@/lib/gamification";
import { prisma } from "@/lib/prisma";
import {
  resolveProfileTheme,
  resolveProfileTimeZone,
  type ProfileShowcaseStats,
} from "@/lib/profile-showcase";
import FriendProfileActions from "./_components/FriendProfileActions";

export const dynamic = "force-dynamic";

export default async function FriendProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const { id } = await params;

  if (!/^\d+$/.test(id)) {
    notFound();
  }

  const targetId = Number(id);

  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    notFound();
  }

  const viewer = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: { id_usuario: true },
  });

  if (!viewer) {
    redirect("/login");
  }

  if (viewer.id_usuario === targetId) {
    redirect("/profile");
  }

  const data = await loadFriendProfile(viewer.id_usuario, targetId);

  if (!data) {
    notFound();
  }

  const gamification = buildGamificationStats({
    streakCount: data.user.streakCount,
    longestStreak: data.user.longestStreak,
    xpPoints: data.user.xpPoints,
    level: data.user.level,
    coins: data.user.coins,
  });

  const stats: ProfileShowcaseStats = {
    level: gamification.level,
    xpInCurrentLevel: gamification.xpInCurrentLevel,
    xpForNextLevel: gamification.xpForNextLevel,
    progressPercent: gamification.progressPercent,
    streakCount: gamification.streakCount,
    longestStreak: gamification.longestStreak,
    totalTasksCompleted: data.user.totalTasksCompleted,
    unlockedCount: data.showcase.unlockedCount,
    totalAchievements: data.showcase.totalCount,
    coins: 0,
  };

  const theme = resolveProfileTheme(data.user.currentTheme);
  const timeZone = resolveProfileTimeZone(data.user.timezone);

  return (
    <>
      <MobileNavigation />
      <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 lg:ml-[290px] lg:px-8 lg:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/friends"
              className="inline-flex w-fit min-h-[36px] items-center gap-2 text-sm font-semibold text-[var(--secondary)] transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Voltar para Amigos
            </Link>

            <FriendProfileActions
              friendshipId={data.friendshipId}
              friendName={data.user.name}
            />
          </div>

          <div
            className={`theme-${theme.id} rounded-3xl border border-[var(--subbackground)] bg-[var(--background)] p-3 text-[var(--text)] sm:p-4`}
          >
            <ProfileShowcase
              user={{ name: data.user.name, image: data.user.image }}
              theme={theme}
              stats={stats}
              achievements={data.showcase.achievements}
              timeZone={timeZone}
              memberSince={data.user.memberSince}
              isOwner={false}
              coinHistoryHref={null}
            />
          </div>
        </main>
      </div>
    </>
  );
}
