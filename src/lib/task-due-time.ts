export class TodoDueValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TodoDueValidationError";
  }
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DUE_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_TIME_ZONE = "America/Sao_Paulo";
const MS_PER_DAY = 86_400_000;

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_KEY_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function isValidDueTime(value: unknown): value is string {
  return typeof value === "string" && DUE_TIME_PATTERN.test(value);
}

export function normalizeDueDateInput(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (!isValidDateKey(value)) {
    throw new TodoDueValidationError("Data de prazo inválida");
  }
  return new Date(`${value}T00:00:00.000Z`);
}

export function normalizeDueTimeInput(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (!isValidDueTime(value)) {
    throw new TodoDueValidationError("Horário de prazo inválido");
  }
  return value;
}

export function resolveTaskTimeZone(
  candidate: string | null | undefined,
): string {
  if (!candidate) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

export function getTaskDateParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: resolveTaskTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    dateKey: `${getPart("year")}-${getPart("month")}-${getPart("day")}`,
    timeKey: `${getPart("hour")}:${getPart("minute")}`,
  };
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function wallClockMillis(dateKey: string, timeKey: string): number {
  return (
    new Date(`${dateKey}T00:00:00.000Z`).getTime() +
    timeToMinutes(timeKey) * 60_000
  );
}

export function isTaskDeadlineReminderDue({
  dueDate,
  dueTime,
  now,
  timeZone,
  lookaheadMinutes = 60,
}: {
  dueDate: string;
  dueTime: string;
  now: Date;
  timeZone: string;
  lookaheadMinutes?: number;
}): boolean {
  if (!isValidDateKey(dueDate) || !isValidDueTime(dueTime)) {
    return false;
  }

  const current = getTaskDateParts(now, timeZone);
  const difference =
    wallClockMillis(dueDate, dueTime) -
    wallClockMillis(current.dateKey, current.timeKey);

  return difference >= 0 && difference <= lookaheadMinutes * 60_000;
}

export function getTaskDeadlineReferenceKey({
  taskId,
  dueDate,
  dueTime,
}: {
  taskId: number;
  dueDate: string;
  dueTime: string | null;
}): string {
  return dueTime
    ? `${dueDate}:${dueTime}:${taskId}`
    : `${dueDate}:${taskId}`;
}

export { MS_PER_DAY };
