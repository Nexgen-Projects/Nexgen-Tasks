import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import {
  applyManualPendingOrder,
  DEFAULT_TASK_FILTER_TYPE,
  DEFAULT_TASK_SORT_DIR,
  filterAndSortTodos,
  normalizeDueDateKey,
  normalizeDueTimeMinutes,
  type FilterableTodo,
} from "../src/lib/task-filters.ts";

function makeTodo(
  id: string,
  overrides: Partial<FilterableTodo> = {},
): FilterableTodo {
  return {
    id,
    title: `Tarefa ${id}`,
    description: null,
    completed: false,
    priority: "Normal",
    dueDate: null,
    dueTime: null,
    order: Number(id) || 0,
    ...overrides,
  };
}

describe("padrão inicial e normalização de prazo", () => {
  it("define Data ascendente como padrão inicial da página de tarefas", () => {
    assert.equal(DEFAULT_TASK_FILTER_TYPE, "date");
    assert.equal(DEFAULT_TASK_SORT_DIR, "asc");
  });

  it("normaliza dueDate para YYYY-MM-DD sem deslocamento de fuso", () => {
    assert.equal(normalizeDueDateKey("2026-12-17"), "2026-12-17");
    assert.equal(
      normalizeDueDateKey("2026-12-17T00:00:00.000Z"),
      "2026-12-17",
    );
    assert.equal(normalizeDueDateKey("invalida"), null);
    assert.equal(normalizeDueDateKey(null), null);
  });

  it("normaliza dueTime HH:mm em minutos desde 00:00", () => {
    assert.equal(normalizeDueTimeMinutes("00:00"), 0);
    assert.equal(normalizeDueTimeMinutes("09:30"), 570);
    assert.equal(normalizeDueTimeMinutes("23:59"), 1439);
    assert.equal(normalizeDueTimeMinutes("25:00"), null);
    assert.equal(normalizeDueTimeMinutes(null), null);
  });
});

describe("ordenação padrão por data e horário", () => {
  const sampleTodos: FilterableTodo[] = [
    makeTodo("1", { dueDate: null, order: 0 }),
    makeTodo("2", { dueDate: "2026-12-20", dueTime: null, order: 1 }),
    makeTodo("3", { dueDate: "2026-12-17", dueTime: "18:00", order: 2 }),
    makeTodo("4", { dueDate: "2026-12-17", dueTime: null, order: 3 }),
    makeTodo("5", { dueDate: "2026-12-17", dueTime: "09:00", order: 4 }),
    makeTodo("6", { dueDate: "2026-12-17", dueTime: "09:00", order: 5 }),
    makeTodo("7", { dueDate: null, order: 6 }),
    makeTodo("8", {
      completed: true,
      dueDate: "2026-12-10",
      order: 7,
    }),
    makeTodo("9", {
      completed: true,
      dueDate: "2026-12-25",
      order: 8,
    }),
  ];

  it("ordena pendentes por data ascendente, desempata por dueTime e order, e deixa sem data por último", () => {
    const { pending, completed } = filterAndSortTodos({
      todos: sampleTodos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: DEFAULT_TASK_FILTER_TYPE,
      sortDir: DEFAULT_TASK_SORT_DIR,
    });

    assert.deepEqual(
      pending.map((t) => t.id),
      ["5", "6", "3", "4", "2", "1", "7"],
    );
    // Concluídas nunca são reordenadas pelo filtro
    assert.deepEqual(
      completed.map((t) => t.id),
      ["8", "9"],
    );
  });

  it("ordena pendentes por data descendente, mantendo com horário antes de sem horário no mesmo dia e sem data sempre por último", () => {
    const { pending, completed } = filterAndSortTodos({
      todos: sampleTodos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: "date",
      sortDir: "desc",
    });

    assert.deepEqual(
      pending.map((t) => t.id),
      ["2", "3", "5", "6", "4", "1", "7"],
    );
    assert.deepEqual(
      completed.map((t) => t.id),
      ["8", "9"],
    );
  });

  it("mantém a ordem original quando filterType é null (ordem manual)", () => {
    const { pending } = filterAndSortTodos({
      todos: sampleTodos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: null,
      sortDir: "asc",
    });

    assert.deepEqual(
      pending.map((t) => t.id),
      ["1", "2", "3", "4", "5", "6", "7"],
    );
  });
});

