"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Inbox,
  LoaderCircle,
  Search,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import ConfirmModal from "@/components/ConfirmModal";
import ThemeIcon from "@/components/ThemeIcon";
import { FRIENDS_SEARCH_MIN_LENGTH, FRIENDS_UPDATED_EVENT } from "@/lib/friends";
import { findTheme, THEME_CATALOG } from "@/lib/themes";
import type {
  FriendRequestItem,
  FriendSearchItem,
  FriendsOverview,
} from "@/lib/friends-data";

type Tab = "friends" | "requests";

const PRIMARY_BUTTON =
  "inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full bg-[var(--button)] px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45";
const SECONDARY_BUTTON =
  "inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45";
const DANGER_BUTTON =
  "inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full bg-[var(--buttonRed)] px-3 py-1.5 text-xs font-bold text-[var(--buttonRedText)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45";

function tabClass(active: boolean): string {
  return [
    "inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45",
    active
      ? "bg-[var(--button)] text-white"
      : "bg-[var(--subbackground)] text-[var(--text)] hover:opacity-90",
  ].join(" ");
}

function resolveTheme(themeId: string | null) {
  return (themeId ? findTheme(themeId) : null) ?? THEME_CATALOG[0];
}

function FriendAvatar({
  name,
  avatar,
}: {
  name: string;
  avatar: string | null;
}) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--subbackground)] text-[var(--text)]">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatar}
          alt={`Avatar de ${name}`}
          className="h-full w-full object-cover"
        />
      ) : (
        <User className="h-6 w-6" aria-hidden />
      )}
    </div>
  );
}

function ThemeChip({ themeId }: { themeId: string | null }) {
  const theme = resolveTheme(themeId);

  return (
    <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-[var(--subbackground)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text)]">
      <ThemeIcon theme={theme.id} className="h-3 w-3 shrink-0" />
      <span className="truncate">{theme.name}</span>
    </span>
  );
}

