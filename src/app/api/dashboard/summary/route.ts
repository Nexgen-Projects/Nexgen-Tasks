import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/dashboard";
import { getUsuarioId } from "@/lib/usuario";

/**
 * GET /api/dashboard/summary?tz=America/Sao_Paulo
 * Retorna as agregações prontas do dashboard. `tz` é o fuso IANA do navegador,
 * usado para definir "hoje", "semana" e "atrasadas".
 */
export async function GET(req: Request) {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const tz = new URL(req.url).searchParams.get("tz");

  try {
    const summary = await getDashboardSummary(id_usuario, tz);
    if (!summary) {
      return NextResponse.json(
        { error: "Usuário não encontrado" },
        { status: 404 },
      );
    }
    return NextResponse.json(summary);
  } catch (error) {
    console.error("[dashboard/summary]", error);
    return NextResponse.json(
      { error: "Não foi possível carregar o resumo" },
      { status: 500 },
    );
  }
}
