import { NextResponse } from "next/server";
import { isValidFriendshipId } from "@/lib/friends";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

type RequestBody = { action?: unknown };

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { id } = await params;

  if (!isValidFriendshipId(id)) {
    return NextResponse.json(
      { error: "Solicitação inválida" },
      { status: 400 },
    );
  }

  const body = (await request.json().catch(() => null)) as RequestBody | null;
  const action = body?.action;

  if (action !== "accept" && action !== "decline") {
    return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
  }

  const friendship = await prisma.friendship.findFirst({
    where: { id, addresseeId: userId, status: "pending" },
    select: { id: true },
  });

  if (!friendship) {
    return NextResponse.json(
      { error: "Solicitação não encontrada" },
      { status: 404 },
    );
  }

  if (action === "accept") {
    await prisma.friendship.update({
      where: { id: friendship.id },
      data: { status: "accepted", acceptedAt: new Date() },
    });

    return NextResponse.json({ success: true, status: "accepted" });
  }

  await prisma.friendship.delete({ where: { id: friendship.id } });

  return NextResponse.json({ success: true, status: "declined" });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { id } = await params;

  if (!isValidFriendshipId(id)) {
    return NextResponse.json(
      { error: "Solicitação inválida" },
      { status: 400 },
    );
  }

  const deleted = await prisma.friendship.deleteMany({
    where: { id, requesterId: userId, status: "pending" },
  });

  if (deleted.count === 0) {
    return NextResponse.json(
      { error: "Solicitação não encontrada" },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true });
}
