import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import {
  parseFriendUserId,
  resolveFriendRequestOutcome,
  type FriendRequestOutcome,
} from "@/lib/friends";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

type RequestBody = { userId?: unknown };

type RequestResult = {
  outcome: FriendRequestOutcome;
  friendship: { id: string; status: string } | null;
};

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function sendFriendRequest(
  userId: number,
  targetUserId: number,
): Promise<RequestResult> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, addresseeId: targetUserId },
          { requesterId: targetUserId, addresseeId: userId },
        ],
      },
      select: {
        id: true,
        requesterId: true,
        addresseeId: true,
        status: true,
      },
    });

    const outcome = resolveFriendRequestOutcome(existing, userId);

    if (outcome === "already_friends" || outcome === "already_pending") {
      return {
        outcome,
        friendship: existing
          ? { id: existing.id, status: existing.status }
          : null,
      };
    }

    if (outcome === "accepted" && existing) {
      const accepted = await tx.friendship.update({
        where: { id: existing.id },
        data: { status: "accepted", acceptedAt: new Date() },
        select: { id: true, status: true },
      });

      return { outcome, friendship: accepted };
    }

    const created = await tx.friendship.create({
      data: {
        requesterId: userId,
        addresseeId: targetUserId,
        status: "pending",
      },
      select: { id: true, status: true },
    });

    return { outcome, friendship: created };
  });
}

export async function POST(request: Request) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as RequestBody | null;
  const targetUserId = parseFriendUserId(body?.userId);

  if (!targetUserId) {
    return NextResponse.json(
      { error: "Usuário inválido" },
      { status: 400 },
    );
  }

  if (targetUserId === userId) {
    return NextResponse.json(
      { error: "Você não pode adicionar a si mesmo" },
      { status: 400 },
    );
  }

  const target = await prisma.usuario.findUnique({
    where: { id_usuario: targetUserId },
    select: { id_usuario: true },
  });

  if (!target) {
    return NextResponse.json(
      { error: "Usuário não encontrado" },
      { status: 404 },
    );
  }

  try {
    let result: RequestResult;

    try {
      result = await sendFriendRequest(userId, targetUserId);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Corrida entre dois convites: relê o par canônico e trata de forma
      // idempotente (aceita automaticamente se o convite veio do outro lado).
      result = await sendFriendRequest(userId, targetUserId);
    }

    const status =
      result.outcome === "requested"
        ? 201
        : result.outcome === "already_friends"
          ? 409
          : 200;

    return NextResponse.json(result, { status });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível enviar a solicitação" },
      { status: 500 },
    );
  }
}
