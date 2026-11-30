import { NextResponse } from "next/server";
import {
  readNoteJsonRequest,
  serializeNote,
  validateNotePatchInput,
} from "@/lib/notes";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const body = await readNoteJsonRequest(req);
  if (body.status === "too-large") {
    return NextResponse.json(
      { error: "Corpo da requisição muito grande" },
      { status: 413 },
    );
  }
  if (body.status === "invalid-json") {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  let payload;
  try {
    payload = validateNotePatchInput(body.payload);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Dados da anotação inválidos",
      },
      { status: 400 },
    );
  }

  try {
    const updatedNote = await prisma.$transaction(async (tx) => {
      const result = await tx.note.updateMany({
        where: { id, userId },
        data: payload,
      });

      if (result.count === 0) {
        return null;
      }

      return tx.note.findFirst({
        where: { id, userId },
      });
    });

    if (!updatedNote) {
      return NextResponse.json(
        { error: "Anotação não encontrada" },
        { status: 404 },
      );
    }

    return NextResponse.json(serializeNote(updatedNote));
  } catch {
    return NextResponse.json(
      { error: "Não foi possível atualizar a anotação" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const result = await prisma.note.deleteMany({
      where: { id, userId },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { error: "Anotação não encontrada" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível excluir a anotação" },
      { status: 500 },
    );
  }
}
