import {
  WORKERS,
  type Activity,
  type LogEntry,
  type Minutes,
  type Worker,
} from '../simulation/types';

/** The least a log must contain, whether it comes from the simulation or from a file. */
export interface ProcessEvent<Name extends string = string> {
  caseId: string;
  activity: Name;
  time: number;
}

export interface Transition<Name extends string = string> {
  from: Name;
  to: Name;
  count: number;
  averageMinutes: Minutes;
}

/** Directly-follows graph: how often one activity came right after another in the same case. */
export function discoverTransitions<Name extends string>(
  log: readonly ProcessEvent<Name>[],
): Transition<Name>[] {
  const previousByCase = new Map<string, ProcessEvent<Name>>();
  const totals = new Map<string, { from: Name; to: Name; count: number; minutes: number }>();

  for (const entry of log) {
    const previous = previousByCase.get(entry.caseId);
    previousByCase.set(entry.caseId, entry);
    if (!previous) continue;

    const key = `${previous.activity}>${entry.activity}`;
    const total = totals.get(key) ?? {
      from: previous.activity,
      to: entry.activity,
      count: 0,
      minutes: 0,
    };
    total.count++;
    total.minutes += entry.time - previous.time;
    totals.set(key, total);
  }

  return [...totals.values()]
    .map(({ from, to, count, minutes }) => ({ from, to, count, averageMinutes: minutes / count }))
    .sort((a, b) => b.count - a.count);
}

export function countActivities(log: readonly LogEntry[]): Partial<Record<Activity, number>> {
  const counts: Partial<Record<Activity, number>> = {};
  for (const { activity } of log) counts[activity] = (counts[activity] ?? 0) + 1;
  return counts;
}

export interface Bottleneck {
  worker: Worker;
  averageWait: Minutes;
}

/** The desk where files waited longest on average, judged by work finished since `since`. */
export function findBottleneck(log: readonly LogEntry[], since: Minutes = 0): Bottleneck | null {
  let worst: Bottleneck | null = null;
  for (const worker of WORKERS) {
    const waits = log.filter((e) => e.actor === worker && e.time >= since).map((e) => e.waited);
    if (waits.length === 0) continue;
    const averageWait = waits.reduce((sum, wait) => sum + wait, 0) / waits.length;
    if (!worst || averageWait > worst.averageWait) worst = { worker, averageWait };
  }
  return worst;
}
