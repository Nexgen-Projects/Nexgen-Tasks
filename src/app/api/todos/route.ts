import { NextResponse } from "next/server";
import { syncAchievements, syncAchievementsInTx } from "@/lib/achievements";
import { COINS_PER_WEEKLY_TASK, creditCoinsInTx } from "@/lib/coins";
import {
  applyTaskCompletionRewardInTx,
  buildGamificationStats,
} from "@/lib/gamification";
import { executeTodoUpdateWithStore } from "@/lib/task-reward-engine";
import { prisma } from "@/lib/prisma";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "@/lib/prisma-transaction";
import { getUsuarioId } from "@/lib/usuario";
import {
  normalizeDueDateInput,
  normalizeDueTimeInput,
  TodoDueValidationError,
} from "@/lib/task-due-time";

// Conclusão de tarefa passa por transação interativa longa (gamificação +
// conquistas). O limite padrão de 10 s na Vercel não comporta a folga de 15 s
// do Prisma; 30 s cobre os dois lados.
export const maxDuration = 30;

export async function GET() {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const tarefas = await prisma.tarefa.findMany({
    where: { id_usuario },
    orderBy: [{ ordem: "asc" }],
  });

  const todos = tarefas.map((t) => ({
    id: String(t.id_tarefa),
    title: t.titulo,
    description: t.descricao,
    completed: t.estado_tarefa === "Finalizada",
    priority: t.prioridade,
    dueDate: t.data_prazo ? t.data_prazo.toISOString().split("T")[0] : null,
    dueTime: t.horaVencimento,
    order: t.ordem,
    createdAt: t.createdAt ? t.createdAt.toISOString() : "",
  }));

  return NextResponse.json(todos);
}

export async function POST(req: Request) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { title, description, priority, dueDate, dueTime } = await req.json();

  if (!title?.trim()) {
    return NextResponse.json(
      { error: "Título é obrigatório" },
      { status: 400 },
    );
  }

  let normalizedDueDate: Date | null | undefined;
  let normalizedDueTime: string | null | undefined;

  try {
    normalizedDueDate = normalizeDueDateInput(dueDate);
    normalizedDueTime = normalizeDueTimeInput(dueTime);
  } catch (error) {
    if (error instanceof TodoDueValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }

  if (normalizedDueTime && !normalizedDueDate) {
    return NextResponse.json(
      { error: "Informe também a data do prazo" },
      { status: 400 },
    );
  }

  const maxOrdem = await prisma.tarefa.aggregate({
    where: { id_usuario },
    _max: { ordem: true },
  });
  const nextOrdem = (maxOrdem._max.ordem ?? -1) + 1;

  const tarefa = await prisma.tarefa.create({
    data: {
      titulo: title,
      descricao: description || null,
      prioridade: priority || "Normal",
      data_prazo: normalizedDueDate ?? null,
      horaVencimento: normalizedDueTime ?? null,
      estado_tarefa: "Pendente",
      ordem: nextOrdem,
      id_usuario,
    },
  });

  const { unlockedAchievements, newlyUnlockedThemes } = await syncAchievements(
    id_usuario,
  ).catch(() => ({
    unlockedAchievements: [],
    newlyUnlockedThemes: [],
  }));

  return NextResponse.json(
    {
      id: String(tarefa.id_tarefa),
      title: tarefa.titulo,
      description: tarefa.descricao,
      completed: false,
      priority: tarefa.prioridade,
      dueDate: tarefa.data_prazo?.toISOString().slice(0, 10) ?? null,
      dueTime: tarefa.horaVencimento,
      order: tarefa.ordem,
      createdAt: tarefa.createdAt ? tarefa.createdAt.toISOString() : "",
      unlockedAchievements,
      newlyUnlockedThemes,
    },
    { status: 201 },
  );
}

