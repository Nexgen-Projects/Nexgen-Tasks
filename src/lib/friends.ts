export const FRIENDS_SEARCH_MIN_LENGTH = 3;
export const FRIENDS_SEARCH_MAX_LENGTH = 60;
export const FRIENDS_SEARCH_LIMIT = 10;

/** Evento disparado após qualquer mudança na rede de amigos. */
export const FRIENDS_UPDATED_EVENT = "friends:updated";

export type FriendshipStatus = "pending" | "accepted";

export type FriendshipRelationship =
  | "none"
  | "friend"
  | "outgoing_pending"
  | "incoming_pending";

export type FriendRequestOutcome =
  | "requested"
  | "accepted"
  | "already_pending"
  | "already_friends";

export type FriendshipRecord = {
  requesterId: number;
  addresseeId: number;
  status: string;
};

const FRIENDSHIP_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isFriendshipStatus(value: unknown): value is FriendshipStatus {
  return value === "pending" || value === "accepted";
}

export function isValidFriendshipId(value: string): boolean {
  return FRIENDSHIP_ID_PATTERN.test(value);
}

/**
 * Normaliza a busca: remove curingas de LIKE (`%`, `_`, `\`), caracteres de
 * controle e espaços repetidos. O termo nunca é interpolado direto no SQL,
 * mas a limpeza evita que `%` vire um curinga acidental.
 */
export function normalizeFriendSearchQuery(raw: unknown): string {
  if (typeof raw !== "string") return "";

  return raw
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[%_\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, FRIENDS_SEARCH_MAX_LENGTH);
}

export function isValidFriendSearchQuery(query: string): boolean {
  return query.length >= FRIENDS_SEARCH_MIN_LENGTH;
}

export function parseFriendUserId(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;

    const value = Number(trimmed);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  return null;
}

/** Ordem canônica do par, independente de quem enviou o convite. */
export function canonicalFriendPair(
  first: number,
  second: number,
): [number, number] {
  return first < second ? [first, second] : [second, first];
}

export function getFriendshipRelationship(
  friendship: FriendshipRecord | null | undefined,
  viewerId: number,
): FriendshipRelationship {
  if (!friendship) return "none";
  if (
    friendship.requesterId !== viewerId &&
    friendship.addresseeId !== viewerId
  ) {
    return "none";
  }

  if (friendship.status === "accepted") return "friend";
  if (friendship.status !== "pending") return "none";

  return friendship.requesterId === viewerId
    ? "outgoing_pending"
    : "incoming_pending";
}

export function summarizeFriendships(
  friendships: readonly FriendshipRecord[],
  viewerId: number,
): { friends: number; incoming: number; outgoing: number } {
  let friends = 0;
  let incoming = 0;
  let outgoing = 0;

  for (const friendship of friendships) {
    if (
      friendship.requesterId !== viewerId &&
      friendship.addresseeId !== viewerId
    ) {
      continue;
    }

    if (friendship.status === "accepted") {
      friends += 1;
    } else if (friendship.status === "pending") {
      if (friendship.addresseeId === viewerId) incoming += 1;
      else outgoing += 1;
    }
  }

  return { friends, incoming, outgoing };
}

export function resolveFriendRequestOutcome(
  existing: FriendshipRecord | null | undefined,
  viewerId: number,
): FriendRequestOutcome {
  if (!existing) return "requested";
  if (existing.status === "accepted") return "already_friends";
  if (existing.requesterId === viewerId) return "already_pending";

  return "accepted";
}
