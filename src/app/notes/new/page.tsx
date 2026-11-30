import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import NotesEditorPage from "../_components/NotesEditorPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nova anotação",
};

export default async function NewNotePage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  return <NotesEditorPage note={null} />;
}
