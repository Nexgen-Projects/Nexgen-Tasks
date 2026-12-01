/**
 * src/lib/coin-packages.ts
 *
 * Catálogo único dos pacotes de moedas vendidos com dinheiro real.
 * Puro (sem React, Prisma, DOM ou env): a mesma fonte é usada pela Loja, pela
 * API de checkout e pelos testes. Preços ficam em centavos para evitar float.
 *
 * Os ícones são nomes mapeados para `lucide-react` na interface. Nunca emojis.
 */

export type CoinPackageIcon = "coins" | "sparkles" | "gem" | "crown";

export interface CoinPackage {
  readonly id: string;
  readonly name: string;
  readonly coins: number;
  readonly priceBrlCents: number;
  readonly badge: string | null;
  readonly icon: CoinPackageIcon;
}

export const COIN_PACKAGES: readonly CoinPackage[] = [
  {
    id: "starter",
    name: "Iniciante",
    coins: 500,
    priceBrlCents: 990,
    badge: null,
    icon: "coins",
  },
  {
    id: "popular",
    name: "Popular",
    coins: 1200,
    priceBrlCents: 1990,
    badge: "Mais escolhido",
    icon: "sparkles",
  },
  {
    id: "pro",
    name: "Pro",
    coins: 3000,
    priceBrlCents: 4490,
    badge: null,
    icon: "gem",
  },
  {
    id: "mega",
    name: "Mega",
    coins: 7000,
    priceBrlCents: 8990,
    badge: "Melhor custo",
    icon: "crown",
  },
];

export function findCoinPackage(id: unknown): CoinPackage | null {
  if (typeof id !== "string") return null;
  return COIN_PACKAGES.find((item) => item.id === id) ?? null;
}

/** Formata centavos como moeda brasileira, sem depender de ICU/locale. */
export function formatBrlCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
  const reais = Math.floor(safe / 100);
  const centavos = String(safe % 100).padStart(2, "0");
  const grouped = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${grouped},${centavos}`;
}
