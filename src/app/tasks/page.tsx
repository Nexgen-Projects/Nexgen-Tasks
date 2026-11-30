"use client";

import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useRef } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import {
  Plus,
  Filter,
  ArrowUpDown,
  Trash2,
  CalendarX2,
  AlertTriangle,
  ClipboardList,
  Coins,
  Star,
  X,
} from "lucide-react";

import TaskCard, { type Todo } from "@/components/TaskCard";
import AddTaskForm from "@/components/AddTaskForm";
import AiRecommendationCard from "@/components/AiRecommendationCard";
import ConfirmModal from "@/components/ConfirmModal";
import DeleteTaskModal from "@/components/DeleteTaskModal";
import InputSearch from "@/components/InputSearch";
import Sidebar from "@/components/Sidebar";
import TaskCalendar from "@/components/TaskCalendar";
import MobileHeader from "@/components/MobileHeader";
import {
  notifyUnlockedAchievements,
  notifyUnlockedThemes,
} from "@/lib/achievement-celebration";

type FilterType = "priority" | "date" | "title" | null;
type SortDir = "asc" | "desc";

/** Filtro aplicável via URL: /tasks?filtro=atrasadas */
const OVERDUE_FILTER = "atrasadas";

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function PageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <div className="w-10 h-10 border-4 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="mt-3 text-[var(--subText)] font-semibold">
          Carregando...
        </p>
      </div>
    </div>
  );
}

export default function TasksPage() {
  // useSearchParams exige um Suspense boundary no build de produção
  return (
    <Suspense fallback={<PageSpinner />}>
      <TasksPageContent />
    </Suspense>
  );
}

