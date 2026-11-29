/**
 * recalc-longest-streak.ts — Recalcula longestStreak para TODOS os usuários.
 *
 * Uso:
 *   npx tsx --env-file=.env scripts/recalc-longest-streak.ts            # dry-run (padrão)
 *   npx tsx --env-file=.env scripts/recalc-longest-streak.ts --apply    # grava no banco
 *
 * Regras:
 * - Dry-run por padrão; nunca escreve sem --apply.
 * - Verifica TODOS os usuários da tabela `usuario`.
 * - Só AUMENTA longestStreak (nunca diminui).
 * - Dias protegidos (xp=0, protected=true) CONTAM para o recorde.
 * - Sem XP retroativo: o script não altera `xpPoints` nem desbloqueia conquistas.
 * - Conquistas `streak_*` que passariam a ser elegíveis são apenas REPORTADAS
 *   (nunca concedidas pelo script, nem no --apply).
 * - Idempotente: rodar múltiplas vezes com --apply não produz efeito após a 1ª.
 */

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { computeLongestStreak } from "../src/lib/streak-utils";

const isApply = process.argv.includes("--apply");

/** Conquistas streak_* e seus thresholds (espelho de achievements-engine.ts). */
const STREAK_ACHIEVEMENTS: Array<{ code: string; threshold: number }> = [
  { code: "streak_3", threshold: 3 },
  { code: "streak_7", threshold: 7 },
  { code: "streak_14", threshold: 14 },
  { code: "streak_30", threshold: 30 },
  { code: "streak_100", threshold: 100 },
];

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
      `\nRecálculo de longestStreak — modo: ${isApply ? "APPLY (gravando)" : "DRY-RUN (simulação)"}\n`,
    );
    console.log(
      "Regra: dias protegidos CONTAM para o recorde. longestStreak nunca diminui.",
    );
    console.log(
      "AVISO: conquistas elegíveis são apenas reportadas; nenhum XP é concedido.\n",
    );

    const [allUsers, allHistoryRows, alreadyUnlockedRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{ id_usuario: number; email: string; longest_streak: number }>
      >`
        SELECT id_usuario, email, longest_streak
        FROM usuario
        ORDER BY id_usuario ASC
      `,
      prisma.$queryRaw<Array<{ id_usuario: number; activity_date: Date }>>`
        SELECT id_usuario, activity_date
        FROM streak_history
        ORDER BY id_usuario ASC, activity_date ASC
      `,
      prisma.$queryRaw<Array<{ id_usuario: number; code: string }>>`
        SELECT ua.id_usuario, a.code
        FROM user_achievement ua
        JOIN achievement a ON a.id = ua.achievement_id
        WHERE a.code LIKE 'streak_%'
          AND ua.achievement_id IS NOT NULL
      `,
    ]);

    if (allUsers.length === 0) {
      console.log("Nenhum usuário encontrado.");
      return;
    }

    const datesByUser = new Map<number, string[]>();
    for (const row of allHistoryRows) {
      const uid = Number(row.id_usuario);
      if (!datesByUser.has(uid)) {
        datesByUser.set(uid, []);
      }
      datesByUser.get(uid)!.push(row.activity_date.toISOString().slice(0, 10));
    }

    const alreadyUnlocked = new Map<number, Set<string>>();
    for (const row of alreadyUnlockedRows) {
      const uid = Number(row.id_usuario);
      if (!alreadyUnlocked.has(uid)) {
        alreadyUnlocked.set(uid, new Set());
      }
      alreadyUnlocked.get(uid)!.add(row.code);
    }

    console.log(`Usuários totais encontrados: ${allUsers.length}\n`);

    let totalUpdated = 0;
    let totalUnchanged = 0;
    let totalEligible = 0;

    const rows: Array<{
      userId: number;
      email: string;
      historyDays: number;
      current: number;
      calculated: number;
      appliedValue: number;
      delta: number;
      eligibleAchievements: string[];
    }> = [];

    for (const user of allUsers) {
      const userId = Number(user.id_usuario);
      const sortedDates = datesByUser.get(userId) ?? [];
      const calculated = computeLongestStreak(sortedDates);
      const current = Number(user.longest_streak);
      const appliedValue = Math.max(current, calculated);
      const delta = appliedValue - current;

      const userUnlocked = alreadyUnlocked.get(userId) ?? new Set<string>();
      const eligibleAchievements = STREAK_ACHIEVEMENTS.filter(
        (a) =>
          appliedValue >= a.threshold &&
          !userUnlocked.has(a.code),
      ).map((a) => a.code);

      rows.push({
        userId,
        email: user.email,
        historyDays: sortedDates.length,
        current,
        calculated,
        appliedValue,
        delta,
        eligibleAchievements,
      });

      if (eligibleAchievements.length > 0) {
        totalEligible += eligibleAchievements.length;
      }

      if (delta > 0) {
        totalUpdated += 1;
        if (isApply) {
          await prisma.$executeRaw`
            UPDATE usuario
            SET longest_streak = ${appliedValue}
            WHERE id_usuario = ${userId}
              AND longest_streak < ${appliedValue}
          `;
        }
      } else {
        totalUnchanged += 1;
      }
    }

    console.log(
      "userId  | email                              | dias | antes | calc | depois | delta | conquistas streak_* elegíveis",
    );
    console.log(
      "--------|------------------------------------|------|-------|------|--------|-------|--------------------------------",
    );
    for (const r of rows) {
      const flag =
        r.delta > 0
          ? isApply
            ? "✓ ATUALIZADO"
            : "→ SERIA ATUALIZADO"
          : "mantido";
      const achievements =
        r.eligibleAchievements.length > 0
          ? `${r.eligibleAchievements.join(", ")}`
          : "-";
      const emailCol = r.email.substring(0, 34).padEnd(34);
      console.log(
        `${String(r.userId).padStart(7)} | ${emailCol} | ${String(r.historyDays).padStart(4)} | ${String(r.current).padStart(5)} | ${String(r.calculated).padStart(4)} | ${String(r.appliedValue).padStart(6)} | ${String(r.delta).padStart(5)} | ${achievements} (${flag})`,
      );
    }

    console.log("\nResumo:");
    console.log(`  Usuários analisados:                 ${rows.length}`);
    console.log(
      `  longestStreak desatualizado:         ${totalUpdated} ${isApply ? "(corrigidos)" : "(seriam corrigidos com --apply)"}`,
    );
    console.log(`  longestStreak mantido:               ${totalUnchanged}`);
    console.log(
      `  Conquistas streak_* elegíveis p/ desbloqueio: ${totalEligible} (apenas reportadas, sem conceder XP)`,
    );

    if (!isApply) {
      console.log(
        "\nNenhuma alteração gravada (dry-run). Para aplicar:\n  npx tsx --env-file=.env scripts/recalc-longest-streak.ts --apply",
      );
    } else {
      console.log(
        "\nRecálculo aplicado com sucesso. Nenhum XP foi concedido e nenhuma conquista foi inserida por este script.",
      );
      if (totalEligible > 0) {
        console.log(
          `\n⚠ ATENÇÃO: ${totalEligible} conquista(s) streak_* constam como elegíveis e permanecem sem XP retroativo.`,
        );
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Erro fatal no recálculo:", err);
  process.exit(1);
});
