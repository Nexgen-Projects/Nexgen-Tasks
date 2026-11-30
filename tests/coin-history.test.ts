import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  clampCoinHistoryLimit,
  COIN_HISTORY_MAX_PAGE_SIZE,
  COIN_HISTORY_PAGE_SIZE,
  decodeCoinCursor,
  encodeCoinCursor,
  formatCoinAmount,
  formatCoinHistoryDate,
  getCoinAmountTone,
  getCoinHistoryDisplay,
  getCoinTypeMeta,
  getNextCoinCursor,
  parseCoinHistoryFilter,
  resolveCoinHistoryTimezone,
} from "../src/lib/coin-history.ts";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

const UUID_A = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const UUID_B = "3f2504e0-4f89-41d3-9a0c-0305e82c3302";
const UUID_C = "3f2504e0-4f89-41d3-9a0c-0305e82c3303";

describe("tipos do extrato de moedas", () => {
  it("mapeia os tipos gravados hoje para rótulos em português", () => {
    assert.equal(getCoinTypeMeta("task").label, "Tarefa concluída");
    assert.equal(getCoinTypeMeta("backlog").label, "Backlog concluído");
    assert.equal(getCoinTypeMeta("weekly_task").label, "Tarefa semanal");
    assert.equal(getCoinTypeMeta("level_up").label, "Recompensa de nível");
    assert.equal(getCoinTypeMeta("achievement").label, "Conquista");
    assert.equal(getCoinTypeMeta("purchase").label, "Compra na Loja");
    assert.equal(getCoinTypeMeta("grant_migration").label, "Saldo inicial");
    assert.equal(getCoinTypeMeta("pack_purchase").label, "Pacote de moedas");
    assert.equal(
      getCoinTypeMeta("admin_adjust").label,
      "Ajuste administrativo",
    );
  });

  it("usa fallback seguro para tipo ausente ou desconhecido", () => {
    for (const value of [null, undefined, "", "tipo_novo"]) {
      const meta = getCoinTypeMeta(value);
      assert.equal(meta.label, "Movimentação de moedas");
      assert.equal(meta.icon, "coins");
    }
  });

  it("não repete a descrição quando ela é igual ao rótulo", () => {
    assert.deepEqual(getCoinHistoryDisplay("task", "Tarefa concluída"), {
      title: "Tarefa concluída",
      subtitle: null,
      icon: "list-checks",
    });
    assert.equal(getCoinHistoryDisplay("task", "   ").subtitle, null);
    assert.equal(getCoinHistoryDisplay("task", null).subtitle, null);
  });

  it("mostra a descrição quando ela acrescenta informação", () => {
    assert.equal(
      getCoinHistoryDisplay("purchase", "Compra: Escudo de Streak").subtitle,
      "Compra: Escudo de Streak",
    );
    assert.equal(
      getCoinHistoryDisplay("achievement", "Conquista: Primeira tarefa")
        .subtitle,
      "Conquista: Primeira tarefa",
    );
  });
});

describe("filtros, valores e limite", () => {
  it("normaliza o filtro e cai em Todas", () => {
    assert.equal(parseCoinHistoryFilter("income"), "income");
    assert.equal(parseCoinHistoryFilter("expense"), "expense");
    for (const value of [null, undefined, "", "all", "outro"]) {
      assert.equal(parseCoinHistoryFilter(value), "all");
    }
  });

  it("classifica o tom pelo sinal do lançamento", () => {
    assert.equal(getCoinAmountTone(10), "income");
    assert.equal(getCoinAmountTone(-500), "expense");
    assert.equal(getCoinAmountTone(0), "neutral");
  });

  it("formata o valor com sinal", () => {
    assert.equal(formatCoinAmount(10), "+10");
    assert.equal(formatCoinAmount(-500), "-500");
    assert.equal(formatCoinAmount(0), "0");
    assert.equal(formatCoinAmount(Number.NaN), "0");
  });

  it("usa 20 itens por padrão e limita a 50", () => {
    assert.equal(COIN_HISTORY_PAGE_SIZE, 20);
    assert.equal(COIN_HISTORY_MAX_PAGE_SIZE, 50);
    assert.equal(clampCoinHistoryLimit(null), 20);
    assert.equal(clampCoinHistoryLimit("0"), 20);
    assert.equal(clampCoinHistoryLimit("abc"), 20);
    assert.equal(clampCoinHistoryLimit("12"), 12);
    assert.equal(clampCoinHistoryLimit("999"), 50);
  });
});

describe("cursor keyset", () => {
  it("faz round-trip do cursor opaco", () => {
    const createdAt = "2026-11-30T13:05:00.000Z";
    const cursor = encodeCoinCursor({ createdAt, id: UUID_A });

    assert.equal(cursor, `${createdAt}|${UUID_A}`);
    assert.deepEqual(decodeCoinCursor(cursor), { createdAt, id: UUID_A });
  });

  it("rejeita cursor fora do formato canônico", () => {
    for (const value of [
      "",
      "sem-separador",
      `2026-11-30T13:05:00.000Z|${UUID_A}|extra`,
      `data-invalida|${UUID_A}`,
      "2026-11-30T13:05:00.000Z|nao-e-uuid",
      "2026-11-30T13:05:00Z|" + UUID_A,
    ]) {
      assert.equal(decodeCoinCursor(value), null);
    }
  });

  it("só devolve próximo cursor quando há linha extra", () => {
    const rows = [
      { createdAt: "2026-11-30T13:05:00.000Z", id: UUID_A },
      { createdAt: "2026-11-30T13:04:00.000Z", id: UUID_B },
      { createdAt: "2026-11-30T13:03:00.000Z", id: UUID_C },
    ];

    assert.equal(getNextCoinCursor(rows, 3), null);
    assert.equal(
      getNextCoinCursor(rows, 2),
      `2026-11-30T13:04:00.000Z|${UUID_B}`,
    );
  });
});

