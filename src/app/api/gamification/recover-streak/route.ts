import { NextResponse } from "next/server";
import {
  recoverStreak,
  StreakRecoveryError,
} from "@/lib/streak-recovery-service";
import { getUsuarioId } from "@/lib/usuario";

/**
 * POST /api/gamification/recover-streak
 * Restaura a ofensiva perdida ontem cobrando moedas. A identidade vem apenas
 * da sessão; o corpo da requisição é ignorado.
 */
export const maxDuration = 30;

export async function POST() {
  const id_usuario = await getUsuarioId();
  if (!id_usuario) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const result = await recoverStreak(id_usuario);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof StreakRecoveryError) {
      return NextResponse.json(
        {
          error: error.message,
          reason: error.code,
          ...(error.code === "saldo-insuficiente"
            ? { available: error.available, required: error.required }
            : {}),
        },
        { status: error.status },
      );
    }

    console.error("[gamification/recover-streak]", error);
    return NextResponse.json(
      { error: "Não foi possível restaurar a ofensiva" },
      { status: 500 },
    );
  }
}
