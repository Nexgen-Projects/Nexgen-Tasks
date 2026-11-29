import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildYearGrid,
  computeBestStreakInDates,
  formatDayLabel,
  formatTooltipLabel,
  getMonthLabels,
  getTimezoneYearAndTodayKey,
  resolveRequestedYear,
  xpToLevel,
  type ActivityRecord,
} from "../src/lib/heatmap.ts";

function rec(date: string, xp: number, prot = false): ActivityRecord {
  return { date, xp, protected: prot };
}

// ---------------------------------------------------------------------------
// 1. xpToLevel — faixas de cor (0, 1–20, 21–50, 51–100, 100+)
// ---------------------------------------------------------------------------

describe("xpToLevel — faixas fixas de XP", () => {
  it("0 e negativos retornam nível 0", () => {
    assert.equal(xpToLevel(0), 0);
    assert.equal(xpToLevel(-10), 0);
  });

  it("1–20 XP retorna nível 1", () => {
    assert.equal(xpToLevel(1), 1);
    assert.equal(xpToLevel(10), 1);
    assert.equal(xpToLevel(20), 1);
  });

  it("21–50 XP retorna nível 2", () => {
    assert.equal(xpToLevel(21), 2);
    assert.equal(xpToLevel(40), 2);
    assert.equal(xpToLevel(50), 2);
  });

  it("51–100 XP retorna nível 3", () => {
    assert.equal(xpToLevel(51), 3);
    assert.equal(xpToLevel(75), 3);
    assert.equal(xpToLevel(100), 3);
  });

  it("101+ XP retorna nível 4", () => {
    assert.equal(xpToLevel(101), 4);
    assert.equal(xpToLevel(250), 4);
  });
});

// ---------------------------------------------------------------------------
// 2. buildYearGrid — estrutura de semanas, anos de 53 semanas e bissextos
// ---------------------------------------------------------------------------

describe("buildYearGrid — montagem da grade de semanas", () => {
  it("2026 inicia na quinta-feira: Seg–Qua nulos na 1ª semana, Qui = 2026-01-01", () => {
    const grid = buildYearGrid(2026, [], "2026-01-01");
    const firstCol = grid[0].days;
    assert.equal(firstCol[0], null);
    assert.equal(firstCol[1], null);
    assert.equal(firstCol[2], null);
    assert.equal(firstCol[3]?.date, "2026-01-01");
    assert.equal(grid.length, 53);
  });

  it("todas as colunas possuem 7 linhas (Seg a Dom) e 2026 soma 365 dias", () => {
    const grid = buildYearGrid(2026, [], "2026-06-01");
    for (const col of grid) {
      assert.equal(col.days.length, 7);
    }
    const validDays = grid.flatMap((c) => c.days).filter(Boolean);
    assert.equal(validDays.length, 365);
  });

  it("ano bissexto (2024) contém 366 dias incluindo 29 de fevereiro", () => {
    const grid = buildYearGrid(2024, [], "2024-03-01");
    const validDays = grid.flatMap((c) => c.days).filter(
      (c): c is NonNullable<typeof c> => c !== null,
    );
    assert.equal(validDays.length, 366);
    assert.ok(validDays.some((d) => d.date === "2024-02-29"));
    assert.equal(grid.length, 53);
  });

  it("ano não bissexto (2026) não contém 29 de fevereiro", () => {
    const grid = buildYearGrid(2026, [], "2026-03-01");
    const validDays = grid.flatMap((c) => c.days).filter(
      (c): c is NonNullable<typeof c> => c !== null,
    );
    assert.equal(validDays.some((d) => d.date === "2026-02-29"), false);
  });

  it("anos com 53 semanas (ex.: 2015, 2020 bissexto, 2026) e ano bissexto iniciado no domingo (2012 -> 54 colunas)", () => {
    assert.equal(buildYearGrid(2015, [], "2015-01-01").length, 53);
    assert.equal(buildYearGrid(2020, [], "2020-01-01").length, 53);
    assert.equal(buildYearGrid(2012, [], "2012-01-01").length, 54);
  });
});

// ---------------------------------------------------------------------------
// 3. buildYearGrid — mapeamento de dados, hoje, futuro e dias protegidos
// ---------------------------------------------------------------------------

