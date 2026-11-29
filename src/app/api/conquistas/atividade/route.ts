import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  computeBestStreakInDates,
  getTimezoneYearAndTodayKey,
  resolveRequestedYear,
} from "@/lib/heatmap";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/conquistas/atividade?year=2026
 *
 * Returns streak-history activity for a single year plus global streak stats
 * and distinct years with activity. Uses the user's configured IANA timezone
 * (`usuario.timezone`) to determine "today" and the active calendar year.
 */
export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: {
      id_usuario: true,
      streakCount: true,
      longestStreak: true,
      timezone: true,
    },
  });

  if (!usuario) {
    return NextResponse.json(
      { error: "Usuário não encontrado" },
      { status: 404 },
    );
  }

  const { year: currentYear, todayKey, timezone } =
    getTimezoneYearAndTodayKey(new Date(), usuario.timezone);

  const url = new URL(request.url);
  const year = resolveRequestedYear(url.searchParams.get("year"), currentYear);

  // `streak_history.activity_date` is `@db.Date` (UTC midnight per calendar day).
  const startOfYear = new Date(Date.UTC(year, 0, 1));
  const startOfNextYear = new Date(Date.UTC(year + 1, 0, 1));

  // Query 1 uses @@index([userId, activityDate]) scoped to the requested year.
  // Query 2 fetches only distinct year integers instead of transferring all rows.
  const [rows, distinctYearRows] = await Promise.all([
    prisma.streakHistory.findMany({
      where: {
        userId: usuario.id_usuario,
        activityDate: {
          gte: startOfYear,
          lt: startOfNextYear,
        },
      },
      orderBy: { activityDate: "asc" },
      select: { activityDate: true, xpEarned: true, protected: true },
    }),
    prisma.$queryRaw<Array<{ year: number }>>`
      SELECT DISTINCT EXTRACT(YEAR FROM activity_date)::int AS year
      FROM streak_history
      WHERE id_usuario = ${usuario.id_usuario}
      ORDER BY year DESC
    `,
  ]);

  const records = rows.map((r) => ({
    date: r.activityDate.toISOString().slice(0, 10),
    xp: r.xpEarned,
    protected: r.protected,
  }));

  const yearSet = new Set<number>([currentYear]);
  for (const row of distinctYearRows) {
    if (Number.isInteger(row.year) && row.year >= 2000 && row.year <= currentYear) {
      yearSet.add(row.year);
    }
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const activeDaysInYear = records.filter((r) => r.xp > 0).length;
  const totalXpInYear = records.reduce((sum, r) => sum + r.xp, 0);
  const bestStreakInYear = computeBestStreakInDates(records.map((r) => r.date));

  return NextResponse.json({
    year,
    currentYear,
    todayKey,
    timezone,
    records,
    availableYears,
    streakCount: usuario.streakCount,
    longestStreak: usuario.longestStreak,
    bestStreakInYear,
    activeDaysInYear,
    totalXpInYear,
  });
}
