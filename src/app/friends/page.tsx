import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, Users } from "lucide-react";
import MobileNavigation from "@/components/MobileNavigation";
import { authOptions } from "@/lib/auth";
import { loadFriendsOverview } from "@/lib/friends-data";
import { prisma } from "@/lib/prisma";
import FriendsClient from "./_components/FriendsClient";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: { id_usuario: true },
  });

  if (!usuario) {
    redirect("/login");
  }

  const overview = await loadFriendsOverview(usuario.id_usuario);

  return (
    <>
      <MobileNavigation />
      <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 lg:ml-[290px] lg:px-8 lg:py-8">
          <Link
            href="/profile"
            className="inline-flex w-fit min-h-[36px] items-center gap-2 text-sm font-semibold text-[var(--secondary)] transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Voltar ao perfil
          </Link>

          <header className="rounded-3xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--text)]">
                  <Users
                    className="h-6 w-6 shrink-0 text-[var(--primary)]"
                    aria-hidden
                  />
                  Amigos
                </h1>
                <p className="mt-1 text-sm text-[var(--subText)]">
                  Encontre pessoas, responda solicitações e visite perfis.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-1 text-[var(--text)] tabular-nums">
                  <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {overview.counts.friends}{" "}
                  {overview.counts.friends === 1 ? "amigo" : "amigos"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--subbackground)] px-3 py-1 text-[var(--text)] tabular-nums">
                  {overview.counts.incoming}{" "}
                  {overview.counts.incoming === 1
                    ? "solicitação recebida"
                    : "solicitações recebidas"}
                </span>
              </div>
            </div>
          </header>

          <FriendsClient initialOverview={overview} />
        </main>
      </div>
    </>
  );
}
