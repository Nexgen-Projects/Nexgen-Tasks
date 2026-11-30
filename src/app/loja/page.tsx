"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BrainCircuit,
  Coins,
  Eye,
  Lock,
  Menu,
  MoonStar,
  Shield,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  User,
  X,
} from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  equipTheme,
  purchaseAdvancedAi,
  purchaseStreakFreeze,
} from "./actions";
import NexgenLogo from "@/components/NexgenLogo";
import Sidebar from "@/components/Sidebar";
import {
  notifyUnlockedAchievements,
  notifyUnlockedThemes,
} from "@/lib/achievement-celebration";
import type { UnlockedAchievement } from "@/lib/achievements-catalog";
import {
  canPreviewTheme,
  isThemeUnlocked,
  THEME_CATALOG,
  type ThemeCatalogEntry,
  type ThemeId,
} from "@/lib/themes";
import { useSession } from "next-auth/react";

const SHOP_ITEM_COST = 500;

interface UserShopState {
  coins: number;
  streakShields: number;
  level: number;
  streakFrozenUntil: string | null;
  xpMultiplierExpiresAt: string | null;
  unlockedThemes: string[];
  currentTheme: string | null;
  purchasedAiQueries: number;
  isAdmin?: boolean;
}

async function fetchShopState() {
  const res = await fetch("/api/gamification");
  if (!res.ok) {
    throw new Error("Falha ao carregar o saldo de moedas");
  }

  const data = await res.json();
  return {
    coins: Number(data.coins ?? 0),
    streakShields: Number(data.streakShields ?? 0),
    level: Number(data.level ?? 1),
    streakFrozenUntil: data.streakFrozenUntil ?? null,
    xpMultiplierExpiresAt: data.xpMultiplierExpiresAt ?? null,
    unlockedThemes: Array.isArray(data.unlockedThemes)
      ? data.unlockedThemes
      : [],
    currentTheme: data.currentTheme ?? null,
    purchasedAiQueries: Number(
      data.purchasedAiQueries ?? data.advancedAiUses ?? 0,
    ),
    isAdmin: Boolean(data.isAdmin ?? false),
  } as UserShopState;
}

async function syncSidebarStats() {
  try {
    const res = await fetch("/api/gamification");
    if (!res.ok) return;
    const data = await res.json();
    window.dispatchEvent(new CustomEvent("gamification:update", { detail: data }));
  } catch {
    // ignore
  }
}

async function buyShieldAction(purchaseUuid: string) {
  const res = await fetch("/api/loja", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item: "streak-shield", purchaseUuid }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Não foi possível concluir a compra");
  }

  return data as {
    success: true;
    item: string;
    coins: number;
    streakShields: number;
    unlockedAchievements?: UnlockedAchievement[];
    newlyUnlockedThemes?: ThemeCatalogEntry[];
  };
}

async function buyXpMultiplierAction(purchaseUuid: string) {
  const res = await fetch("/api/loja/buy-xp-multiplier", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ purchaseUuid }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Não foi possível ativar o multiplicador");
  }

  return data as {
    success: true;
    coins: number;
    level: number;
    xpMultiplierExpiresAt: string | null;
    unlockedAchievements?: UnlockedAchievement[];
    newlyUnlockedThemes?: ThemeCatalogEntry[];
  };
}

