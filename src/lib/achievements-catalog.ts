/**
 * Fonte única de verdade do catálogo de conquistas do Nexgen Tasks.
 * Puro (sem Prisma) para poder ser importado tanto no servidor (seed/motor/API)
 * quanto no cliente (ícones, labels e badges de raridade).
 *
 * Para adicionar uma nova conquista no futuro:
 * 1. Inclua uma entrada aqui com um `code` novo e estável (nunca reutilize codes).
 * 2. Registre o avaliador correspondente em `src/lib/achievements.ts`.
 * 3. Execute o seed idempotente (`prisma/seed-achievements.ts`).
 */

export const ACHIEVEMENT_CATEGORIES = [
  "tarefas",
  "constancia",
  "nivel",
  "produtividade",
  "backlog",
  "semanais",
  "ia",
  "loja",
  "secretas",
] as const;

export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  tarefas: "Tarefas",
  constancia: "Constância",
  nivel: "Nível",
  produtividade: "Produtividade",
  backlog: "Backlog",
  semanais: "Semanais",
  ia: "IA",
  loja: "Loja",
  secretas: "Secretas",
};

export const ACHIEVEMENT_RARITIES = [
  "comum",
  "rara",
  "epica",
  "lendaria",
] as const;

export type AchievementRarity = (typeof ACHIEVEMENT_RARITIES)[number];

export const ACHIEVEMENT_RARITY_LABELS: Record<AchievementRarity, string> = {
  comum: "Comum",
  rara: "Rara",
  epica: "Épica",
  lendaria: "Lendária",
};

export const XP_REWARD_BY_RARITY: Record<AchievementRarity, number> = {
  comum: 10,
  rara: 25,
  epica: 50,
  lendaria: 100,
};

export const COIN_REWARD_BY_RARITY: Record<AchievementRarity, number> = {
  comum: 10,
  rara: 25,
  epica: 60,
  lendaria: 150,
};

export type AchievementIcon =
  | "check"
  | "flame"
  | "star"
  | "calendar"
  | "trophy"
  | "Crown"
  | "Award"
  | "Bird"
  | "Flame"
  | "Sunrise"
  | "Moon"
  | "MoonStar"
  | "Zap"
  | "Sparkles"
  | "Clock"
  | "Siren"
  | "RotateCcw"
  | "CheckCheck"
  | "CalendarPlus"
  | "Target"
  | "CalendarCheck2"
  | "Repeat"
  | "BrainCircuit"
  | "ShoppingBag"
  | "Coins"
  | "PartyPopper"
  | "Ghost"
  | "Lock";

export type AchievementCatalogEntry = {
  code: string;
  name: string;
  description: string;
  category: AchievementCategory;
  icon: AchievementIcon;
  color: string | null;
  rarity: AchievementRarity;
  target: number;
  xpReward: number;
  coinReward: number;
  isSecret: boolean;
  sortOrder: number;
  isActive: boolean;
};

