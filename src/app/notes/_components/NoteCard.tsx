"use client";

import { Pencil, Pin, Trash2 } from "lucide-react";
import { getNoteColorBackground, type NoteItem } from "@/lib/notes";

interface NoteCardProps {
  note: NoteItem;
  onEdit: (note: NoteItem) => void;
  onTogglePin: (note: NoteItem) => void;
  onDelete: (note: NoteItem) => void;
  pinDisabled?: boolean;
}

export default function NoteCard({
  note,
  onEdit,
  onTogglePin,
  onDelete,
  pinDisabled = false,
}: NoteCardProps) {
  return (
    <article
      style={{ backgroundColor: getNoteColorBackground(note.color) }}
      className="flex min-h-52 flex-col rounded-[24px] border border-[var(--subbackground)] p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--primary)]/35 hover:shadow-lg sm:p-5"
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
            onClick={() => onTogglePin(note)}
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
            onClick={() => onEdit(note)}
            aria-label="Editar anotação"
            title="Editar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bgcard)]/55 text-[var(--subText)] transition hover:bg-[var(--bgcard)] hover:text-[var(--text)]"
          >
            <Pencil className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => onDelete(note)}
            aria-label="Excluir anotação"
            title="Excluir"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10 text-red-500 transition hover:bg-red-500/18"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {note.content && (
        <p className="mt-3 line-clamp-8 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text)]">
          {note.content}
        </p>
      )}
    </article>
  );
}
