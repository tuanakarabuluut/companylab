import type { Table } from './csv';
import type { ProcessEvent } from './processMap';

const MINUTE = 60_000;

export type ColumnRole = 'caseId' | 'activity' | 'time';
export type ColumnChoice = Record<ColumnRole, number | null>;

const COLUMN_NAMES: Record<ColumnRole, RegExp> = {
  caseId: /case|dosya|talep.?(no|id)|request.?id|^id$|numara/i,
  activity: /activity|event|action|status|i[sş]lem|durum|ad[iı]m|aktivite/i,
  time: /time|date|tarih|zaman|created|saat/i,
};

export function guessColumns(header: readonly string[]): ColumnChoice {
  const taken = new Set<number>();
  function guess(role: ColumnRole): number | null {
    const index = header.findIndex((name, i) => !taken.has(i) && COLUMN_NAMES[role].test(name));
    if (index === -1) return null;
    taken.add(index);
    return index;
  }
  // Time comes first, because "event_time" would also pass as an activity.
  const time = guess('time');
  return { time, caseId: guess('caseId'), activity: guess('activity') };
}

export interface EventLog {
  /** Ordered by time, which is given in minutes. */
  events: ProcessEvent[];
  skippedRows: number;
}

export function readEvents(table: Table, columns: Record<ColumnRole, number>): EventLog {
  const events: ProcessEvent[] = [];
  for (const row of table.rows) {
    const caseId = row[columns.caseId]?.trim();
    const activity = row[columns.activity]?.trim();
    const time = parseTime(row[columns.time] ?? '');
    if (caseId && activity && time !== null) events.push({ caseId, activity, time });
  }
  // Sorting is stable, so rows with the same time keep their order in the file.
  events.sort((a, b) => a.time - b.time);
  return { events, skippedRows: table.rows.length - events.length };
}

/** Accepts ISO dates and the day-first notation used in Turkey, such as 24.12.2026 21:54. */
export function parseTime(text: string): number | null {
  const value = text.trim();
  const dayFirst =
    /^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(value);
  if (dayFirst) {
    const [day, month, year, hour, minute, second] = dayFirst
      .slice(1)
      .map((part) => Number(part ?? 0));
    const date = new Date(year ?? 0, (month ?? 1) - 1, day, hour, minute, second);
    // The Date constructor turns 31.02 into 3 March instead of refusing it.
    const isReal = date.getDate() === day && date.getMonth() + 1 === month;
    return isReal ? date.getTime() / MINUTE : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  // A bare date would be read as UTC, while a date with a time is read as local time.
  const time = Date.parse(value.length === 10 ? `${value}T00:00` : value.replace(' ', 'T'));
  return Number.isNaN(time) ? null : time / MINUTE;
}

export interface Variant {
  path: string[];
  count: number;
}

export interface LogSummary {
  caseCount: number;
  medianMinutes: number;
  variants: Variant[];
}

export function summarise(events: readonly ProcessEvent[]): LogSummary {
  const cases = new Map<string, ProcessEvent[]>();
  for (const event of events) {
    const history = cases.get(event.caseId);
    if (history) history.push(event);
    else cases.set(event.caseId, [event]);
  }

  const variants = new Map<string, Variant>();
  const durations: number[] = [];
  for (const history of cases.values()) {
    durations.push((history.at(-1)?.time ?? 0) - (history[0]?.time ?? 0));
    const path = history.map(({ activity }) => activity);
    const key = JSON.stringify(path);
    const variant = variants.get(key) ?? { path, count: 0 };
    variant.count++;
    variants.set(key, variant);
  }
  return {
    caseCount: cases.size,
    medianMinutes: median(durations),
    variants: [...variants.values()].sort((a, b) => b.count - a.count),
  };
}

/** Activities from the start of the process to its end, by their average place in a case. */
export function orderActivities(
  events: readonly ProcessEvent[],
): { name: string; count: number }[] {
  const stepOfCase = new Map<string, number>();
  const totals = new Map<string, { steps: number; count: number }>();
  for (const { caseId, activity } of events) {
    const step = stepOfCase.get(caseId) ?? 0;
    stepOfCase.set(caseId, step + 1);
    const total = totals.get(activity) ?? { steps: 0, count: 0 };
    total.steps += step;
    total.count++;
    totals.set(activity, total);
  }
  return [...totals]
    .sort(([, a], [, b]) => a.steps / a.count - b.steps / b.count)
    .map(([name, { count }]) => ({ name, count }));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const upper = sorted[Math.floor(middle)] ?? 0;
  return Number.isInteger(middle) ? ((sorted[middle - 1] ?? 0) + upper) / 2 : upper;
}
