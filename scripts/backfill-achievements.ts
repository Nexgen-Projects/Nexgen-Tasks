/**
 * Backfill histórico de conquistas para todos os usuários.
 *
 * Uso:
 *   npx ts-node --project tsconfig.json scripts/backfill-achievements.ts           # dry-run (padrão)
 *   npx ts-node --project tsconfig.json scripts/backfill-achievements.ts --apply   # grava no banco
 *
 * Regras:
 * - Dry-run por padrão; nunca escreve sem `--apply`.
 * - Nunca concede XP (backfill histórico apenas).
 * - Conquistas baseadas em horário/data de conclusão ignoram tarefas com `data_conclusao` nula.
 * - Idempotente: usa `createMany` com `skipDuplicates: true`.
 * - Falha com erro claro se algum `code` do catálogo local não existir na tabela `achievement`.
 */

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { ACHIEVEMENT_CATALOG } from "../src/lib/achievements-catalog";
import {
  evaluateAchievementCode,
  loadUserAchievementMetrics,
} from "../src/lib/achievements-engine";

const isApply = process.argv.includes("--apply");

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("Erro: DATABASE_URL não definida no ambiente.");
    process.exit(1);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    console.log(
      `\nBackfill de conquistas — modo: ${isApply ? "APPLY (gravando)" : "DRY-RUN (simulação)"}\n`,
    );

    const catalogInDb = await prisma.achievement.findMany({
      where: { isActive: true },
      select: { id: true, code: true },
    });

    const achievementByCode = new Map(catalogInDb.map((a) => [a.code, a]));
    const missingCodes = ACHIEVEMENT_CATALOG.filter(
      (item) => item.isActive && !achievementByCode.has(item.code),
    ).map((item) => item.code);

    if (missingCodes.length > 0) {
      throw new Error(
        `Catálogo incompleto no banco: execute a migration/seed antes do backfill. Codes ausentes: ${missingCodes.join(", ")}`,
      );
    }

    console.log(`Catálogo ativo no banco: ${catalogInDb.length} conquistas`);

    const usuarios = await prisma.usuario.findMany({
      select: { id_usuario: true, email: true },
      orderBy: { id_usuario: "asc" },
    });
    console.log(`Usuários encontrados: ${usuarios.length}\n`);

    let totalWouldUnlock = 0;
    let totalSkippedErrors = 0;

    for (const usuario of usuarios) {
      const userId = usuario.id_usuario;
      const [metrics, existingUnlocked] = await Promise.all([
        loadUserAchievementMetrics(prisma, userId),
        prisma.userAchievement.findMany({
          where: { userId },
          select: { achievementId: true },
        }),
      ]);

      if (!metrics) continue;

      const alreadyUnlockedIds = new Set(
        existingUnlocked.map((e) => e.achievementId),
      );
      const toUnlock: Array<{
        achievementId: string;
        code: string;
        target: number;
      }> = [];

      for (const item of ACHIEVEMENT_CATALOG) {
        if (!item.isActive) continue;
        const dbEntry = achievementByCode.get(item.code);
        if (!dbEntry || alreadyUnlockedIds.has(dbEntry.id)) continue;

        try {
          if (evaluateAchievementCode(item.code, metrics).unlocked) {
            toUnlock.push({
              achievementId: dbEntry.id,
              code: item.code,
              target: item.target,
            });
          }
        } catch (err) {
          totalSkippedErrors += 1;
          console.warn(
            `[skip] userId=${userId} code=${item.code} erro:`,
            err instanceof Error ? err.message : err,
          );
        }
      }

      if (toUnlock.length === 0) continue;

      totalWouldUnlock += toUnlock.length;
      console.log(
        `userId=${userId} (${usuario.email}): would_unlock=${toUnlock.length} [${toUnlock.map((a) => a.code).join(", ")}]`,
      );

      if (isApply) {
        const unlockedAt = new Date();
        await prisma.userAchievement.createMany({
          data: toUnlock.map((a) => ({
            userId,
            achievementId: a.achievementId,
            code: a.code,
            unlockedAt,
            progressSnapshot: a.target,
          })),
          skipDuplicates: true,
        });
      }
    }

    console.log("\nResumo do backfill:");
    console.log(`  Conquistas elegíveis: ${totalWouldUnlock}`);
    console.log(`  Erros ignorados:      ${totalSkippedErrors}`);
    if (!isApply) {
      console.log(
        "\nNenhuma alteração foi gravada (dry-run). Rode com --apply após fazer backup.",
      );
    } else {
      console.log("\nBackfill aplicado com sucesso (sem concessão retroativa de XP).");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Erro fatal no backfill:", err);
  process.exit(1);
});
