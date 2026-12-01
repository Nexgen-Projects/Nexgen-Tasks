import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("contenção mobile do dashboard", () => {
  it("usa uma coluna Grid que pode encolher em mobile", () => {
    const page = readSource("src/app/dashboard/page.tsx");

    assert.match(
      page,
      /className="grid grid-cols-1 min-w-0 gap-6 lg:grid-cols-3"/,
    );
  });

  it("permite que os cards e seus conteúdos encolham", () => {
    const card = readSource("src/components/dashboard/DashboardCard.tsx");

    assert.match(card, /flex min-w-0 flex-col/);
    assert.match(card, /<div className="min-w-0 flex-1">\{children\}<\/div>/);
  });

  it("contém títulos longos nas próximas tarefas", () => {
    const upcoming = readSource("src/components/dashboard/UpcomingTasks.tsx");

    assert.match(upcoming, /flex min-w-0 items-center/);
    assert.match(upcoming, /className="min-w-0 flex-1"/);
    assert.match(upcoming, /block truncate text-sm font-semibold/);
    assert.doesNotMatch(upcoming, /overflow-hidden/);
  });

  it("contém textos longos nas conquistas recentes", () => {
    const recent = readSource("src/components/dashboard/RecentAchievements.tsx");

    assert.match(recent, /flex min-w-0 items-center/);
    assert.match(recent, /className="min-w-0 flex-1"/);
    assert.match(recent, /className="truncate text-sm font-bold/);
    assert.match(recent, /className="truncate text-xs/);
    assert.doesNotMatch(recent, /overflow-hidden/);
  });
});