function TasksPageContent() {
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [allTodos, setAllTodos] = useState<Todo[]>([]);
  const [filteredTodos, setFilteredTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  // /tasks?nova=1 abre o formulário de nova tarefa (usado pelo CTA do dashboard)
  const [showAddForm, setShowAddForm] = useState(
    searchParams.get("nova") === "1",
  );
  const [overdueOnly, setOverdueOnly] = useState(
    searchParams.get("filtro") === OVERDUE_FILTER,
  );
  const [showSidebar, setShowSidebar] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Todo | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [deletingCompleted, setDeletingCompleted] = useState(false);
  const createLockRef = useRef(false);
  const deleteCompletedLockRef = useRef(false);
  const mutationLocksRef = useRef(new Set<string>());
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [filterType, setFilterType] = useState<FilterType>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      let active = true;
      void fetch("/api/todos")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: Todo[] | null) => {
          if (active && data) setAllTodos(data);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }
  }, [status, router]);

  // Apply filters and sorting
  useEffect(() => {
    let result = [...allTodos];

    // Search
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        (t) =>
          t.title.toLowerCase().includes(term) ||
          (t.description && t.description.toLowerCase().includes(term)),
      );
    }

    // Calendar date filter
    if (selectedDate) {
      result = result.filter((t) => t.dueDate === selectedDate);
    }

    // Overdue filter (/tasks?filtro=atrasadas): pending tasks past due date
    if (overdueOnly) {
      const todayKey = getLocalDateKey(new Date());
      result = result.filter(
        (t) => !t.completed && !!t.dueDate && t.dueDate < todayKey,
      );
    }

    // Separate pending and completed
    const pending = result.filter((t) => !t.completed);
    const completed = result.filter((t) => t.completed);

    // Sort pending
    if (filterType) {
      pending.sort((a, b) => {
        let cmp = 0;
        if (filterType === "priority") {
          const order = { Urgente: 0, Alta: 1, Normal: 2, Baixa: 3 };
          cmp =
            (order[a.priority as keyof typeof order] ?? 2) -
            (order[b.priority as keyof typeof order] ?? 2);
        } else if (filterType === "date") {
          const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
          const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
          cmp = da - db;
        } else if (filterType === "title") {
          cmp = a.title.localeCompare(b.title);
        }
        return sortDir === "desc" ? -cmp : cmp;
      });
    }

    // This page keeps the filtered list in state for optimistic drag updates.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFilteredTodos([...pending, ...completed]);
  }, [allTodos, searchTerm, filterType, sortDir, selectedDate, overdueOnly]);

  async function handleAddTask(task: {
    title: string;
    description?: string;
    priority: string;
    dueDate?: string;
    dueTime?: string;
  }): Promise<boolean> {
    if (createLockRef.current) return false;

    createLockRef.current = true;
    setCreatingTask(true);

    try {
      const res = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(task),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data) {
        toast.error(data?.error ?? "Erro ao criar tarefa");
        return false;
      }

      const { unlockedAchievements, newlyUnlockedThemes, ...createdTodo } = data;
      setAllTodos((prev) => [...prev, createdTodo as Todo]);
      setShowAddForm(false);
      toast.success("Tarefa criada!");
      notifyUnlockedAchievements(unlockedAchievements);
      notifyUnlockedThemes(newlyUnlockedThemes);
      return true;
    } catch {
      toast.error("Erro ao criar tarefa");
      return false;
    } finally {
      createLockRef.current = false;
      setCreatingTask(false);
    }
  }

  async function handleToggle(id: string, completed: boolean): Promise<boolean> {
    if (mutationLocksRef.current.has(id)) return false;

    const previousTodo = allTodos.find((todo) => todo.id === id);
    if (!previousTodo) return false;

    mutationLocksRef.current.add(id);
    setTogglingTaskId(id);
    setAllTodos((prev) =>
      prev.map((todo) =>
        todo.id === id ? { ...todo, completed: !completed } : todo,
      ),
    );

    try {
      const res = await fetch("/api/todos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, completed: !completed }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data) {
        toast.error(data?.error ?? "Não foi possível atualizar a tarefa.");
        setAllTodos((prev) =>
          prev.map((todo) => (todo.id === id ? previousTodo : todo)),
        );
        return false;
      }

      if (data.gamification) {
        window.dispatchEvent(
          new CustomEvent("gamification:update", { detail: data.gamification }),
        );
      }

      const xpEarned = Number(data.xpEarned ?? 0);
      const coinsEarned = Number(data.coinsEarned ?? 0);
      if (data.rewardGranted && (xpEarned > 0 || coinsEarned > 0)) {
        toast.success(
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {xpEarned > 0 && (
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 text-yellow-200" aria-hidden />
                +{xpEarned} XP
              </span>
            )}
            {xpEarned > 0 && coinsEarned > 0 && <span aria-hidden>·</span>}
            {coinsEarned > 0 && (
              <span className="inline-flex items-center gap-1">
                <Coins className="h-3.5 w-3.5 text-amber-200" aria-hidden />
                +{coinsEarned} moedas
              </span>
            )}
          </span>,
        );
      }

      notifyUnlockedAchievements(data.unlockedAchievements);
      notifyUnlockedThemes(data.newlyUnlockedThemes);
      return true;
    } catch {
      toast.error("Não foi possível atualizar a tarefa.");
      setAllTodos((prev) =>
        prev.map((todo) => (todo.id === id ? previousTodo : todo)),
      );
      return false;
    } finally {
      mutationLocksRef.current.delete(id);
      setTogglingTaskId((current) => (current === id ? null : current));
    }
  }

  function requestDelete(todo: Todo) {
    setTaskToDelete(todo);
  }

  async function handleDeleteConfirmed() {
    if (!taskToDelete || deletingTask) return;

    setDeletingTask(true);

    try {
      const res = await fetch("/api/todos", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: taskToDelete.id }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        toast.error(data?.error ?? "Não foi possível excluir a tarefa.");
        return;
      }

      setAllTodos((prev) =>
        prev.filter((todo) => todo.id !== taskToDelete.id),
      );
      setTaskToDelete(null);
      toast.success("Tarefa excluída!");
      notifyUnlockedAchievements(data?.unlockedAchievements);
      notifyUnlockedThemes(data?.newlyUnlockedThemes);
    } catch {
      toast.error("Não foi possível excluir a tarefa.");
    } finally {
      setDeletingTask(false);
    }
  }

  async function handleUpdate(id: string, data: Partial<Todo>): Promise<boolean> {
    if (mutationLocksRef.current.has(id)) return false;

    const previousTodo = allTodos.find((todo) => todo.id === id);
    if (!previousTodo) return false;

    mutationLocksRef.current.add(id);
    setUpdatingTaskId(id);
    setAllTodos((prev) =>
      prev.map((todo) => (todo.id === id ? { ...todo, ...data } : todo)),
    );

    try {
      const res = await fetch("/api/todos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...data }),
      });
      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload) {
        toast.error(payload?.error ?? "Não foi possível atualizar a tarefa.");
        setAllTodos((prev) =>
          prev.map((todo) => (todo.id === id ? previousTodo : todo)),
        );
        return false;
      }

      toast.success("Tarefa atualizada!");
      notifyUnlockedAchievements(payload.unlockedAchievements);
      notifyUnlockedThemes(payload.newlyUnlockedThemes);
      return true;
    } catch {
      toast.error("Não foi possível atualizar a tarefa.");
      setAllTodos((prev) =>
        prev.map((todo) => (todo.id === id ? previousTodo : todo)),
      );
      return false;
    } finally {
      mutationLocksRef.current.delete(id);
      setUpdatingTaskId((current) => (current === id ? null : current));
    }
  }

  async function handleDeleteCompleted() {
    if (deleteCompletedLockRef.current) return;

    deleteCompletedLockRef.current = true;
    setDeletingCompleted(true);

    try {
      const res = await fetch("/api/todos/delete-completed", { method: "DELETE" });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data) {
        toast.error(data?.error ?? "Não foi possível excluir as tarefas concluídas.");
        return;
      }

      setAllTodos((prev) => prev.filter((todo) => !todo.completed));
      setShowDeleteConfirm(false);
      toast.success("Tarefas concluídas deletadas!");
    } catch {
      toast.error("Não foi possível excluir as tarefas concluídas.");
    } finally {
      deleteCompletedLockRef.current = false;
      setDeletingCompleted(false);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const pending = filteredTodos.filter((t) => !t.completed);
    const completed = filteredTodos.filter((t) => t.completed);
    const oldIndex = pending.findIndex((t) => t.id === active.id);
    const newIndex = pending.findIndex((t) => t.id === over.id);

    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(pending, oldIndex, newIndex);
    setFilteredTodos([...reordered, ...completed]);
    setAllTodos([...reordered, ...completed]);

    // Persist order
    fetch("/api/todos/reorder", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: reordered.map((t) => t.id) }),
    });
  }

  function clearOverdueFilter() {
    setOverdueOnly(false);
    router.replace("/tasks", { scroll: false });
  }

  function handleFilter(type: FilterType) {
    if (filterType === type) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setFilterType(type);
      setSortDir("asc");
    }
    setShowFilterMenu(false);
  }

  if (status === "loading" || loading) {
    return <PageSpinner />;
  }

  const pendingTodos = filteredTodos.filter((t) => !t.completed);
  const completedTodos = filteredTodos.filter((t) => t.completed);

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />

      <MobileHeader onOpenSidebar={() => setShowSidebar(true)} />

      <Sidebar isOpen={showSidebar} onClose={() => setShowSidebar(false)} />

      <main
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 py-6 lg:ml-[290px] lg:px-8 lg:pt-8 lg:pb-8"
      >
        {/* Calendar + Search row */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 mb-6">
          <div className="space-y-6">
            <AiRecommendationCard enabled={status === "authenticated"} />

            {/* Search + Filters bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
              <InputSearch onSearch={setSearchTerm} />

              <div className="flex items-center gap-2 flex-shrink-0">
                {/* Filter dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setShowFilterMenu(!showFilterMenu)}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--subbackground)]
                  text-[var(--text)] text-sm font-semibold hover:ring-2 hover:ring-[var(--primary)] transition"
                  >
                    <Filter className="w-4 h-4" />
                    Filtrar
                  </button>
                  {showFilterMenu && (
                    <div className="absolute top-full mt-1 right-0 bg-[var(--bgcard)] rounded-xl shadow-xl border border-[var(--subbackground)] z-20 w-40 py-1">
                      {(["priority", "date", "title"] as FilterType[]).map(
                        (type) => (
                          <button
                            key={type}
                            onClick={() => handleFilter(type)}
                            className={`w-full text-left px-4 py-2 text-sm hover:bg-[var(--subbackground)] transition
                        ${filterType === type ? "font-bold text-[var(--primary)]" : "text-[var(--text)]"}`}
                          >
                            {type === "priority"
                              ? "Prioridade"
                              : type === "date"
                                ? "Data"
                                : "Título"}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </div>

                {/* Active filter badge */}
                {filterType && (
                  <button
                    onClick={() => {
                      setFilterType(null);
                    }}
                    aria-label="Remover filtro de ordenação"
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--primary)] text-white text-xs font-bold"
                  >
                    {filterType === "priority"
                      ? "Prioridade"
                      : filterType === "date"
                        ? "Data"
                        : "Título"}
                    <ArrowUpDown className="w-3 h-3" aria-hidden />
                    <X className="w-3 h-3" aria-hidden />
                  </button>
                )}

                {overdueOnly && (
                  <button
                    onClick={clearOverdueFilter}
                    aria-label="Remover filtro de tarefas atrasadas"
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-500 text-white text-xs font-bold"
                  >
                    <AlertTriangle className="w-3 h-3" aria-hidden />
                    Atrasadas
                    <X className="w-3 h-3" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Calendar sidebar */}
          <div className="hidden lg:block">
            <TaskCalendar
              todos={allTodos}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
          </div>
        </div>

        {/* Mobile calendar */}
        <div className="lg:hidden mb-6">
          <TaskCalendar
            todos={allTodos}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        </div>

        {/* Tasks */}
        {allTodos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <ClipboardList
              className="w-16 h-16 text-[var(--primary)] mb-4"
              aria-hidden
            />
            <h2 className="text-2xl font-bold gradient-text mb-2">
              Bora organizar sua vida!
            </h2>
            <p className="text-[var(--subText)]">
              Adicione sua primeira tarefa clicando no botão abaixo.
            </p>
          </div>
        ) : filteredTodos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <CalendarX2 className="w-16 h-16 text-[var(--subText)] mb-4" />
            <h2 className="text-xl font-bold text-[var(--text)] mb-2">
              {overdueOnly && !selectedDate
                ? "Nenhuma tarefa atrasada"
                : `Nenhuma tarefa ${selectedDate ? "para este dia" : "encontrada"}`}
            </h2>
            <p className="text-[var(--subText)] text-sm mb-4">
              {selectedDate
                ? `Não há tarefas com prazo em ${selectedDate.split("-").reverse().join("/")}.`
                : overdueOnly
                  ? "Você está em dia com os prazos."
                  : "Tente ajustar os filtros ou o termo de busca."}
            </p>
            {overdueOnly && !selectedDate && (
              <button
                onClick={clearOverdueFilter}
                className="px-5 py-2 rounded-full text-sm font-bold text-white
                  bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]
                  hover:-translate-y-0.5 hover:shadow-lg transition-all"
              >
                Ver todas as tarefas
              </button>
            )}
            {selectedDate && (
              <button
                onClick={() => setSelectedDate(null)}
                className="px-5 py-2 rounded-full text-sm font-bold text-white
                  bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]
                  hover:-translate-y-0.5 hover:shadow-lg transition-all"
              >
                Limpar filtro de data
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Pending */}
            {pendingTodos.length > 0 && (
              <section>
                <h2 className="mb-3 text-sm font-bold uppercase text-[var(--subText)] tracking-wider">
                  Pendentes ({pendingTodos.length})
                </h2>
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={pendingTodos.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                      {pendingTodos.map((todo) => (
                        <TaskCard
                          key={todo.id}
                          todo={todo}
                          onToggle={handleToggle}
                          onDelete={requestDelete}
                          onUpdate={handleUpdate}
                          toggling={togglingTaskId === todo.id}
                          updating={updatingTaskId === todo.id}
                          deleting={deletingTask && taskToDelete?.id === todo.id}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </section>
            )}

            {/* Completed */}
            {completedTodos.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold uppercase text-[var(--subText)] tracking-wider">
                    Concluídas ({completedTodos.length})
                  </h2>
                  <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-full
                      bg-gradient-to-r from-red-500 to-red-700 text-white font-bold
                      hover:-translate-y-0.5 hover:shadow-md transition-all"
                  >
                    <Trash2 className="w-3 h-3" /> Deletar Todas
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {completedTodos.map((todo) => (
                    <TaskCard
                      key={todo.id}
                      todo={todo}
                      onToggle={handleToggle}
                      onDelete={requestDelete}
                      onUpdate={handleUpdate}
                      toggling={togglingTaskId === todo.id}
                      updating={updatingTaskId === todo.id}
                      deleting={deletingTask && taskToDelete?.id === todo.id}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* FAB - Add Task */}
      <button
        onClick={() => setShowAddForm(true)}
        disabled={creatingTask}
        aria-label="Adicionar tarefa"
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full shadow-xl z-30
          bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)] text-white
          flex items-center justify-center hover:scale-110 hover:shadow-2xl transition-all group
          disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus className="w-7 h-7 group-hover:rotate-90 transition-transform" />
      </button>

      {/* Modals */}
      {showAddForm && (
        <AddTaskForm
          onAdd={handleAddTask}
          onClose={() => setShowAddForm(false)}
        />
      )}
      {showDeleteConfirm && (
        <ConfirmModal
          message="Tem certeza que deseja deletar todas as tarefas concluídas?"
          onConfirm={handleDeleteCompleted}
          onCancel={() => {
            if (!deletingCompleted) setShowDeleteConfirm(false);
          }}
          loading={deletingCompleted}
        />
      )}
      {taskToDelete && (
        <DeleteTaskModal
          taskTitle={taskToDelete.title}
          loading={deletingTask}
          onConfirm={handleDeleteConfirmed}
          onCancel={() => {
            if (!deletingTask) setTaskToDelete(null);
          }}
        />
      )}
    </div>
  );
}
