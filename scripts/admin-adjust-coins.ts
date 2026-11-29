import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  applyAdminCoinAdjustmentWithStore,
  InsufficientCoinsError,
} from "../src/lib/coins-engine";

type CliOptions = {
  userId: number;
  amount: number;
  reason: string;
  idempotencyKey: string;
  apply: boolean;
};

const USAGE = `Uso:
  npx tsx --env-file=.env scripts/admin-adjust-coins.ts --user <id> --amount <inteiro com sinal> --reason "<texto>" --key <idempotência> [--apply]

Opções:
  --user <id>             ID do usuário.
  --amount <inteiro>      Valor positivo para crédito, negativo para débito.
  --reason "<texto>"      Motivo do ajuste.
  --key <idempotência>    Chave única que identifica o ajuste.
  --apply                 Grava o ajuste. Sem esta flag, executa em dry-run.
  --dry-run               Modo explícito de simulação (padrão).
  --help                  Mostra esta ajuda.`;

const KNOWN_FLAGS = new Set([
  "--user",
  "--amount",
  "--reason",
  "--key",
  "--apply",
  "--dry-run",
  "--help",
]);

function parseArgs(args: string[]): CliOptions | null {
  let userId: number | undefined;
  let amount: number | undefined;
  let reason: string | undefined;
  let idempotencyKey: string | undefined;
  let apply = false;
  let dryRun = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help") {
      return null;
    }

    if (arg === "--apply") {
      apply = true;
      continue;
    }

    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }

    if (!KNOWN_FLAGS.has(arg)) {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }

    const value = args[index + 1];
    if (value === undefined || KNOWN_FLAGS.has(value)) {
      throw new Error(`Valor ausente para ${arg}`);
    }
    index += 1;

    if (arg === "--user") {
      if (!/^\d+$/.test(value)) {
        throw new Error("--user deve ser um inteiro positivo");
      }
      userId = Number(value);
      if (!Number.isSafeInteger(userId) || userId <= 0) {
        throw new Error("--user deve ser um inteiro positivo");
      }
    } else if (arg === "--amount") {
      if (!/^-?\d+$/.test(value)) {
        throw new Error("--amount deve ser um inteiro com sinal");
      }
      amount = Number(value);
      if (!Number.isSafeInteger(amount) || amount === 0) {
        throw new Error("--amount deve ser um inteiro diferente de zero");
      }
    } else if (arg === "--reason") {
      reason = value.trim();
    } else if (arg === "--key") {
      idempotencyKey = value.trim();
    }
  }

  if (userId === undefined || amount === undefined || !reason || !idempotencyKey) {
    throw new Error(
      "Informe --user, --amount, --reason e --key. Use --help para ver o uso.",
    );
  }

  if (apply && dryRun) {
    throw new Error("--apply e --dry-run não podem ser usados juntos");
  }

  return { userId, amount, reason, idempotencyKey, apply };
}

async function runCli() {
  const options = parseArgs(process.argv.slice(2));
  if (!options) {
    console.log(USAGE);
    return;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL não definida");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    console.log(
      options.apply
        ? "=== AJUSTE ADMINISTRATIVO DE MOEDAS [MODO: APPLY] ==="
        : "=== AJUSTE ADMINISTRATIVO DE MOEDAS [MODO: DRY-RUN] ===",
    );

    const user = await prisma.usuario.findUnique({
      where: { id_usuario: options.userId },
      select: { id_usuario: true, email: true, coins: true },
    });
    if (!user) {
      throw new Error(`Usuário ${options.userId} não encontrado`);
    }

    const existing = await prisma.coinTransaction.findUnique({
      where: { idempotencyKey: options.idempotencyKey },
      select: {
        userId: true,
        amount: true,
        type: true,
        referenceType: true,
        referenceId: true,
        description: true,
      },
    });

    if (existing) {
      const sameAdjustment =
        existing.userId === options.userId &&
        existing.amount === options.amount &&
        existing.type === "admin_adjust" &&
        existing.referenceType === "admin_adjust" &&
        existing.referenceId === String(options.userId) &&
        existing.description === options.reason;

      if (!sameAdjustment) {
        throw new Error(
          `A chave ${options.idempotencyKey} já pertence a outro ajuste`,
        );
      }

      console.log(`Usuário: ${user.id_usuario} (${user.email})`);
      console.log(`Motivo: ${options.reason}`);
      console.log(`Chave: ${options.idempotencyKey}`);
      console.log("Status: já aplicado");
      console.log(`Antes: ${user.coins}`);
      console.log(`Depois: ${user.coins}`);
      return;
    }

    let before = user.coins;
    let after: number;
    let status: string;

    if (options.apply) {
      const { createPrismaCoinStore } = await import("../src/lib/coins");
      const result = await applyAdminCoinAdjustmentWithStore(
        createPrismaCoinStore(prisma),
        {
          userId: options.userId,
          amount: options.amount,
          reason: options.reason,
          idempotencyKey: options.idempotencyKey,
        },
      );
      before = result.before;
      after = result.after;
      status = result.applied ? "aplicado" : "já aplicado";
    } else {
      if (options.amount < 0 && before < -options.amount) {
        throw new InsufficientCoinsError(before, -options.amount);
      }
      after = before + options.amount;
      status = "simulado";
    }

    console.log(`Usuário: ${user.id_usuario} (${user.email})`);
    console.log(`Motivo: ${options.reason}`);
    console.log(`Chave: ${options.idempotencyKey}`);
    console.log(`Status: ${status}`);
    console.log(`Antes: ${before}`);
    console.log(`Depois: ${after}`);

    if (!options.apply) {
      console.log(
        "\nDry-run concluído. Nenhuma alteração foi gravada. Para aplicar, execute com --apply.",
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

const isCliExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("admin-adjust-coins");

if (isCliExecution) {
  runCli().catch((error: unknown) => {
    console.error(
      "Erro ao executar admin-adjust-coins:",
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
}