describe("buildYearGrid — mapeamento de registros", () => {
  it("mapeia XP, nível, dia atual, dias futuros e flag protected", () => {
    const records: ActivityRecord[] = [
      rec("2026-03-15", 40),
      rec("2026-04-01", 0, true),
    ];
    const grid = buildYearGrid(2026, records, "2026-06-15");
    const all = grid.flatMap((c) => c.days).filter(
      (c): c is NonNullable<typeof c> => c !== null,
    );

    const mar15 = all.find((d) => d.date === "2026-03-15")!;
    assert.equal(mar15.xp, 40);
    assert.equal(mar15.level, 2);
    assert.equal(mar15.isFuture, false);
    assert.equal(mar15.isToday, false);

    const apr1 = all.find((d) => d.date === "2026-04-01")!;
    assert.equal(apr1.xp, 0);
    assert.equal(apr1.level, 0);
    assert.equal(apr1.protected, true);

    const today = all.find((d) => d.date === "2026-06-15")!;
    assert.equal(today.isToday, true);
    assert.equal(today.isFuture, false);

    const tomorrow = all.find((d) => d.date === "2026-06-16")!;
    assert.equal(tomorrow.isFuture, true);
  });
});

// ---------------------------------------------------------------------------
// 4. getMonthLabels & Tooltip formatting
// ---------------------------------------------------------------------------

describe("getMonthLabels e formatação de tooltip", () => {
  it("gera 12 rótulos de Jan a Dez com colunas crescentes", () => {
    const labels = getMonthLabels(2026);
    assert.equal(labels.length, 12);
    assert.equal(labels[0].month, "Jan");
    assert.equal(labels[0].col, 0);
    assert.equal(labels[11].month, "Dez");
    for (let i = 1; i < labels.length; i++) {
      assert.ok(labels[i].col > labels[i - 1].col);
    }
  });

  it("formata tooltip exatamente como '27 de nov. de 2026 · 40 XP' e 'Sem atividade'", () => {
    assert.equal(formatTooltipLabel("2026-11-27", 40), "27 de nov. de 2026 · 40 XP");
    assert.equal(
      formatTooltipLabel("2026-01-05", 0),
      "5 de jan. de 2026 · Sem atividade",
    );
    assert.equal(
      formatTooltipLabel("2026-04-01", 0, true),
      "1 de abr. de 2026 · Sem atividade · Dia protegido",
    );
    assert.ok(formatDayLabel("2026-11-27", 40).includes("sexta-feira"));
  });
});

// ---------------------------------------------------------------------------
// 5. Virada de ano com fuso horário e validação do parâmetro ?year=
// ---------------------------------------------------------------------------

describe("Virada de ano com fuso horário e validação de year", () => {
  it("2027-01-01T01:30:00Z ainda é 2026-12-31 em America/Sao_Paulo (UTC-3), mas já é 2027-01-01 em UTC e Asia/Tokyo", () => {
    const instant = new Date("2027-01-01T01:30:00.000Z");

    const br = getTimezoneYearAndTodayKey(instant, "America/Sao_Paulo");
    assert.equal(br.year, 2026);
    assert.equal(br.todayKey, "2026-12-31");

    const utc = getTimezoneYearAndTodayKey(instant, "UTC");
    assert.equal(utc.year, 2027);
    assert.equal(utc.todayKey, "2027-01-01");

    const jp = getTimezoneYearAndTodayKey(instant, "Asia/Tokyo");
    assert.equal(jp.year, 2027);
    assert.equal(jp.todayKey, "2027-01-01");
  });

  it("2027-01-01T03:00:00Z vira para 2027-01-01 em America/Sao_Paulo", () => {
    const instant = new Date("2027-01-01T03:00:00.000Z");
    const br = getTimezoneYearAndTodayKey(instant, "America/Sao_Paulo");
    assert.equal(br.year, 2027);
    assert.equal(br.todayKey, "2027-01-01");
  });

  it("fuso inválido faz fallback seguro para America/Sao_Paulo", () => {
    const instant = new Date("2027-01-01T01:30:00.000Z");
    const fallback = getTimezoneYearAndTodayKey(instant, "Invalid/Zone");
    assert.equal(fallback.timezone, "America/Sao_Paulo");
    assert.equal(fallback.year, 2026);
  });

  it("resolveRequestedYear valida ?year=AAAA e cai no ano atual para valores inválidos", () => {
    assert.equal(resolveRequestedYear("2025", 2026), 2025);
    assert.equal(resolveRequestedYear("2026", 2026), 2026);
    assert.equal(resolveRequestedYear(null, 2026), 2026);
    assert.equal(resolveRequestedYear("abc", 2026), 2026);
    assert.equal(resolveRequestedYear("2026abc", 2026), 2026);
    assert.equal(resolveRequestedYear("1999", 2026), 2026);
    assert.equal(resolveRequestedYear("2027", 2026), 2026);
    assert.equal(resolveRequestedYear("-2025", 2026), 2026);
  });

  it("computeBestStreakInDates calcula corretamente sequências dentro do ano", () => {
    assert.equal(computeBestStreakInDates([]), 0);
    assert.equal(
      computeBestStreakInDates([
        "2026-01-01",
        "2026-01-02",
        "2026-01-05",
        "2026-01-06",
        "2026-01-07",
      ]),
      3,
    );
  });
});
