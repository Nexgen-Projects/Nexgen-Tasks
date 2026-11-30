import { cookies } from "next/headers";
import { isAdminModeCookieEnabled } from "@/lib/admin-mode";
import { prisma } from "@/lib/prisma";
import { getUsuarioId } from "@/lib/usuario";

export async function isAdminModeEnabledForUser(userId: number) {
  const [usuario, cookieStore] = await Promise.all([
    prisma.usuario.findUnique({
      where: { id_usuario: userId },
      select: { role: true },
    }),
    cookies(),
  ]);

  return (
    usuario?.role === "USER_ADMIN" &&
    isAdminModeCookieEnabled(cookieStore.toString())
  );
}

export async function requireAdminMode() {
  const userId = await getUsuarioId();

  if (!userId) {
    return { ok: false as const, status: 401, error: "Não autorizado" };
  }

  if (!(await isAdminModeEnabledForUser(userId))) {
    return {
      ok: false as const,
      status: 403,
      error: "Modo Admin necessário",
    };
  }

  return { ok: true as const, userId };
}
