"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, Search, StickyNote, X } from "lucide-react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import ConfirmModal from "@/components/ConfirmModal";
import MobileNavigation from "@/components/MobileNavigation";
import {
  noteMatchesSearch,
  sortNotes,
  toggleNotePin,
  type NoteItem,
  type NotePayload,
} from "@/lib/notes";
import NoteCard from "./NoteCard";
import NoteEditorModal from "./NoteEditorModal";

interface NotesPageClientProps {
  initialNotes: NoteItem[];
}

export default function NotesPageClient({ initialNotes }: NotesPageClientProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [searchTerm, setSearchTerm] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<NoteItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pinningIds, setPinningIds] = useState<Set<string>>(new Set());
  const pinLocksRef = useRef(new Set<string>());
  const deleteLockRef = useRef(false);

  const filteredNotes = useMemo(
    () => sortNotes(notes.filter((note) => noteMatchesSearch(note, searchTerm))),
    [notes, searchTerm],
  );

  function openCreateModal() {
    setEditingNote(null);
    setEditorOpen(true);
  }

  function openEditModal(note: NoteItem) {
    setEditingNote(note);
    setEditorOpen(true);
  }

  async function handleSave(payload: NotePayload): Promise<boolean> {
    const isEditing = Boolean(editingNote);

    try {
      const response = await fetch(
        isEditing ? `/api/notes/${editingNote?.id}` : "/api/notes",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json().catch(() => null)) as
        | (NoteItem & { error?: string })
        | { error?: string }
        | null;

      if (!response.ok || !result || !("id" in result)) {
        toast.error(result?.error ?? "Não foi possível salvar a anotação.");
        return false;
      }

      const savedNote = result as NoteItem;
      setNotes((current) =>
        sortNotes(
          isEditing
            ? current.map((note) => (note.id === savedNote.id ? savedNote : note))
            : [...current, savedNote],
        ),
      );
      toast.success(isEditing ? "Anotação atualizada!" : "Anotação criada!");
      return true;
    } catch {
      toast.error("Não foi possível salvar a anotação.");
      return false;
    }
  }

  async function handleTogglePin(note: NoteItem) {
    if (pinLocksRef.current.has(note.id)) return;

    const previousNotes = notes;
    const optimisticNotes = toggleNotePin(notes, note.id, !note.pinned);
    pinLocksRef.current.add(note.id);
    setPinningIds((current) => new Set(current).add(note.id));
    setNotes(optimisticNotes);

    try {
      const response = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !note.pinned }),
      });
      const updated = (await response.json().catch(() => null)) as
        | (NoteItem & { error?: string })
        | { error?: string }
        | null;

      if (!response.ok || !updated || !("id" in updated)) {
        setNotes(previousNotes);
        toast.error(updated?.error ?? "Não foi possível atualizar o pin.");
        return;
      }

      const savedNote = updated as NoteItem;
      setNotes((current) =>
        sortNotes(
          current.map((item) => (item.id === savedNote.id ? savedNote : item)),
        ),
      );
    } catch {
      setNotes(previousNotes);
      toast.error("Não foi possível atualizar o pin.");
    } finally {
      pinLocksRef.current.delete(note.id);
      setPinningIds((current) => {
        const next = new Set(current);
        next.delete(note.id);
        return next;
      });
    }
  }

  async function handleDeleteConfirmed() {
    const note = noteToDelete;
    if (!note || deleteLockRef.current) return;

    deleteLockRef.current = true;
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/notes/${note.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        toast.error(result?.error ?? "Não foi possível excluir a anotação.");
        return;
      }

      setNotes((current) => current.filter((item) => item.id !== note.id));
      setNoteToDelete(null);
      toast.success("Anotação excluída!");
    } catch {
      toast.error("Não foi possível excluir a anotação.");
    } finally {
      deleteLockRef.current = false;
      setIsDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(75,185,255,0.18),_transparent_32%),linear-gradient(180deg,var(--background),var(--background-2))]">
      <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />
      <MobileNavigation />

      <main className="mx-auto max-w-[1600px] px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:ml-[290px] lg:px-8 lg:py-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="hidden lg:block">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--subText)]">
              Seu espaço de ideias
            </p>
            <h1 className="mt-2 text-3xl font-bold text-[var(--text)]">
              Anotações
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--subText)]">
              Guarde ideias, lembretes e detalhes sem transformar tudo em tarefa.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-lg sm:w-auto"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Nova anotação
          </button>
        </div>

        <div className="relative mb-6 w-full max-w-xl">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--subText)]"
            aria-hidden
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            aria-label="Buscar anotações"
            placeholder="Buscar por título ou conteúdo..."
            className="w-full rounded-full border border-transparent bg-[var(--bgcard)] py-3 pl-12 pr-12 text-base text-[var(--text)] shadow-sm outline-none transition placeholder:text-[var(--subText)] focus:border-[var(--primary)]/45 focus:ring-2 focus:ring-[var(--primary)]/15 sm:text-sm"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--subText)] transition hover:bg-[var(--subbackground)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        {notes.length === 0 ? (
          <section className="rounded-[28px] border border-dashed border-[var(--subbackground)] bg-[var(--bgcard)]/82 px-6 py-16 text-center shadow-sm">
            <StickyNote className="mx-auto h-14 w-14 text-[var(--primary)]" aria-hidden />
            <h2 className="mt-5 text-2xl font-bold text-[var(--text)]">
              Nenhuma anotação por aqui
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--subText)]">
              Crie sua primeira anotação para guardar ideias e lembretes com segurança.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Criar primeira anotação
            </button>
          </section>
        ) : filteredNotes.length === 0 ? (
          <section className="rounded-[28px] border border-dashed border-[var(--subbackground)] bg-[var(--bgcard)]/82 px-6 py-16 text-center">
            <Search className="mx-auto h-12 w-12 text-[var(--subText)]" aria-hidden />
            <h2 className="mt-4 text-xl font-bold text-[var(--text)]">
              Nenhuma anotação encontrada
            </h2>
            <p className="mt-2 text-sm text-[var(--subText)]">
              Tente buscar por outro título ou trecho do conteúdo.
            </p>
          </section>
        ) : (
          <section className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredNotes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                onEdit={openEditModal}
                onTogglePin={handleTogglePin}
                onDelete={setNoteToDelete}
                pinDisabled={pinningIds.has(note.id)}
              />
            ))}
          </section>
        )}
      </main>

      {editorOpen && (
        <NoteEditorModal
          note={editingNote}
          onClose={() => {
            setEditorOpen(false);
            setEditingNote(null);
          }}
          onSave={handleSave}
        />
      )}

      {noteToDelete && (
        <ConfirmModal
          message={`Deseja excluir "${noteToDelete.title}"?`}
          onConfirm={handleDeleteConfirmed}
          onCancel={() => {
            if (!isDeleting) setNoteToDelete(null);
          }}
          loading={isDeleting}
        />
      )}
    </div>
  );
}
