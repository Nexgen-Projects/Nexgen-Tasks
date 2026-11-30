import { NextResponse } from "next/server";
import {
  readNoteJsonRequest,
  serializeNote,
  validateNoteInput,
} from "@/lib/notes";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export async function GET() {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const notes = await prisma.note.findMany({
      where: { userId },
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
    });

    return NextResponse.json(notes.map(serializeNote));
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar as anotações" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const userId = await getUsuarioId();

  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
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
    payload = validateNoteInput(body.payload);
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
    const note = await prisma.note.create({
      data: {
        ...payload,
        userId,
      },
    });

    return NextResponse.json(serializeNote(note), { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível criar a anotação" },
      { status: 500 },
    );
  }
}
