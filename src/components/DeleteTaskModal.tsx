"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, LoaderCircle, Trash2, X } from "lucide-react";

interface DeleteTaskModalProps {
  taskTitle: string;
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function DeleteTaskModal({
  taskTitle,
  loading,
  onConfirm,
  onCancel,
}: DeleteTaskModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const loadingRef = useRef(loading);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    loadingRef.current = loading;
    onCancelRef.current = onCancel;
  }, [loading, onCancel]);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!loadingRef.current) onCancelRef.current();
        return;
      }

      if (event.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === dialog)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          document.activeElement === dialog)
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      window.setTimeout(() => {
        if (previouslyFocused?.isConnected) {
          previouslyFocused.focus();
        } else {
          document.querySelector<HTMLElement>("main")?.focus();
        }
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (loading) {
      dialogRef.current?.focus();
    } else {
      cancelRef.current?.focus();
    }
  }, [loading]);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={loading}
        tabIndex={-1}
        className="relative max-h-[calc(100vh-3rem)] w-full max-w-md overflow-y-auto rounded-[28px] border border-white/20 bg-[var(--bgcard)] p-6 shadow-2xl outline-none sm:p-7"
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          aria-label="Fechar confirmação de exclusão"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--subText)] transition hover:bg-[var(--subbackground)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--subbackground)] text-[var(--text)]">
          <AlertTriangle className="h-6 w-6" aria-hidden />
        </div>

        <h2
          id={titleId}
          className="mt-5 text-2xl font-bold text-[var(--text)]"
        >
          Excluir tarefa?
        </h2>
        <p
          id={descriptionId}
          className="mt-3 text-sm leading-6 text-[var(--subText)]"
        >
          A tarefa{" "}
          <span className="font-semibold text-[var(--text)]">“{taskTitle}”</span>{" "}
          será excluída permanentemente. Esta ação não pode ser desfeita.
        </p>

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--subbackground)] px-5 py-2.5 text-sm font-bold text-[var(--text)] transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--buttonRed)] px-5 py-2.5 text-sm font-bold text-[var(--buttonRedText)] transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden />
            )}
            <span aria-live="polite">
              {loading ? "Excluindo..." : "Excluir tarefa"}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