export const ACHIEVEMENT_CATALOG: AchievementCatalogEntry[] = [
  // ========== TAREFAS ==========
  {
    code: "tasks_1",
    name: "Primeiro passo",
    description: "Conclua sua primeira tarefa.",
    category: "tarefas",
    icon: "check",
    color: "emerald",
    rarity: "comum",
    target: 1,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 10,
    isActive: true,
  },
  {
    code: "tasks_10",
    name: "Pegando o ritmo",
    description: "Conclua 10 tarefas.",
    category: "tarefas",
    icon: "check",
    color: "emerald",
    rarity: "comum",
    target: 10,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 20,
    isActive: true,
  },
  {
    code: "tasks_50",
    name: "Máquina de produtividade",
    description: "Conclua 50 tarefas.",
    category: "tarefas",
    icon: "trophy",
    color: "sky",
    rarity: "rara",
    target: 50,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 30,
    isActive: true,
  },
  {
    code: "tasks_100",
    name: "Centenário",
    description: "Conclua 100 tarefas.",
    category: "tarefas",
    icon: "trophy",
    color: "purple",
    rarity: "epica",
    target: 100,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 40,
    isActive: true,
  },
  {
    code: "tasks_500",
    name: "Lenda das tarefas",
    description: "Conclua 500 tarefas e entre para a história.",
    category: "tarefas",
    icon: "Crown",
    color: "amber",
    rarity: "lendaria",
    target: 500,
    xpReward: XP_REWARD_BY_RARITY.lendaria,
    coinReward: COIN_REWARD_BY_RARITY.lendaria,
    isSecret: false,
    sortOrder: 50,
    isActive: true,
  },

  // ========== CONSTÂNCIA ==========
  {
    code: "streak_3",
    name: "Aquecendo",
    description: "Alcance um streak de 3 dias.",
    category: "constancia",
    icon: "flame",
    color: "orange",
    rarity: "comum",
    target: 3,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 60,
    isActive: true,
  },
  {
    code: "streak_7",
    name: "Semana impecável",
    description: "Alcance um streak de 7 dias.",
    category: "constancia",
    icon: "flame",
    color: "sky",
    rarity: "rara",
    target: 7,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 70,
    isActive: true,
  },
  {
    code: "streak_14",
    name: "Foco de aço",
    description: "Alcance um streak de 14 dias seguidos.",
    category: "constancia",
    icon: "Flame",
    color: "purple",
    rarity: "epica",
    target: 14,
    xpReward: XP_REWARD_BY_RARITY.epica,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 80,
    isActive: true,
  },
  {
    code: "streak_30",
    name: "Hábito formado",
    description: "Alcance um streak de 30 dias.",
    category: "constancia",
    icon: "flame",
    color: "purple",
    rarity: "epica",
    target: 30,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 90,
    isActive: true,
  },
  {
    code: "streak_100",
    name: "Inabalável",
    description: "Alcance um streak de 100 dias seguidos.",
    category: "constancia",
    icon: "Award",
    color: "amber",
    rarity: "lendaria",
    target: 100,
    xpReward: XP_REWARD_BY_RARITY.lendaria,
    coinReward: COIN_REWARD_BY_RARITY.lendaria,
    isSecret: false,
    sortOrder: 100,
    isActive: true,
  },
  {
    code: "phoenix",
    name: "Fênix",
    description: "Retome o ritmo após perder um streak de 7 ou mais dias.",
    category: "constancia",
    icon: "Bird",
    color: "sky",
    rarity: "rara",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 110,
    isActive: true,
  },
  {
    code: "active_days_30",
    name: "Presença constante",
    description: "Tenha 30 dias com atividade.",
    category: "constancia",
    icon: "calendar",
    color: "sky",
    rarity: "rara",
    target: 30,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 120,
    isActive: true,
  },

  // ========== NÍVEL ==========
  {
    code: "level_2",
    name: "Subindo de nível",
    description: "Chegue ao nível 2.",
    category: "nivel",
    icon: "star",
    color: "yellow",
    rarity: "comum",
    target: 2,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 130,
    isActive: true,
  },
  {
    code: "level_5",
    name: "Veterano",
    description: "Chegue ao nível 5.",
    category: "nivel",
    icon: "star",
    color: "sky",
    rarity: "rara",
    target: 5,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 140,
    isActive: true,
  },
  {
    code: "level_10",
    name: "Lenda Nexgen",
    description: "Chegue ao nível 10.",
    category: "nivel",
    icon: "star",
    color: "purple",
    rarity: "epica",
    target: 10,
    xpReward: 0,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 150,
    isActive: true,
  },
  {
    code: "level_25",
    name: "Mestre do Nexgen",
    description: "Chegue ao nível 25.",
    category: "nivel",
    icon: "Crown",
    color: "amber",
    rarity: "lendaria",
    target: 25,
    xpReward: XP_REWARD_BY_RARITY.lendaria,
    coinReward: COIN_REWARD_BY_RARITY.lendaria,
    isSecret: false,
    sortOrder: 160,
    isActive: true,
  },

  // ========== PRODUTIVIDADE ==========
  {
    code: "early_bird",
    name: "Madrugador",
    description: "Conclua uma tarefa antes das 7h da manhã.",
    category: "produtividade",
    icon: "Sunrise",
    color: "amber",
    rarity: "comum",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.comum,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 170,
    isActive: true,
  },
  {
    code: "night_owl",
    name: "Coruja noturna",
    description: "Conclua uma tarefa depois das 23h.",
    category: "produtividade",
    icon: "Moon",
    color: "indigo",
    rarity: "comum",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.comum,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 180,
    isActive: true,
  },
  {
    code: "combo_5",
    name: "Combo x5",
    description: "Conclua 5 tarefas no mesmo dia.",
    category: "produtividade",
    icon: "Zap",
    color: "sky",
    rarity: "rara",
    target: 5,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 190,
    isActive: true,
  },
  {
    code: "perfect_day",
    name: "Dia perfeito",
    description: "Conclua todas as tarefas do dia (mínimo 3).",
    category: "produtividade",
    icon: "Sparkles",
    color: "sky",
    rarity: "rara",
    target: 3,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 200,
    isActive: true,
  },
  {
    code: "on_time_10",
    name: "Pontual",
    description: "Conclua 10 tarefas dentro do prazo.",
    category: "produtividade",
    icon: "Clock",
    color: "sky",
    rarity: "rara",
    target: 10,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 210,
    isActive: true,
  },
  {
    code: "firefighter",
    name: "Bombeiro",
    description: "Conclua 10 tarefas urgentes.",
    category: "produtividade",
    icon: "Siren",
    color: "rose",
    rarity: "rara",
    target: 10,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 220,
    isActive: true,
  },
  {
    code: "redemption",
    name: "Redenção",
    description: "Conclua uma tarefa que estava atrasada há 30+ dias.",
    category: "produtividade",
    icon: "RotateCcw",
    color: "purple",
    rarity: "epica",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.epica,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 230,
    isActive: true,
  },
  {
    code: "clean_slate",
    name: "Caixa zerada",
    description: "Fique com 0 tarefas atrasadas após já ter tido 5 ou mais.",
    category: "produtividade",
    icon: "CheckCheck",
    color: "purple",
    rarity: "epica",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.epica,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 240,
    isActive: true,
  },
  {
    code: "planner",
    name: "Planejador",
    description: "Crie 5 tarefas com prazo de 7 ou mais dias à frente.",
    category: "produtividade",
    icon: "CalendarPlus",
    color: "emerald",
    rarity: "comum",
    target: 5,
    xpReward: XP_REWARD_BY_RARITY.comum,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 250,
    isActive: true,
  },

  // ========== BACKLOG ==========
  {
    code: "backlog_goal_done",
    name: "Sonho realizado",
    description: "Conclua uma meta do backlog.",
    category: "backlog",
    icon: "Target",
    color: "purple",
    rarity: "epica",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.epica,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 260,
    isActive: true,
  },

  // ========== SEMANAIS ==========
  {
    code: "weekly_goal_1",
    name: "Meta da semana",
    description: "Cumpra uma tarefa semanal da agenda.",
    category: "semanais",
    icon: "CalendarCheck2",
    color: "emerald",
    rarity: "comum",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.comum,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 270,
    isActive: true,
  },
  {
    code: "weekly_goal_8",
    name: "Consistência semanal",
    description: "Cumpra tarefas semanais em 8 semanas diferentes.",
    category: "semanais",
    icon: "Repeat",
    color: "purple",
    rarity: "epica",
    target: 8,
    xpReward: XP_REWARD_BY_RARITY.epica,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: false,
    sortOrder: 280,
    isActive: true,
  },

  // ========== IA ==========
  {
    code: "ai_first",
    name: "Oráculo consultado",
    description: 'Use "O que fazer agora?" pela 1ª vez.',
    category: "ia",
    icon: "Sparkles",
    color: "sky",
    rarity: "comum",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.comum,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 290,
    isActive: true,
  },
  {
    code: "ai_10",
    name: "Dupla dinâmica",
    description: "Use a sugestão da IA 10 vezes.",
    category: "ia",
    icon: "BrainCircuit",
    color: "sky",
    rarity: "rara",
    target: 10,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 300,
    isActive: true,
  },

  // ========== LOJA ==========
  {
    code: "shop_first",
    name: "Primeira compra",
    description: "Compre o 1º item na Loja.",
    category: "loja",
    icon: "ShoppingBag",
    color: "emerald",
    rarity: "comum",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.comum,
    coinReward: COIN_REWARD_BY_RARITY.comum,
    isSecret: false,
    sortOrder: 310,
    isActive: true,
  },
  {
    code: "shop_spend_500",
    name: "Gastador consciente",
    description: "Gaste 500 moedas na Loja no total.",
    category: "loja",
    icon: "Coins",
    color: "sky",
    rarity: "rara",
    target: 500,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: false,
    sortOrder: 320,
    isActive: true,
  },

  // ========== SECRETAS ==========
  {
    code: "new_year",
    name: "Ano novo, vida nova",
    description: "Conclua uma tarefa em 1º de janeiro.",
    category: "secretas",
    icon: "PartyPopper",
    color: "purple",
    rarity: "epica",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.epica,
    coinReward: COIN_REWARD_BY_RARITY.epica,
    isSecret: true,
    sortOrder: 330,
    isActive: true,
  },
  {
    code: "friday_13",
    name: "Sem superstição",
    description: "Conclua uma tarefa numa sexta-feira 13.",
    category: "secretas",
    icon: "Ghost",
    color: "sky",
    rarity: "rara",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: true,
    sortOrder: 340,
    isActive: true,
  },
  {
    code: "midnight",
    name: "Virando a noite",
    description: "Conclua uma tarefa entre 00h e 00h59.",
    category: "secretas",
    icon: "MoonStar",
    color: "sky",
    rarity: "rara",
    target: 1,
    xpReward: XP_REWARD_BY_RARITY.rara,
    coinReward: COIN_REWARD_BY_RARITY.rara,
    isSecret: true,
    sortOrder: 350,
    isActive: true,
  },
];

/** Forma serializável enviada ao cliente para notificações e resumo recente */
export type UnlockedAchievement = {
  id: string;
  code: string;
  name: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: AchievementIcon;
  color: string | null;
  rarity: AchievementRarity;
  xpReward: number;
  coinReward: number;
  unlockedAt: string;
};
