import type { Crisis, Policy } from '../simulation/types';
import { runOnce } from './experiment';

const RUNS = 12;
/**
 * The search uses other futures than the experiment. The best of many policies always looks a
 * little better than it is, so its result should be confirmed on futures it was not chosen on.
 */
const FIRST_SEED = 1_000;

const LIMITS = [0, 25_000, 50_000, 75_000, 100_000, 150_000];

export interface PolicyOutcome {
  policy: Policy;
  averageDays: number;
  /** Process cost plus avoidable losses. */
  totalCost: number;
}

/** All combinations of rules for a company that keeps its present staff. */
export function listPolicies(staff: Policy['staff']): Policy[] {
  const options = [true, false];
  return LIMITS.flatMap((approvalLimit) =>
    options.flatMap((budgetCheck) =>
      options.flatMap((threeWayMatch) =>
        options.map((backupSupplier) => ({
          approvalLimit,
          budgetCheck,
          threeWayMatch,
          backupSupplier,
          staff,
        })),
      ),
    ),
  );
}

export function evaluatePolicy(policy: Policy, crisis: Crisis | null): PolicyOutcome {
  let days = 0;
  let cost = 0;
  for (let run = 0; run < RUNS; run++) {
    const metrics = runOnce(FIRST_SEED + run, policy, crisis);
    days += metrics.averageDays;
    cost += metrics.processCost + metrics.losses;
  }
  return { policy, averageDays: days / RUNS, totalCost: cost / RUNS };
}

/** Outcomes that no other outcome beats on both time and cost, fastest first. */
export function findParetoFront(outcomes: readonly PolicyOutcome[]): PolicyOutcome[] {
  const fastestFirst = [...outcomes].sort(
    (a, b) => a.averageDays - b.averageDays || a.totalCost - b.totalCost,
  );
  let lowestCost = Infinity;
  return fastestFirst.filter(({ totalCost }) => {
    if (totalCost >= lowestCost) return false;
    lowestCost = totalCost;
    return true;
  });
}

export function findCheapest(outcomes: readonly PolicyOutcome[]): PolicyOutcome | undefined {
  return findParetoFront(outcomes).at(-1);
}
