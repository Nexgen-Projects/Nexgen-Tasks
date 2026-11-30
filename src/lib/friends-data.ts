import type { Prisma } from "@/generated/prisma/client";
import {
  FRIENDS_SEARCH_LIMIT,
  getFriendshipRelationship,
  isValidFriendSearchQuery,
  normalizeFriendSearchQuery,
  type FriendshipRelationship,
} from "@/lib/friends";
import { prisma } from "@/lib/prisma";
import {
  loadProfileShowcase,
  type ProfileShowcaseData,
} from "@/lib/profile-showcase-data";

export type FriendUserSummary = {
  id: number;
  name: string;
  avatar: string | null;
  level: number;
  currentTheme: string | null;
  streakCount: number;
};

export type FriendListItem = {
  friendshipId: string;
  user: FriendUserSummary;
  since: string | null;
};

export type FriendRequestItem = {
  friendshipId: string;
  user: FriendUserSummary;
  createdAt: string;
};

export type FriendsOverview = {
  friends: FriendListItem[];
  incoming: FriendRequestItem[];
  outgoing: FriendRequestItem[];
  counts: { friends: number; incoming: number; outgoing: number };
};

export type FriendsSummary = {
  friends: number;
  incoming: number;
};

export type FriendSearchItem = {
  id: number;
  name: string;
  avatar: string | null;
  level: number;
  relationship: FriendshipRelationship;
  requestId: string | null;
};

export type FriendProfileData = {
  friendshipId: string;
  user: {
    id: number;
    name: string;
    image: string | null;
    level: number;
    xpPoints: number;
    coins: number;
    streakCount: number;
    longestStreak: number;
    totalTasksCompleted: number;
    currentTheme: string | null;
    timezone: string | null;
    memberSince: string | null;
  };
  showcase: ProfileShowcaseData;
};

const friendUserSelect = {
  id_usuario: true,
  name: true,
  foto_perfil: true,
  level: true,
  currentTheme: true,
  streakCount: true,
  email: true,
} satisfies Prisma.UsuarioSelect;

type FriendUsuarioRow = {
  id_usuario: number;
  name: string | null;
  foto_perfil: string | null;
  level: number;
  currentTheme: string | null;
  streakCount: number;
  email: string;
};

function displayName(name: string | null): string {
  return name?.trim() || "Usuário";
}

async function loadAvatarsByEmail(
  emails: readonly string[],
): Promise<Map<string, string | null>> {
  const unique = [...new Set(emails)];
  if (unique.length === 0) return new Map();

  const rows = await prisma.user.findMany({
    where: { email: { in: unique } },
    select: { email: true, image: true },
  });

  return new Map(rows.map((row) => [row.email, row.image]));
}

function mapFriendUser(
  usuario: FriendUsuarioRow,
  avatars: Map<string, string | null>,
): FriendUserSummary {
  return {
    id: usuario.id_usuario,
    name: displayName(usuario.name),
    avatar: usuario.foto_perfil ?? avatars.get(usuario.email) ?? null,
    level: usuario.level,
    currentTheme: usuario.currentTheme,
    streakCount: usuario.streakCount,
  };
}

/**
 * Carrega a rede completa do usuário em uma única consulta. Nunca expõe
 * e-mail, papel, moedas ou XP de terceiros: só o resumo público.
 */
export async function loadFriendsOverview(
  userId: number,
): Promise<FriendsOverview> {
  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    orderBy: { createdAt: "desc" },
    include: {
      requester: { select: friendUserSelect },
      addressee: { select: friendUserSelect },
    },
  });

  const rows = friendships.map((friendship) => ({
    friendship,
    other:
      friendship.requesterId === userId
        ? friendship.addressee
        : friendship.requester,
  }));

  const avatars = await loadAvatarsByEmail(
    rows.map(({ other }) => other.email),
  );

  const friends: FriendListItem[] = [];
  const incoming: FriendRequestItem[] = [];
  const outgoing: FriendRequestItem[] = [];

  for (const { friendship, other } of rows) {
    if (friendship.status === "accepted") {
      friends.push({
        friendshipId: friendship.id,
        user: mapFriendUser(other, avatars),
        since:
          friendship.acceptedAt?.toISOString() ??
          friendship.createdAt.toISOString(),
      });
    } else if (friendship.status === "pending") {
      const item: FriendRequestItem = {
        friendshipId: friendship.id,
        user: mapFriendUser(other, avatars),
        createdAt: friendship.createdAt.toISOString(),
      };

      if (friendship.addresseeId === userId) incoming.push(item);
      else outgoing.push(item);
    }
  }

  friends.sort((a, b) => a.user.name.localeCompare(b.user.name, "pt-BR"));

  return {
    friends,
    incoming,
    outgoing,
    counts: {
      friends: friends.length,
      incoming: incoming.length,
      outgoing: outgoing.length,
    },
  };
}