describe("integração com busca, calendário, atrasadas e outros critérios", () => {
  const todos: FilterableTodo[] = [
    makeTodo("1", {
      title: "Revisar PR",
      priority: "Alta",
      dueDate: "2026-12-19",
      order: 0,
    }),
    makeTodo("2", {
      title: "Atualizar relatório",
      description: "incluir PR de métricas",
      priority: "Urgente",
      dueDate: "2026-12-15",
      order: 1,
    }),
    makeTodo("3", {
      title: "Backup semanal",
      priority: "Baixa",
      dueDate: "2026-12-16",
      order: 2,
    }),
    makeTodo("4", {
      title: "Estudar Next.js",
      priority: "Normal",
      dueDate: "2026-12-15",
      dueTime: "08:00",
      order: 3,
    }),
    makeTodo("5", {
      title: "Atrasada concluída",
      completed: true,
      dueDate: "2026-12-10",
      order: 4,
    }),
  ];

  it("ordena tarefas atrasadas (/tasks?filtro=atrasadas) por data ascendente por padrão", () => {
    const { pending, completed } = filterAndSortTodos({
      todos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: true,
      todayKey: "2026-12-17",
      filterType: DEFAULT_TASK_FILTER_TYPE,
      sortDir: DEFAULT_TASK_SORT_DIR,
    });

    assert.deepEqual(
      pending.map((t) => t.id),
      ["4", "2", "3"],
    );
    assert.equal(completed.length, 0);
  });

  it("aplica busca textual e selectedDate em conjunto com a ordenação", () => {
    const bySearch = filterAndSortTodos({
      todos,
      searchTerm: "PR",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: "date",
      sortDir: "asc",
    });
    assert.deepEqual(
      bySearch.pending.map((t) => t.id),
      ["2", "1"],
    );

    const byCalendar = filterAndSortTodos({
      todos,
      searchTerm: "",
      selectedDate: "2026-12-15",
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: "date",
      sortDir: "asc",
    });
    assert.deepEqual(
      byCalendar.pending.map((t) => t.id),
      ["4", "2"],
    );
  });

  it("preserva ordenação por prioridade e título (asc/desc)", () => {
    const byPriority = filterAndSortTodos({
      todos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: "priority",
      sortDir: "asc",
    });
    assert.deepEqual(
      byPriority.pending.map((t) => t.id),
      ["2", "1", "4", "3"],
    );

    const byTitleDesc = filterAndSortTodos({
      todos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: "title",
      sortDir: "desc",
    });
    assert.deepEqual(
      byTitleDesc.pending.map((t) => t.id),
      ["1", "4", "3", "2"],
    );
  });
});

describe("transição para ordem manual no Drag & Drop", () => {
  it("parte da ordem visual reordenada, reindexa order e preserva pendentes ocultas e concluídas", () => {
    const allTodos: FilterableTodo[] = [
      makeTodo("1", { dueDate: "2026-12-20", order: 0 }),
      makeTodo("2", { dueDate: "2026-12-17", order: 1 }),
      makeTodo("3", { dueDate: "2026-12-18", order: 2 }),
      makeTodo("4", { completed: true, dueDate: "2026-12-10", order: 3 }),
    ];

    // Ordem visual por data era [2, 3, 1]; usuário arrasta 1 para o início -> [1, 2, 3]
    const reorderedVisible = [allTodos[0], allTodos[1], allTodos[2]];
    const { nextAllTodos, orderedIds } = applyManualPendingOrder(
      allTodos,
      reorderedVisible,
    );

    assert.deepEqual(orderedIds, ["1", "2", "3"]);
    assert.deepEqual(
      nextAllTodos.map((t) => ({ id: t.id, order: t.order })),
      [
        { id: "1", order: 0 },
        { id: "2", order: 1 },
        { id: "3", order: 2 },
        { id: "4", order: 3 },
      ],
    );

    // Com filterType = null após soltar, a lista mantém exatamente [1, 2, 3]
    const afterDrop = filterAndSortTodos({
      todos: nextAllTodos,
      searchTerm: "",
      selectedDate: null,
      overdueOnly: false,
      todayKey: "2026-12-17",
      filterType: null,
      sortDir: "asc",
    });
    assert.deepEqual(
      afterDrop.pending.map((t) => t.id),
      ["1", "2", "3"],
    );
  });
});

describe("página /tasks — invariantes de UI e comportamento", () => {
  it("inicia com filtro padrão por data sem localStorage, ajusta drag-and-drop e evita overflow mobile", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/tasks/page.tsx"),
      "utf8",
    );

    assert.match(source, /useState<FilterType>\(\s*DEFAULT_TASK_FILTER_TYPE/);
    assert.match(source, /useState<SortDir>\(DEFAULT_TASK_SORT_DIR\)/);
    assert.match(source, /filterAndSortTodos\(/);
    assert.match(source, /applyManualPendingOrder\(/);
    assert.match(source, /if \(oldIndex === -1 \|\| newIndex === -1 \|\| oldIndex === newIndex\) return/);
    assert.match(source, /setFilterType\(null\)/);
    assert.doesNotMatch(source, /localStorage/);
    assert.match(source, /left-0 sm:left-auto sm:right-0/);
    assert.match(source, /flex-wrap items-center gap-2/);
  });
});
