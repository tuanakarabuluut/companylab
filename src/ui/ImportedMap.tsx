import { orderActivities } from '../analysis/eventLog';
import type { ProcessEvent, Transition } from '../analysis/processMap';
import { useLanguage } from '../i18n/language';

const MOST_ACTIVITIES = 12;
const MAP = { width: 420, rowHeight: 74, nodeWidth: 190, nodeHeight: 44 } as const;
const LONGEST_NAME = 24;

interface Props {
  events: readonly ProcessEvent[];
  transitions: readonly Transition[];
  slowest: Transition | null;
}

/** Process map for any log. Activities stand in one column, from the usual start to the end. */
export function ImportedMap({ events, transitions, slowest }: Props) {
  const { texts, calendarDuration } = useLanguage();
  const activities = orderActivities(events);
  const frequent = new Set(
    [...activities]
      .sort((a, b) => b.count - a.count)
      .slice(0, MOST_ACTIVITIES)
      .map(({ name }) => name),
  );
  const visible = activities.filter(({ name }) => frequent.has(name));
  const rowOf = new Map(visible.map(({ name }, row) => [name, row]));
  const mostFrequent = transitions[0]?.count ?? 1;
  const hiddenCount = activities.length - visible.length;

  return (
    <>
      <svg
        className="map"
        viewBox={`0 0 ${MAP.width} ${visible.length * MAP.rowHeight}`}
        role="img"
        aria-label={texts.data.title}
      >
        <defs>
          <marker
            id="imported-arrow"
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
        {transitions.map((transition) => {
          const from = rowOf.get(transition.from);
          const to = rowOf.get(transition.to);
          if (from === undefined || to === undefined) return null;
          return (
            <path
              key={JSON.stringify([transition.from, transition.to])}
              className={transition === slowest ? 'edge slowest' : 'edge'}
              d={edgePath(from, to)}
              strokeWidth={1 + 6 * Math.sqrt(transition.count / mostFrequent)}
              markerEnd="url(#imported-arrow)"
            >
              <title>
                {texts.process.transition(
                  transition.from,
                  transition.to,
                  transition.count,
                  calendarDuration(transition.averageMinutes),
                )}
              </title>
            </path>
          );
        })}
        {visible.map(({ name, count }, row) => (
          <g
            key={name}
            className="node"
            transform={`translate(${(MAP.width - MAP.nodeWidth) / 2} ${centreOf(row) - MAP.nodeHeight / 2})`}
          >
            <title>{name}</title>
            <rect width={MAP.nodeWidth} height={MAP.nodeHeight} />
            <text x={MAP.nodeWidth / 2} y={18}>
              {name.length > LONGEST_NAME ? `${name.slice(0, LONGEST_NAME - 1)}…` : name}
            </text>
            <text className="count" x={MAP.nodeWidth / 2} y={36}>
              {count}
            </text>
          </g>
        ))}
      </svg>
      <p className="hint">{texts.data.mapHint}</p>
      {hiddenCount > 0 && <p className="hint">{texts.data.hidden(hiddenCount)}</p>}
    </>
  );
}

function centreOf(row: number): number {
  return (row + 0.5) * MAP.rowHeight;
}

/** Next step: straight down. Skipped steps: around the left. Steps back or repeated: the right. */
function edgePath(from: number, to: number): string {
  const middle = MAP.width / 2;
  if (to === from + 1) {
    return `M${middle} ${centreOf(from) + MAP.nodeHeight / 2}V${centreOf(to) - MAP.nodeHeight / 2}`;
  }
  const side = to > from ? -1 : 1;
  const edge = middle + (side * MAP.nodeWidth) / 2;
  const bend = edge + side * Math.min(130, 40 + 22 * Math.abs(to - from));
  const start = centreOf(from) + (from === to ? -10 : 6);
  const end = centreOf(to) + (from === to ? 10 : -6);
  return `M${edge} ${start}C${bend} ${start} ${bend} ${end} ${edge} ${end}`;
}
