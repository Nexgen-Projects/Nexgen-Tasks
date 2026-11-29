import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { syncAchievements } from "@/lib/achievements";
import type { RecommendationResponse } from "@/lib/recommendation";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";
import { cookies } from "next/headers";

export const runtime = "nodejs";

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createDateOnly(dateKey: string) {
  return new Date(`${dateKey}T12:00:00.000Z`);
}

function stripJsonFence(value: string) {
  return value
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function normalizeRecommendation(data: unknown): RecommendationResponse {
  if (!data || typeof data !== "object") {
    throw new Error("Resposta invalida da IA");
  }

  const payload = data as Record<string, unknown>;
  const saudacao =
    typeof payload.saudacao === "string" && payload.saudacao.trim()
      ? payload.saudacao.trim()
      : "Aqui vai um proximo passo inteligente para hoje.";
  const recomendacoes = Array.isArray(payload.recomendacoes)
    ? payload.recomendacoes
        .map((item) => {
          if (!item || typeof item !== "object") return null;

          const recommendation = item as Record<string, unknown>;
          const titulo =
            typeof recommendation.titulo === "string"
              ? recommendation.titulo.trim()
              : "";
          const motivo =
            typeof recommendation.motivo === "string"
              ? recommendation.motivo.trim()
              : "";
          const tempoEstimado =
            typeof recommendation.tempoEstimado === "string"
              ? recommendation.tempoEstimado.trim()
              : "";

          if (!titulo || !motivo || !tempoEstimado) return null;

          return { titulo, motivo, tempoEstimado };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .slice(0, 3)
    : [];

  return {
    saudacao,
    recomendacoes,
  };
}

export async function GET() {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY nao configurada" },
      { status: 500 },
    );
  }

  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const todayDate = createDateOnly(todayKey);
  const dayOfWeek = today.getDay();

  const [tasksToday, weeklyTasksToday, activeBacklogGoals, userProfile] =
    await Promise.all([
      prisma.tarefa.findMany({
        where: {
          id_usuario: userId,
          data_prazo: todayDate,
          estado_tarefa: { not: "Finalizada" },
        },
        orderBy: [{ prioridade: "asc" }, { ordem: "asc" }],
        select: {
          titulo: true,
          descricao: true,
          prioridade: true,
          estado_tarefa: true,
        },
      }),
      prisma.weeklyTask.findMany({
        where: {
          userId,
          dayOfWeek,
        },
        orderBy: [{ startTime: "asc" }],
        select: {
          title: true,
          startTime: true,
          endTime: true,
          category: true,
        },
      }),
      prisma.backlogGoal.findMany({
        where: {
          userId,
          status: { in: ["NOT_STARTED", "IN_PROGRESS"] },
        },
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        select: {
          title: true,
          description: true,
          category: true,
          status: true,
          priority: true,
        },
      }),
      prisma.usuario.findUnique({
        where: { id_usuario: userId },
        select: {
          advancedAiUses: true,
          freeAiQueriesUsedToday: true,
          purchasedAiQueries: true,
          lastAiQueryAt: true,
          role: true,
        },
      }),
    ]);

  const shouldResetDailyCounter =
    !userProfile?.lastAiQueryAt ||
    getLocalDateKey(new Date(userProfile.lastAiQueryAt)) !== todayKey;
  const freeAiQueriesUsedToday = shouldResetDailyCounter
    ? 0
    : (userProfile?.freeAiQueriesUsedToday ?? 0);
  const purchasedAiQueries = userProfile?.purchasedAiQueries ?? 0;

  // if user is admin, bypass daily limit entirely (role synced on Usuario)
  const adminModeCookie =
    (await cookies()).get("admin_mode_enabled")?.value === "true";
  const isAdmin = userProfile?.role === "USER_ADMIN" && adminModeCookie;

  if (!isAdmin && freeAiQueriesUsedToday >= 1 && purchasedAiQueries <= 0) {
    return NextResponse.json(
      {
        error:
          "Limite diÃ¡rio de consultas gratuitas atingido. Compre consultas extras na loja para continuar.",
      },
      { status: 429 },
    );
  }

  const nextFreeAiQueriesUsedToday =
    freeAiQueriesUsedToday >= 1
      ? freeAiQueriesUsedToday
      : freeAiQueriesUsedToday + 1;
  const nextPurchasedAiQueries =
    freeAiQueriesUsedToday >= 1 && purchasedAiQueries > 0
      ? purchasedAiQueries - 1
      : purchasedAiQueries;

  const advancedAnalysisEnabled =
    (userProfile?.advancedAiUses ?? 0) > 0 || purchasedAiQueries > 0;

  const prompt = `
Voce e um Mentor de Produtividade do Nexgen Tasks.
Analise o dia do usuario e recomende 2 a 3 acoes concretas.

Regras obrigatorias:

Formato exato:
{
  "saudacao": "Uma frase motivacional curta baseada no momento do dia",
  "recomendacoes": [
    { "titulo": "O que fazer", "motivo": "Por que focar nisso agora", "tempoEstimado": "Ex: 45 min" }
  ]
}

Contexto:
${JSON.stringify(
  {
    dataAtual: todayKey,
    horaAtual: today.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    tarefasPendentesHoje: tasksToday,
    rotinaFixaHoje: weeklyTasksToday,
    objetivosAtivosBacklog: activeBacklogGoals,
  },
  null,
  2,
)}
`;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.4,
      },
    });
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = JSON.parse(stripJsonFence(text)) as unknown;
    const normalized = normalizeRecommendation(parsed);
    const lastAiResponse = JSON.parse(JSON.stringify(normalized));

    // if admin, don't update daily counters/consume purchased queries
    if (!isAdmin) {
      await prisma.usuario.update({
        where: { id_usuario: userId },
        data: {
          freeAiQueriesUsedToday: nextFreeAiQueriesUsedToday,
          purchasedAiQueries: nextPurchasedAiQueries,
          lastAiQueryAt: today,
          lastAiResponse,
          totalAiQueries: { increment: 1 },
        },
      });
    } else {
      await prisma.usuario.update({
        where: { id_usuario: userId },
        data: {
          totalAiQueries: { increment: 1 },
        },
      });
    }

    const { unlockedAchievements, newlyUnlockedThemes } = await syncAchievements(
      userId,
    ).catch(() => ({
      unlockedAchievements: [],
      newlyUnlockedThemes: [],
    }));

    return NextResponse.json({
      ...normalized,
      unlockedAchievements,
      newlyUnlockedThemes,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Nao foi possivel gerar recomendacoes agora",
      },
      { status: 500 },
    );
  }
}
