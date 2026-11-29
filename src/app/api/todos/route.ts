import { NextResponse } from "next/server";
import { syncAchievements } from "@/lib/achievements";
import { COINS_PER_WEEKLY_TASK, creditCoins } from "@/lib/coins";
import {
  buildGamificationStats,
  applyTaskCompletionReward,
} from "@/lib/gamification";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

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

  const { title, description, priority, dueDate } = await req.json();

  if (!title?.trim()) {
    return NextResponse.json(
      { error: "Título é obrigatório" },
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
      data_prazo: dueDate ? new Date(dueDate) : null,
      estado_tarefa: "Pendente",
      ordem: nextOrdem,
      id_usuario,
    },
  });

  const unlockedAchievements = await syncAchievements(id_usuario).catch(
    () => [],
  );

  return NextResponse.json(
    {
      id: String(tarefa.id_tarefa),
      title: tarefa.titulo,
      description: tarefa.descricao,
      completed: false,
      priority: tarefa.prioridade,
      dueDate: tarefa.data_prazo?.toISOString() ?? null,
      order: tarefa.ordem,
      unlockedAchievements,
    },
    { status: 201 },
  );
}

export async function PUT(req: Request) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { id, completed, title, description, priority, dueDate } =
    await req.json();

  if (!id) {
    return NextResponse.json({ error: "ID é obrigatório" }, { status: 400 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = {};
  if (completed !== undefined) {
    data.estado_tarefa = completed ? "Finalizada" : "Pendente";
  }
  if (completed === false) data.data_conclusao = null;
  if (title !== undefined) data.titulo = title;
  if (description !== undefined) data.descricao = description;
  if (priority !== undefined) data.prioridade = priority;
  if (dueDate !== undefined) data.data_prazo = dueDate ? new Date(dueDate) : null;

  const existingTask =
    completed === true
      ? await prisma.tarefa.findFirst({
          where: { id_tarefa: Number(id), id_usuario },
          select: { estado_tarefa: true },
        })
      : null;

  // Registra o momento da conclusão só na transição Pendente -> Finalizada
  const justCompleted =
    completed === true &&
    Boolean(existingTask) &&
    existingTask?.estado_tarefa !== "Finalizada";

  if (justCompleted) {
    data.data_conclusao = new Date();
  }

  const result = await prisma.tarefa.updateMany({
    where: { id_tarefa: Number(id), id_usuario },
    data,
  });

  if (result.count === 0) {
    return NextResponse.json(
      { error: "Tarefa não encontrada" },
      { status: 404 },
    );
  }

  // Incrementa contador persistente na transição Pendente -> Finalizada (nunca decrementa ao reabrir)
  if (justCompleted) {
    await prisma.usuario.update({
      where: { id_usuario },
      data: { totalTasksCompleted: { increment: 1 } },
    });
  }

  let gamification = justCompleted
    ? await applyTaskCompletionReward(id_usuario, Number(id))
    : null;

  if (justCompleted) {
    const weeklySync = await prisma.weeklyTaskTodoSync.findUnique({
      where: { tarefaId: Number(id) },
      select: { weeklyTaskId: true, scheduledDate: true },
    });
    if (weeklySync) {
      const dateKey = weeklySync.scheduledDate.toISOString().slice(0, 10);
      await creditCoins(
        id_usuario,
        COINS_PER_WEEKLY_TASK,
        "weekly_task",
        `weekly:${weeklySync.weeklyTaskId}:${dateKey}:coins`,
        {
          referenceType: "weekly_task",
          referenceId: weeklySync.weeklyTaskId,
          description: "Tarefa semanal cumprida",
        },
      );
    }
  }

  const shouldSyncAchievements =
    justCompleted || dueDate !== undefined || completed !== undefined;
  const unlockedAchievements = shouldSyncAchievements
    ? await syncAchievements(id_usuario).catch(() => [])
    : [];

  // Se alguma conquista nova concedeu XP ou moedas bônus, atualiza os stats retornados ao cliente
  if (
    gamification &&
    (unlockedAchievements.some(
      (achievement) => achievement.xpReward > 0 || achievement.coinReward > 0,
    ) ||
      justCompleted)
  ) {
    const freshUser = await prisma.usuario.findUnique({
      where: { id_usuario },
      select: {
        streakCount: true,
        longestStreak: true,
        xpPoints: true,
        level: true,
        coins: true,
      },
    });
    if (freshUser) {
      gamification = buildGamificationStats(freshUser);
    }
  }

  return NextResponse.json({
    success: true,
    gamification,
    unlockedAchievements,
  });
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

  const unlockedAchievements = await syncAchievements(id_usuario).catch(
    () => [],
  );

  return NextResponse.json({ success: true, unlockedAchievements });
}
