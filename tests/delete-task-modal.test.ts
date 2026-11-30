import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("modal de exclusão de tarefa", () => {
  it("usa portal e semântica acessível de alertdialog", () => {
    const source = readSource("src/components/DeleteTaskModal.tsx");

    assert.match(source, /createPortal\(/);
    assert.match(source, /document\.body/);
    assert.match(source, /role="alertdialog"/);
    assert.match(source, /aria-modal="true"/);
    assert.match(source, /aria-labelledby=\{titleId\}/);
    assert.match(source, /aria-describedby=\{descriptionId\}/);
    assert.match(source, /aria-busy=\{loading\}/);
    assert.match(source, /“\{taskTitle\}”/);
    assert.match(source, /será excluída permanentemente/);
    assert.match(source, /Esta ação não pode ser desfeita/);
  });

  it("mantém foco, scroll e fechamento controlados", () => {
    const source = readSource("src/components/DeleteTaskModal.tsx");

    assert.match(source, /cancelRef\.current\?\.focus\(\)/);
    assert.match(source, /document\.body\.style\.overflow = "hidden"/);
    assert.match(source, /document\.body\.style\.overflow = previousOverflow/);
    assert.match(source, /window\.setTimeout\(\(\) =>/);
    assert.match(source, /previouslyFocused\?\.isConnected/);
    assert.match(source, /document\.querySelector<HTMLElement>\("main"\)\?\.focus\(\)/);
    assert.match(source, /event\.key === "Escape"/);
    assert.match(source, /if \(!loadingRef\.current\) onCancelRef\.current\(\)/);
    assert.match(source, /event\.key !== "Tab"/);
    assert.match(source, /event\.shiftKey/);
    assert.match(source, /last\.focus\(\)/);
    assert.match(source, /first\.focus\(\)/);
    assert.match(source, /event\.target === event\.currentTarget && !loading/);
  });

  it("mostra loading e usa os tokens destrutivos do tema", () => {
    const source = readSource("src/components/DeleteTaskModal.tsx");

    assert.match(source, /disabled=\{loading\}/);
    assert.match(source, /LoaderCircle/);
    assert.match(source, /animate-spin/);
    assert.match(source, /"Excluindo\.\.\."/);
    assert.match(source, /"Excluir tarefa"/);
    assert.match(source, /bg-\[var\(--buttonRed\)\]/);
    assert.match(source, /text-\[var\(--buttonRedText\)\]/);
  });
});

describe("gatilho de exclusão no cartão", () => {
  it("encaminha a tarefa completa sem chamar a API diretamente", () => {
    const source = readSource("src/components/TaskCard.tsx");

    assert.match(source, /onDelete: \(todo: Todo\) => void/);
    assert.match(source, /onClick=\{\(\) => onDelete\(todo\)\}/);
    assert.match(source, /type="button"/);
    assert.match(source, /aria-label=\{`Excluir tarefa \$\{todo\.title\}`\}/);
    assert.doesNotMatch(source, /fetch\(|DELETE/);
  });
});

describe("fluxo de exclusão em /tasks", () => {
  it("abre o modal a partir dos cartões pendentes e concluídos", () => {
    const source = readSource("src/app/tasks/page.tsx");

    assert.match(source, /import DeleteTaskModal from "@\/components\/DeleteTaskModal"/);
    assert.match(source, /const \[taskToDelete, setTaskToDelete\] = useState<Todo \| null>\(null\)/);
    assert.match(source, /const \[deletingTask, setDeletingTask\] = useState\(false\)/);
    assert.match(source, /function requestDelete\(todo: Todo\)/);
    assert.match(source, /setTaskToDelete\(todo\)/);
    assert.equal((source.match(/onDelete=\{requestDelete\}/g) ?? []).length, 2);
    assert.match(source, /<DeleteTaskModal/);
    assert.match(source, /taskTitle=\{taskToDelete\.title\}/);
    assert.match(source, /loading=\{deletingTask\}/);
  });

  it("só remove a tarefa e mostra sucesso após resposta bem-sucedida", () => {
    const source = readSource("src/app/tasks/page.tsx");
    const start = source.indexOf("async function handleDeleteConfirmed()");
    const end = source.indexOf("async function handleUpdate", start);
    assert.ok(start >= 0 && end > start);
    const handler = source.slice(start, end);

    assert.match(handler, /body: JSON\.stringify\(\{ id: taskToDelete\.id \}\)/);
    assert.match(handler, /if \(!res\.ok\)/);
    assert.match(handler, /toast\.error\(data\?\.error/);
    assert.match(handler, /return;/);
    assert.match(handler, /setAllTodos\(\(prev\) =>/);
    assert.match(handler, /prev\.filter\(\(todo\) => todo\.id !== taskToDelete\.id\)/);
    assert.match(handler, /setTaskToDelete\(null\)/);
    assert.match(handler, /toast\.success\("Tarefa excluída!"\)/);
    assert.match(
      handler,
      /notifyUnlockedAchievements\(data\?\.unlockedAchievements\)/,
    );
    assert.match(handler, /notifyUnlockedThemes\(data\?\.newlyUnlockedThemes\)/);
    assert.match(handler, /catch \{/);
    assert.match(handler, /finally \{/);
    assert.ok(
      handler.indexOf("if (!res.ok)") < handler.indexOf("setAllTodos"),
      "A validação da resposta deve anteceder a remoção do estado",
    );
  });

  it("bloqueia fechamento e confirmação duplicada durante a exclusão", () => {
    const source = readSource("src/app/tasks/page.tsx");

    assert.match(source, /if \(!taskToDelete \|\| deletingTask\) return/);
    assert.match(source, /if \(!deletingTask\) setTaskToDelete\(null\)/);
  });
});
