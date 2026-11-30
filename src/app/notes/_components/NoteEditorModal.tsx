"use client";

import { useRef, useState } from "react";
import { Check, LoaderCircle, Pin, X } from "lucide-react";
import {
  MAX_NOTE_CONTENT_LENGTH,
  MAX_NOTE_TITLE_LENGTH,
  NOTE_COLOR_PRESETS,
  getNoteColorBackground,
  type NoteColor,
  type NoteItem,
  type NotePayload,
} from "@/lib/notes";

interface NoteEditorModalProps {
  note?: NoteItem | null;
  onClose: () => void;
  onSave: (payload: NotePayload) => Promise<boolean>;
}

export default function NoteEditorModal({
  note,
  onClose,
  onSave,
}: NoteEditorModalProps) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [color, setColor] = useState<NoteColor>(note?.color ?? "default");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || submitLockRef.current) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    let success = false;

    try {
      success = await onSave({
        title: title.trim(),
        content: content.trim() || null,
        pinned,
        color,
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }

    if (success) onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
      style={{
        height: "100dvh",
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="note-editor-title"
        aria-busy={isSubmitting}
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-[28px] border border-[var(--subbackground)] bg-[var(--bgcard)] shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--subbackground)] bg-[var(--bgcard)]/95 px-5 py-5 backdrop-blur-sm sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--subText)]">
              Anotações
            </p>
            <h2
              id="note-editor-title"
              className="mt-2 text-2xl font-bold text-[var(--text)]"
            >
              {note ? "Editar anotação" : "Nova anotação"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar editor de anotação"
            className="rounded-full p-2 text-[var(--subText)] transition hover:bg-[var(--subbackground)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <fieldset
            disabled={isSubmitting}
            className="min-w-0 space-y-5 border-0 p-5 sm:p-6"
          >
            <div>
              <label
                htmlFor="note-title"
                className="mb-2 block text-sm font-semibold text-[var(--text)]"
              >
                Título
              </label>
              <input
                id="note-title"
                type="text"
                required
                autoFocus
                maxLength={MAX_NOTE_TITLE_LENGTH}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex.: Ideias para o projeto"
                className="w-full rounded-2xl border border-transparent bg-[var(--subbackground)] px-4 py-3 text-base text-[var(--text)] outline-none transition placeholder:text-[var(--subText)] focus:border-[var(--primary)] focus:bg-[var(--bgcard)] sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="note-content"
                className="mb-2 block text-sm font-semibold text-[var(--text)]"
              >
                Conteúdo
              </label>
              <textarea
                id="note-content"
                maxLength={MAX_NOTE_CONTENT_LENGTH}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="Escreva sua anotação em texto simples..."
                rows={7}
                className="w-full resize-y rounded-2xl border border-transparent bg-[var(--subbackground)] px-4 py-3 text-base leading-6 text-[var(--text)] outline-none transition placeholder:text-[var(--subText)] focus:border-[var(--primary)] focus:bg-[var(--bgcard)] sm:text-sm"
              />
            </div>

            <div>
              <span className="mb-2 block text-sm font-semibold text-[var(--text)]">
                Cor
              </span>
              <div
                role="group"
                aria-label="Cor da anotação"
                className="flex flex-wrap gap-2.5"
              >
                {NOTE_COLOR_PRESETS.map((preset) => {
                  const selected = color === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setColor(preset.value)}
                      aria-label={preset.label}
                      aria-pressed={selected}
                      title={preset.label}
                      style={{ backgroundColor: getNoteColorBackground(preset.value) }}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition ${
                        selected
                          ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/35"
                          : "border-[var(--subbackground)] hover:border-[var(--primary)]/50"
                      }`}
                    >
                      {selected && (
                        <Check className="h-4 w-4 text-[var(--text)]" aria-hidden />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-[var(--subbackground)] px-4 py-3 text-sm font-semibold text-[var(--text)]">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(event) => setPinned(event.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <Pin className="h-4 w-4 text-[var(--primary)]" aria-hidden />
              Fixar anotação
            </label>
          </fieldset>

          <div className="sticky bottom-0 flex justify-end gap-3 border-t border-[var(--subbackground)] bg-[var(--bgcard)]/95 px-5 py-4 backdrop-blur-sm sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-full bg-[var(--subbackground)] px-5 py-3 text-sm font-bold text-[var(--text)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] px-6 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting && (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              )}
              {isSubmitting ? "Salvando..." : note ? "Salvar alterações" : "Criar anotação"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
