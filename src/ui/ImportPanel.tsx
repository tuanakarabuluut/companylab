import { useMemo, useState, type ChangeEvent } from 'react';
import { parseCsv, type Table } from '../analysis/csv';
import {
  guessColumns,
  readEvents,
  summarise,
  type ColumnChoice,
  type ColumnRole,
} from '../analysis/eventLog';
import { discoverTransitions, type Transition } from '../analysis/processMap';
import { createSampleCsv } from '../analysis/sampleLog';
import { useLanguage } from '../i18n/language';
import { ImportedMap } from './ImportedMap';

const LARGEST_FILE = 20 * 1024 * 1024;
const VISIBLE_VARIANTS = 5;
const ROLES: readonly ColumnRole[] = ['caseId', 'activity', 'time'];
/** A wait seen in fewer cases than this share is an incident, not a property of the process. */
const COMMON_SHARE = 0.05;

interface Source {
  name: string;
  table: Table;
}

export function ImportPanel() {
  const { texts } = useLanguage();
  const { data } = texts;
  const [source, setSource] = useState<Source | null>(null);
  const [columns, setColumns] = useState<ColumnChoice>({
    caseId: null,
    activity: null,
    time: null,
  });
  const [error, setError] = useState<'tooLarge' | 'unreadable' | null>(null);

  function load(name: string, text: string) {
    const table = parseCsv(text);
    setSource(table && { name, table });
    setError(table ? null : 'unreadable');
    if (table) setColumns(guessColumns(table.header));
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > LARGEST_FILE) {
      setSource(null);
      setError('tooLarge');
    } else {
      try {
        load(file.name, decode(await file.arrayBuffer()));
      } catch {
        setSource(null);
        setError('unreadable');
      }
    }
    // Lets the same file be chosen again after it was corrected.
    input.value = '';
  }

  return (
    <>
      <section>
        <h2>{data.title}</h2>
        <p className="hint">{data.hint}</p>
        <div className="sources">
          <label className="file">
            <input type="file" accept=".csv,.txt,.tsv,text/csv" onChange={chooseFile} />
            {data.choose}
          </label>
          <button
            type="button"
            onClick={() =>
              load(data.sampleName, createSampleCsv(data.sampleHeader, data.sampleActivities))
            }
          >
            {data.sample}
          </button>
        </div>
        <p className="hint">{data.privacy}</p>
        {error && (
          <p className="finding" role="alert">
            {data[error]}
          </p>
        )}
      </section>
      {source && (
        <section>
          <h3>{source.name}</h3>
          <div className="column-choice">
            {ROLES.map((role) => (
              <label key={role}>
                {data.columns[role]}
                <select
                  value={columns[role] ?? ''}
                  onChange={({ target }) =>
                    setColumns({
                      ...columns,
                      [role]: target.value === '' ? null : Number(target.value),
                    })
                  }
                >
                  <option value="">{data.noColumn}</option>
                  {source.table.header.map((name, index) => (
                    <option key={index} value={index}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <Findings table={source.table} columns={columns} />
        </section>
      )}
    </>
  );
}

function Findings({ table, columns }: { table: Table; columns: ColumnChoice }) {
  const { texts, number, percent, calendarDuration } = useLanguage();
  const { data } = texts;

  // The app renders several times a second, while a large file takes a moment to analyse.
  const result = useMemo(() => {
    const { caseId, activity, time } = columns;
    if (caseId === null || activity === null || time === null) return null;
    const { events, skippedRows } = readEvents(table, { caseId, activity, time });
    return {
      events,
      skippedRows,
      summary: summarise(events),
      transitions: discoverTransitions(events),
    };
  }, [table, columns]);

  if (!result) return <p className="finding">{data.chooseColumns}</p>;
  const { events, skippedRows, summary, transitions } = result;
  if (events.length === 0) return <p className="finding">{data.noEvents}</p>;

  const slowest = findSlowest(transitions, summary.caseCount);
  return (
    <>
      <dl className="summary">
        {(
          [
            [data.cases, number(summary.caseCount)],
            [data.events, number(events.length)],
            [data.median, calendarDuration(summary.medianMinutes)],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {skippedRows > 0 && <p className="hint">{data.skipped(skippedRows)}</p>}
      {slowest && (
        <p className="finding">
          {data.slowest(slowest.from, slowest.to, calendarDuration(slowest.averageMinutes))}
        </p>
      )}
      <ImportedMap events={events} transitions={transitions} slowest={slowest} />
      <h3>{data.variants}</h3>
      <ol className="variants">
        {summary.variants.slice(0, VISIBLE_VARIANTS).map(({ path, count }) => (
          <li key={path.join('\n')}>
            <strong>{data.variantShare(percent(count / summary.caseCount), count)}</strong>
            <span className="bar">
              <i style={{ width: `${(count / summary.caseCount) * 100}%` }} />
            </span>
            <span>{path.join(' › ')}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

function findSlowest(transitions: readonly Transition[], caseCount: number): Transition | null {
  return transitions
    .filter(({ count, averageMinutes }) => count >= caseCount * COMMON_SHARE && averageMinutes > 0)
    .reduce<Transition | null>(
      (slowest, next) =>
        slowest && slowest.averageMinutes >= next.averageMinutes ? slowest : next,
      null,
    );
}

/** Older Turkish programs, Excel among them, save CSV as Windows-1254 instead of UTF-8. */
function decode(content: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    return new TextDecoder('windows-1254').decode(content);
  }
}
