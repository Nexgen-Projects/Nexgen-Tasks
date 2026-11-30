import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  addDaysToDateKey,
  getTaskDateParts,
  getTaskDeadlineReferenceKey,
  isTaskDeadlineReminderDue,
  isValidDateKey,
  isValidDueTime,
  normalizeDueDateInput,
  normalizeDueTimeInput,
  resolveTaskTimeZone,
} from "../src/lib/task-due-time.ts";

describe("Validação de data e horário do prazo", () => {
  it("aceita somente datas calendário reais", () => {
    assert.equal(isValidDateKey("2026-11-30"), true);
    assert.equal(isValidDateKey("2028-02-29"), true);
    assert.equal(isValidDateKey("2026-02-29"), false);
    assert.equal(isValidDateKey("2026-13-01"), false);
    assert.equal(isValidDateKey("30/11/2026"), false);
  });

  it("aceita HH:mm entre 00:00 e 23:59", () => {
    assert.equal(isValidDueTime("00:00"), true);
    assert.equal(isValidDueTime("14:30"), true);
    assert.equal(isValidDueTime("23:59"), true);
    assert.equal(isValidDueTime("24:00"), false);
    assert.equal(isValidDueTime("12:60"), false);
    assert.equal(isValidDueTime("9:30"), false);
    assert.equal(isValidDueTime("14:30:00"), false);
  });

  it("normaliza ausente, vazio e valores inválidos", () => {
    assert.equal(normalizeDueDateInput(undefined), undefined);
    assert.equal(normalizeDueDateInput(null), null);
    assert.equal(normalizeDueDateInput(""), null);
    assert.equal(
      normalizeDueDateInput("2026-11-30")?.toISOString(),
      "2026-11-30T00:00:00.000Z",
    );
    assert.throws(
      () => normalizeDueDateInput("2026-02-30"),
      /Data de prazo inválida/,
    );

    assert.equal(normalizeDueTimeInput(undefined), undefined);
    assert.equal(normalizeDueTimeInput(null), null);
    assert.equal(normalizeDueTimeInput(""), null);
    assert.equal(normalizeDueTimeInput("14:30"), "14:30");
    assert.throws(
      () => normalizeDueTimeInput("25:30"),
      /Horário de prazo inválido/,
    );
  });
});

describe("Fuso e janela do lembrete", () => {
  it("usa America/Sao_Paulo como fallback para fuso inválido", () => {
    assert.equal(resolveTaskTimeZone(null), "America/Sao_Paulo");
    assert.equal(resolveTaskTimeZone(""), "America/Sao_Paulo");
    assert.equal(resolveTaskTimeZone("Inventado/UTC"), "America/Sao_Paulo");
    assert.equal(resolveTaskTimeZone("Asia/Tokyo"), "Asia/Tokyo");
  });

  it("converte o instante para a data e hora locais do usuário", () => {
    const now = new Date("2026-11-30T15:00:00.000Z");
    assert.deepEqual(getTaskDateParts(now, "America/Sao_Paulo"), {
      dateKey: "2026-11-30",
      timeKey: "12:00",
    });
    assert.deepEqual(getTaskDateParts(now, "Asia/Tokyo"), {
      dateKey: "2026-12-01",
      timeKey: "00:00",
    });
  });

  it("envia somente dentro dos 60 minutos anteriores ao prazo", () => {
    const base = {
      dueDate: "2026-11-30",
      dueTime: "14:30",
      timeZone: "America/Sao_Paulo",
    };

    assert.equal(
      isTaskDeadlineReminderDue({
        ...base,
        now: new Date("2026-11-30T16:00:00.000Z"),
      }),
      false,
    );
    assert.equal(
      isTaskDeadlineReminderDue({
        ...base,
        now: new Date("2026-11-30T16:30:00.000Z"),
      }),
      true,
    );
    assert.equal(
      isTaskDeadlineReminderDue({
        ...base,
        now: new Date("2026-11-30T17:30:00.000Z"),
      }),
      true,
    );
    assert.equal(
      isTaskDeadlineReminderDue({
        ...base,
        now: new Date("2026-11-30T17:31:00.000Z"),
      }),
      false,
    );
  });

  it("resolve lembretes que cruzam a meia-noite no fuso do usuário", () => {
    assert.equal(
      isTaskDeadlineReminderDue({
        dueDate: "2026-12-01",
        dueTime: "00:30",
        timeZone: "Asia/Tokyo",
        now: new Date("2026-11-30T14:45:00.000Z"),
      }),
      true,
    );
  });

  it("mantém a chave legada sem horário e inclui HH:mm quando informado", () => {
    assert.equal(
      getTaskDeadlineReferenceKey({
        taskId: 7,
        dueDate: "2026-11-30",
        dueTime: null,
      }),
      "2026-11-30:7",
    );
    assert.equal(
      getTaskDeadlineReferenceKey({
        taskId: 7,
        dueDate: "2026-11-30",
        dueTime: "14:30",
      }),
      "2026-11-30:14:30:7",
    );
  });

  it("soma dias sem depender do fuso do servidor", () => {
    assert.equal(addDaysToDateKey("2026-12-31", 1), "2027-01-01");
    assert.equal(addDaysToDateKey("2026-01-01", -1), "2025-12-31");
  });
});

