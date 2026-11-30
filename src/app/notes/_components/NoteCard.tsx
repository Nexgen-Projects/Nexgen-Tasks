"use client";

import { useRouter } from "next/navigation";
import { Pencil, Pin, Trash2 } from "lucide-react";
import { getNoteColorBackground, type NoteItem } from "@/lib/notes";
import { stripHtml } from "@/lib/note-html";

interface NoteCardProps {
  note: NoteItem;
  onTogglePin: (note: NoteItem) => void;
  onDelete: (note: NoteItem) => void;
  pinDisabled?: boolean;
}

export default function NoteCard({
  note,
  onTogglePin,
  onDelete,
  pinDisabled = false,
}: NoteCardProps) {
  const router = useRouter();
  const preview = stripHtml(note.content);
  const href = `/notes/${note.id}`;

  function openNote() {
    router.push(href);
  }

  return (
    <article
      role="link"
      tabIndex={0}
      aria-label={`Abrir anotação ${note.title}`}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        openNote();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openNote();
        }
      }}
      style={{ backgroundColor: getNoteColorBackground(note.color) }}
      className="flex min-h-52 cursor-pointer flex-col rounded-[24px] border border-[var(--subbackground)] p-4 shadow-sm outline-none transition hover:-translate-y-0.5 hover:border-[var(--primary)]/35 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {note.pinned && (
            <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-[var(--bgcard)]/65 px-2.5 py-1 text-[11px] font-bold text-[var(--primary)]">
              <Pin className="h-3 w-3" aria-hidden />
              Fixada
            </span>
          )}
          <h2 className="break-words text-base font-bold leading-6 text-[var(--text)]">
            {note.title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onTogglePin(note);
            }}
            disabled={pinDisabled}
            aria-label={note.pinned ? "Desafixar anotação" : "Fixar anotação"}
            title={note.pinned ? "Desafixar" : "Fixar"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bgcard)]/55 text-[var(--text)] transition hover:bg-[var(--bgcard)] disabled:cursor-not-allowed disabled:opacity-50 ${
              note.pinned ? "text-[var(--primary)]" : "text-[var(--subText)]"
            }`}
          >
            <Pin
              className={`h-4 w-4 ${note.pinned ? "fill-current" : ""}`}
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              openNote();
            }}
            aria-label="Editar anotação"
            title="Editar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bgcard)]/55 text-[var(--subText)] transition hover:bg-[var(--bgcard)] hover:text-[var(--text)]"
          >
            <Pencil className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDelete(note);
            }}
            aria-label="Excluir anotação"
            title="Excluir"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10 text-red-500 transition hover:bg-red-500/18"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {preview && (
        <p className="mt-3 line-clamp-8 whitespace-pre-line break-words text-sm leading-6 text-[var(--text)]">
          {preview}
        </p>
      )}
    </article>
  );
}