export async function loadFriendsSummary(
  userId: number,
): Promise<FriendsSummary> {
  const [friends, incoming] = await Promise.all([
    prisma.friendship.count({
      where: {
        status: "accepted",
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
    }),
    prisma.friendship.count({
      where: { status: "pending", addresseeId: userId },
    }),
  ]);

  return { friends, incoming };
}

export async function searchUsersForFriendship(
  viewerId: number,
  rawQuery: string,
): Promise<FriendSearchItem[]> {
  const query = normalizeFriendSearchQuery(rawQuery);
  if (!isValidFriendSearchQuery(query)) return [];

  const users = await prisma.usuario.findMany({
    where: {
      id_usuario: { not: viewerId },
      name: { contains: query, mode: "insensitive" },
    },
    orderBy: { name: "asc" },
    take: FRIENDS_SEARCH_LIMIT,
    select: friendUserSelect,
  });

  if (users.length === 0) return [];

  const userIds = users.map((user) => user.id_usuario);
  const [friendships, avatars] = await Promise.all([
    prisma.friendship.findMany({
      where: {
        OR: [
          { requesterId: viewerId, addresseeId: { in: userIds } },
          { addresseeId: viewerId, requesterId: { in: userIds } },
        ],
      },
      select: {
        id: true,
        requesterId: true,
        addresseeId: true,
        status: true,
      },
    }),
    loadAvatarsByEmail(users.map((user) => user.email)),
  ]);

  const relationships = new Map<
    number,
    { requestId: string; relationship: FriendshipRelationship }
  >();

  for (const friendship of friendships) {
    const otherId =
      friendship.requesterId === viewerId
        ? friendship.addresseeId
        : friendship.requesterId;

    relationships.set(otherId, {
      requestId: friendship.id,
      relationship: getFriendshipRelationship(friendship, viewerId),
    });
  }

  return users.map((user) => {
    const found = relationships.get(user.id_usuario);

    return {
      id: user.id_usuario,
      name: displayName(user.name),
      avatar: user.foto_perfil ?? avatars.get(user.email) ?? null,
      level: user.level,
      relationship: found?.relationship ?? "none",
      requestId: found?.requestId ?? null,
    };
  });
}

export async function getAcceptedFriendship(
  viewerId: number,
  targetId: number,
): Promise<{ id: string } | null> {
  return prisma.friendship.findFirst({
    where: {
      status: "accepted",
      OR: [
        { requesterId: viewerId, addresseeId: targetId },
        { requesterId: targetId, addresseeId: viewerId },
      ],
    },
    select: { id: true },
  });
}

/**
 * Retorna os dados do perfil de um amigo apenas se existir amizade aceita.
 * `null` deve virar 404 na página e na API.
 */
export async function loadFriendProfile(
  viewerId: number,
  targetId: number,
): Promise<FriendProfileData | null> {
  const friendship = await getAcceptedFriendship(viewerId, targetId);
  if (!friendship) return null;

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: targetId },
    select: {
      id_usuario: true,
      name: true,
      email: true,
      foto_perfil: true,
      level: true,
      xpPoints: true,
      coins: true,
      streakCount: true,
      longestStreak: true,
      totalTasksCompleted: true,
      currentTheme: true,
      timezone: true,
      data_criacao: true,
    },
  });

  if (!usuario) return null;

  const [nextAuthUser, showcase] = await Promise.all([
    prisma.user.findUnique({
      where: { email: usuario.email },
      select: { image: true },
    }),
    loadProfileShowcase(usuario.id_usuario),
  ]);

  return {
    friendshipId: friendship.id,
    user: {
      id: usuario.id_usuario,
      name: displayName(usuario.name),
      image: usuario.foto_perfil ?? nextAuthUser?.image ?? null,
      level: usuario.level,
      xpPoints: usuario.xpPoints,
      coins: usuario.coins,
      streakCount: usuario.streakCount,
      longestStreak: usuario.longestStreak,
      totalTasksCompleted: usuario.totalTasksCompleted,
      currentTheme: usuario.currentTheme,
      timezone: usuario.timezone,
      memberSince: usuario.data_criacao?.toISOString() ?? null,
    },
    showcase,
  };
}
