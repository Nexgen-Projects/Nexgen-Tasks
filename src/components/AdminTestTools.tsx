"use client";

import { useCallback, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Bot,
  CalendarDays,
  Check,
  Coins,
  Flame,
  LoaderCircle,
  LockKeyhole,
  Palette,
  RefreshCw,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  ADMIN_MODE_CHANGE_EVENT,
  isAdminModeCookieEnabled,
} from "@/lib/admin-mode";
import type { AdminTestToolState } from "@/lib/admin-test-tools";

type ThemeOption = {
  id: string;
  name: string;
  requiredLevel: number;
  secret?: boolean;
};

type AchievementOption = {
  id: string;
  code: string;
  name: string;
  rarity: string;
  xpReward: number;
  coinReward: number;
  isSecret: boolean;
};

type AdminCatalog = {
  state: AdminTestToolState;
  themes: ThemeOption[];
  achievements: AchievementOption[];
};

type ActionButtonProps = {
  children: React.ReactNode;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  tone?: "primary" | "secondary" | "danger";
};

const inputClassName =
  "w-full rounded-xl border border-[var(--subbackground)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)]";

function ActionButton({
  children,
  icon: Icon,
  loading = false,
  disabled = false,
  onClick,
  tone = "secondary",
}: ActionButtonProps) {
  const toneClassName =
    tone === "primary"
      ? "bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] text-white"
      : tone === "danger"
        ? "bg-[var(--buttonRed)] text-[var(--buttonRedText)]"
        : "bg-[var(--subbackground)] text-[var(--text)]";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 ${toneClassName}`}
    >
      {loading ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <Icon className="h-4 w-4" aria-hidden />
      )}
      {children}
    </button>
  );
}

function Section({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-4">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)]">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h4 className="font-bold text-[var(--text)]">{title}</h4>
          <p className="mt-1 text-sm text-[var(--subText)]">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function formatDateTime(value: string | null) {
  if (!value) return "Não definido";
  return new Date(value).toLocaleString("pt-BR");
}

export default function AdminTestTools({
  isAdminMode: initialAdminMode,
}: {
  isAdminMode: boolean;
}) {
  const [isAdminMode, setIsAdminMode] = useState(initialAdminMode);
  const [catalog, setCatalog] = useState<AdminCatalog | null>(null);
  const [loading, setLoading] = useState(initialAdminMode);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [xpAmount, setXpAmount] = useState("100");
  const [coinAmount, setCoinAmount] = useState("100");
  const [coinReason, setCoinReason] = useState("Teste do Modo Admin");
  const [streakDate, setStreakDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [dayType, setDayType] = useState("real");
  const [achievementCode, setAchievementCode] = useState("");
  const [themeId, setThemeId] = useState("");
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    function handleAdminModeChange() {
      const enabled = isAdminModeCookieEnabled(document.cookie);
      setIsAdminMode(enabled);
      if (enabled) setLoading(true);
    }

    window.addEventListener(ADMIN_MODE_CHANGE_EVENT, handleAdminModeChange);
    return () =>
      window.removeEventListener(
        ADMIN_MODE_CHANGE_EVENT,
        handleAdminModeChange,
      );
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/test-tools", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 403) setIsAdminMode(false);
        toast.error(data.error ?? "Não foi possível carregar as ferramentas.");
        return;
      }

      setCatalog(data as AdminCatalog);
    } catch {
      toast.error("Não foi possível carregar as ferramentas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdminMode) return;

    let active = true;
    void fetch("/api/admin/test-tools", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!active) return;
        if (!response.ok) {
          if (response.status === 403) setIsAdminMode(false);
          toast.error(data.error ?? "Não foi possível carregar as ferramentas.");
          return;
        }
        setCatalog(data as AdminCatalog);
      })
      .catch(() => {
        if (active) {
          toast.error("Não foi possível carregar as ferramentas.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdminMode]);

  async function runAction(
    action: string,
    payload: Record<string, unknown> = {},
  ) {
    if (!isAdminMode) {
      toast.error("Ative o Modo Admin para usar as ferramentas.");
      return;
    }

    setPendingAction(action);
    try {
      const response = await fetch("/api/admin/test-tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          operationId: crypto.randomUUID(),
          ...payload,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 403) setIsAdminMode(false);
        toast.error(data.error ?? "Não foi possível executar a ação.");
        return;
      }

      setCatalog((current) =>
        current ? { ...current, state: data.state } : current,
      );

      if (action === "equip-theme") {
        const currentTheme = data.state?.currentTheme;
        if (typeof currentTheme === "string") {
          setTheme(
            currentTheme === "default"
              ? resolvedTheme === "dark"
                ? "dark"
                : "default"
              : currentTheme,
          );
        }
      }

      if (data.applied === false) {
        toast.info("Ação já aplicada anteriormente ou sem alterações.");
      } else {
        toast.success(data.message ?? "Ação concluída.");
      }

      if (data.unlockedAchievements?.length) {
        const names = data.unlockedAchievements
          .map((achievement: { name: string }) => achievement.name)
          .join(", ");
        toast.info(`Conquistas desbloqueadas: ${names}`);
      }

      if (data.newlyUnlockedThemes?.length) {
        const names = data.newlyUnlockedThemes
          .map((theme: { name: string }) => theme.name)
          .join(", ");
        toast.info(`Temas desbloqueados: ${names}`);
      }
    } catch {
      toast.error("Não foi possível executar a ação.");
    } finally {
      setPendingAction(null);
    }
  }

  function grantXp() {
    const amount = Number(xpAmount);
    if (!Number.isInteger(amount) || amount <= 0) {
      toast.error("Informe um valor inteiro de XP maior que zero.");
      return;
    }
    void runAction("grant-xp", { amount });
  }

  function adjustCoins(direction: "credit" | "debit") {
    const amount = Number(coinAmount);
    if (!Number.isInteger(amount) || amount <= 0) {
      toast.error("Informe um valor inteiro de moedas maior que zero.");
      return;
    }
    if (!coinReason.trim()) {
      toast.error("Informe o motivo do ajuste.");
      return;
    }
    void runAction("adjust-coins", {
      amount: direction === "credit" ? amount : -amount,
      reason: coinReason,
    });
  }

  const state = catalog?.state;
  const selectedAchievement =
    achievementCode ||
    catalog?.achievements.find((achievement) => achievement.isSecret)?.code ||
    catalog?.achievements[0]?.code ||
    "";
  const selectedTheme =
    themeId || catalog?.themes.find((theme) => theme.secret)?.id || "eclipse";
  const actionsDisabled = !isAdminMode || pendingAction !== null;

  if (!isAdminMode) {
    return (
      <div className="rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-4">
        <div className="flex items-start gap-3">
          <LockKeyhole className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--subText)]" aria-hidden />
          <div>
            <p className="font-bold text-[var(--text)]">Modo Admin desativado</p>
            <p className="mt-1 text-sm text-[var(--subText)]">
              Ative o interruptor acima para carregar e usar as ferramentas de
              teste.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (loading && !catalog) {
    return (
      <div className="flex items-center gap-2 text-sm text-[var(--subText)]">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
        Carregando ferramentas de teste...
      </div>
    );
  }

  if (!catalog || !state) {
    return (
      <div className="rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-4">
        <p className="text-sm text-[var(--subText)]">
          Não foi possível carregar o estado de teste.
        </p>
        <ActionButton
          icon={RefreshCw}
          onClick={() => void loadCatalog()}
          loading={loading}
        >
          Tentar novamente
        </ActionButton>
      </div>
    );
  }

  return (
    <div className="space-y-4 border-t border-[var(--subbackground)] pt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-lg font-bold text-[var(--text)]">
            Ferramentas de Teste
          </h4>
          <p className="mt-1 text-sm text-[var(--subText)]">
            Alterações aplicadas somente na sua conta e registradas de forma
            idempotente.
          </p>
        </div>
        <ActionButton
          icon={RefreshCw}
          onClick={() => void loadCatalog()}
          loading={loading}
          disabled={pendingAction !== null}
        >
          Atualizar
        </ActionButton>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "XP", value: state.xpPoints, icon: Sparkles },
          { label: "Nível", value: state.level, icon: Zap },
          { label: "Moedas", value: state.coins, icon: Coins },
          { label: "Streak", value: state.streakCount, icon: Flame },
          { label: "Recorde", value: state.longestStreak, icon: Trophy },
          { label: "Escudos", value: state.streakShields, icon: Shield },
          { label: "Consultas IA", value: state.purchasedAiQueries, icon: Bot },
          {
            label: "Temas liberados",
            value: state.unlockedThemes.length,
            icon: Palette,
          },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-3"
          >
            <Icon className="mb-2 h-4 w-4 text-[var(--primary)]" aria-hidden />
            <p className="text-xs font-semibold text-[var(--subText)]">{label}</p>
            <p className="mt-1 text-lg font-bold text-[var(--text)]">{value}</p>
          </div>
        ))}
      </div>

      <Section
        title="XP e Nível"
        description="Conceda XP, recalcule o nível e verifique moedas de level-up."
        icon={Sparkles}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-semibold text-[var(--text)]">
            Quantidade de XP
            <input
              type="number"
              min="1"
              step="1"
              value={xpAmount}
              onChange={(event) => setXpAmount(event.target.value)}
              className={`${inputClassName} mt-2`}
            />
          </label>
          <ActionButton
            icon={Sparkles}
            tone="primary"
            onClick={grantXp}
            loading={pendingAction === "grant-xp"}
            disabled={actionsDisabled}
          >
            Conceder XP
          </ActionButton>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton
            icon={RefreshCw}
            onClick={() => void runAction("recalculate-level")}
            loading={pendingAction === "recalculate-level"}
            disabled={actionsDisabled}
          >
            Recalcular nível
          </ActionButton>
          <ActionButton
            icon={Coins}
            onClick={() => void runAction("grant-level-up-coins")}
            loading={pendingAction === "grant-level-up-coins"}
            disabled={actionsDisabled}
          >
            Conceder moedas de level-up
          </ActionButton>
        </div>
      </Section>

      <Section
        title="Moedas"
        description="Crédito e débito passam pelo ledger com chave de idempotência."
        icon={Coins}
      >
        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <label className="text-sm font-semibold text-[var(--text)]">
            Quantidade
            <input
              type="number"
              min="1"
              step="1"
              value={coinAmount}
              onChange={(event) => setCoinAmount(event.target.value)}
              className={`${inputClassName} mt-2`}
            />
          </label>
          <label className="text-sm font-semibold text-[var(--text)]">
            Motivo
            <input
              type="text"
              maxLength={120}
              value={coinReason}
              onChange={(event) => setCoinReason(event.target.value)}
              className={`${inputClassName} mt-2`}
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton
            icon={Coins}
            tone="primary"
            onClick={() => adjustCoins("credit")}
            loading={pendingAction === "adjust-coins"}
            disabled={actionsDisabled}
          >
            Creditar moedas
          </ActionButton>
          <ActionButton
            icon={Coins}
            tone="danger"
            onClick={() => adjustCoins("debit")}
            loading={pendingAction === "adjust-coins"}
            disabled={actionsDisabled}
          >
            Debitar moedas
          </ActionButton>
        </div>
      </Section>

      <Section
        title="Loja"
        description="Resgate itens sem custo e sem duplicar tentativas com o mesmo UUID."
        icon={Shield}
      >
        <div className="flex flex-wrap gap-2">
          <ActionButton
            icon={Shield}
            onClick={() => void runAction("grant-shop-item", { item: "shield" })}
            loading={pendingAction === "grant-shop-item"}
            disabled={actionsDisabled}
          >
            Escudo
          </ActionButton>
          <ActionButton
            icon={Zap}
            onClick={() =>
              void runAction("grant-shop-item", { item: "multiplier" })
            }
            loading={pendingAction === "grant-shop-item"}
            disabled={actionsDisabled}
          >
            Multiplicador 24h
          </ActionButton>
          <ActionButton
            icon={Snowflake}
            onClick={() => void runAction("grant-shop-item", { item: "freeze" })}
            loading={pendingAction === "grant-shop-item"}
            disabled={actionsDisabled}
          >
            Congelador 7 dias
          </ActionButton>
          <ActionButton
            icon={Bot}
            onClick={() => void runAction("grant-shop-item", { item: "ai" })}
            loading={pendingAction === "grant-shop-item"}
            disabled={actionsDisabled}
          >
            Consulta extra de IA
          </ActionButton>
        </div>
        <div className="mt-3 grid gap-2 text-xs text-[var(--subText)] sm:grid-cols-2">
          <p>Multiplicador expira: {formatDateTime(state.xpMultiplierExpiresAt)}</p>
          <p>Congelador válido até: {formatDateTime(state.streakFrozenUntil)}</p>
        </div>
      </Section>

      <Section
        title="Streak e Ciclos"
        description="Registre dias reais/protegidos e execute o ciclo de proteção de ontem."
        icon={Flame}
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="text-sm font-semibold text-[var(--text)]">
            Data
            <input
              type="date"
              value={streakDate}
              onChange={(event) => setStreakDate(event.target.value)}
              className={`${inputClassName} mt-2`}
            />
          </label>
          <label className="text-sm font-semibold text-[var(--text)]">
            Tipo de dia
            <select
              value={dayType}
              onChange={(event) => setDayType(event.target.value)}
              className={`${inputClassName} mt-2`}
            >
              <option value="real">Real (10 XP no histórico)</option>
              <option value="protected">Protegido (sem XP)</option>
            </select>
          </label>
          <ActionButton
            icon={CalendarDays}
            tone="primary"
            onClick={() =>
              void runAction("record-streak-day", {
                date: streakDate,
                dayType,
              })
            }
            loading={pendingAction === "record-streak-day"}
            disabled={actionsDisabled}
          >
            Registrar dia
          </ActionButton>
        </div>
        <div className="mt-3">
          <ActionButton
            icon={RefreshCw}
            onClick={() => void runAction("run-streak-protection")}
            loading={pendingAction === "run-streak-protection"}
            disabled={actionsDisabled}
          >
            Executar proteção de ontem
          </ActionButton>
        </div>
      </Section>

      <Section
        title="Conquistas"
        description="Sincronize ou desbloqueie qualquer conquista, inclusive secretas."
        icon={Trophy}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-semibold text-[var(--text)]">
            Conquista
            <select
              value={selectedAchievement}
              onChange={(event) => setAchievementCode(event.target.value)}
              className={`${inputClassName} mt-2`}
            >
              {catalog.achievements.map((achievement) => (
                <option key={achievement.id} value={achievement.code}>
                  {achievement.name}
                  {achievement.isSecret ? " (secreta)" : ""} — {achievement.rarity}
                </option>
              ))}
            </select>
          </label>
          <ActionButton
            icon={LockKeyhole}
            tone="primary"
            onClick={() =>
              void runAction("unlock-achievement", {
                achievementCode: selectedAchievement,
              })
            }
            loading={pendingAction === "unlock-achievement"}
            disabled={actionsDisabled || !selectedAchievement}
          >
            Desbloquear
          </ActionButton>
        </div>
        <div className="mt-3">
          <ActionButton
            icon={RefreshCw}
            onClick={() => void runAction("sync-achievements")}
            loading={pendingAction === "sync-achievements"}
            disabled={actionsDisabled}
          >
            Sincronizar conquistas
          </ActionButton>
        </div>
      </Section>

      <Section
        title="Temas"
        description="Libere temas do catálogo e equipe pelo fluxo estrito de desbloqueio."
        icon={Palette}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-semibold text-[var(--text)]">
            Tema
            <select
              value={selectedTheme}
              onChange={(event) => setThemeId(event.target.value)}
              className={`${inputClassName} mt-2`}
            >
              {catalog.themes.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.name} — nível {theme.requiredLevel}
                  {theme.secret ? " (secreto)" : ""}
                </option>
              ))}
            </select>
          </label>
          <ActionButton
            icon={LockKeyhole}
            onClick={() =>
              void runAction("unlock-theme", { themeId: selectedTheme })
            }
            loading={pendingAction === "unlock-theme"}
            disabled={actionsDisabled}
          >
            Desbloquear tema
          </ActionButton>
          <ActionButton
            icon={Check}
            tone="primary"
            onClick={() =>
              void runAction("equip-theme", { themeId: selectedTheme })
            }
            loading={pendingAction === "equip-theme"}
            disabled={actionsDisabled}
          >
            Equipar tema
          </ActionButton>
        </div>
        <p className="mt-3 text-xs text-[var(--subText)]">
          Tema atual:{" "}
          {catalog.themes.find((theme) => theme.id === state.currentTheme)
            ?.name ?? state.currentTheme}
        </p>
      </Section>
    </div>
  );
}
