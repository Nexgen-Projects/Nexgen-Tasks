/** Cores alinhadas às badges de prioridade do TaskCard */
export const PRIORITY_COLORS: Record<string, { hex: string; dot: string }> = {
  Urgente: { hex: "#ef4444", dot: "bg-red-500" },
  Alta: { hex: "#f97316", dot: "bg-orange-500" },
  Normal: { hex: "#22c55e", dot: "bg-green-500" },
  Baixa: { hex: "#3b82f6", dot: "bg-blue-500" },
};

function dateKeyToUtc(dateKey: string) {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

/** "seg", "ter"... para uma data YYYY-MM-DD */
export function weekdayShort(dateKey: string) {
  return dateToParts(dateKey, { weekday: "short" }).replace(".", "");
}

export function weekdayLong(dateKey: string) {
  return dateToParts(dateKey, { weekday: "long", day: "2-digit", month: "2-digit" });
}

/** "28/11" */
export function dayMonth(dateKey: string) {
  return dateToParts(dateKey, { day: "2-digit", month: "2-digit" });
}

function dateToParts(dateKey: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(
    dateKeyToUtc(dateKey),
  );
}

export function daysBetween(fromKey: string, toKey: string) {
  return Math.round(
    (dateKeyToUtc(toKey).getTime() - dateKeyToUtc(fromKey).getTime()) / 86_400_000,
  );
}

/** Rótulo de prazo relativo a "hoje" (ambos YYYY-MM-DD no fuso do usuário) */
export function dueLabel(dueDate: string | null, today: string) {
  if (!dueDate) return "Sem prazo";
  const diff = daysBetween(today, dueDate);
  if (diff < -1) return `Atrasada há ${-diff} dias`;
  if (diff === -1) return "Atrasada desde ontem";
  if (diff === 0) return "Vence hoje";
  if (diff === 1) return "Vence amanhã";
  if (diff <= 6) return `Vence ${dateToParts(dueDate, { weekday: "long" })}`;
  return `Vence em ${dayMonth(dueDate)}`;
}

export function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}
