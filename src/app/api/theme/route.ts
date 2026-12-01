import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json(
      { currentTheme: "default", level: 1, unlockedThemes: [] },
      { headers: NO_STORE_HEADERS },
    );
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario },
    select: {
      currentTheme: true,
      level: true,
      unlockedThemes: true,
    },
  });

  if (!usuario) {
    return NextResponse.json(
      { currentTheme: "default", level: 1, unlockedThemes: [] },
      { headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      currentTheme: usuario.currentTheme ?? "default",
      level: usuario.level,
      unlockedThemes: usuario.unlockedThemes ?? [],
    },
    { headers: NO_STORE_HEADERS },
  );
}