export async function PUT(req: Request) {
  let id_usuario: number | null = null;
  let taskId: number | null = null;

  try {
    id_usuario = await getUsuarioId();
    if (!id_usuario) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id, completed, title, description, priority, dueDate, dueTime } =
      await req.json();

    if (!id) {
      return NextResponse.json({ error: "ID é obrigatório" }, { status: 400 });
    }

    const parsedTaskId = Number(id);
    if (!Number.isInteger(parsedTaskId) || parsedTaskId <= 0) {
      return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    }
    taskId = parsedTaskId;

    const result = await executeTodoUpdateWithStore(
      {
        withTransaction: (fn) =>
          prisma.$transaction(
            async (tx) =>
              fn({
                findTaskForUpdate: async (uid, tid) => {
                  const rows = await tx.$queryRaw<
                    Array<{
                      estado_tarefa: string;
                      rewarded_at: Date | null;
                      data_prazo: Date | null;
                    }>
                  >`
                    SELECT "estado_tarefa", "rewarded_at", "data_prazo"
                    FROM "tarefa"
                    WHERE "id_tarefa" = ${tid}
                      AND "id_usuario" = ${uid}
                    FOR UPDATE
                  `;
                  return rows[0]
                    ? {
                        estado_tarefa: rows[0].estado_tarefa,
                        rewardedAt: rows[0].rewarded_at,
                        dataPrazo: rows[0].data_prazo,
                      }
                    : null;
                },
                updateTaskFields: async (uid, tid, data) => {
                  await tx.tarefa.updateMany({
                    where: { id_tarefa: tid, id_usuario: uid },
                    data,
                  });
                },
                claimFirstCompletionReward: async (uid, tid) => {
                  const affected = await tx.$executeRaw`
                    UPDATE "tarefa"
                    SET "rewarded_at" = NOW()
                    WHERE "id_tarefa" = ${tid}
                      AND "id_usuario" = ${uid}
                      AND "rewarded_at" IS NULL
                  `;
                  return Number(affected) === 1;
                },
                incrementTotalTasksCompleted: async (uid) => {
                  await tx.usuario.update({
                    where: { id_usuario: uid },
                    data: { totalTasksCompleted: { increment: 1 } },
                  });
                },
                applyTaskCompletionReward: (uid, tid) =>
                  applyTaskCompletionRewardInTx(tx, uid, tid),
                getWeeklySync: (tid) =>
                  tx.weeklyTaskTodoSync.findUnique({
                    where: { tarefaId: tid },
                    select: { weeklyTaskId: true, scheduledDate: true },
                  }),
                creditWeeklyTaskCoins: async (uid, weeklyTaskId, dateKey) => {
                  const beforeUser = await tx.usuario.findUnique({
                    where: { id_usuario: uid },
                    select: { coins: true },
                  });
                  const before = beforeUser?.coins ?? 0;
                  const after = await creditCoinsInTx(
                    tx,
                    uid,
                    COINS_PER_WEEKLY_TASK,
                    "weekly_task",
                    `weekly:${weeklyTaskId}:${dateKey}:coins`,
                    {
                      referenceType: "weekly_task",
                      referenceId: weeklyTaskId,
                      description: "Tarefa semanal cumprida",
                    },
                  );
                  return Math.max(0, after - before);
                },
                syncAchievements: (uid) => syncAchievementsInTx(tx, uid),
                getFreshStats: async (uid) => {
                  const freshUser = await tx.usuario.findUnique({
                    where: { id_usuario: uid },
                    select: {
                      streakCount: true,
                      longestStreak: true,
                      xpPoints: true,
                      level: true,
                      coins: true,
                    },
                  });
                  return freshUser ? buildGamificationStats(freshUser) : null;
                },
              }),
            INTERACTIVE_TRANSACTION_OPTIONS,
          ),
      },
      id_usuario,
      { id: taskId, completed, title, description, priority, dueDate, dueTime },
    );

    if (!result.found) {
      return NextResponse.json(
        { error: "Tarefa não encontrada" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      rewardGranted: result.rewardGranted,
      xpEarned: result.xpEarned,
      coinsEarned: result.coinsEarned,
      gamification: result.gamification,
      unlockedAchievements: result.unlockedAchievements,
      newlyUnlockedThemes: result.newlyUnlockedThemes,
    });
  } catch (error) {
    if (error instanceof TodoDueValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // P2028 (transação expirada), queda de rede ou qualquer falha inesperada:
    // registra no servidor e devolve JSON para o cliente exibir o erro e
    // reverter o estado otimista, em vez de uma resposta vazia.
    console.error("[PUT /api/todos] falha ao atualizar tarefa", {
      id_usuario,
      taskId,
      error,
    });

    return NextResponse.json(
      { error: "Não foi possível atualizar a tarefa. Tente novamente." },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { id } = await req.json();

  await prisma.tarefa.deleteMany({
    where: { id_tarefa: Number(id), id_usuario },
  });

  const { unlockedAchievements, newlyUnlockedThemes } = await syncAchievements(
    id_usuario,
  ).catch(() => ({
    unlockedAchievements: [],
    newlyUnlockedThemes: [],
  }));

  return NextResponse.json({
    success: true,
    unlockedAchievements,
    newlyUnlockedThemes,
  });
}
