import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  applyInitialCoinsGrantForUser,
  computeInitialCoinsGrant,
  type InitialCoinsGrantBreakdown,
} from "../src/lib/coins-engine";
import { createPrismaCoinStore } from "../src/lib/coins";

async function runCli() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("Erro: DATABASE_URL não definida.");
    process.exit(1);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    console.log(
      apply
        ? "=== GRANT INITIAL COINS [MODO: APPLY] ==="
        : "=== GRANT INITIAL COINS [MODO: DRY-RUN] ===",
    );

    const usuarios = await prisma.usuario.findMany({
      orderBy: { id_usuario: "asc" },
      select: {
        id_usuario: true,
        email: true,
        coins: true,
        level: true,
        xpPoints: true,
        totalXpSpent: true,
        totalTasksCompleted: true,
      },
    });

    const store = createPrismaCoinStore(prisma);
    const demotedUsers: InitialCoinsGrantBreakdown[] = [];

    for (const u of usuarios) {
      const [backlogCompletedCount, userAchievements] = await Promise.all([
        prisma.backlogGoal.count({
          where: { userId: u.id_usuario, status: "COMPLETED" },
        }),
        prisma.userAchievement.findMany({
          where: { userId: u.id_usuario },
          select: {
            achievement: {
              select: { coinReward: true, xpReward: true },
            },
          },
        }),
      ]);

      const breakdown = computeInitialCoinsGrant({
        userId: u.id_usuario,
        email: u.email,
        currentCoins: u.coins,
        currentLevel: u.level,
        xpPoints: u.xpPoints,
        totalXpSpent: u.totalXpSpent,
        totalTasksCompleted: u.totalTasksCompleted,
        backlogCompletedCount,
        unlockedAchievements: userAchievements
          .filter((ua) => Boolean(ua.achievement))
          .map((ua) => ({
            coinReward: ua.achievement.coinReward,
            xpReward: ua.achievement.xpReward,
          })),
      });

      let actualFinalCoins = breakdown.finalCoins;
      if (apply && breakdown.totalGrant > 0) {
        actualFinalCoins = await applyInitialCoinsGrantForUser(store, breakdown);
      }

      console.log(
        `[userId=${breakdown.userId} | ${breakdown.email}] ` +
          `tasks=+${breakdown.fromTasks} | levels=+${breakdown.fromLevels} | ` +
          `achievements=+${breakdown.fromAchievements} | backlog=+${breakdown.fromBacklog} | ` +
          `total=+${breakdown.totalGrant} | saldo: ${breakdown.currentCoins} -> ${actualFinalCoins}` +
          (breakdown.possibleLevelDemotion
            ? ` [ALERTA: possível rebaixamento de nível: atual=${breakdown.currentLevel}, esperado_por_xp=${breakdown.expectedLevelByXp}]`
            : ""),
      );

      if (breakdown.possibleLevelDemotion) {
        demotedUsers.push(breakdown);
      }
    }

    if (demotedUsers.length > 0) {
      console.log("\n=== USUÁRIOS COM INDÍCIO DE REBAIXAMENTO DE NÍVEL ===");
      for (const d of demotedUsers) {
        console.log(
          `- userId=${d.userId} (${d.email}): nível atual=${d.currentLevel}, nível esperado pelo XP total=${d.expectedLevelByXp} (não alterado)`,
        );
      }
    } else {
      console.log("\nNenhum indício de rebaixamento de nível detectado.");
    }

    if (!apply) {
      console.log(
        "\nDry-run concluído. Nenhuma alteração foi gravada. Para aplicar, execute com --apply.",
      );
    } else {
      console.log("\nApply concluído.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

const isCliExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("grant-initial-coins");

if (isCliExecution) {
  runCli().catch((error) => {
    console.error("Erro ao executar grant-initial-coins:", error);
    process.exit(1);
  });
}
