"use client";

import { LoaderCircle, X } from "lucide-react";

interface ConfirmModalProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export default function ConfirmModal({
  message,
  onConfirm,
  onCancel,
  loading = false,
}: ConfirmModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-busy={loading}
        className="bg-[var(--bgcard)] rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl"
      >
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Fechar confirmação"
            className="text-[var(--subText)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-center text-[var(--text)] font-semibold mb-6">{message}</p>
        <div className="flex gap-3 justify-center">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-6 py-2 rounded-full font-semibold
              bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] text-white
              hover:-translate-y-0.5 hover:shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="flex items-center justify-center gap-2 px-6 py-2 rounded-full font-semibold
              bg-gradient-to-r from-red-500 to-red-700 text-white
              hover:-translate-y-0.5 hover:shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            {loading ? "Excluindo..." : "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
