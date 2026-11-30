import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { isValidNoteId, serializeNote } from "@/lib/notes";
import { prisma } from "@/lib/prisma";
import NotesEditorPage from "../_components/NotesEditorPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editar anotação",
};

export default async function EditNotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const { id } = await params;

  if (!isValidNoteId(id)) {
    notFound();
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: session.user.email },
    select: { id_usuario: true },
  });

  if (!usuario) {
    redirect("/login");
  }

  const note = await prisma.note.findFirst({
    where: { id, userId: usuario.id_usuario },
  });

  if (!note) {
    notFound();
  }

  return <NotesEditorPage note={serializeNote(note)} />;
}
