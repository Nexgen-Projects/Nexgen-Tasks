import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { serializeNote } from "@/lib/notes";
import { prisma } from "@/lib/prisma";
import NotesPageClient from "./_components/NotesPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anotações",
};

export default async function NotesPage() {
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

  const notes = await prisma.note.findMany({
    where: { userId: usuario.id_usuario },
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
  });

  return <NotesPageClient initialNotes={notes.map(serializeNote)} />;
}
