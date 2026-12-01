import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import webpush from "web-push";
import { syncAchievements } from "@/lib/achievements";
import { prisma } from "@/lib/prisma";
import { runStreakProtection } from "@/lib/streak-utils";
import {
  addDaysToDateKey,
  getTaskDeadlineReferenceKey,
  isTaskDeadlineReminderDue,
  resolveTaskTimeZone,
} from "@/lib/task-due-time";

export const runtime = "nodejs";

const AGENDA_LOOKAHEAD_MINUTES = 10;
const INACTIVITY_HOURS = 48;

function getBrasiliaDate(now = new Date()) {
  return new Date(
    now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }),
  );
}

function isCronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return true;
  }

  return req.headers.get("authorization") === `Bearer ${secret}`;
}

function getVapidConfig() {
  const subject = process.env.VAPID_EMAIL
    ? `mailto:${process.env.VAPID_EMAIL}`
    : process.env.VAPID_SUBJECT;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!subject || !publicKey || !privateKey) {
    return null;
  }

  return { subject, publicKey, privateKey };
}

function getDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTimeKey(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(value: string) {
  return value;
}

async function sendPushNotification({
  body,
  subscription,
  title,
  url = "/dashboard",
}: {
  body: string;
  subscription: string;
  title: string;
  url?: string;
}) {
  await webpush.sendNotification(
    JSON.parse(subscription),
    JSON.stringify({ title, body, url }),
  );
}

async function sendOnce({
  body,
  referenceKey,
  subscription,
  title,
  type,
  url,
  userId,
}: {
  body: string;
  referenceKey: string;
  subscription: string;
  title: string;
  type: string;
  url?: string;
  userId: number;
}) {
  try {
    await prisma.notificationDelivery.create({
      data: {
        userId,
        type,
        referenceKey,
      },
    });
  } catch {
    return false;
  }

  try {
    await sendPushNotification({ body, subscription, title, url });
    return true;
  } catch {
    await prisma.notificationDelivery.deleteMany({
      where: {
        userId,
        type,
        referenceKey,
      },
    });
    return false;
  }
}

async function handleAgendaReminders(now: Date) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const maxMinutes = nowMinutes + AGENDA_LOOKAHEAD_MINUTES;
  const todayKey = getDateKey(now);
  const users = await prisma.usuario.findMany({
    where: {
      pushSubscription: { not: null },
      notificationSettings: {
        agendaReminders: true,
      },
      weeklyTasks: {
        some: {
          dayOfWeek: now.getDay(),
        },
      },
    },
    select: {
      id_usuario: true,
      pushSubscription: true,
      weeklyTasks: {
        where: { dayOfWeek: now.getDay() },
        select: {
          id: true,
          title: true,
          startTime: true,
        },
      },
    },
  });

  let sent = 0;

  for (const user of users) {
    if (!user.pushSubscription) continue;

    const upcomingTasks = user.weeklyTasks.filter((task) => {
      const startMinutes = timeToMinutes(task.startTime);
      return startMinutes >= nowMinutes && startMinutes <= maxMinutes;
    });

    for (const task of upcomingTasks) {
      const didSend = await sendOnce({
        userId: user.id_usuario,
        subscription: user.pushSubscription,
        type: "AGENDA_REMINDER",
        referenceKey: `${todayKey}:${task.id}:${task.startTime}`,
        title: "Sua rotina ja vai comecar",
        body: `${task.title} inicia as ${formatTime(task.startTime)}.`,
        url: "/agenda",
      });

      if (didSend) sent += 1;
    }
  }

  return sent;
}

async function handleTaskDeadlines(now: Date) {
  const brasiliaNow = getBrasiliaDate(now);
  const todayKey = getDateKey(brasiliaNow);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  const tasks = await prisma.tarefa.findMany({
    where: {
      estado_tarefa: { not: "Finalizada" },
      data_prazo: {
        gte: new Date(`${yesterdayKey}T00:00:00.000Z`),
        lte: new Date(`${tomorrowKey}T23:59:59.999Z`),
      },
      usuario: {
        pushSubscription: { not: null },
        notificationSettings: {
          taskDeadlines: true,
        },
      },
    },
    select: {
      id_tarefa: true,
      titulo: true,
      data_prazo: true,
      horaVencimento: true,
      usuario: {
        select: {
          id_usuario: true,
          pushSubscription: true,
          timezone: true,
        },
      },
    },
  });

  let sent = 0;

  for (const task of tasks) {
    if (!task.usuario.pushSubscription || !task.data_prazo) continue;

    const deadlineKey = task.data_prazo.toISOString().split("T")[0];
    const dueTime = task.horaVencimento;

    if (dueTime) {
      const isDue = isTaskDeadlineReminderDue({
        dueDate: deadlineKey,
        dueTime,
        now,
        timeZone: resolveTaskTimeZone(task.usuario.timezone),
      });

      if (!isDue) continue;
    } else if (deadlineKey !== todayKey && deadlineKey !== tomorrowKey) {
      continue;
    }

    const didSend = await sendOnce({
      userId: task.usuario.id_usuario,
      subscription: task.usuario.pushSubscription,
      type: "TASK_DEADLINE",
      referenceKey: getTaskDeadlineReferenceKey({
        taskId: task.id_tarefa,
        dueDate: deadlineKey,
        dueTime,
      }),
      title: "Prazo chegando",
      body: dueTime
        ? `${task.titulo} vence às ${dueTime}.`
        : `${task.titulo} vence em breve.`,
      url: "/tasks",
    });

    if (didSend) sent += 1;
  }

  return sent;
}

