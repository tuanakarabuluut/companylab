import { useState } from 'react';
import { comparePolicies, type ComparedMetric, type Comparison } from '../analysis/experiment';
import { useLanguage } from '../i18n/language';
import { DEFAULT_POLICY } from '../simulation/config';
import { haveSameRules } from '../simulation/policy';
import type { Crisis, Policy } from '../simulation/types';

import { SearchSection } from './SearchSection';

const SITUATIONS: readonly (Crisis | 'none')[] = [
  'none',
  'supplierFailure',
  'fakeInvoices',
  'demandSurge',
  'managerLeave',
];

interface Result {
  policy: Policy;
  situation: Crisis | 'none';
  comparisons: Comparison[];
}

interface Props {
  policy: Policy;
  onApply: (policy: Policy) => void;
}

export function ExperimentPanel({ policy, onApply }: Props) {
  const { texts } = useLanguage();
  const { experiment, crises } = texts;
  const [situation, setSituation] = useState<Crisis | 'none'>('none');
  const [result, setResult] = useState<Result | null>(null);

  const isStandard = haveSameRules(policy, DEFAULT_POLICY);
  const isCurrent =
    result !== null && result.situation === situation && haveSameRules(result.policy, policy);

  function run() {
    const crisis = situation === 'none' ? null : situation;
    setResult({
      policy,
      situation,
      comparisons: comparePolicies(DEFAULT_POLICY, policy, crisis),
    });
  }

  return (
    <>
      <section>
        <h2>{experiment.title}</h2>
        <p className="hint">{experiment.hint}</p>
        <label className="field" htmlFor="situation">
          {experiment.crisis}
          <select
            id="situation"
            value={situation}
            onChange={(event) => setSituation(event.target.value as Crisis | 'none')}
          >
            {SITUATIONS.map((option) => (
              <option key={option} value={option}>
                {crises[option]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="primary" disabled={isStandard} onClick={run}>
          {experiment.run}
        </button>
        {isStandard && <p className="finding">{experiment.sameRules}</p>}
        {isCurrent && !isStandard && (
          <>
            <div className="results">
              {result.comparisons.map((comparison) => (
                <ResultRow key={comparison.metric} comparison={comparison} />
              ))}
            </div>
            <p className="footnote">{experiment.note}</p>
          </>
        )}
      </section>
      <SearchSection
        key={`${situation} ${Object.values(policy.staff).join('-')}`}
        situation={situation}
        policy={policy}
        onApply={onApply}
      />
    </>
  );
}

function ResultRow({ comparison }: { comparison: Comparison }) {
  const { metric, baseline, candidate, difference, margin, isConclusive } = comparison;
  const { texts } = useLanguage();
  const format = useMetricFormat(metric);
  const isBetter = metric === 'onTimeShare' ? difference > 0 : difference < 0;
  // A difference can be statistically certain and still too small to show, or to matter.
  const isVisible = format(Math.abs(difference)) !== format(0);
  const isClear = isConclusive && isVisible;
  const verdict = isClear ? (isBetter ? 'better' : 'worse') : 'inconclusive';
  const largest = Math.max(baseline, candidate) || 1;

  return (
    <div className="result">
      <div className="section-head">
        <h3>{texts.metrics[metric]}</h3>
        <span className={`verdict ${verdict}`}>{texts.experiment[verdict]}</span>
      </div>
      {(
        [
          ['standard', baseline],
          ['yours', candidate],
        ] as const
      ).map(([side, value]) => (
        <div key={side} className={`wait ${side}`}>
          <span>{texts.experiment[side]}</span>
          <span className="bar">
            <i style={{ width: `${(value / largest) * 100}%` }} />
          </span>
          <span>{format(value)}</span>
        </div>
      ))}
      <p className="hint">
        {texts.experiment.range(
          `${difference > 0 ? '+' : ''}${format(difference)}`,
          format(margin),
        )}
      </p>
    </div>
  );
}

function useMetricFormat(metric: ComparedMetric): (value: number) => string {
  const { texts, money, number, percent } = useLanguage();
  switch (metric) {
    case 'averageDays':
      return (value) => texts.days(number(value, 2));
    case 'onTimeShare':
      return (value) => percent(value, 1);
    case 'losses':
    case 'processCost':
      return money;
    case 'breaches':
      return (value) => number(value, 1);
  }
}
