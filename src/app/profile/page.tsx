import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import MobileNavigation from "@/components/MobileNavigation";
import { authOptions } from "@/lib/auth";
import { loadFriendsSummary } from "@/lib/friends-data";
import { buildGamificationStats } from "@/lib/gamification";
import { prisma } from "@/lib/prisma";
import {
  resolveProfileTheme,
  resolveProfileTimeZone,
  type ProfileShowcaseStats,
} from "@/lib/profile-showcase";
import { loadProfileShowcase } from "@/lib/profile-showcase-data";
import ProfileClient from "./_components/ProfileClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: {
      id_usuario: true,
      name: true,
      email: true,
      role: true,
      level: true,
      xpPoints: true,
      coins: true,
      streakCount: true,
      longestStreak: true,
      totalTasksCompleted: true,
      currentTheme: true,
      timezone: true,
      data_criacao: true,
    },
  });

  if (!usuario) {
    redirect("/login");
  }

  const [showcase, friendsSummary] = await Promise.all([
    loadProfileShowcase(usuario.id_usuario),
    loadFriendsSummary(usuario.id_usuario),
  ]);
  const gamification = buildGamificationStats({
    streakCount: usuario.streakCount,
    longestStreak: usuario.longestStreak,
    xpPoints: usuario.xpPoints,
    level: usuario.level,
    coins: usuario.coins,
  });

  const stats: ProfileShowcaseStats = {
    level: gamification.level,
    xpInCurrentLevel: gamification.xpInCurrentLevel,
    xpForNextLevel: gamification.xpForNextLevel,
    progressPercent: gamification.progressPercent,
    streakCount: gamification.streakCount,
    longestStreak: gamification.longestStreak,
    totalTasksCompleted: usuario.totalTasksCompleted,
    unlockedCount: showcase.unlockedCount,
    totalAchievements: showcase.totalCount,
    coins: usuario.coins,
  };

  const theme = resolveProfileTheme(usuario.currentTheme);
  const timeZone = resolveProfileTimeZone(usuario.timezone);

  return (
    <>
      <MobileNavigation />
      <ProfileClient
        user={{
          name: session.user.name ?? usuario.name ?? "Usuário",
          email: session.user.email,
          image: session.user.image ?? null,
          isAdmin: usuario.role === "USER_ADMIN",
          isCredentials: !session.user.image,
        }}
        theme={theme}
        stats={stats}
        achievements={showcase.achievements}
        timeZone={timeZone}
        memberSince={usuario.data_criacao?.toISOString() ?? null}
        friendsSummary={friendsSummary}
      />
    </>
  );
}