describe("Contrato e migration do horário de prazo", () => {
  it("protege schema, SQL e serialização da API", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const schema = fs.readFileSync(
      path.join(root, "prisma/schema.prisma"),
      "utf8",
    );
    const migration = fs.readFileSync(
      path.join(root, "prisma/migrations/20261130_add_task_due_time.sql"),
      "utf8",
    );
    const route = fs.readFileSync(
      path.join(root, "src/app/api/todos/route.ts"),
      "utf8",
    );
    const cronRoute = fs.readFileSync(
      path.join(root, "src/app/api/cron/notifications/route.ts"),
      "utf8",
    );

    assert.match(schema, /horaVencimento\s+String\?\s+@map\("hora_vencimento"\)/);
    assert.match(migration, /ADD COLUMN IF NOT EXISTS hora_vencimento TEXT/);
    assert.match(migration, /tarefa_hora_vencimento_check/);
    assert.match(route, /dueTime:\s*t\.horaVencimento/);
    assert.match(route, /horaVencimento:\s*normalizedDueTime/);
    assert.match(route, /dueDate:\s*tarefa\.data_prazo\?\.toISOString\(\)\.slice\(0, 10\)/);
    assert.match(cronRoute, /horaVencimento: true/);
    assert.match(cronRoute, /timezone: true/);
    assert.match(cronRoute, /isTaskDeadlineReminderDue\(/);
    assert.match(cronRoute, /getTaskDeadlineReferenceKey\(/);
    assert.match(cronRoute, /handleTaskDeadlines\(now\)/);
    assert.match(
      cronRoute,
      /deadlineKey !== todayKey && deadlineKey !== tomorrowKey/,
    );
  });
});

describe("UI do horário de prazo", () => {
  it("cria e edita o horário sem quebrar tarefas legadas", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const addTaskForm = fs.readFileSync(
      path.join(root, "src/components/AddTaskForm.tsx"),
      "utf8",
    );
    const taskCard = fs.readFileSync(
      path.join(root, "src/components/TaskCard.tsx"),
      "utf8",
    );
    const tasksPage = fs.readFileSync(
      path.join(root, "src/app/tasks/page.tsx"),
      "utf8",
    );

    assert.match(addTaskForm, /type="time"/);
    assert.match(addTaskForm, /disabled=\{!dueDate\}/);
    assert.match(addTaskForm, /dueTime:\s*dueTime \|\| undefined/);
    assert.match(addTaskForm, /if \(!e\.target\.value\) setDueTime\(""\)/);

    assert.match(taskCard, /dueTime\?:\s*string \| null/);
    assert.match(taskCard, /getDueDateStatus\(todo\.dueDate, todo\.dueTime\)/);
    assert.match(taskCard, /<Clock\b/);
    assert.match(taskCard, /dueTime:\s*editDueTime \|\| null/);
    assert.match(taskCard, /disabled=\{!editDueDate\}/);
    assert.match(tasksPage, /dueTime\?:\s*string/);
  });
});
