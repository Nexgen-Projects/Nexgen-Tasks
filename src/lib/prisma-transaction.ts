/**
 * Opções compartilhadas das transações interativas do Prisma.
 *
 * A função serverless (Vercel) conversa com o PostgreSQL da VPS por rede, e
 * cada consulta sequencial custa um round trip. Fluxos de gamificação
 * (conclusão de tarefa, conquistas e compras da Loja) encostam no limite
 * padrão de 5 s do Prisma e falham com P2028 ("transaction expired").
 *
 * `maxWait` cobre a espera por uma conexão do pool e `timeout` cobre a
 * duração total da transação. Aumentar só o timeout sem `maxWait` ainda
 * falha quando o pool está saturado.
 */
export const INTERACTIVE_TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;
