import { useState } from 'react';
import { findBreaches, type BrokenRule } from '../analysis/conformance';
import { useLanguage } from '../i18n/language';
import { DAY } from '../simulation/config';
import type { Simulation } from '../simulation/simulation';
import type { LogEntry } from '../simulation/types';

const VISIBLE_ENTRIES = 40;

interface Props {
  simulation: Simulation;
  selectedCase: string | null;
  onSelect: (caseId: string | null) => void;
}

export function LogPanel({ simulation, selectedCase, onSelect }: Props) {
  const { texts } = useLanguage();
  const [onlyBreaches, setOnlyBreaches] = useState(false);
  const breaches = new Map(
    findBreaches(simulation.log, simulation.policyHistory).map(({ entry, rule }) => [entry, rule]),
  );

  if (selectedCase) {
    const history = simulation.log.filter(({ caseId }) => caseId === selectedCase);
    return (
      <section>
        <div className="section-head">
          <h2>{texts.log.selected(selectedCase)}</h2>
          <button type="button" onClick={() => onSelect(null)}>
            {texts.log.close}
          </button>
        </div>
        <Entries entries={history} breaches={breaches} />
      </section>
    );
  }

  const candidates = onlyBreaches ? [...breaches.keys()] : simulation.log;
  const entries = candidates.slice(-VISIBLE_ENTRIES).reverse();

  return (
    <section>
      <h2>{texts.log.title}</h2>
      <p className="hint">{texts.log.select}</p>
      <label className="filter">
        <input
          type="checkbox"
          checked={onlyBreaches}
          onChange={(event) => setOnlyBreaches(event.target.checked)}
        />
        {texts.log.onlyBreaches} ({breaches.size})
      </label>
      {entries.length === 0 ? (
        <p>{texts.log.empty}</p>
      ) : (
        <Entries entries={entries} breaches={breaches} onSelect={onSelect} />
      )}
    </section>
  );
}

interface EntriesProps {
  entries: readonly LogEntry[];
  breaches: ReadonlyMap<LogEntry, BrokenRule>;
  onSelect?: (caseId: string) => void;
}

function Entries({ entries, breaches, onSelect }: EntriesProps) {
  const { texts, money, actor } = useLanguage();

  return (
    <ol className="entries">
      {entries.map((entry) => {
        const rule = breaches.get(entry);
        const content = (
          <>
            <span className="entry-head">
              <strong>{texts.activities[entry.activity]}</strong>
              {rule && <em className="stamp">{texts.breaches[rule]}</em>}
            </span>
            <span>{texts.reasons[entry.reason]}</span>
            <span className="entry-meta">
              <span>{texts.day(Math.floor(entry.time / DAY) + 1)}</span>
              <span>{actor(entry.actor)}</span>
              <span>{entry.caseId}</span>
              <span>{money(entry.amount)}</span>
            </span>
          </>
        );
        return (
          <li key={`${entry.caseId}-${entry.time}-${entry.activity}`}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(entry.caseId)}>
                {content}
              </button>
            ) : (
              <div>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
