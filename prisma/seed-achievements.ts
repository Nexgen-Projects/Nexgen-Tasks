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
        isSecret: item.isSecret,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      },
    });
    upserted += 1;
  }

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
      console.log(`Seed de conquistas concluído: ${count} itens sincronizados.`);
    })
    .catch((error) => {
      console.error("Erro ao executar seed de conquistas:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
