import { NextResponse } from "next/server";
import { isValidFriendshipId } from "@/lib/friends";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export const dynamic = "force-dynamic";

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
    return NextResponse.json({ error: "Amizade inválida" }, { status: 400 });
  }

  const deleted = await prisma.friendship.deleteMany({
    where: {
      id,
      status: "accepted",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
  });

  if (deleted.count === 0) {
    return NextResponse.json(
      { error: "Amizade não encontrada" },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true });
}