async function generateInactivityMessage(backlogGoals: { title: string }[]) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return "Seu backlog esta esperando voce.";
  }

  const modelName =
    process.env.GEMINI_INACTIVITY_MODEL ??
    process.env.GEMINI_MODEL ??
    "gemini-2.5-flash";
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 40,
    },
  });
  const result = await model.generateContent(`
O usuario esta ha 2 dias sem abrir o app.
Olhe o backlog dele: ${JSON.stringify(backlogGoals)}.
Crie uma notificacao push curta, espirituosa e direta de ate 40 caracteres chamando ele de volta para a acao.
Responda apenas a frase, sem aspas.
`);

  return result.response.text().trim().slice(0, 40);
}

async function handleInactivityAlerts(now: Date) {
  const cutoff = new Date(now.getTime() - INACTIVITY_HOURS * 60 * 60 * 1000);
  const todayKey = getDateKey(now);
  const users = await prisma.usuario.findMany({
    where: {
      pushSubscription: { not: null },
      notificationSettings: {
        aiInactivityAlerts: true,
      },
      OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: cutoff } }],
    },
    select: {
      id_usuario: true,
      pushSubscription: true,
      backlogGoals: {
        where: {
          status: { in: ["NOT_STARTED", "IN_PROGRESS"] },
        },
        select: {
          title: true,
        },
        take: 8,
      },
    },
  });

  let sent = 0;

  for (const user of users) {
    if (!user.pushSubscription) continue;

    const message = await generateInactivityMessage(user.backlogGoals);
    const didSend = await sendOnce({
      userId: user.id_usuario,
      subscription: user.pushSubscription,
      type: "AI_INACTIVITY",
      referenceKey: todayKey,
      title: "Nexgen Tasks",
      body: message || "Seu backlog esta esperando voce.",
      url: "/backlog",
    });

    if (didSend) sent += 1;
  }

  return sent;
}

async function handleStreakProtection(now: Date) {
  return runStreakProtection(
    {
      findCandidateUsers: () =>
        prisma.usuario.findMany({
          where: {
            streakCount: { gt: 0 },
          },
          select: {
            id_usuario: true,
            streakCount: true,
            longestStreak: true,
            streakShields: true,
            streakFrozenUntil: true,
          },
        }),
      hasHistoryForDate: async (userId, date) => {
        const existingRecord = await prisma.streakHistory.findUnique({
          where: {
            userId_activityDate: {
              userId,
              activityDate: date,
            },
          },
          select: { id: true },
        });
        return Boolean(existingRecord);
      },
      createProtectedHistoryFreeze: async (userId, date) => {
        await prisma.streakHistory.create({
          data: {
            userId,
            activityDate: date,
            xpEarned: 0,
            protected: true,
          },
        });
      },
      consumeShieldAndCreateProtectedHistory: async (userId, date) => {
        await prisma.$transaction([
          prisma.usuario.update({
            where: { id_usuario: userId },
            data: { streakShields: { decrement: 1 } },
          }),
          prisma.streakHistory.create({
            data: {
              userId,
              activityDate: date,
              xpEarned: 0,
              protected: true,
            },
          }),
        ]);
      },
      getSortedHistoryDateKeys: async (userId) => {
        const historyRows = await prisma.streakHistory.findMany({
          where: { userId },
          select: { activityDate: true },
          orderBy: { activityDate: "asc" },
        });
        return historyRows.map((r) =>
          r.activityDate.toISOString().slice(0, 10),
        );
      },
      updateLongestStreak: async (userId, longestStreak) => {
        await prisma.usuario.update({
          where: { id_usuario: userId },
          data: { longestStreak },
        });
      },
      resetStreakCount: async (userId, lostStreakCount, missedDate) => {
        const missedDayKey = missedDate.toISOString().slice(0, 10);

        // Condicional: se o usuário restaurou a ofensiva ou concluiu tarefa
        // enquanto o cron rodava, nada é sobrescrito.
        await prisma.$executeRaw`
          UPDATE "usuario"
          SET
            "streak_count" = 0,
            "previous_streak" = ${lostStreakCount},
            "streak_broken_at" = now()
          WHERE "id_usuario" = ${userId}
            AND "streak_count" = ${lostStreakCount}
            AND NOT EXISTS (
              SELECT 1
              FROM "streak_history"
              WHERE "id_usuario" = ${userId}
                AND "activity_date" = ${missedDayKey}::date
            )
        `;
      },
      syncAchievementsForUser: async (userId) => {
        await syncAchievements(userId).catch((err) => {
          console.error(
            `[cron] Falha ao sincronizar conquistas para userId=${userId}:`,
            err,
          );
        });
      },
    },
    now,
  );
}

async function runNotificationCron(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  }

  const vapidConfig = getVapidConfig();

  if (!vapidConfig) {
    return NextResponse.json(
      { error: "Variaveis VAPID nao configuradas" },
      { status: 500 },
    );
  }

  webpush.setVapidDetails(
    vapidConfig.subject,
    vapidConfig.publicKey,
    vapidConfig.privateKey,
  );

  const now = new Date();
  const brasiliaNow = getBrasiliaDate(now);
  const [agendaSent, deadlineSent, inactivitySent, streakProtection] =
    await Promise.all([
      handleAgendaReminders(brasiliaNow),
      handleTaskDeadlines(now),
      handleInactivityAlerts(brasiliaNow),
      handleStreakProtection(brasiliaNow),
    ]);

  return NextResponse.json({
    success: true,
    checkedAt: `${getDateKey(brasiliaNow)} ${getTimeKey(brasiliaNow)}`,
    sent: {
      agendaReminders: agendaSent,
      taskDeadlines: deadlineSent,
      aiInactivityAlerts: inactivitySent,
    },
    streakProtection,
  });
}

export async function GET(req: Request) {
  return runNotificationCron(req);
}

export async function POST(req: Request) {
  return runNotificationCron(req);
}
