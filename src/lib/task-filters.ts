export type TaskFilterType = "priority" | "date" | "title" | null;
export type TaskSortDir = "asc" | "desc";

export const DEFAULT_TASK_FILTER_TYPE: TaskFilterType = "date";
export const DEFAULT_TASK_SORT_DIR: TaskSortDir = "asc";

export interface FilterableTodo {
  id: string;
  title: string;
  description?: string | null;
  completed: boolean;
  priority: string;
  dueDate?: string | null;
  dueTime?: string | null;
  order: number;
}

const PRIORITY_ORDER: Record<string, number> = {
  Urgente: 0,
  Alta: 1,
  Normal: 2,
  Baixa: 3,
};

const DATE_PREFIX_PATTERN = /^(\d{4}-\d{2}-\d{2})/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Extrai apenas a chave calendário YYYY-MM-DD sem criar Date com fuso local/UTC,
 * evitando deslocamento de dia entre fusos horários.
 */
export function normalizeDueDateKey(
  dueDate: string | null | undefined,
): string | null {
  if (!dueDate) return null;
  const match = dueDate.trim().match(DATE_PREFIX_PATTERN);
  return match ? match[1] : null;
}

/**
 * Converte horário HH:mm em minutos desde 00:00 para comparação segura.
 */
export function normalizeDueTimeMinutes(
  dueTime: string | null | undefined,
): number | null {
  if (!dueTime) return null;
  const match = dueTime.trim().match(TIME_PATTERN);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function compareByDateAndTime(
  a: FilterableTodo,
  b: FilterableTodo,
  sortDir: TaskSortDir,
): number {
  const dateA = normalizeDueDateKey(a.dueDate);
  const dateB = normalizeDueDateKey(b.dueDate);

  // Tarefas sem dueDate ficam sempre por último, tanto em "asc" quanto em "desc".
  if (dateA === null && dateB === null) {
    return a.order - b.order;
  }
  if (dateA === null) return 1;
  if (dateB === null) return -1;

  if (dateA !== dateB) {
    if (sortDir === "desc") {
      return dateA > dateB ? -1 : 1;
    }
    return dateA < dateB ? -1 : 1;
  }

  // Mesmo dia: desempata por horário (tarefas com horário antes das sem horário em ambos os sentidos).
  const timeA = normalizeDueTimeMinutes(a.dueTime);
  const timeB = normalizeDueTimeMinutes(b.dueTime);

  if (timeA === null && timeB === null) {
    return a.order - b.order;
  }
  if (timeA === null) return 1;
  if (timeB === null) return -1;

  if (timeA !== timeB) {
    return sortDir === "desc" ? timeB - timeA : timeA - timeB;
  }

  return a.order - b.order;
}

export function comparePendingTodos(
  a: FilterableTodo,
  b: FilterableTodo,
  filterType: Exclude<TaskFilterType, null>,
  sortDir: TaskSortDir,
): number {
  if (filterType === "date") {
    return compareByDateAndTime(a, b, sortDir);
  }

  let cmp = 0;
  if (filterType === "priority") {
    cmp =
      (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2);
  } else if (filterType === "title") {
    cmp = a.title.localeCompare(b.title);
  }

  const directed = sortDir === "desc" ? -cmp : cmp;
  return directed !== 0 ? directed : a.order - b.order;
}

export function filterAndSortTodos<T extends FilterableTodo>(params: {
  todos: readonly T[];
  searchTerm: string;
  selectedDate: string | null;
  overdueOnly: boolean;
  todayKey: string;
  filterType: TaskFilterType;
  sortDir: TaskSortDir;
}): { pending: T[]; completed: T[]; combined: T[] } {
  let result = [...params.todos];

  if (params.searchTerm) {
    const term = params.searchTerm.toLowerCase();
    result = result.filter(
      (t) =>
        t.title.toLowerCase().includes(term) ||
        Boolean(t.description && t.description.toLowerCase().includes(term)),
    );
  }

  if (params.selectedDate) {
    result = result.filter(
      (t) => normalizeDueDateKey(t.dueDate) === params.selectedDate,
    );
  }

  if (params.overdueOnly) {
    result = result.filter((t) => {
      if (t.completed) return false;
      const dueKey = normalizeDueDateKey(t.dueDate);
      return Boolean(dueKey && dueKey < params.todayKey);
    });
  }

  const pending = result.filter((t) => !t.completed);
  const completed = result.filter((t) => t.completed);

  if (params.filterType) {
    pending.sort((a, b) =>
      comparePendingTodos(a, b, params.filterType!, params.sortDir),
    );
  }

  return {
    pending,
    completed,
    combined: [...pending, ...completed],
  };
}

/**
 * Converte a reordenação visual das tarefas pendentes em uma nova lista completa
 * com `order` sequencial atualizado para persistir a ordem manual sem saltos visuais.
 */
export function applyManualPendingOrder<T extends FilterableTodo>(
  allTodos: readonly T[],
  reorderedVisiblePending: readonly T[],
): { nextAllTodos: T[]; orderedIds: string[] } {
  const visibleIds = new Set(reorderedVisiblePending.map((t) => t.id));
  const hiddenPending = allTodos.filter(
    (t) => !t.completed && !visibleIds.has(t.id),
  );
  const completed = allTodos.filter((t) => t.completed);

  const nextPending = [...reorderedVisiblePending, ...hiddenPending].map(
    (todo, index) => ({
      ...todo,
      order: index,
    }),
  );

  return {
    nextAllTodos: [...nextPending, ...completed],
    orderedIds: nextPending.map((t) => t.id),
  };
}
