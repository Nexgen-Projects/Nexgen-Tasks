import { NextResponse } from "next/server";
import { equipTheme } from "@/app/loja/actions";
import { requireAdminMode } from "@/lib/admin-auth";
import {
  AdminTestToolError,
  getAdminTestToolCatalog,
  getAdminTestToolState,
  runAdminTestTool,
  type AdminTestToolInput,
} from "@/lib/admin-test-tools";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireAdminMode();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status },
    );
  }

  const catalog = await getAdminTestToolCatalog(auth.userId);
  return NextResponse.json(catalog);
}

export async function POST(req: Request) {
  const auth = await requireAdminMode();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status },
    );
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  const input: AdminTestToolInput = {
    action: typeof body.action === "string" ? body.action : "",
    operationId:
      typeof body.operationId === "string" ? body.operationId : "",
    amount: typeof body.amount === "number" ? body.amount : undefined,
    reason: typeof body.reason === "string" ? body.reason : undefined,
    item: typeof body.item === "string" ? body.item : undefined,
    date: typeof body.date === "string" ? body.date : undefined,
    dayType: typeof body.dayType === "string" ? body.dayType : undefined,
    achievementCode:
      typeof body.achievementCode === "string"
        ? body.achievementCode
        : undefined,
    themeId: typeof body.themeId === "string" ? body.themeId : undefined,
  };

  try {
    const result = await runAdminTestTool(auth.userId, input);

    if (input.action === "equip-theme") {
      const equipped = await equipTheme(input.themeId ?? "");
      if (!equipped.success) {
        throw new AdminTestToolError(
          equipped.error ?? "Não foi possível equipar o tema.",
        );
      }
      result.state = await getAdminTestToolState(auth.userId);
      result.applied = true;
      result.message = "Tema equipado.";
    }

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof AdminTestToolError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("[admin/test-tools] Falha ao executar ação:", error);
    return NextResponse.json(
      { error: "Não foi possível executar a ação de teste." },
      { status: 500 },
    );
  }
}
