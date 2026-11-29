import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "A compra de temas foi desativada. Os temas agora são desbloqueados por nível.",
    },
    { status: 410 },
  );
}
