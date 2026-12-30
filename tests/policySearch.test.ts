import { expect, it } from 'vitest';
import {
  findCheapest,
  findParetoFront,
  listPolicies,
  type PolicyOutcome,
} from '../src/analysis/policySearch';
import { DEFAULT_POLICY } from '../src/simulation/config';

const outcome = (averageDays: number, totalCost: number): PolicyOutcome => ({
  policy: DEFAULT_POLICY,
  averageDays,
  totalCost,
});

it('lists every combination of rules once', () => {
  const policies = listPolicies(DEFAULT_POLICY.staff).map((policy) => JSON.stringify(policy));
  expect(policies).toHaveLength(48);
  expect(new Set(policies).size).toBe(48);
});

it('keeps only outcomes that nothing beats on both time and cost', () => {
  const fast = outcome(1, 900);
  const balanced = outcome(2, 500);
  const cheap = outcome(3, 400);
  const beaten = outcome(2.5, 600);
  const outcomes = [beaten, cheap, fast, balanced];
  expect(findParetoFront(outcomes)).toEqual([fast, balanced, cheap]);
  expect(findCheapest(outcomes)).toBe(cheap);
});
