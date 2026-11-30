"use client";

import { useRef, useState } from "react";
import { X, Calendar, Clock, AlignLeft, Flag, LoaderCircle } from "lucide-react";

interface AddTaskFormProps {
  onAdd: (task: {
    title: string;
    description?: string;
    priority: string;
    dueDate?: string;
    dueTime?: string;
  }) => Promise<boolean> | boolean;
  onClose: () => void;
}

export default function AddTaskForm({ onAdd, onClose }: AddTaskFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Normal");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || submitLockRef.current) return;

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const success = await onAdd({
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        dueDate: dueDate || undefined,
        dueTime: dueTime || undefined,
      });

      if (success) {
        setTitle("");
        setDescription("");
        setPriority("Normal");
        setDueDate("");
        setDueTime("");
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="bg-[var(--bgcard)] rounded-2xl p-6 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold gradient-text">Nova Tarefa</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar formulário de nova tarefa"
            className="text-[var(--subText)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <fieldset disabled={isSubmitting} className="min-w-0 m-0 space-y-4 border-0 p-0">
          <div>
            <label className="text-sm font-semibold text-[var(--text)] mb-1 block">Título *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="O que precisa ser feito?"
              className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-[var(--text)] mb-1 flex items-center gap-1">
              <AlignLeft className="w-4 h-4" /> Descrição
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes da tarefa..."
              rows={3}
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)] resize-none"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-[var(--text)] mb-1 flex items-center gap-1">
              <Flag className="w-4 h-4" aria-hidden /> Prioridade
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
            >
              <option value="Baixa">Baixa</option>
              <option value="Normal">Normal</option>
              <option value="Alta">Alta</option>
              <option value="Urgente">Urgente</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-semibold text-[var(--text)] mb-1 flex items-center gap-1">
                <Calendar className="w-4 h-4" aria-hidden /> Prazo
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (!e.target.value) setDueTime("");
                }}
                className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                  outline-none focus:ring-2 focus:ring-[var(--primary)]"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-[var(--text)] mb-1 flex items-center gap-1">
                <Clock className="w-4 h-4" aria-hidden /> Horário
              </label>
              <input
                type="time"
                step={60}
                value={dueTime}
                disabled={!dueDate}
                aria-label="Horário do prazo"
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                  outline-none focus:ring-2 focus:ring-[var(--primary)] disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            className="flex w-full items-center justify-center gap-2 py-3 rounded-full font-bold text-white
              bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]
              hover:-translate-y-0.5 hover:shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            {isSubmitting ? "Adicionando..." : "Adicionar Tarefa"}
          </button>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
