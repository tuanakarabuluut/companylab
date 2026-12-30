import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  evaluatePolicy,
  findCheapest,
  findParetoFront,
  listPolicies,
  type PolicyOutcome,
} from '../analysis/policySearch';
import { useLanguage } from '../i18n/language';
import { haveSameRules } from '../simulation/policy';
import type { Crisis, Policy } from '../simulation/types';

const CHART = { width: 400, height: 260, left: 50, right: 12, top: 12, bottom: 44 } as const;
const SWITCHES = ['threeWayMatch', 'budgetCheck', 'backupSupplier'] as const;

interface Props {
  situation: Crisis | 'none';
  policy: Policy;
  onApply: (policy: Policy) => void;
}

export function SearchSection({ situation, policy, onApply }: Props) {
  const { texts, money, number } = useLanguage();
  const { search, rules } = texts;
  const [policies] = useState(() => listPolicies(policy.staff));
  const [outcomes, setOutcomes] = useState<PolicyOutcome[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [selected, setSelected] = useState<PolicyOutcome | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function run() {
    const crisis = situation === 'none' ? null : situation;
    const found: PolicyOutcome[] = [];
    setSelected(null);
    setIsRunning(true);

    // One policy per task keeps the 3D scene moving while the search runs.
    function evaluateNext() {
      const next = policies[found.length];
      if (!next) {
        setIsRunning(false);
        return;
      }
      found.push(evaluatePolicy(next, crisis));
      setOutcomes([...found]);
      timer.current = setTimeout(evaluateNext);
    }
    timer.current = setTimeout(evaluateNext);
  }

  const isDone = !isRunning && outcomes.length === policies.length;
  const cheapest = isDone ? findCheapest(outcomes) : undefined;
  const shown = selected ?? cheapest;

  return (
    <section>
      <h2>{search.title}</h2>
      <p className="hint">{search.hint}</p>
      <button type="button" className="primary spaced" disabled={isRunning} onClick={run}>
        {isRunning ? search.progress(outcomes.length, policies.length) : search.run}
      </button>
      {isDone && shown && (
        <>
          <OutcomeChart outcomes={outcomes} shown={shown} onSelect={setSelected} />
          <p className="hint">{search.chartHint}</p>
          <div className="outcome">
            <h3>{shown === cheapest ? search.cheapest : search.chosen}</h3>
            <p>
              {search.summary(money(shown.totalCost), texts.days(number(shown.averageDays, 1)))}
            </p>
            <dl>
              <div>
                <dt>{rules.approvalLimit}</dt>
                <dd>{money(shown.policy.approvalLimit)}</dd>
              </div>
              {SWITCHES.map((rule) => (
                <div key={rule}>
                  <dt>{rules[rule]}</dt>
                  <dd>{shown.policy[rule] ? search.on : search.off}</dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              disabled={haveSameRules(shown.policy, policy)}
              onClick={() => onApply(shown.policy)}
            >
              {haveSameRules(shown.policy, policy) ? search.applied : search.apply}
            </button>
          </div>
          <p className="footnote">{search.note}</p>
        </>
      )}
    </section>
  );
}

interface ChartProps {
  outcomes: readonly PolicyOutcome[];
  shown: PolicyOutcome;
  onSelect: (outcome: PolicyOutcome) => void;
}

function OutcomeChart({ outcomes, shown, onSelect }: ChartProps) {
  const { texts, money, number } = useLanguage();
  const front = new Set(findParetoFront(outcomes));
  const x = createScale(
    outcomes.map(({ averageDays }) => averageDays),
    CHART.left,
    CHART.width - CHART.right,
  );
  const y = createScale(
    outcomes.map(({ totalCost }) => totalCost),
    CHART.height - CHART.bottom,
    CHART.top,
  );
  // Later elements are drawn on top, so the dots that matter come last.
  const importance = (outcome: PolicyOutcome) =>
    (front.has(outcome) ? 1 : 0) + (outcome === shown ? 2 : 0);
  const ordered = [...outcomes].sort((a, b) => importance(a) - importance(b));
  const baseline = CHART.height - CHART.bottom;

  return (
    <svg className="scatter" viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="group">
      <path
        className="axis"
        d={`M${CHART.left} ${CHART.top}V${baseline}H${CHART.width - CHART.right}`}
      />
      {x.ticks.map((tick) => (
        <text key={tick} x={x.at(tick)} y={baseline + 18} textAnchor="middle">
          {number(tick, 1)}
        </text>
      ))}
      {y.ticks.map((tick) => (
        <text key={tick} x={CHART.left - 7} y={y.at(tick) + 4} textAnchor="end">
          {number(tick / 1000)}
        </text>
      ))}
      <text x={CHART.width - CHART.right} y={CHART.height - 6} textAnchor="end">
        {texts.search.xAxis}
      </text>
      <text x={CHART.left + 8} y={CHART.top + 6}>
        {texts.search.yAxis}
      </text>
      {ordered.map((outcome) => {
        const label = texts.search.summary(
          money(outcome.totalCost),
          texts.days(number(outcome.averageDays, 1)),
        );
        const classes = [front.has(outcome) && 'best', outcome === shown && 'shown'];
        return (
          <circle
            key={JSON.stringify(outcome.policy)}
            className={classes.filter(Boolean).join(' ')}
            cx={x.at(outcome.averageDays)}
            cy={y.at(outcome.totalCost)}
            r={outcome === shown ? 9 : 6}
            role="button"
            tabIndex={0}
            aria-label={label}
            onClick={() => onSelect(outcome)}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onSelect(outcome);
            }}
          >
            <title>{label}</title>
          </circle>
        );
      })}
    </svg>
  );
}

function createScale(values: number[], start: number, end: number) {
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const padding = (highest - lowest || 1) * 0.08;
  const from = lowest - padding;
  const range = highest + padding - from;
  return {
    at: (value: number) => start + ((value - from) / range) * (end - start),
    ticks: [0.1, 0.5, 0.9].map((share) => from + share * range),
  };
}