export default function LojaPage() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [state, setState] = useState<UserShopState>({
    coins: 0,
    streakShields: 0,
    level: 1,
    streakFrozenUntil: null,
    xpMultiplierExpiresAt: null,
    unlockedThemes: [],
    currentTheme: null,
    purchasedAiQueries: 0,
    isAdmin: false,
  });
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);
  const [buyingMultiplier, setBuyingMultiplier] = useState(false);
  const [equippingTheme, setEquippingTheme] = useState(false);
  const [buyingFreeze, setBuyingFreeze] = useState(false);
  const [buyingAdvancedAi, setBuyingAdvancedAi] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<ThemeId | null>(null);
  const [showSidebar, setShowSidebar] = useState(false);
  const { data: session } = useSession();

  useEffect(() => {
    void (async () => {
      try {
        const shopState = await fetchShopState();
        setState(shopState);
      } catch {
        toast.error("Não foi possível carregar a loja");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const isXpMultiplierActive = useMemo(() => {
    return Boolean(
      state.xpMultiplierExpiresAt &&
      new Date(state.xpMultiplierExpiresAt) > new Date(),
    );
  }, [state.xpMultiplierExpiresAt]);

  const isStreakFrozen = useMemo(() => {
    return Boolean(
      state.streakFrozenUntil && new Date(state.streakFrozenUntil) > new Date(),
    );
  }, [state.streakFrozenUntil]);

  const activePreviewTheme =
    previewTheme && canPreviewTheme(previewTheme, state) ? previewTheme : null;
  const previewThemeClass = activePreviewTheme
    ? `theme-${activePreviewTheme}`
    : "";

  async function handleBuyShield() {
    if (!state.isAdmin && state.coins < SHOP_ITEM_COST) {
      toast.error("Você não tem moedas suficientes para este item");
      return;
    }

    setBuying(true);
    try {
      const purchaseUuid = crypto.randomUUID();
      const result = await buyShieldAction(purchaseUuid);
      setState((prev) => ({
        ...prev,
        coins: result.coins ?? prev.coins,
        streakShields: result.streakShields ?? prev.streakShields,
      }));
      toast.success("Escudo de Streak comprado com sucesso!");
      notifyUnlockedAchievements(result.unlockedAchievements);
      notifyUnlockedThemes(result.newlyUnlockedThemes);
      void syncSidebarStats();
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erro ao comprar item",
      );
    } finally {
      setBuying(false);
    }
  }

  async function handleBuyXpMultiplier() {
    if (!state.isAdmin && state.level < 2) {
      toast.error("O multiplicador desbloqueia a partir do nível 2");
      return;
    }

    setBuyingMultiplier(true);
    try {
      const purchaseUuid = crypto.randomUUID();
      const result = await buyXpMultiplierAction(purchaseUuid);
      setState((prev) => ({
        ...prev,
        coins: result.coins ?? prev.coins,
        level: result.level ?? prev.level,
        xpMultiplierExpiresAt:
          result.xpMultiplierExpiresAt ?? prev.xpMultiplierExpiresAt,
      }));
      toast.success("Multiplicador de recompensas ativado por 24 horas");
      notifyUnlockedAchievements(result.unlockedAchievements);
      notifyUnlockedThemes(result.newlyUnlockedThemes);
      void syncSidebarStats();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erro ao ativar multiplicador",
      );
    } finally {
      setBuyingMultiplier(false);
    }
  }

  async function handleEquipTheme(theme: ThemeId) {
    if (!isThemeUnlocked(theme, state)) return;

    setEquippingTheme(true);
    try {
      const result = await equipTheme(theme);
      if (!result.success) {
        toast.error(result.error ?? "Erro ao equipar tema");
        return;
      }

      setState((prev) => ({
        ...prev,
        currentTheme: result.currentTheme ?? prev.currentTheme,
      }));
      setTheme(
        theme === "default"
          ? resolvedTheme === "dark"
            ? "dark"
            : "default"
          : theme,
      );
      const themeName =
        THEME_CATALOG.find((entry) => entry.id === theme)?.name ?? "Padrão";
      toast.success(`Tema ${themeName} equipado`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erro ao equipar tema",
      );
    } finally {
      setEquippingTheme(false);
    }
  }

  async function handleBuyFreeze() {
    setBuyingFreeze(true);
    try {
      const purchaseUuid = crypto.randomUUID();
      const result = await purchaseStreakFreeze(purchaseUuid);
      if (!result.success) {
        throw new Error(result.error);
      }
      setState((prev) => ({
        ...prev,
        coins: result.coins ?? prev.coins,
        streakFrozenUntil: result.streakFrozenUntil
          ? new Date(result.streakFrozenUntil).toISOString()
          : null,
      }));
      toast.success("Congelador de Streak ativado por 7 dias");
      notifyUnlockedAchievements(result.unlockedAchievements);
      notifyUnlockedThemes(result.newlyUnlockedThemes);
      void syncSidebarStats();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erro ao ativar congelador",
      );
    } finally {
      setBuyingFreeze(false);
    }
  }

  async function handleBuyAdvancedAi() {
    setBuyingAdvancedAi(true);
    try {
      const purchaseUuid = crypto.randomUUID();
      const result = await purchaseAdvancedAi(purchaseUuid);
      if (!result.success) {
        throw new Error(result.error);
      }
      setState((prev) => ({
        ...prev,
        coins: result.coins ?? prev.coins,
        purchasedAiQueries:
          result.purchasedAiQueries ?? prev.purchasedAiQueries,
      }));
      toast.success("Análise Avançada da IA liberada");
      notifyUnlockedAchievements(result.unlockedAchievements);
      notifyUnlockedThemes(result.newlyUnlockedThemes);
      void syncSidebarStats();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Erro ao adquirir análise avançada",
      );
    } finally {
      setBuyingAdvancedAi(false);
    }
  }

  return (
    <>
      {previewThemeClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm">
          <div
            className={`w-full max-w-3xl rounded-[28px] border border-white/20 bg-(--bgcard) p-5 shadow-2xl ${previewThemeClass}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-(--subText)">
                  Preview
                </p>
                <h3 className="mt-2 text-xl font-bold text-(--text)">
                  {themeLabel(activePreviewTheme)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTheme(null)}
                aria-label="Fechar preview do tema"
                className="rounded-full p-2 text-(--subText) transition hover:bg-(--subbackground) hover:text-(--text)"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-[220px_1fr]">
              <div className="rounded-3xl border border-(--subbackground) bg-(--background) p-4">
                <div className="space-y-3">
                  <div className="h-3 w-16 rounded-full bg-(--primary)/40" />
                  <div className="h-3 w-24 rounded-full bg-(--secondary)/40" />
                  <div className="h-3 w-20 rounded-full bg-(--subbackground)" />
                  <div className="h-3 w-28 rounded-full bg-(--subbackground)" />
                </div>
                <div className="mt-4 rounded-2xl bg-(--bgcard) p-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-full bg-(--primary)" />
                    <div className="h-3 flex-1 rounded-full bg-(--subbackground)" />
                  </div>
                </div>
              </div>
              <div className="rounded-3xl border border-(--subbackground) bg-(--background) p-4">
                <div className="flex items-center justify-between rounded-2xl border border-(--subbackground) bg-(--bgcard) px-3 py-2">
                  <div className="h-3 w-24 rounded-full bg-(--subbackground)" />
                  <div className="h-8 w-8 rounded-full bg-(--primary)" />
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-2xl border border-(--subbackground) bg-(--bgcard) p-4">
                    <div className="h-3 w-24 rounded-full bg-(--subbackground)" />
                    <div className="mt-3 h-20 rounded-2xl bg-(--background-2)" />
                  </div>
                  <div className="rounded-2xl border border-(--subbackground) bg-(--bgcard) p-4">
                    <div className="h-3 w-24 rounded-full bg-(--subbackground)" />
                    <div className="mt-3 h-20 rounded-2xl bg-(--primary)/10" />
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewTheme(null)}
                className="rounded-full bg-(--primary) px-4 py-2 text-sm font-semibold text-white"
              >
                Fechar preview
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="min-h-screen bg-[var(--background)]">
        <ToastContainer
          position="bottom-left"
          autoClose={3000}
          theme="colored"
        />

        <header className="sticky top-0 z-20 border-b border-[var(--subbackground)]/60 bg-[var(--background)]/88 backdrop-blur-lg lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <NexgenLogo className="h-8 w-8" />
              <div>
                <h1 className="truncate text-lg font-bold text-[var(--text)]">
                  Agenda Semanal
                </h1>
                <p className="text-xs text-[var(--subText)]">
                  Blocos fixos da sua rotina
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 text-sm text-[var(--subText)] sm:flex">
                {session?.user?.image ? (
                  <img
                    src={session.user.image}
                    alt=""
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <User className="h-5 w-5" />
                )}
                <span>
                  {session?.user?.name || session?.user?.email?.split("@")[0]}
                </span>
                {state.isAdmin && (
                  <span className="ml-2 rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-semibold text-red-400">
                    ADMIN
                  </span>
                )}
              </div>
              <button
                onClick={() => setShowSidebar(true)}
                className="rounded-full p-2 transition hover:bg-[var(--subbackground)]"
              >
                <Menu className="h-6 w-6 text-[var(--text)]" />
              </button>
            </div>
          </div>
        </header>

        <Sidebar isOpen={showSidebar} onClose={() => setShowSidebar(false)} />
        <main className="mx-auto flex flex-col gap-6 max-w-[1600px] px-4 py-6 lg:ml-[290px] lg:px-8 lg:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-(--text)">Loja</h1>
              <p className="text-sm text-(--subText)">
                Compre itens e upgrades com moedas
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-(--subbackground) bg-(--bgcard) px-4 py-1.5 text-sm font-semibold text-(--text) shadow-sm">
                <Coins className="h-4 w-4 text-amber-500" aria-hidden />
                <span>Saldo: {state.coins} moedas</span>
              </div>
              {state.isAdmin && (
                <div className="rounded-full bg-gradient-to-r from-purple-600 to-pink-500/90 px-3 py-1 text-xs font-semibold text-white">
                  [ TESTES INTERNOS ]
                </div>
              )}
            </div>
          </div>
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <article className="flex h-full flex-col justify-between rounded-3xl border border-(--subbackground) bg-(--bgcard) p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="rounded-2xl bg-emerald-500/10 p-3 text-emerald-500">
                    <Shield className="h-6 w-6" aria-hidden />
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">
                    Destaque
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-bold text-(--text)">
                  Escudo de Streak
                </h2>
                <p className="mt-2 text-sm leading-6 text-(--subText)">
                  Proteja sua sequência de dias quando você perder uma atividade.
                  O escudo evita a quebra da streak e marca o dia como protegido
                  no calendário.
                </p>
              </div>
              <div className="mt-4">
                <div className="rounded-2xl bg-(--subbackground) p-3 text-sm text-(--subText)">
                  <p>Funciona automaticamente no próximo ciclo diário.</p>
                </div>
                <button
                  onClick={handleBuyShield}
                  disabled={
                    buying ||
                    loading ||
                    (!state.isAdmin && state.coins < SHOP_ITEM_COST)
                  }
                  className="mt-4 w-full rounded-full bg-gradient-to-r from-(--primary) to-(--secondary) px-4 py-3 font-semibold text-white transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {buying
                    ? "Comprando..."
                    : state.isAdmin
                      ? `Resgatar (Admin)`
                      : `Comprar por ${SHOP_ITEM_COST} moedas`}
                </button>
              </div>
            </article>

            <article className="flex h-full flex-col justify-between rounded-3xl border border-(--subbackground) bg-(--bgcard) p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="rounded-2xl bg-amber-500/10 p-3 text-amber-500">
                    <Star className="h-6 w-6" aria-hidden />
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-amber-500">
                    {isXpMultiplierActive
                      ? "Ativo"
                      : state.level >= 2
                        ? "Disponível"
                        : "Bloqueado"}
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-bold text-(--text)">
                  Multiplicador de recompensas
                </h2>
                <p className="mt-2 text-sm leading-6 text-(--subText)">
                  Dobre o XP e as moedas de cada tarefa concluída por 24 horas.
                </p>
              </div>
              <div className="mt-4">
                <div className="rounded-2xl bg-(--subbackground) p-3 text-sm text-(--subText)">
                  <p>Requer nível 2.</p>
                  {isXpMultiplierActive && (
                    <p className="mt-1 text-amber-500">
                      Ativo até{" "}
                      {new Date(state.xpMultiplierExpiresAt!).toLocaleString(
                        "pt-BR",
                      )}
                    </p>
                  )}
                </div>
                <button
                  onClick={handleBuyXpMultiplier}
                  disabled={
                    buyingMultiplier ||
                    loading ||
                    (!state.isAdmin && state.level < 2) ||
                    (!state.isAdmin && state.coins < 300)
                  }
                  className="mt-4 w-full rounded-full bg-gradient-to-r from-(--primary) to-(--secondary) px-4 py-3 font-semibold text-white transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {buyingMultiplier
                    ? "Ativando..."
                    : state.isAdmin
                      ? "Ativar (Admin)"
                      : "Comprar por 300 moedas"}
                </button>
              </div>
            </article>

            <article className="flex h-full flex-col justify-between rounded-3xl border border-(--subbackground) bg-(--bgcard) p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="rounded-2xl bg-cyan-500/10 p-3 text-cyan-500">
                    <Snowflake className="h-6 w-6" aria-hidden />
                  </div>
                  <span className="rounded-full bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-500">
                    {isStreakFrozen ? "Ativo" : "Consumível"}
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-bold text-(--text)">
                  Congelador de Streak
                </h2>
                <p className="mt-2 text-sm leading-6 text-(--subText)">
                  Pause o reset da sua streak por 7 dias e viaje sem perder o
                  progresso acumulado.
                </p>
              </div>
              <div className="mt-4">
                <div className="rounded-2xl bg-(--subbackground) p-3 text-sm text-(--subText)">
                  <p>
                    {isStreakFrozen
                      ? `Ativo até ${new Date(state.streakFrozenUntil!).toLocaleDateString("pt-BR")}.`
                      : "Duração de 7 dias."}
                  </p>
                </div>
                <button
                  onClick={handleBuyFreeze}
                  disabled={
                    buyingFreeze ||
                    loading ||
                    (!state.isAdmin && state.coins < 800)
                  }
                  className="mt-4 w-full rounded-full bg-gradient-to-r from-(--primary) to-(--secondary) px-4 py-3 font-semibold text-white transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {buyingFreeze
                    ? "Ativando..."
                    : state.isAdmin
                      ? "Ativar (Admin)"
                      : "Comprar por 800 moedas"}
                </button>
              </div>
            </article>

            <article className="flex h-full flex-col justify-between rounded-3xl border border-(--subbackground) bg-(--bgcard) p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="rounded-2xl bg-violet-500/10 p-3 text-violet-500">
                    <BrainCircuit className="h-6 w-6" aria-hidden />
                  </div>
                  <span className="rounded-full bg-violet-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-violet-500">
                    {state.purchasedAiQueries > 0 ? "Ativo" : "Disponível"}
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-bold text-(--text)">
                  Análise Avançada da IA
                </h2>
                <p className="mt-2 text-sm leading-6 text-(--subText)">
                  Compre um uso extra para a IA mapear melhor seu backlog e gerar
                  recomendações mais profundas na tela “Consultar IA”.
                </p>
              </div>
              <div className="mt-4">
                <div className="rounded-2xl bg-(--subbackground) p-3 text-sm text-(--subText)">
                  <p>Consultas extras: {state.purchasedAiQueries}</p>
                </div>
                <button
                  type="button"
                  onClick={handleBuyAdvancedAi}
                  disabled={
                    buyingAdvancedAi ||
                    loading ||
                    (!state.isAdmin && state.coins < 150)
                  }
                  className="mt-4 w-full rounded-full bg-gradient-to-r from-(--primary) to-(--secondary) px-4 py-3 font-semibold text-white transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {buyingAdvancedAi
                    ? "Processando..."
                    : state.isAdmin
                      ? "Resgatar (Admin)"
                      : "Comprar por 150 moedas"}
                </button>
              </div>
            </article>
          </section>

          <div>
            <h2 className="text-2xl font-bold text-(--text)">Temas</h2>
            <p className="mt-1 text-sm text-(--subText)">
              Desbloqueie novos visuais conforme sobe de nível.
            </p>
          </div>

          <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
            {themeDefinitions.map((theme) => {
              const unlocked = isThemeUnlocked(theme.id, state);
              const active =
                state.currentTheme === theme.id ||
                (!state.currentTheme && theme.id === "default");
              const secretLocked = Boolean(theme.secret && !unlocked);
              const previewAvailable = canPreviewTheme(theme.id, state);
              const levelsRemaining = Math.max(
                0,
                theme.requiredLevel - state.level,
              );

              return (
                <article
                  key={theme.id}
                  className={`flex h-full flex-col justify-between rounded-3xl border p-5 shadow-sm ${active ? "border-(--primary)/40 bg-(--primary)/10" : "border-(--subbackground) bg-(--bgcard)"}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div
                        className={`rounded-2xl p-3 ${active ? "bg-(--primary)/20 text-(--primary)" : "bg-(--subbackground) text-(--subText)"}`}
                      >
                        {secretLocked ? (
                          <Lock className="h-6 w-6" aria-hidden />
                        ) : (
                          theme.icon
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${active ? "bg-(--primary)/20 text-(--primary)" : unlocked ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500"}`}
                      >
                        {!active && !unlocked && (
                          <Lock className="h-3 w-3" aria-hidden />
                        )}
                        {active
                          ? "Ativo"
                          : unlocked
                            ? "Desbloqueado"
                            : secretLocked
                              ? "SECRETO"
                              : "Bloqueado"}
                      </span>
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-(--text)">
                      {secretLocked ? "???" : theme.name}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-(--subText)">
                      {secretLocked
                        ? "Tema secreto — desbloqueie para revelar."
                        : theme.description}
                    </p>
                  </div>
                  <div className="mt-4">
                    <div className="rounded-2xl bg-(--subbackground) p-3 text-sm text-(--subText)">
                      <p>Nível {theme.requiredLevel}</p>
                      {!unlocked && (
                        <p className="mt-1 text-amber-500">
                          Faltam {levelsRemaining}{" "}
                          {levelsRemaining === 1 ? "nível" : "níveis"}.
                        </p>
                      )}
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (canPreviewTheme(theme.id, state)) {
                            setPreviewTheme(theme.id);
                          }
                        }}
                        disabled={!previewAvailable}
                        aria-label={
                          previewAvailable ? "Visualizar tema" : "Preview bloqueado"
                        }
                        className="inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-(--subbackground) px-3 py-2.5 text-sm font-semibold text-(--text) transition hover:bg-(--subbackground) disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {previewAvailable ? (
                          <Eye className="h-4 w-4" aria-hidden />
                        ) : (
                          <Lock className="h-4 w-4" aria-hidden />
                        )}
                        <span className="truncate">
                          {previewAvailable ? "Visualizar" : "Bloqueado"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEquipTheme(theme.id)}
                        disabled={
                          active || !unlocked || equippingTheme || loading
                        }
                        className={`inline-flex min-w-0 items-center justify-center whitespace-nowrap rounded-full px-4 py-2.5 font-semibold text-white transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 ${active ? "bg-(--primary)" : "bg-gradient-to-r from-(--primary) to-(--secondary)"}`}
                      >
                        {equippingTheme
                          ? "Equipando..."
                          : active
                            ? "Equipado"
                            : unlocked
                              ? "Equipar"
                              : `Nível ${theme.requiredLevel}`}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </main>
      </div>
    </>
  );
}

const themeDetails = {
  default: {
    description:
      "A paleta clássica do Nexgen Tasks com foco em clareza e leitura.",
    icon: <Sparkles className="h-6 w-6" aria-hidden />,
  },
  emerald: {
    description:
      "Muda o destaque do app para verde neon com uma sensação de foco e energia.",
    icon: <Sparkles className="h-6 w-6" aria-hidden />,
  },
  aurora: {
    description:
      "Azul-noite índigo com turquesa glacial e violeta boreal.",
    icon: <Sparkles className="h-6 w-6" aria-hidden />,
  },
  cyberpunk: {
    description:
      "Paleta rosa e roxo neon dramática para uma interface premium e futurista.",
    icon: <Sparkles className="h-6 w-6" aria-hidden />,
  },
  nebula: {
    description:
      "Um céu índigo cósmico com estrelas, violeta e magenta celeste.",
    icon: <MoonStar className="h-6 w-6" aria-hidden />,
  },
  dracula: {
    description:
      "Uma estética dark suave com detalhes roxo pastel para reduzir fadiga visual.",
    icon: <Sparkles className="h-6 w-6" aria-hidden />,
  },
  gold: {
    description:
      "Champagne claro, branco suave e detalhes dourados para um visual elegante.",
    icon: <Sparkles className="h-6 w-6" aria-hidden />,
  },
  eclipse: {
    description:
      "Uma paleta de obsidiana quente com laranja incandescente e âmbar solar.",
    icon: <Sun className="h-6 w-6" aria-hidden />,
  },
};

const themeDefinitions = THEME_CATALOG.map((theme) => ({
  ...theme,
  ...themeDetails[theme.id],
}));

function themeLabel(theme: ThemeId | string | null | undefined) {
  return THEME_CATALOG.find((entry) => entry.id === theme)?.name ?? "Padrão";
}
