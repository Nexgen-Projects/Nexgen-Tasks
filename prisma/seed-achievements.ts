import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { ACHIEVEMENT_CATALOG } from "../src/lib/achievements-catalog";

export async function seedAchievements(client: PrismaClient) {
  let upserted = 0;

  for (const item of ACHIEVEMENT_CATALOG) {
    await client.achievement.upsert({
      where: { code: item.code },
      create: {
        code: item.code,
        name: item.name,
        description: item.description,
        category: item.category,
        icon: item.icon,
        color: item.color,
        rarity: item.rarity,
        target: item.target,
        xpReward: item.xpReward,
        coinReward: item.coinReward,
        isSecret: item.isSecret,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      },
      update: {
        name: item.name,
        description: item.description,
        category: item.category,
        icon: item.icon,
        color: item.color,
        rarity: item.rarity,
        target: item.target,
        xpReward: item.xpReward,
        coinReward: item.coinReward,
        isSecret: item.isSecret,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      },
    });
    upserted += 1;
  }

  // Backfill de achievement_id nos registros legados de user_achievement (sem alterar unlocked_at)
  await client.$executeRaw`
    UPDATE "user_achievement" ua
    SET "achievement_id" = a."id"
    FROM "achievement" a
    WHERE ua."achievement_id" IS NULL
      AND ua."code" = a."code"
  `;

  const unmatched = await client.$queryRaw<Array<{ code: string | null }>>`
    SELECT DISTINCT "code"
    FROM "user_achievement"
    WHERE "achievement_id" IS NULL
  `;

  if (unmatched.length > 0) {
    const codes = unmatched.map((row) => row.code ?? "<NULL>").join(", ");
    throw new Error(
      `Seed/backfill abortado: code(s) existente(s) em user_achievement não encontrado(s) em ACHIEVEMENT_CATALOG: ${codes}`,
    );
  }

  // Garante NOT NULL em achievement_id após o catálogo e o backfill estarem consistentes
  await client.$executeRaw`
    ALTER TABLE "user_achievement"
    ALTER COLUMN "achievement_id" SET NOT NULL
  `;

  return upserted;
}

const isCliExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("seed-achievements");

if (isCliExecution) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("Erro: DATABASE_URL não definida.");
    process.exit(1);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  seedAchievements(prisma)
    .then((count) => {
      console.log(
        `Seed concluído: ${count} conquistas sincronizadas e user_achievement.achievement_id validado como NOT NULL.`,
      );
    })
    .catch((error) => {
      console.error("Erro ao executar seed de conquistas:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
