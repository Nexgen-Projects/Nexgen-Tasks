"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  List,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
  Smile,
} from "lucide-react";

import { NOTE_EMOJI_CATEGORIES } from "@/lib/note-emojis";

interface NoteToolbarProps {
  disabled?: boolean;
  onBold: () => void;
  onToggleCase: () => void;
  onInsertEmoji: (emoji: string) => void;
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
  onInsertEmoji,
  onUnorderedList,
  onOrderedList,
  onIndent,
  onOutdent,
}: NoteToolbarProps) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!emojiOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (emojiButtonRef.current?.contains(target)) return;
      setEmojiOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setEmojiOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [emojiOpen]);

  const popoverVisible = emojiOpen && !disabled;

  return (
    <div
      role="toolbar"
      aria-label="Formatação do texto"
      className="note-toolbar sticky top-0 z-10 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)]/95 p-1.5 shadow-sm backdrop-blur"
    >
      <div className="relative flex flex-wrap items-center gap-1">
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

        <button
          ref={emojiButtonRef}
          type="button"
          onMouseDown={preventFocusLoss}
          onClick={() => setEmojiOpen((open) => !open)}
          disabled={disabled}
          aria-label="Inserir emoji"
          aria-haspopup="dialog"
          aria-expanded={popoverVisible}
          aria-controls="note-emoji-popover"
          title="Inserir emoji"
          className={buttonClassName}
        >
          <Smile className="h-4 w-4" aria-hidden />
        </button>

        {popoverVisible && (
          <div
            ref={popoverRef}
            id="note-emoji-popover"
            role="dialog"
            aria-label="Selecionar emoji"
            className="absolute left-0 top-full z-30 mt-2 max-h-[55dvh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-2 shadow-xl"
          >
            {NOTE_EMOJI_CATEGORIES.map((category) => (
              <section key={category.id} className="mb-2 last:mb-0">
                <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--subText)]">
                  {category.label}
                </p>
                <div className="grid grid-cols-6 gap-1">
                  {category.emojis.map((item) => (
                    <button
                      key={item.char}
                      type="button"
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onInsertEmoji(item.char);
                        setEmojiOpen(false);
                      }}
                      aria-label={item.label}
                      title={item.label}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-lg leading-none transition hover:bg-[var(--subbackground)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
                    >
                      <span aria-hidden>{item.char}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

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
    </div>
  );
}