describe("fuso horário e data em pt-BR", () => {
  it("formata data e hora no fuso informado", () => {
    assert.equal(
      formatCoinHistoryDate("2026-11-30T13:05:00.000Z", "UTC"),
      "30/11/2026 às 13:05",
    );
    assert.equal(
      formatCoinHistoryDate("2026-11-30T13:05:00.000Z", "America/Sao_Paulo"),
      "30/11/2026 às 10:05",
    );
  });

  it("cai para America/Sao_Paulo e trata data inválida", () => {
    assert.equal(resolveCoinHistoryTimezone(null), "America/Sao_Paulo");
    assert.equal(
      resolveCoinHistoryTimezone("fuso/invalido"),
      "America/Sao_Paulo",
    );
    assert.equal(
      resolveCoinHistoryTimezone("America/Sao_Paulo"),
      "America/Sao_Paulo",
    );
    assert.equal(
      formatCoinHistoryDate("nao-e-data", "UTC"),
      "Data indisponível",
    );
  });
});

describe("API do histórico", () => {
  const route = readSource("src/app/api/coins/transactions/route.ts");
  const query = readSource("src/lib/coin-history-query.ts");

  it("isola por id_usuario da sessão e nunca aceita userId da query", () => {
    assert.match(route, /getUsuarioId\(\)/);
    assert.match(query, /userId,/);
    assert.doesNotMatch(route, /searchParams\.get\("userId"\)/);
    assert.match(route, /status: 401/);
  });

  it("usa paginação keyset composta com desempate por id", () => {
    assert.match(
      query,
      /orderBy: \[\{ createdAt: "desc" \}, \{ id: "desc" \}\]/,
    );
    assert.match(query, /createdAt: \{ lt: cursorDate \}/);
    assert.match(query, /createdAt: cursorDate, id: \{ lt: cursor\.id \}/);
    assert.match(query, /take: limit \+ 1/);
  });

  it("responde 400 para cursor inválido e oculta amount zero", () => {
    assert.match(route, /decodeCoinCursor\(cursorParam\)/);
    assert.match(route, /Cursor de paginação inválido/);
    assert.match(route, /status: 400/);
    assert.match(query, /not: 0/);
  });

  it("não expõe idempotência nem referência interna", () => {
    assert.doesNotMatch(query, /idempotencyKey: true/);
    assert.doesNotMatch(query, /referenceId: true/);
  });
});

describe("interface do histórico", () => {
  it("busca o fuso no servidor e oferece retorno para a Loja", () => {
    const page = readSource("src/app/loja/historico/page.tsx");

    assert.match(page, /getServerSession\(authOptions\)/);
    assert.match(page, /redirect\("\/login"\)/);
    assert.match(page, /resolveCoinHistoryTimezone\(usuario\.timezone\)/);
    assert.match(page, /fetchCoinHistoryPage\(usuario\.id_usuario/);
    assert.match(page, /<CoinHistory/);
    assert.match(page, /initialItems=\{initialPage\.items\}/);
    assert.match(page, /initialNextCursor=\{initialPage\.nextCursor\}/);
    assert.match(page, /Voltar para a Loja/);
  });

  it("liga o saldo da Sidebar e do Perfil ao extrato com toque confortável", () => {
    const progress = readSource("src/components/GamificationProgress.tsx");

    assert.match(progress, /href="\/loja\/historico"/);
    assert.match(progress, /min-h-\[32px\]/);
    assert.match(progress, /Ver histórico de moedas/);
    assert.match(progress, /focus-visible:ring-2/);
  });

  it("adiciona o atalho Ver extrato na Loja e o título no MobileHeader", () => {
    const shop = readSource("src/app/loja/page.tsx");
    const header = readSource("src/components/MobileHeader.tsx");

    assert.match(shop, /href="\/loja\/historico"/);
    assert.match(shop, /Ver extrato/);
    assert.match(header, /"\/loja\/historico"/);
    assert.match(header, /Histórico de moedas/);
  });

  it("mantém filtros, carregar mais, saldo após e números tabulares", () => {
    const client = readSource(
      "src/app/loja/historico/_components/CoinHistory.tsx",
    );

    assert.match(client, /aria-pressed=\{active\}/);
    assert.match(client, /Carregar mais/);
    assert.match(client, /Saldo após:/);
    assert.match(client, /tabular-nums/);
    assert.match(client, /COIN_HISTORY_PAGE_SIZE/);
    assert.match(client, /\/api\/coins\/transactions/);
    assert.doesNotMatch(client, /overflow-x/);
  });
});
