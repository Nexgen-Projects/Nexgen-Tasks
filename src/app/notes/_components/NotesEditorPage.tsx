"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  LoaderCircle,
  Pin,
  Save,
  Trash2,
} from "lucide-react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import ConfirmModal from "@/components/ConfirmModal";
import MobileNavigation from "@/components/MobileNavigation";
import {
  NOTE_COLOR_PRESETS,
  MAX_NOTE_TITLE_LENGTH,
  getNoteColorBackground,
  type NoteColor,
  type NoteItem,
} from "@/lib/notes";
import { noteContentToHtml, sanitizeNoteHtml, stripHtml } from "@/lib/note-html";
import { parseListShortcut } from "@/lib/note-editor";
import NoteToolbar from "./NoteToolbar";

interface NotesEditorPageProps {
  note: NoteItem | null;
}

const INDENT = "\u00a0\u00a0\u00a0\u00a0";
const BLOCK_TAGS = new Set(["DIV", "P", "LI"]);

function preventFocusLoss(event: React.MouseEvent<HTMLElement>) {
  event.preventDefault();
}

function elementFromNode(node: Node | null): HTMLElement | null {
  if (!node) return null;
  if (node instanceof HTMLElement) return node;
  return node.parentElement;
}

function nodeToText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").replace(/\u00a0/g, " ");
  }

  if (node.nodeName === "BR") {
    return "\n";
  }

  if (
    node.nodeType !== Node.ELEMENT_NODE &&
    node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE
  ) {
    return "";
  }

  let text = "";
  Array.from(node.childNodes).forEach((child) => {
    text += nodeToText(child);
  });

  if (node.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(node.nodeName)) {
    text += "\n";
  }

  return text;
}

function findEditableBlock(
  editor: HTMLElement,
  node: Node | null,
): HTMLElement | null {
  const element = elementFromNode(node);
  if (!element) return null;

  const block = element.closest("p, li, div");
  if (!block || !editor.contains(block)) return null;

  return block as HTMLElement;
}

function getLinePrefix(block: HTMLElement, range: Range): string {
  const beforeCaret = document.createRange();
  beforeCaret.selectNodeContents(block);
  beforeCaret.setEnd(range.startContainer, range.startOffset);

  const text = nodeToText(beforeCaret.cloneContents());
  const lastBreak = text.lastIndexOf("\n");
  return lastBreak === -1 ? text : text.slice(lastBreak + 1);
}