function RequestList({
  title,
  description,
  items,
  direction,
  pendingActionId,
  onAccept,
  onDecline,
  onCancel,
}: {
  title: string;
  description: string;
  items: FriendRequestItem[];
  direction: "incoming" | "outgoing";
  pendingActionId: string | null;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <section className="rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
            {direction === "incoming" ? (
              <Inbox
                className="h-4 w-4 shrink-0 text-[var(--primary)]"
                aria-hidden
              />
            ) : (
              <Clock
                className="h-4 w-4 shrink-0 text-[var(--primary)]"
                aria-hidden
              />
            )}
            {title}
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--subbackground)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text)] tabular-nums">
              {items.length}
            </span>
          </h2>
          <p className="mt-1 text-xs text-[var(--subText)]">{description}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-[var(--subbackground)] bg-[var(--background)] p-4 text-sm text-[var(--subText)]">
          Nada por aqui no momento.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {items.map((item) => (
            <li
              key={item.friendshipId}
              className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-3"
            >
              <FriendAvatar name={item.user.name} avatar={item.user.avatar} />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[var(--text)]">
                  {item.user.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <ThemeChip themeId={item.user.currentTheme} />
                  <span className="text-[11px] text-[var(--subText)] tabular-nums">
                    Nv. {item.user.level}
                  </span>
                </div>
              </div>

              {direction === "incoming" ? (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={PRIMARY_BUTTON}
                    disabled={pendingActionId !== null}
                    onClick={() => onAccept(item.friendshipId)}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    Aceitar
                  </button>
                  <button
                    type="button"
                    className={DANGER_BUTTON}
                    disabled={pendingActionId !== null}
                    onClick={() => onDecline(item.friendshipId)}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                    Recusar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={SECONDARY_BUTTON}
                  disabled={pendingActionId !== null}
                  onClick={() => onCancel(item.friendshipId)}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Cancelar convite
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function FriendsClient({
  initialOverview,
}: {
  initialOverview: FriendsOverview;
}) {
  const [overview, setOverview] = useState(initialOverview);
  const [activeTab, setActiveTab] = useState<Tab>("friends");
  const [query, setQuery] = useState("");
  const [searchState, setSearchState] = useState<{
    query: string;
    results: FriendSearchItem[];
  }>({ query: "", results: [] });
  const [searching, setSearching] = useState(false);
  const [searchVersion, setSearchVersion] = useState(0);
  const searchRequestRef = useRef(0);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [confirmUnfriend, setConfirmUnfriend] = useState<{
    friendshipId: string;
    name: string;
  } | null>(null);

  const refreshOverview = useCallback(async () => {
    const res = await fetch("/api/friends", { cache: "no-store" });
    if (!res.ok) return;

    const data = (await res.json()) as FriendsOverview;
    setOverview(data);
    window.dispatchEvent(new CustomEvent(FRIENDS_UPDATED_EVENT));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();

    if (trimmed.length < FRIENDS_SEARCH_MIN_LENGTH) return;

    const requestId = searchRequestRef.current + 1;
    searchRequestRef.current = requestId;
    const controller = new AbortController();

    const timer = setTimeout(() => {
      setSearching(true);

      fetch(`/api/friends/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("search failed");
          const data = (await res.json()) as {
            results?: FriendSearchItem[];
          };

          if (searchRequestRef.current === requestId) {
            setSearchState({ query: trimmed, results: data.results ?? [] });
          }
        })
        .catch(() => {
          if (searchRequestRef.current === requestId) {
            setSearchState({ query: trimmed, results: [] });
          }
        })
        .finally(() => {
          if (searchRequestRef.current === requestId) setSearching(false);
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchVersion]);

  const sendRequest = useCallback(
    async (userId: number) => {
      if (pendingActionId) return;
      setPendingActionId(`user:${userId}`);

      try {
        const res = await fetch("/api/friends/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId }),
        });
        const data = (await res.json().catch(() => null)) as {
          outcome?: string;
          error?: string;
        } | null;

        if (res.status === 201) {
          toast.success("Solicitação enviada.");
        } else if (res.status === 409) {
          toast.info("Vocês já são amigos.");
        } else if (res.ok && data?.outcome === "accepted") {
          toast.success("Convite aceito automaticamente. Vocês agora são amigos!");
        } else if (res.ok) {
          toast.info("A solicitação já estava pendente.");
        } else {
          toast.error(data?.error ?? "Não foi possível enviar a solicitação.");
          return;
        }

        await refreshOverview();
        setSearchVersion((value) => value + 1);
      } catch {
        toast.error("Não foi possível enviar a solicitação.");
      } finally {
        setPendingActionId(null);
      }
    },
    [pendingActionId, refreshOverview],
  );

  const respondRequest = useCallback(
    async (requestId: string, action: "accept" | "decline") => {
      if (pendingActionId) return;
      setPendingActionId(`request:${requestId}`);

      try {
        const res = await fetch(`/api/friends/requests/${requestId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });

        if (!res.ok) {
          toast.error("Não foi possível responder à solicitação.");
          return;
        }

        toast.success(
          action === "accept" ? "Solicitação aceita." : "Solicitação recusada.",
        );
        await refreshOverview();
        setSearchVersion((value) => value + 1);
      } catch {
        toast.error("Não foi possível responder à solicitação.");
      } finally {
        setPendingActionId(null);
      }
    },
    [pendingActionId, refreshOverview],
  );

  const cancelRequest = useCallback(
    async (requestId: string) => {
      if (pendingActionId) return;
      setPendingActionId(`request:${requestId}`);

      try {
        const res = await fetch(`/api/friends/requests/${requestId}`, {
          method: "DELETE",
        });

        if (!res.ok) {
          toast.error("Não foi possível cancelar o convite.");
          return;
        }

        toast.success("Convite cancelado.");
        await refreshOverview();
        setSearchVersion((value) => value + 1);
      } catch {
        toast.error("Não foi possível cancelar o convite.");
      } finally {
        setPendingActionId(null);
      }
    },
    [pendingActionId, refreshOverview],
  );

  const handleUnfriend = useCallback(async () => {
    if (!confirmUnfriend || pendingActionId) return;

    const target = confirmUnfriend;
    setPendingActionId(`friend:${target.friendshipId}`);

    try {
      const res = await fetch(`/api/friends/${target.friendshipId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        toast.error("Não foi possível desfazer a amizade.");
        return;
      }

      toast.success(`Você e ${target.name} não são mais amigos.`);
      setConfirmUnfriend(null);
      await refreshOverview();
      setSearchVersion((value) => value + 1);
    } catch {
      toast.error("Não foi possível desfazer a amizade.");
    } finally {
      setPendingActionId(null);
    }
  }, [confirmUnfriend, pendingActionId, refreshOverview]);

  const trimmedQuery = query.trim();
  const canSearch = trimmedQuery.length >= FRIENDS_SEARCH_MIN_LENGTH;
  const hasSearchedCurrentQuery = searchState.query === trimmedQuery;
  const searchResults = hasSearchedCurrentQuery ? searchState.results : [];
  const isSearching = canSearch && (searching || !hasSearchedCurrentQuery);
  const isSubmitting = pendingActionId !== null;

  function renderSearchAction(item: FriendSearchItem) {
    if (item.relationship === "friend") {
      return (
        <span className={SECONDARY_BUTTON}>
          <UserCheck className="h-3.5 w-3.5" aria-hidden />
          Amigo
        </span>
      );
    }

    if (item.relationship === "outgoing_pending" && item.requestId) {
      return (
        <button
          type="button"
          className={SECONDARY_BUTTON}
          disabled={isSubmitting}
          onClick={() => void cancelRequest(item.requestId!)}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          Cancelar convite
        </button>
      );
    }

    if (item.relationship === "incoming_pending" && item.requestId) {
      return (
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={isSubmitting}
          onClick={() => void respondRequest(item.requestId!, "accept")}
        >
          <Check className="h-3.5 w-3.5" aria-hidden />
          Aceitar
        </button>
      );
    }

    return (
      <button
        type="button"
        className={PRIMARY_BUTTON}
        disabled={isSubmitting}
        onClick={() => void sendRequest(item.id)}
      >
        <UserPlus className="h-3.5 w-3.5" aria-hidden />
        Adicionar
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Seções de amigos">
        <button
          type="button"
          aria-pressed={activeTab === "friends"}
          onClick={() => setActiveTab("friends")}
          className={tabClass(activeTab === "friends")}
        >
          <Users className="h-4 w-4 shrink-0" aria-hidden />
          Amigos
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--background)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text)] tabular-nums">
            {overview.counts.friends}
          </span>
        </button>
        <button
          type="button"
          aria-pressed={activeTab === "requests"}
          onClick={() => setActiveTab("requests")}
          className={tabClass(activeTab === "requests")}
        >
          <Inbox className="h-4 w-4 shrink-0" aria-hidden />
          Solicitações
          {overview.counts.incoming > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--buttonRed)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--buttonRedText)] tabular-nums">
              {overview.counts.incoming}
            </span>
          )}
        </button>
      </div>

      {activeTab === "friends" ? (
        <>
          <section className="rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
              <Search
                className="h-4 w-4 shrink-0 text-[var(--primary)]"
                aria-hidden
              />
              Encontrar pessoas
            </h2>
            <p className="mt-1 text-xs text-[var(--subText)]">
              Busque pelo nome. Mínimo de {FRIENDS_SEARCH_MIN_LENGTH} letras.
            </p>

            <div className="relative mt-3">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subText)]"
                aria-hidden
              />
              <label htmlFor="friend-search" className="sr-only">
                Buscar usuários por nome
              </label>
              <input
                id="friend-search"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nome"
                autoComplete="off"
                className="w-full rounded-full bg-[var(--subbackground)] py-2.5 pl-10 pr-10 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--subText)] focus:ring-2 focus:ring-[var(--primary)]"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[var(--subText)] transition hover:bg-[var(--background)] hover:text-[var(--text)]"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>

            {query.length > 0 && !canSearch && (
              <p className="mt-3 text-xs text-[var(--subText)]">
                Digite pelo menos {FRIENDS_SEARCH_MIN_LENGTH} letras para
                buscar.
              </p>
            )}

            {isSearching && (
              <p className="mt-3 inline-flex items-center gap-2 text-xs text-[var(--subText)]">
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
                Buscando...
              </p>
            )}

            {canSearch && !isSearching && searchResults.length === 0 && (
              <p className="mt-3 rounded-2xl border border-dashed border-[var(--subbackground)] bg-[var(--background)] p-4 text-sm text-[var(--subText)]">
                Nenhum usuário encontrado com esse nome.
              </p>
            )}

            {searchResults.length > 0 && (
              <ul className="mt-3 grid gap-3">
                {searchResults.map((item) => (
                  <li
                    key={item.id}
                    className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-3"
                  >
                    <FriendAvatar name={item.name} avatar={item.avatar} />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--text)]">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[var(--subText)] tabular-nums">
                        Nv. {item.level}
                      </p>
                    </div>

                    <div className="shrink-0">
                      {renderSearchAction(item)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-4 shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
              <Users
                className="h-4 w-4 shrink-0 text-[var(--primary)]"
                aria-hidden
              />
              Seus amigos
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--subbackground)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text)] tabular-nums">
                {overview.counts.friends}
              </span>
            </h2>

            {overview.friends.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[var(--subbackground)] bg-[var(--background)] p-6 text-center">
                <Users
                  className="mx-auto h-10 w-10 text-[var(--subText)]"
                  aria-hidden
                />
                <p className="mt-3 font-semibold text-[var(--text)]">
                  Sua rede está só começando
                </p>
                <p className="mt-1 text-sm text-[var(--subText)]">
                  Use a busca acima para encontrar pessoas e enviar o primeiro
                  convite.
                </p>
              </div>
            ) : (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {overview.friends.map((friend) => (
                  <li
                    key={friend.friendshipId}
                    className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] p-3"
                  >
                    <FriendAvatar
                      name={friend.user.name}
                      avatar={friend.user.avatar}
                    />

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/friends/${friend.user.id}`}
                        className="block truncate text-sm font-bold text-[var(--text)] transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
                      >
                        {friend.user.name}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <ThemeChip themeId={friend.user.currentTheme} />
                        <span className="text-[11px] text-[var(--subText)] tabular-nums">
                          Nv. {friend.user.level}
                        </span>
                        <span className="text-[11px] text-[var(--subText)] tabular-nums">
                          {friend.user.streakCount}{" "}
                          {friend.user.streakCount === 1 ? "dia" : "dias"}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/friends/${friend.user.id}`}
                        className={SECONDARY_BUTTON}
                      >
                        Ver perfil
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                      <button
                        type="button"
                        className={DANGER_BUTTON}
                        disabled={isSubmitting}
                        aria-label={`Desfazer amizade com ${friend.user.name}`}
                        onClick={() =>
                          setConfirmUnfriend({
                            friendshipId: friend.friendshipId,
                            name: friend.user.name,
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <>
          <RequestList
            title="Recebidas"
            description="Pessoas que querem entrar na sua rede."
            items={overview.incoming}
            direction="incoming"
            pendingActionId={pendingActionId}
            onAccept={(id) => void respondRequest(id, "accept")}
            onDecline={(id) => void respondRequest(id, "decline")}
            onCancel={(id) => void cancelRequest(id)}
          />
          <RequestList
            title="Enviadas"
            description="Convites aguardando resposta."
            items={overview.outgoing}
            direction="outgoing"
            pendingActionId={pendingActionId}
            onAccept={(id) => void respondRequest(id, "accept")}
            onDecline={(id) => void respondRequest(id, "decline")}
            onCancel={(id) => void cancelRequest(id)}
          />
        </>
      )}

      {confirmUnfriend && (
        <ConfirmModal
          message={`Tem certeza que deseja desfazer a amizade com ${confirmUnfriend.name}?`}
          onConfirm={() => void handleUnfriend()}
          onCancel={() => {
            if (!pendingActionId) setConfirmUnfriend(null);
          }}
          loading={
            pendingActionId === `friend:${confirmUnfriend.friendshipId}`
          }
        />
      )}
    </div>
  );
}
