import { DAY } from '../simulation/config';
import { Simulation } from '../simulation/simulation';
import type { Crisis, Policy } from '../simulation/types';
import { measure, type Metrics } from './metrics';

export const EXPERIMENT = { runs: 40, days: 60, crisisDay: 10 } as const;

/** Two-sided 95% critical value of Student's t with 39 degrees of freedom. */
const T_CRITICAL = 2.023;

export type ComparedMetric = 'averageDays' | 'onTimeShare' | 'losses' | 'processCost' | 'breaches';

export const COMPARED_METRICS: readonly ComparedMetric[] = [
  'averageDays',
  'onTimeShare',
  'losses',
  'processCost',
  'breaches',
];

export interface Comparison {
  metric: ComparedMetric;
  baseline: number;
  candidate: number;
  /** Mean of candidate minus baseline over paired runs. */
  difference: number;
  /** Half-width of the 95% confidence interval around the difference. */
  margin: number;
  isConclusive: boolean;
}

/**
 * Runs both policies through the same series of simulated futures. Each pair shares a seed, so
 * the interval describes the effect of the policy and not the noise between different futures.
 */
export function comparePolicies(
  baseline: Policy,
  candidate: Policy,
  crisis: Crisis | null,
): Comparison[] {
  const pairs = Array.from({ length: EXPERIMENT.runs }, (_, seed) => ({
    baseline: runOnce(seed, baseline, crisis),
    candidate: runOnce(seed, candidate, crisis),
  }));

  return COMPARED_METRICS.map((metric) => {
    const differences = pairs.map((pair) => pair.candidate[metric] - pair.baseline[metric]);
    const difference = mean(differences);
    const margin = (T_CRITICAL * standardDeviation(differences)) / Math.sqrt(differences.length);
    return {
      metric,
      baseline: mean(pairs.map((pair) => pair.baseline[metric])),
      candidate: mean(pairs.map((pair) => pair.candidate[metric])),
      difference,
      margin,
      isConclusive: Math.abs(difference) > margin,
    };
  });
}

export function runOnce(seed: number, policy: Policy, crisis: Crisis | null): Metrics {
  const simulation = new Simulation({ seed, policy });
  if (crisis) {
    simulation.advanceTo(EXPERIMENT.crisisDay * DAY);
    simulation.trigger(crisis);
  }
  simulation.advanceTo(EXPERIMENT.days * DAY);
  return measure(simulation);
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values: number[]): number {
  const average = mean(values);
  const squares = values.reduce((sum, value) => sum + (value - average) ** 2, 0);
  return Math.sqrt(squares / (values.length - 1));
}
