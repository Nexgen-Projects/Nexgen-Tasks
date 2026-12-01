import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  creditCoinsInAdapterWithResult,
  type CoinTxAdapter,
} from "../src/lib/coins-engine.ts";
import { INTERACTIVE_TRANSACTION_OPTIONS } from "../src/lib/prisma-transaction.ts";
import {
  executeTodoUpdateWithStore,
  type TaskCompletionStore,
} from "../src/lib/task-reward-engine.ts";

function read(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

function createCoinAdapter(initialCoins: number) {
  const state = { coins: initialCoins, keys: new Set<string>() };

  const adapter: CoinTxAdapter = {
    lockUserCoins: async () => state.coins,
    insertTransactionOnConflictDoNothing: async ({ idempotencyKey }) => {
      if (state.keys.has(idempotencyKey)) return false;
      state.keys.add(idempotencyKey);
      return true;
    },
    hasTransactionByKey: async (idempotencyKey) =>
      state.keys.has(idempotencyKey),
    updateUserCoins: async (_userId, newBalance) => {
      state.coins = newBalance;
    },
  };

  return { adapter, state };
}

describe("opções das transações interativas", () => {
  it("absorve a latência Vercel -> VPS com maxWait e timeout maiores que o padrão", () => {
    assert.equal(INTERACTIVE_TRANSACTION_OPTIONS.maxWait, 10_000);
    assert.equal(INTERACTIVE_TRANSACTION_OPTIONS.timeout, 15_000);
    // O padrão do Prisma é 2s de espera e 5s de transação (origem do P2028)
    assert.ok(INTERACTIVE_TRANSACTION_OPTIONS.maxWait > 2_000);
    assert.ok(INTERACTIVE_TRANSACTION_OPTIONS.timeout > 5_000);
  });

  it("PUT /api/todos usa as opções, declara maxDuration e devolve JSON 500 em falha", () => {
    const route = read("src/app/api/todos/route.ts");

    assert.match(route, /INTERACTIVE_TRANSACTION_OPTIONS/);
    assert.match(route, /prisma\.\$transaction\(/);
    assert.match(route, /export const maxDuration = 30/);
    assert.match(route, /console\.error\("\[PUT \/api\/todos\]/);
    assert.match(route, /status: 500/);
    assert.match(route, /Não foi possível atualizar a tarefa\. Tente novamente\./);
    // Validações de entrada continuam respondendo 400 e tarefa ausente 404
    assert.match(route, /status: 400/);
    assert.match(route, /Tarefa não encontrada/);
    assert.match(route, /status: 404/);
    // TodoDueValidationError continua sendo 400, não 500
    assert.match(route, /error instanceof TodoDueValidationError/);
  });

  it("transações de moedas, conquistas e Loja compartilham as mesmas opções", () => {
    const files = [
      "src/lib/gamification.ts",
      "src/lib/achievements.ts",
      "src/lib/coins.ts",
      "src/app/loja/actions.ts",
      "src/app/api/loja/route.ts",
      "src/app/api/loja/buy-xp-multiplier/route.ts",
    ];

    for (const file of files) {
      assert.match(read(file), /INTERACTIVE_TRANSACTION_OPTIONS/, file);
    }
  });
});

describe("round trips da conclusão de tarefa", () => {
  it("lê weekly_task_todo_sync antes de abrir a transação", async () => {
    const calls: string[] = [];

    const store: TaskCompletionStore = {
      findWeeklySync: async () => {
        calls.push("read");
        return null;
      },
      withTransaction: async () => {
        calls.push("tx");
        throw new Error("parou antes de executar a transação");
      },
    };

    await assert.rejects(
      () => executeTodoUpdateWithStore(store, 1, { id: 1, completed: true }),
      /parou antes de executar a transação/,
    );

    assert.deepEqual(calls, ["read", "tx"]);
  });

  it("não lê weekly_task_todo_sync quando a atualização não conclui a tarefa", async () => {
    const calls: string[] = [];

    const store: TaskCompletionStore = {
      findWeeklySync: async () => {
        calls.push("read");
        return null;
      },
      withTransaction: async () => {
        calls.push("tx");
        throw new Error("parou antes de executar a transação");
      },
    };

    await assert.rejects(() =>
      executeTodoUpdateWithStore(store, 1, { id: 1, title: "Só o título" }),
    );

    assert.deepEqual(calls, ["tx"]);
  });

  it("gamificação usa um único SELECT ... FOR UPDATE com as colunas snake_case", () => {
    const gamification = read("src/lib/gamification.ts");

    for (const column of [
      "streak_count",
      "longest_streak",
      "xp_points",
      "level",
      "coins",
      "last_active_day",
      "xp_multiplier_expires_at",
      "unlocked_themes",
    ]) {
      assert.match(gamification, new RegExp(`"${column}"`), column);
    }

    assert.match(gamification, /FOR UPDATE/);
    // O findUnique que duplicava a leitura da mesma linha foi removido
    assert.doesNotMatch(gamification, /usuario\.findUnique/);
  });
});

describe("crédito de moedas com resultado", () => {
  it("informa applied=true e atualiza o saldo na primeira inserção", async () => {
    const { adapter, state } = createCoinAdapter(100);

    const result = await creditCoinsInAdapterWithResult(
      adapter,
      1,
      10,
      "task",
      "task:1:first-complete",
    );

    assert.deepEqual(result, { balance: 110, applied: true });
    assert.equal(state.coins, 110);
  });

  it("informa applied=false sem alterar o saldo quando a chave já foi processada", async () => {
    const { adapter, state } = createCoinAdapter(100);

    await creditCoinsInAdapterWithResult(adapter, 1, 10, "task", "chave-unica");
    const duplicated = await creditCoinsInAdapterWithResult(
      adapter,
      1,
      10,
      "task",
      "chave-unica",
    );

    assert.deepEqual(duplicated, { balance: 110, applied: false });
    assert.equal(state.coins, 110);
  });

  it("não credita valores não positivos", async () => {
    const { adapter, state } = createCoinAdapter(40);

    const result = await creditCoinsInAdapterWithResult(
      adapter,
      1,
      0,
      "task",
      "chave-zero",
    );

    assert.deepEqual(result, { balance: 40, applied: false });
    assert.equal(state.coins, 40);
  });
});

describe("falha de transação (P2028)", () => {
  it("propaga o erro do Prisma sem engolir, para o handler responder JSON 500", async () => {
    const prismaError = Object.assign(
      new Error(
        "Transaction API error: A query cannot be executed on an expired transaction.",
      ),
      { code: "P2028" },
    );

    const store: TaskCompletionStore = {
      findWeeklySync: async () => null,
      withTransaction: async () => {
        throw prismaError;
      },
    };

    await assert.rejects(
      () => executeTodoUpdateWithStore(store, 1, { id: 1, completed: true }),
      (error: unknown) => error === prismaError,
    );
  });
});