function ensureListCaret(list: HTMLElement) {
  let item = list.querySelector("li");

  if (!item) {
    item = document.createElement("li");
    list.appendChild(item);
  }

  if (!item.firstChild) {
    item.appendChild(document.createElement("br"));
  }

  const selection = window.getSelection();
  if (!selection) return;

  const range = document.createRange();
  range.setStart(item, 0);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

export default function NotesEditorPage({ note }: NotesEditorPageProps) {
  const router = useRouter();
  const [title, setTitle] = useState(note?.title ?? "");
  const [color, setColor] = useState<NoteColor>(note?.color ?? "default");
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPinning, setIsPinning] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [initialHtml] = useState(() => noteContentToHtml(note?.content));
  const [editorEmpty, setEditorEmpty] = useState(
    () => stripHtml(initialHtml).length === 0,
  );

  const editorRef = useRef<HTMLDivElement>(null);
  const submitLockRef = useRef(false);
  const pinLockRef = useRef(false);
  const deleteLockRef = useRef(false);

  function focusEditor() {
    editorRef.current?.focus();
  }

  function syncEditorContent() {
    const editor = editorRef.current;
    if (!editor) return;
    setEditorEmpty(stripHtml(editor.innerHTML).length === 0);
  }

  function runCommand(command: string) {
    focusEditor();
    document.execCommand(command);
  }

  function handleToggleCase() {
    focusEditor();
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const selectedText = selection.toString();
    if (!selectedText) return;

    const upper = selectedText.toLocaleUpperCase("pt-BR");
    const next = selectedText === upper
      ? selectedText.toLocaleLowerCase("pt-BR")
      : upper;

    document.execCommand("insertText", false, next);

    // Recompõe a seleção sobre o texto recém-inserido para permitir alternar de novo.
    const updatedSelection = window.getSelection();
    if (!updatedSelection || updatedSelection.rangeCount === 0) return;

    const caret = updatedSelection.getRangeAt(0);
    const node = caret.startContainer;

    if (node.nodeType === Node.TEXT_NODE) {
      const end = caret.startOffset;
      const start = Math.max(0, end - next.length);
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      updatedSelection.removeAllRanges();
      updatedSelection.addRange(range);
    }
  }

  function handleIndent(outdent: boolean) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const anchor = selection.anchorNode;
    const element =
      anchor instanceof Element ? anchor : anchor?.parentElement ?? null;

    if (element?.closest("li")) {
      focusEditor();
      document.execCommand(outdent ? "outdent" : "indent");
      return;
    }

    focusEditor();

    if (!outdent) {
      document.execCommand("insertText", false, INDENT);
      return;
    }

    const range = selection.getRangeAt(0);
    const node = range.startContainer;

    if (node.nodeType !== Node.TEXT_NODE) return;

    const value = node.textContent ?? "";
    let remove = 0;

    while (
      remove < INDENT.length &&
      value[range.startOffset - 1 - remove] === "\u00a0"
    ) {
      remove++;
    }

    if (remove === 0) return;

    range.setStart(node, range.startOffset - remove);
    range.deleteContents();
  }

  function handleListShortcut(
    event: React.KeyboardEvent<HTMLDivElement>,
  ): boolean {
    const editor = editorRef.current;
    const selection = window.getSelection();

    if (
      !editor ||
      !selection ||
      selection.rangeCount === 0 ||
      !selection.isCollapsed
    ) {
      return false;
    }

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.startContainer)) return false;

    const block = findEditableBlock(editor, range.startContainer);
    if (!block) return false;

    // Nunca aninha uma lista dentro de um item de lista existente.
    if (block.tagName === "LI" || block.closest("li")) return false;

    const linePrefix = getLinePrefix(block, range);
    const shortcut = parseListShortcut(linePrefix);
    if (!shortcut) return false;

    event.preventDefault();

    for (let index = 0; index < linePrefix.length; index++) {
      document.execCommand("delete");
    }

    const command =
      shortcut.kind === "ordered"
        ? "insertOrderedList"
        : "insertUnorderedList";

    document.execCommand(command);

    const updatedSelection = window.getSelection();
    const anchorElement = elementFromNode(
      updatedSelection?.anchorNode ?? null,
    );
    let list = anchorElement?.closest("ol, ul") as HTMLElement | null;

    if (!list || !editor.contains(list)) {
      const fallback = document.createElement(
        shortcut.kind === "ordered" ? "ol" : "ul",
      );
      const item = document.createElement("li");
      item.appendChild(document.createElement("br"));
      fallback.appendChild(item);

      if (block !== editor) {
        block.replaceWith(fallback);
      } else {
        const caret = updatedSelection?.rangeCount
          ? updatedSelection.getRangeAt(0)
          : null;

        if (caret) {
          caret.insertNode(fallback);
        } else {
          editor.appendChild(fallback);
        }
      }

      list = fallback;
    }

    if (shortcut.kind === "ordered") {
      if (shortcut.start > 1) {
        list.setAttribute("start", String(shortcut.start));
      } else {
        list.removeAttribute("start");
      }
    }

    ensureListCaret(list);
    syncEditorContent();
    return true;
  }

  function handleInsertEmoji(emoji: string) {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = window.getSelection();
    const selectionInsideEditor =
      !!selection &&
      selection.rangeCount > 0 &&
      editor.contains(selection.getRangeAt(0).startContainer);

    if (!selectionInsideEditor) {
      editor.focus();

      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);

      const nextSelection = window.getSelection();
      nextSelection?.removeAllRanges();
      nextSelection?.addRange(range);
    }

    document.execCommand("insertText", false, emoji);
    syncEditorContent();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      event.preventDefault();
      runCommand("bold");
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      handleIndent(event.shiftKey);
      return;
    }

    if (event.key === " ") {
      if (handleListShortcut(event)) return;
    }

    if (event.key !== "Enter") return;

    const selection = window.getSelection();
    const anchor = selection?.anchorNode;
    const element =
      anchor instanceof Element ? anchor : anchor?.parentElement ?? null;
    const listItem = element?.closest("li");

    if (
      !listItem ||
      listItem.textContent?.trim() !== "" ||
      listItem.querySelector("li")
    ) {
      return;
    }

    event.preventDefault();

    if (listItem.parentElement?.closest("li")) {
      document.execCommand("outdent");
      return;
    }

    const paragraph = document.createElement("p");
    paragraph.appendChild(document.createElement("br"));
    listItem.replaceWith(paragraph);

    const range = document.createRange();
    range.setStart(paragraph, 0);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    // Cola sempre como texto limpo para não trazer estilos externos aos temas.
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    if (!text) return;
    document.execCommand("insertText", false, text.replace(/\r\n?/g, "\n"));
  }

  async function handleTogglePin() {
    const next = !pinned;

    if (!note) {
      setPinned(next);
      return;
    }

    if (pinLockRef.current) return;

    pinLockRef.current = true;
    setIsPinning(true);
    setPinned(next);

    try {
      const response = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: next }),
      });

      if (!response.ok) {
        setPinned(!next);
        toast.error("Não foi possível atualizar o pin.");
        return;
      }

      toast.success(next ? "Anotação fixada!" : "Anotação desafixada!");
    } catch {
      setPinned(!next);
      toast.error("Não foi possível atualizar o pin.");
    } finally {
      pinLockRef.current = false;
      setIsPinning(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLockRef.current) return;

    if (!title.trim()) {
      toast.error("Informe um título para a anotação.");
      return;
    }

    const content = sanitizeNoteHtml(editorRef.current?.innerHTML ?? "");

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await fetch(
        note ? `/api/notes/${note.id}` : "/api/notes",
        {
          method: note ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            content: content || null,
            pinned,
            color,
          }),
        },
      );

      const result = (await response.json().catch(() => null)) as
        | (NoteItem & { error?: string })
        | { error?: string }
        | null;

      if (!response.ok || !result || !("id" in result)) {
        toast.error(result?.error ?? "Não foi possível salvar a anotação.");
        return;
      }

      toast.success(note ? "Anotação atualizada!" : "Anotação criada!");
      router.push("/notes");
      router.refresh();
    } catch {
      toast.error("Não foi possível salvar a anotação.");
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleDeleteConfirmed() {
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

      toast.success("Anotação excluída!");
      router.push("/notes");
      router.refresh();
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

      <main className="mx-auto max-w-4xl px-4 py-5 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:ml-[290px] lg:px-8 lg:py-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link
            href="/notes"
            className="inline-flex items-center gap-2 rounded-full bg-[var(--bgcard)] px-4 py-2 text-sm font-semibold text-[var(--text)] shadow-sm transition hover:-translate-y-0.5 hover:shadow"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Voltar
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePin}
              onMouseDown={preventFocusLoss}
              disabled={isPinning || isSubmitting}
              aria-label={pinned ? "Desafixar anotação" : "Fixar anotação"}
              aria-pressed={pinned}
              title={pinned ? "Desafixar" : "Fixar"}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bgcard)] shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 ${
                pinned ? "text-[var(--primary)]" : "text-[var(--subText)]"
              }`}
            >
              <Pin
                className={`h-4 w-4 ${pinned ? "fill-current" : ""}`}
                aria-hidden
              />
            </button>

            {note && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                onMouseDown={preventFocusLoss}
                disabled={isDeleting || isSubmitting}
                aria-label="Excluir anotação"
                title="Excluir"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10 text-red-500 shadow-sm transition hover:-translate-y-0.5 hover:bg-red-500/18 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        </div>

        <header className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--subText)]">
            Anotações
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[var(--text)] sm:text-3xl">
            {note ? "Editar anotação" : "Nova anotação"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[var(--subText)]">
            Use a barra de formatação ou os atalhos para organizar o texto.
          </p>
        </header>

        <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <fieldset
            disabled={isSubmitting}
            className="min-w-0 space-y-4 border-0 p-0"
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
                maxLength={MAX_NOTE_TITLE_LENGTH}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex.: Ideias para o projeto"
                className="w-full rounded-2xl border border-transparent bg-[var(--bgcard)] px-4 py-3 text-base text-[var(--text)] shadow-sm outline-none transition placeholder:text-[var(--subText)] focus:border-[var(--primary)] sm:text-sm"
              />
            </div>

            <div className="rounded-3xl border border-[var(--subbackground)] bg-[var(--bgcard)]/70 p-3 sm:p-4">
              <NoteToolbar
                disabled={isSubmitting}
                onBold={() => runCommand("bold")}
                onToggleCase={handleToggleCase}
                onInsertEmoji={handleInsertEmoji}
                onUnorderedList={() => runCommand("insertUnorderedList")}
                onOrderedList={() => runCommand("insertOrderedList")}
                onIndent={() => handleIndent(false)}
                onOutdent={() => handleIndent(true)}
              />

              <div
                ref={editorRef}
                contentEditable={!isSubmitting}
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="Conteúdo da anotação"
                onInput={syncEditorContent}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                data-empty={editorEmpty ? "true" : undefined}
                data-placeholder="Escreva sua anotação em texto simples..."
                dangerouslySetInnerHTML={{ __html: initialHtml }}
                className="note-editor mt-3 min-h-[46dvh] w-full rounded-2xl bg-[var(--background)] px-4 py-4 text-base leading-7 text-[var(--text)] outline-none focus:ring-2 focus:ring-[var(--primary)]/25 sm:text-sm"
              />

              <p className="mt-2 text-xs text-[var(--subText)]">
                Ctrl+B negrito, Tab/Shift+Tab recuo, N. ou - para listas e Enter
                continua a lista.
              </p>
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
                      style={{
                        backgroundColor: getNoteColorBackground(preset.value),
                      }}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition ${
                        selected
                          ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/35"
                          : "border-[var(--subbackground)] hover:border-[var(--primary)]/50"
                      }`}
                    >
                      {selected && (
                        <Check
                          className="h-4 w-4 text-[var(--text)]"
                          aria-hidden
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </fieldset>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              href="/notes"
              className="inline-flex items-center justify-center rounded-full bg-[var(--subbackground)] px-5 py-3 text-sm font-bold text-[var(--text)] transition hover:-translate-y-0.5"
            >
              Cancelar
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] px-6 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Save className="h-4 w-4" aria-hidden />
              )}
              {isSubmitting
                ? "Salvando..."
                : note
                  ? "Salvar alterações"
                  : "Criar anotação"}
            </button>
          </div>
        </form>
      </main>

      {showDeleteConfirm && note && (
        <ConfirmModal
          message={`Deseja excluir "${note.title}"?`}
          onConfirm={handleDeleteConfirmed}
          onCancel={() => {
            if (!isDeleting) setShowDeleteConfirm(false);
          }}
          loading={isDeleting}
        />
      )}
    </div>
  );
}
