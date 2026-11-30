import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("mutações de tarefas sem roundtrip extra", () => {
  it("devolve a tarefa criada no mesmo formato da listagem", () => {
    const route = readSource("src/app/api/todos/route.ts");
    const postStart = route.indexOf("export async function POST");
    const putStart = route.indexOf("export async function PUT", postStart);
    assert.ok(postStart >= 0 && putStart > postStart);
    const post = route.slice(postStart, putStart);

    assert.match(post, /createdAt:\s*tarefa\.createdAt/);
    assert.match(post, /dueDate:\s*tarefa\.data_prazo\?\.toISOString\(\)\.slice\(0, 10\)/);
    assert.match(post, /dueTime:\s*tarefa\.horaVencimento/);
    assert.match(post, /status:\s*201/);
  });

  it("bloqueia envio duplicado no formulário de nova tarefa", () => {
    const form = readSource("src/components/AddTaskForm.tsx");

    assert.match(form, /submitLockRef = useRef\(false\)/);
    assert.match(form, /if \(!title\.trim\(\) \|\| submitLockRef\.current\) return/);
    assert.match(form, /const success = await onAdd\(/);
    assert.match(form, /<fieldset disabled=\{isSubmitting\}/);
    assert.match(form, /disabled=\{isSubmitting\}/);
    assert.match(form, /submitLockRef\.current = false/);
    assert.match(form, /setIsSubmitting\(false\)/);
    assert.match(form, /dueDate:\s*dueDate \|\| undefined/);
    assert.match(form, /dueTime:\s*dueTime \|\| undefined/);
  });

  it("cria a tarefa pela resposta da API sem recarregar a lista", () => {
    const page = readSource("src/app/tasks/page.tsx");

    assert.doesNotMatch(page, /fetchTodos/);
    assert.match(page, /if \(createLockRef\.current\) return false/);
    assert.match(
      page,
      /const \{ unlockedAchievements, newlyUnlockedThemes, \.\.\.createdTodo \} = data/,
    );
    assert.match(
      page,
      /setAllTodos\(\(prev\) => \[\.\.\.prev, createdTodo as Todo\]\)/,
    );
  });

  it("aplica toggle otimista com lock, validação e rollback", () => {
    const page = readSource("src/app/tasks/page.tsx");
    const start = page.indexOf("async function handleToggle");
    const end = page.indexOf("function requestDelete", start);
    assert.ok(start >= 0 && end > start);
    const handler = page.slice(start, end);

    assert.match(handler, /if \(mutationLocksRef\.current\.has\(id\)\) return false/);
    assert.match(handler, /const previousTodo = allTodos\.find/);
    assert.match(handler, /mutationLocksRef\.current\.add\(id\)/);
    assert.match(handler, /completed: !completed/);
    assert.match(handler, /if \(!res\.ok \|\| !data\)/);
    assert.match(handler, /body: JSON\.stringify\(\{ id, completed: !completed \}\)/);
    assert.match(handler, /setAllTodos\(\(prev\) =>/);
    assert.match(handler, /todo\.id === id \? previousTodo : todo/);
    assert.match(handler, /data\.rewardGranted/);
    assert.match(handler, /notifyUnlockedAchievements\(data\.unlockedAchievements\)/);
    assert.match(handler, /notifyUnlockedThemes\(data\.newlyUnlockedThemes\)/);
    assert.match(handler, /mutationLocksRef\.current\.delete\(id\)/);
    assert.equal(
      (handler.match(/todo\.id === id \? previousTodo : todo/g) ?? []).length,
      2,
      "O rollback deve existir tanto na resposta de erro quanto na exceção",
    );
  });

  it("aplica edição otimista preservando data e horário", () => {
    const page = readSource("src/app/tasks/page.tsx");
    const start = page.indexOf("async function handleUpdate");
    const end = page.indexOf("async function handleDeleteCompleted", start);
    assert.ok(start >= 0 && end > start);
    const handler = page.slice(start, end);

    assert.match(handler, /if \(mutationLocksRef\.current\.has\(id\)\) return false/);
    assert.match(handler, /const previousTodo = allTodos\.find/);
    assert.match(handler, /\{ \.\.\.todo, \.\.\.data \}/);
    assert.match(handler, /body: JSON\.stringify\(\{ id, \.\.\.data \}\)/);
    assert.match(handler, /if \(!res\.ok \|\| !payload\)/);
    assert.match(handler, /toast\.success\("Tarefa atualizada!"\)/);
    assert.match(handler, /todo\.id === id \? previousTodo : todo/);
    assert.match(handler, /mutationLocksRef\.current\.delete\(id\)/);
    assert.equal(
      (handler.match(/todo\.id === id \? previousTodo : todo/g) ?? []).length,
      2,
    );
  });

  it("só remove concluídas após resposta bem-sucedida e bloqueio de envio", () => {
    const page = readSource("src/app/tasks/page.tsx");
    const start = page.indexOf("async function handleDeleteCompleted");
    const end = page.indexOf("function handleDragEnd", start);
    assert.ok(start >= 0 && end > start);
    const handler = page.slice(start, end);

    assert.match(handler, /if \(deleteCompletedLockRef\.current\) return/);
    assert.match(handler, /if \(!res\.ok \|\| !data\)/);
    assert.match(handler, /setAllTodos\(\(prev\) => prev\.filter\(\(todo\) => !todo\.completed\)\)/);
    assert.match(handler, /setShowDeleteConfirm\(false\)/);
    assert.match(handler, /toast\.success\("Tarefas concluídas deletadas!"\)/);
    assert.match(handler, /deleteCompletedLockRef\.current = false/);
    assert.ok(
      handler.indexOf("if (!res.ok || !data)") < handler.indexOf("setAllTodos"),
    );
  });

  it("mantém os cartões ocupados durante cada mutação", () => {
    const card = readSource("src/components/TaskCard.tsx");

    assert.match(card, /const isBusy = toggling \|\| updating \|\| deleting/);
    assert.match(card, /disabled: todo\.completed \|\| isBusy/);
    assert.match(card, /disabled=\{isBusy\}/);
    assert.match(card, /const success = await onUpdate\(/);
    assert.match(card, /if \(success\) setEditing\(false\)/);
    assert.match(card, /<fieldset disabled=\{updating\}/);
    assert.match(card, /dueDate:\s*editDueDate \|\| null/);
    assert.match(card, /dueTime:\s*editDueTime \|\| null/);
  });

  it("mostra pendência e impede confirmação duplicada na exclusão em massa", () => {
    const modal = readSource("src/components/ConfirmModal.tsx");
    const page = readSource("src/app/tasks/page.tsx");

    assert.match(modal, /loading\?: boolean/);
    assert.match(modal, /aria-busy=\{loading\}/);
    assert.match(modal, /disabled=\{loading\}/);
    assert.match(modal, /"Excluindo\.\.\."/);
    assert.match(page, /loading=\{deletingCompleted\}/);
    assert.match(page, /if \(!deletingCompleted\) setShowDeleteConfirm\(false\)/);
  });
});
