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
 * - Regras baseadas em `created_at` (ex.: `planner`) ignoram tarefas anteriores à migration (`created_at` nulo).
 * - Idempotente: usa `ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING RETURNING`.
 * - Habilita `usuario.achievements_xp_enabled = true` ao concluir no modo `--apply`,
 *   liberando recompensas em XP apenas para desbloqueios futuros.
 * - Falha com erro claro se algum `code` do catálogo local não existir na tabela `achievement`.
 */

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { ACHIEVEMENT_CATALOG } from "../src/lib/achievements-catalog";
import {
  computeMetricsFromRawData,
  evaluateAchievementCode,
} from "../src/lib/achievements-engine";

const isApply = process.argv.includes("--apply");

async function loadMetricsForBackfill(prisma: PrismaClient, userId: number) {
  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: userId },
    select: {
      longestStreak: true,
      streakCount: true,
      level: true,
      xpPoints: true,
      timezone: true,
      totalTasksCompleted: true,
      totalAiQueries: true,
      totalShopPurchases: true,
      totalXpSpent: true,
      peakOverdueTasks: true,
      achievementsXpEnabled: true,
      unlockedThemes: true,
    },
  });

  if (!usuario) return null;

  const [
    completedTasksTotal,
    urgentCompletedCount,
    completedTasksWithDate,
    tasksWithDeadline,
    pendingWithDeadline,
    backlogCompletedCount,
    completedWeeklySyncs,
    streakHistoryRows,
  ] = await Promise.all([
    prisma.tarefa.count({
      where: { id_usuario: userId, estado_tarefa: "Finalizada" },
    }),
    prisma.tarefa.count({
      where: {
        id_usuario: userId,
        estado_tarefa: "Finalizada",
        prioridade: "Urgente",
      },
    }),
    prisma.tarefa.findMany({
      where: {
        id_usuario: userId,
        estado_tarefa: "Finalizada",
        data_conclusao: { not: null },
      },
      select: { data_conclusao: true, data_prazo: true },
    }),
    prisma.tarefa.findMany({
      where: {
        id_usuario: userId,
        createdAt: { not: null },
        data_prazo: { not: null },
      },
      select: { createdAt: true, data_prazo: true },
    }),
    prisma.tarefa.findMany({
      where: {
        id_usuario: userId,
        estado_tarefa: { not: "Finalizada" },
        data_prazo: { not: null },
      },
      select: { data_prazo: true },
    }),
    prisma.backlogGoal.count({
      where: { userId, status: "COMPLETED" },
    }),
    prisma.weeklyTaskTodoSync.findMany({
      where: {
        weeklyTask: { userId },
        tarefa: { estado_tarefa: "Finalizada" },
      },
      select: { scheduledDate: true },
    }),
    prisma.streakHistory.findMany({
      where: { userId },
      select: { activityDate: true },
      orderBy: { activityDate: "asc" },
    }),
  ]);

  return computeMetricsFromRawData({
    userId,
    level: usuario.level,
    xpPoints: usuario.xpPoints,
    longestStreak: usuario.longestStreak,
    streakCount: usuario.streakCount,
    timezone: usuario.timezone,
    totalTasksCompleted: usuario.totalTasksCompleted,
    totalAiQueries: usuario.totalAiQueries,
    totalShopPurchases: usuario.totalShopPurchases,
    totalXpSpent: usuario.totalXpSpent,
    peakOverdueTasks: usuario.peakOverdueTasks,
    achievementsXpEnabled: usuario.achievementsXpEnabled,
    unlockedThemes: usuario.unlockedThemes,
    completedTasksTotal,
    urgentCompletedCount,
    completedTasksWithDate,
    tasksWithDeadline,
    pendingWithDeadline,
    backlogCompletedCount,
    completedWeeklySyncs,
    streakHistoryRows,
  });
}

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
        `Catálogo incompleto no banco: execute prisma/seed-achievements.ts antes do backfill. Codes ausentes: ${missingCodes.join(", ")}`,
      );
    }

    console.log(`Catálogo ativo no banco: ${catalogInDb.length} conquistas`);

    const usuarios = await prisma.usuario.findMany({
      select: { id_usuario: true, email: true, achievementsXpEnabled: true },
      orderBy: { id_usuario: "asc" },
    });
    console.log(`Usuários encontrados: ${usuarios.length}\n`);

    let totalWouldUnlock = 0;
    let totalInserted = 0;
    let totalSkippedErrors = 0;

    for (const usuario of usuarios) {
      const userId = usuario.id_usuario;
      const [metrics, existingUnlocked] = await Promise.all([
        loadMetricsForBackfill(prisma, userId),
        prisma.$queryRaw<Array<{ achievement_id: string }>>`
          SELECT "achievement_id"::text AS "achievement_id"
          FROM "user_achievement"
          WHERE "id_usuario" = ${userId}
            AND "achievement_id" IS NOT NULL
        `,
      ]);

      if (!metrics) continue;

      const alreadyUnlockedIds = new Set(
        existingUnlocked.map((e) => e.achievement_id),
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

      if (toUnlock.length > 0) {
        totalWouldUnlock += toUnlock.length;
        console.log(
          `userId=${userId} (${usuario.email}): would_unlock=${toUnlock.length} [${toUnlock.map((a) => a.code).join(", ")}]`,
        );

        if (isApply) {
          const unlockedAt = new Date();
          const rows = toUnlock.map(
            (a) =>
              Prisma.sql`(gen_random_uuid(), ${userId}::integer, ${a.achievementId}::uuid, ${unlockedAt}::timestamp, ${a.target}::integer)`,
          );
          const inserted = await prisma.$queryRaw<
            Array<{ achievement_id: string }>
          >(
            Prisma.sql`
              INSERT INTO "user_achievement" (
                "id",
                "id_usuario",
                "achievement_id",
                "unlocked_at",
                "progress_snapshot"
              )
              VALUES ${Prisma.join(rows)}
              ON CONFLICT ("id_usuario", "achievement_id") DO NOTHING
              RETURNING "achievement_id"::text AS "achievement_id"
            `,
          );
          totalInserted += inserted.length;
        }
      }

      if (isApply && !usuario.achievementsXpEnabled) {
        await prisma.usuario.update({
          where: { id_usuario: userId },
          data: { achievementsXpEnabled: true },
        });
      }
    }

    console.log("\nResumo do backfill:");
    console.log(`  Conquistas elegíveis: ${totalWouldUnlock}`);
    if (isApply) {
      console.log(`  Inseridas no banco:   ${totalInserted}`);
    }
    console.log(`  Erros ignorados:      ${totalSkippedErrors}`);
    if (!isApply) {
      console.log(
        "\nNenhuma alteração foi gravada (dry-run). Rode com --apply após fazer backup.",
      );
    } else {
      console.log(
        "\nBackfill aplicado com sucesso (0 XP retroativo; achievements_xp_enabled=true liberado para desbloqueios futuros).",
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Erro fatal no backfill:", err);
  process.exit(1);
});
