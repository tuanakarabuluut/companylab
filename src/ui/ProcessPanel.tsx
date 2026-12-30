import {
  countActivities,
  discoverTransitions,
  findBottleneck,
  type Transition,
} from '../analysis/processMap';
import { useLanguage } from '../i18n/language';
import { DAY } from '../simulation/config';
import type { Simulation } from '../simulation/simulation';
import { WORKERS, type Activity, type LogEntry, type Worker } from '../simulation/types';

import { OpenFilesChart } from './OpenFilesChart';

const RECENT_DAYS = 10;
/** A shorter wait than this is normal for a desk with one person. */
const NOTABLE_WAIT = DAY / 4;
const LONG_WAIT = DAY * 1.5;

const NODE = { width: 122, height: 44 } as const;

/** The usual path runs down the left side, exceptions branch off to the right. */
const POSITION: Record<Activity, readonly [x: number, y: number]> = {
  requested: [110, 30],
  approved: [110, 104],
  rejected: [310, 104],
  budgetApproved: [310, 178],
  ordered: [110, 252],
  orderCancelled: [310, 252],
  received: [110, 336],
  invoiced: [310, 336],
  queried: [310, 420],
  clarified: [310, 494],
  paid: [110, 494],
  invoiceBlocked: [110, 420],
};

export function ProcessPanel({ simulation }: { simulation: Simulation }) {
  const { texts, duration } = useLanguage();
  const { log, now } = simulation;
  const since = now - RECENT_DAYS * DAY;
  const bottleneck = findBottleneck(log, since);
  const waits = averageWaitBy(log, since, ({ actor }) => actor);
  const longestWait = Math.max(NOTABLE_WAIT, ...WORKERS.map((worker) => waits.get(worker) ?? 0));

  return (
    <>
      <section>
        <h2>{texts.process.title}</h2>
        <p className="finding">
          {bottleneck && bottleneck.averageWait >= NOTABLE_WAIT
            ? texts.process.bottleneck(
                texts.workers[bottleneck.worker],
                duration(bottleneck.averageWait),
              )
            : texts.process.noBottleneck}
        </p>
        <OpenFilesChart simulation={simulation} />
        <ProcessMap log={log} since={since} />
        <p className="hint">{texts.process.hint}</p>
      </section>
      <section>
        <h3>{texts.process.waitTitle}</h3>
        {WORKERS.map((worker: Worker) => {
          const wait = waits.get(worker) ?? 0;
          return (
            <div key={worker} className="wait">
              <span>{texts.workers[worker]}</span>
              <span className="bar">
                <i style={{ width: `${(wait / longestWait) * 100}%` }} />
              </span>
              <span>{duration(wait)}</span>
            </div>
          );
        })}
      </section>
    </>
  );
}

function ProcessMap({ log, since }: { log: readonly LogEntry[]; since: number }) {
  const { texts, duration } = useLanguage();
  const counts = countActivities(log);
  const transitions = discoverTransitions(log);
  const mostFrequent = transitions[0]?.count ?? 1;
  const waits = averageWaitBy(log, since, ({ activity }) => activity);

  return (
    <svg className="map" viewBox="0 0 420 526" role="img" aria-label={texts.process.title}>
      <defs>
        <marker
          id="arrow"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="9"
          markerHeight="9"
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path d="M0 0 8 4 0 8z" />
        </marker>
      </defs>
      {transitions.map((transition) => (
        <path
          key={`${transition.from}-${transition.to}`}
          className="edge"
          d={edgePath(transition)}
          strokeWidth={1 + 6 * Math.sqrt(transition.count / mostFrequent)}
          markerEnd="url(#arrow)"
        >
          <title>
            {texts.process.transition(
              texts.activities[transition.from],
              texts.activities[transition.to],
              transition.count,
              duration(transition.averageMinutes),
            )}
          </title>
        </path>
      ))}
      {(Object.keys(POSITION) as Activity[]).map((activity) => {
        const [x, y] = POSITION[activity];
        const count = counts[activity] ?? 0;
        const strain = Math.min(1, (waits.get(activity) ?? 0) / LONG_WAIT);
        return (
          <g
            key={activity}
            className={count === 0 ? 'node unused' : 'node'}
            transform={`translate(${x - NODE.width / 2} ${y - NODE.height / 2})`}
          >
            <rect width={NODE.width} height={NODE.height} />
            <rect
              className="strain"
              width={NODE.width}
              height={NODE.height}
              opacity={strain * 0.55}
            />
            <text x={NODE.width / 2} y={18}>
              {texts.activities[activity]}
            </text>
            <text className="count" x={NODE.width / 2} y={36}>
              {count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function edgePath({ from, to }: Transition<Activity>): string {
  const [fromX, fromY] = POSITION[from];
  const [toX, toY] = POSITION[to];
  const halfWidth = NODE.width / 2;
  const halfHeight = NODE.height / 2;

  if (fromX === toX) {
    const direction = Math.sign(toY - fromY);
    const start = fromY + direction * halfHeight;
    const end = toY - direction * halfHeight;
    const skipsNode = Math.abs(toY - fromY) > 90;
    if (!skipsNode) return `M${fromX} ${start}L${toX} ${end}`;
    // Go around the nodes in between, on the outer side of the column.
    const side = fromX < 200 ? -1 : 1;
    const edge = fromX + side * halfWidth;
    const bend = edge + side * 44;
    return `M${edge} ${fromY}C${bend} ${fromY} ${bend} ${toY} ${edge} ${toY}`;
  }

  const side = Math.sign(toX - fromX);
  // Opposite directions between the same two steps run side by side, not on top of each other.
  const offset = side * 7;
  const startX = fromX + side * halfWidth;
  const endX = toX - side * halfWidth;
  const middle = (startX + endX) / 2;
  return `M${startX} ${fromY + offset}C${middle} ${fromY + offset} ${middle} ${toY + offset} ${endX} ${toY + offset}`;
}

function averageWaitBy<Key>(
  log: readonly LogEntry[],
  since: number,
  keyOf: (entry: LogEntry) => Key,
): Map<Key, number> {
  const totals = new Map<Key, { minutes: number; count: number }>();
  for (const entry of log) {
    if (entry.time < since) continue;
    const total = totals.get(keyOf(entry)) ?? { minutes: 0, count: 0 };
    total.minutes += entry.waited;
    total.count++;
    totals.set(keyOf(entry), total);
  }
  return new Map([...totals].map(([key, { minutes, count }]) => [key, minutes / count]));
}
