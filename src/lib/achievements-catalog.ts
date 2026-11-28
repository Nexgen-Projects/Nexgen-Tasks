/**
 * Catálogo de conquistas. Puro (sem Prisma) para poder ser importado no cliente.
 * Para adicionar uma conquista: inclua um item aqui com um `code` novo e estável.
 * Desbloqueios são persistidos em `user_achievement` por src/lib/achievements.ts.
 */

export type AchievementMetrics = {
  /** Tarefas concluídas existentes (tarefas apagadas não contam) */
  completedTasks: number;
  longestStreak: number;
  level: number;
  /** Dias com atividade registrada (streak_history) */
  activeDays: number;
};

export type AchievementIcon = "check" | "flame" | "star" | "calendar" | "trophy";

export type AchievementDefinition = {
  code: string;
  title: string;
  description: string;
  icon: AchievementIcon;
  isUnlocked: (metrics: AchievementMetrics) => boolean;
};

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    code: "tasks_1",
    title: "Primeiro passo",
    description: "Conclua sua primeira tarefa.",
    icon: "check",
    isUnlocked: (m) => m.completedTasks >= 1,
  },
  {
    code: "tasks_10",
    title: "Pegando o ritmo",
    description: "Conclua 10 tarefas.",
    icon: "check",
    isUnlocked: (m) => m.completedTasks >= 10,
  },
  {
    code: "tasks_50",
    title: "Máquina de produtividade",
    description: "Conclua 50 tarefas.",
    icon: "trophy",
    isUnlocked: (m) => m.completedTasks >= 50,
  },
  {
    code: "tasks_100",
    title: "Centenário",
    description: "Conclua 100 tarefas.",
    icon: "trophy",
    isUnlocked: (m) => m.completedTasks >= 100,
  },
  {
    code: "streak_3",
    title: "Aquecendo",
    description: "Alcance um streak de 3 dias.",
    icon: "flame",
    isUnlocked: (m) => m.longestStreak >= 3,
  },
  {
    code: "streak_7",
    title: "Semana impecável",
    description: "Alcance um streak de 7 dias.",
    icon: "flame",
    isUnlocked: (m) => m.longestStreak >= 7,
  },
  {
    code: "streak_30",
    title: "Hábito formado",
    description: "Alcance um streak de 30 dias.",
    icon: "flame",
    isUnlocked: (m) => m.longestStreak >= 30,
  },
  {
    code: "level_2",
    title: "Subindo de nível",
    description: "Chegue ao nível 2.",
    icon: "star",
    isUnlocked: (m) => m.level >= 2,
  },
  {
    code: "level_5",
    title: "Veterano",
    description: "Chegue ao nível 5.",
    icon: "star",
    isUnlocked: (m) => m.level >= 5,
  },
  {
    code: "level_10",
    title: "Lenda Nexgen",
    description: "Chegue ao nível 10.",
    icon: "star",
    isUnlocked: (m) => m.level >= 10,
  },
  {
    code: "active_days_30",
    title: "Presença constante",
    description: "Tenha 30 dias com atividade.",
    icon: "calendar",
    isUnlocked: (m) => m.activeDays >= 30,
  },
];

const ACHIEVEMENTS_BY_CODE = new Map(ACHIEVEMENTS.map((a) => [a.code, a]));

export function getAchievement(code: string) {
  return ACHIEVEMENTS_BY_CODE.get(code) ?? null;
}

/** Forma serializável enviada ao cliente */
export type UnlockedAchievement = {
  code: string;
  title: string;
  description: string;
  icon: AchievementIcon;
  unlockedAt: string;
};
