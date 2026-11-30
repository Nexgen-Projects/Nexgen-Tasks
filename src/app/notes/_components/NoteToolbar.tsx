"use client";

import {
  Bold,
  List,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
} from "lucide-react";

interface NoteToolbarProps {
  disabled?: boolean;
  onBold: () => void;
  onToggleCase: () => void;
  onUnorderedList: () => void;
  onOrderedList: () => void;
  onIndent: () => void;
  onOutdent: () => void;
}

const buttonClassName =
  "inline-flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-sm font-bold text-[var(--text)] transition hover:bg-[var(--subbackground)] disabled:cursor-not-allowed disabled:opacity-50";

function preventFocusLoss(event: React.MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

export default function NoteToolbar({
  disabled = false,
  onBold,
  onToggleCase,
  onUnorderedList,
  onOrderedList,
  onIndent,
  onOutdent,
}: NoteToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Formatação do texto"
      className="note-toolbar sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)]/95 p-1.5 shadow-sm backdrop-blur"
    >
      <button
        type="button"
        onMouseDown={preventFocusLoss}
        onClick={onBold}
        disabled={disabled}
        aria-label="Negrito (Ctrl+B)"
        title="Negrito (Ctrl+B)"
        className={buttonClassName}
      >
        <Bold className="h-4 w-4" aria-hidden />
      </button>

      <button
        type="button"
        onMouseDown={preventFocusLoss}
        onClick={onToggleCase}
        disabled={disabled}
        aria-label="Alternar maiúsculas e minúsculas"
        title="Alternar maiúsculas e minúsculas"
        className={buttonClassName}
      >
        <span aria-hidden className="text-xs font-black tracking-tight">
          AA
        </span>
      </button>

      <span
        aria-hidden
        className="mx-1 h-6 w-px bg-[var(--subbackground)]"
      />

      <button
        type="button"
        onMouseDown={preventFocusLoss}
        onClick={onUnorderedList}
        disabled={disabled}
        aria-label="Lista com marcadores"
        title="Lista com marcadores"
        className={buttonClassName}
      >
        <List className="h-4 w-4" aria-hidden />
      </button>

      <button
        type="button"
        onMouseDown={preventFocusLoss}
        onClick={onOrderedList}
        disabled={disabled}
        aria-label="Lista numerada"
        title="Lista numerada"
        className={buttonClassName}
      >
        <ListOrdered className="h-4 w-4" aria-hidden />
      </button>

      <button
        type="button"
        onMouseDown={preventFocusLoss}
        onClick={onOutdent}
        disabled={disabled}
        aria-label="Diminuir recuo (Shift+Tab)"
        title="Diminuir recuo (Shift+Tab)"
        className={buttonClassName}
      >
        <ListIndentDecrease className="h-4 w-4" aria-hidden />
      </button>

      <button
        type="button"
        onMouseDown={preventFocusLoss}
        onClick={onIndent}
        disabled={disabled}
        aria-label="Aumentar recuo (Tab)"
        title="Aumentar recuo (Tab)"
        className={buttonClassName}
      >
        <ListIndentIncrease className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
