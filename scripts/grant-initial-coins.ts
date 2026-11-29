import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  COINS_PER_BACKLOG,
  COINS_PER_LEVEL_UP,
  COINS_PER_TASK,
  createPrismaCoinStore,
  creditCoinsWithStore,
  type CoinStore,
} from "../src/lib/coins";
import { XP_PER_LEVEL, XP_PER_TASK_COMPLETION } from "../src/lib/gamification";

export type InitialCoinsUserInput = {
  userId: number;
  email: string;
  currentCoins: number;
  currentLevel: number;
  xpPoints: number;
  totalXpSpent: number;
  totalTasksCompleted: number;
  backlogCompletedCount: number;
  unlockedAchievements: Array<{
    coinReward: number;
    xpReward: number;
  }>;
};

export type InitialCoinsGrantBreakdown = {
  userId: number;
  email: string;
  fromTasks: number;
  fromLevels: number;
  fromAchievements: number;
  fromBacklog: number;
  totalGrant: number;
  currentCoins: number;
  finalCoins: number;
  currentLevel: number;
  expectedLevelByXp: number;
  possibleLevelDemotion: boolean;
};

export function computeInitialCoinsGrant(
  input: InitialCoinsUserInput,
): InitialCoinsGrantBreakdown {
  const fromTasks = Math.max(0, input.totalTasksCompleted) * COINS_PER_TASK;
  const fromLevels = Math.max(0, input.currentLevel - 1) * COINS_PER_LEVEL_UP;
  const fromAchievements = input.unlockedAchievements.reduce(
    (sum, a) => sum + Math.max(0, a.coinReward),
    0,
  );
  const fromBacklog =
    Math.max(0, input.backlogCompletedCount) * COINS_PER_BACKLOG;
  const totalGrant = fromTasks + fromLevels + fromAchievements + fromBacklog;

  // Estimativa conservadora de XP total já ganho:
  // 1) xpPoints + totalXpSpent (XP restante + XP gasto na loja antiga)
  // 2) piso mínimo derivado de tarefas concluídas e XP de conquistas desbloqueadas
  const xpFromTasksAndAchievements =
    Math.max(0, input.totalTasksCompleted) * XP_PER_TASK_COMPLETION +
    input.unlockedAchievements.reduce(
      (sum, a) => sum + Math.max(0, a.xpReward),
      0,
    );
  const estimatedTotalXpEarned = Math.max(
    input.xpPoints + Math.max(0, input.totalXpSpent),
    xpFromTasksAndAchievements,
  );
  const expectedLevelByXp =
    Math.floor(estimatedTotalXpEarned / XP_PER_LEVEL) + 1;

  return {
    userId: input.userId,
    email: input.email,
    fromTasks,
    fromLevels,
    fromAchievements,
    fromBacklog,
    totalGrant,
    currentCoins: input.currentCoins,
    finalCoins: input.currentCoins + totalGrant,
    currentLevel: input.currentLevel,
    expectedLevelByXp,
    possibleLevelDemotion: input.currentLevel < expectedLevelByXp,
  };
}

export async function applyInitialCoinsGrantForUser(
  store: CoinStore,
  breakdown: InitialCoinsGrantBreakdown,
): Promise<number> {
  const components: Array<{
    key: string;
    amount: number;
    description: string;
  }> = [
    {
      key: `grant_migration:${breakdown.userId}:tasks`,
      amount: breakdown.fromTasks,
      description: "Migração inicial: tarefas concluídas",
    },
    {
      key: `grant_migration:${breakdown.userId}:levels`,
      amount: breakdown.fromLevels,
      description: "Migração inicial: níveis alcançados",
    },
    {
      key: `grant_migration:${breakdown.userId}:achievements`,
      amount: breakdown.fromAchievements,
      description: "Migração inicial: conquistas desbloqueadas",
    },
    {
      key: `grant_migration:${breakdown.userId}:backlog`,
      amount: breakdown.fromBacklog,
      description: "Migração inicial: metas de backlog concluídas",
    },
  ];

  let balance = breakdown.currentCoins;
  for (const item of components) {
    if (item.amount <= 0) continue;
    balance = await creditCoinsWithStore(
      store,
      breakdown.userId,
      item.amount,
      "grant_migration",
      item.key,
      {
        referenceType: "grant_migration",
        referenceId: String(breakdown.userId),
        description: item.description,
      },
    );
  }

  return balance;
}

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
