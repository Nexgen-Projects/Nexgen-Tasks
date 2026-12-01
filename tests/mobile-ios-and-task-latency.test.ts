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

describe("navegação mobile e layout iOS", () => {
  it("centraliza títulos e subtítulos corretos por rota", () => {
    const header = readSource("src/components/MobileHeader.tsx");

    assert.match(header, /usePathname\(\)/);
    assert.match(header, /title: "Minhas Tarefas"/);
    assert.match(header, /title: "Meu Backlog"/);
    assert.match(header, /title: "Anotações"/);
    assert.match(header, /title: "Nova anotação"/);
    assert.match(header, /title: "Editar anotação"/);
    assert.match(header, /dynamicPageHeaders/);
    assert.match(header, /subtitle: "Ideias e lembretes em um só lugar"/);
    assert.match(header, /title: "Conquistas"/);
    assert.match(header, /title: "Loja"/);
    assert.match(header, /title: "Meu Perfil"/);
    assert.match(header, /title: "Configurações"/);
    assert.match(header, /subtitle: "Itens e upgrades com moedas"/);
    assert.match(header, /safe-area-inset-top/);
  });

  it("usa a navegação central nas páginas com sidebar existente", () => {
    for (const route of [
      "agenda",
      "backlog",
      "conquistas",
      "loja",
      "profile",
      "settings",
    ]) {
      const page = readSource(`src/app/${route}/page.tsx`);
      assert.match(page, /<MobileNavigation \/>/);
      assert.doesNotMatch(page, /<MobileNavigation mobileOnly \/>/);
      assert.doesNotMatch(page, /Agenda Semanal\s*<\/h1>/);
      assert.doesNotMatch(page, /setShowSidebar/);
    }

    for (const route of ["conquistas", "settings"]) {
      const page = readSource(`src/app/${route}/page.tsx`);
      assert.match(page, /lg:ml-\[290px\]/);
      assert.doesNotMatch(page, /Voltar/);
    }

    const notes = readSource("src/app/notes/_components/NotesPageClient.tsx");
    assert.match(notes, /<MobileNavigation \/>/);
  });

  it("preserva a opção mobileOnly nos componentes de navegação", () => {
    const navigation = readSource("src/components/MobileNavigation.tsx");
    assert.match(navigation, /<MobileHeader onOpenSidebar=/);
    assert.match(navigation, /mobileOnly=\{mobileOnly\}/);
  });

  it("permite ocultar somente a sidebar desktop sem afetar o drawer mobile", () => {
    const sidebar = readSource("src/components/Sidebar.tsx");

    assert.match(sidebar, /mobileOnly\?: boolean/);
    assert.match(sidebar, /mobileOnly = false/);
    assert.match(sidebar, /\{!mobileOnly && \(/);
    assert.match(sidebar, /<AnimatePresence>/);
    assert.match(sidebar, /lg:hidden/);
  });

  it("compacta a sidebar e usa scrollbar discreta", () => {
    const sidebar = readSource("src/components/Sidebar.tsx");
    const css = readSource("src/app/globals.css");

    assert.match(
      sidebar,
      /sidebar-scroll flex-1 space-y-3 overflow-y-auto px-3 py-2/,
    );
    assert.match(sidebar, /rounded-xl px-3 py-2/);
    assert.match(sidebar, /px-4 py-3/);
    assert.match(css, /\.sidebar-scroll\s*\{/);
    assert.match(css, /scrollbar-width: thin/);
    assert.match(css, /\.sidebar-scroll::-webkit-scrollbar\s*\{/);
    assert.match(css, /\.sidebar-scroll::-webkit-scrollbar-thumb\s*\{/);
  });

  it("mantém avatar e e-mail longos dentro do card de perfil", () => {
    const profile = readSource("src/components/profile/ProfileShowcase.tsx");

    assert.match(profile, /w-16 h-16 shrink-0 rounded-full/);
    assert.match(profile, /min-w-0 flex-1/);
    assert.match(profile, /<Mail className="h-4 w-4 shrink-0"/);
    assert.match(profile, /<span className="truncate">\{user\.email\}<\/span>/);
  });

  it("rola o preview da Loja dentro da viewport segura do iOS", () => {
    const shop = readSource("src/app/loja/page.tsx");

    assert.match(shop, /h-screen/);
    assert.match(shop, /height: "100dvh"/);
    assert.match(shop, /safe-area-inset-top/);
    assert.match(shop, /safe-area-inset-bottom/);
    assert.match(shop, /max-h-\[90dvh\] w-full max-w-3xl overflow-y-auto overscroll-contain/);
    assert.match(shop, /role="dialog"/);
    assert.match(shop, /aria-modal="true"/);
  });
});

describe("página de anotações", () => {
  it("protege a rota canônica, o editor e redireciona o alias", () => {
    const page = readSource("src/app/notes/page.tsx");
    const alias = readSource("src/app/anotacoes/page.tsx");
    const newPage = readSource("src/app/notes/new/page.tsx");
    const editPage = readSource("src/app/notes/[id]/page.tsx");

    assert.match(page, /getServerSession\(authOptions\)/);
    assert.match(page, /redirect\("\/login"\)/);
    assert.match(page, /prisma\.note\.findMany/);
    assert.match(page, /orderBy: \[\{ pinned: "desc" \}, \{ updatedAt: "desc" \}\]/);
    assert.match(alias, /redirect\("\/notes"\)/);

    for (const editorPage of [newPage, editPage]) {
      assert.match(editorPage, /getServerSession\(authOptions\)/);
      assert.match(editorPage, /redirect\("\/login"\)/);
      assert.match(editorPage, /NotesEditorPage/);
    }

    assert.match(editPage, /params: Promise<\{ id: string \}>/);
    assert.match(editPage, /await params/);
    assert.match(editPage, /isValidNoteId\(id\)/);
    assert.match(editPage, /notFound\(\)/);
    assert.match(editPage, /where: \{ id, userId: usuario\.id_usuario \}/);
  });

  it("usa trava de envio, pin otimista e ConfirmModal para exclusão", () => {
    const client = readSource("src/app/notes/_components/NotesPageClient.tsx");
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");

    assert.match(client, /noteMatchesSearch\(note, searchTerm\)/);
    assert.match(client, /toggleNotePin\(notes, note\.id, !note\.pinned\)/);
    assert.match(client, /setNotes\(previousNotes\)/);
    assert.match(client, /<ConfirmModal/);
    assert.match(client, /loading=\{isDeleting\}/);
    assert.match(client, /href="\/notes\/new"/);
    assert.doesNotMatch(client, /NoteEditorModal/);
    assert.match(editor, /submitLockRef = useRef\(false\)/);
    assert.match(editor, /if \(submitLockRef\.current\) return/);
    assert.match(editor, /disabled=\{isSubmitting\}/);
    assert.match(editor, /<ConfirmModal/);
    assert.match(editor, /router\.push\("\/notes"\)/);
  });

  it("aplica contraste validado e layout seguro para mobile iOS", () => {
    const card = readSource("src/app/notes/_components/NoteCard.tsx");
    const editor = readSource("src/app/notes/_components/NotesEditorPage.tsx");
    const toolbar = readSource("src/app/notes/_components/NoteToolbar.tsx");
    const lib = readSource("src/lib/notes.ts");
    const css = readSource("src/app/globals.css");

    assert.match(lib, /mixPercent: 16/);
    assert.match(card, /getNoteColorBackground\(note\.color\)/);
    assert.match(card, /stripHtml\(note\.content\)/);
    assert.match(editor, /getNoteColorBackground\(preset\.value\)/);
    assert.match(editor, /note-editor/);
    assert.match(editor, /text-base/);
    assert.match(editor, /safe-area-inset-bottom/);
    assert.match(toolbar, /sticky top-0 z-10/);
    assert.match(toolbar, /role="toolbar"/);
    assert.match(css, /\.note-toolbar\s*\{/);
  });
});

