import { describe, expect, it } from 'vitest';
import { findBreaches } from '../src/analysis/conformance';
import { comparePolicies } from '../src/analysis/experiment';
import { discoverTransitions, findBottleneck } from '../src/analysis/processMap';
import { DEFAULT_POLICY } from '../src/simulation/config';
import type { Activity, LogEntry } from '../src/simulation/types';

const history = [{ since: 0, policy: DEFAULT_POLICY }];

/** One case, with ten minutes between activities. */
function trace(caseId: string, amount: number, ...activities: Activity[]): LogEntry[] {
  return activities.map((activity, index) => ({
    time: index * 10,
    caseId,
    activity,
    actor: 'accountant',
    reason: 'newNeed',
    amount,
    waited: 0,
    worked: 0,
  }));
}

const rulesBroken = (log: LogEntry[]) => findBreaches(log, history).map(({ rule }) => rule);

describe('findBreaches', () => {
  it('accepts a purchase that follows every rule', () => {
    const log = trace(
      'A',
      50_000,
      'requested',
      'approved',
      'ordered',
      'received',
      'invoiced',
      'paid',
    );
    expect(rulesBroken(log)).toEqual([]);
  });

  it('requires approval only from the limit upwards', () => {
    const { approvalLimit } = DEFAULT_POLICY;
    expect(rulesBroken(trace('A', approvalLimit - 1, 'requested', 'ordered'))).toEqual([]);
    expect(rulesBroken(trace('A', approvalLimit, 'requested', 'ordered'))).toEqual([
      'orderWithoutApproval',
    ]);
  });

  it('reports payments without an order or before the goods arrive', () => {
    expect(rulesBroken(trace('A', 1_000, 'invoiced', 'paid'))).toEqual(['paymentWithoutOrder']);
    expect(rulesBroken(trace('A', 1_000, 'requested', 'ordered', 'invoiced', 'paid'))).toEqual([
      'paymentBeforeReceipt',
    ]);
  });
});

describe('process map', () => {
  it('counts transitions within a case, not between cases', () => {
    const log = [
      ...trace('A', 1, 'requested', 'ordered'),
      ...trace('B', 1, 'requested', 'ordered'),
    ];
    expect(discoverTransitions(log)).toEqual([
      { from: 'requested', to: 'ordered', count: 2, averageMinutes: 10 },
    ]);
  });

  it('names the desk with the longest average wait', () => {
    const [entry] = trace('A', 1, 'approved') as [LogEntry];
    const log: LogEntry[] = [
      { ...entry, actor: 'manager', waited: 90 },
      { ...entry, actor: 'buyer', waited: 20 },
    ];
    expect(findBottleneck(log)).toEqual({ worker: 'manager', averageWait: 90 });
  });
});

describe('comparePolicies', () => {
  it('finds no difference between identical policies', () => {
    for (const result of comparePolicies(DEFAULT_POLICY, DEFAULT_POLICY, null)) {
      expect(result.difference).toBe(0);
      expect(result.isConclusive).toBe(false);
    }
  });

  it('shows that dropping the three-way match saves time but costs more under fraud', () => {
    const results = comparePolicies(
      DEFAULT_POLICY,
      { ...DEFAULT_POLICY, threeWayMatch: false },
      'fakeInvoices',
    );
    const find = (metric: string) => results.find((result) => result.metric === metric);
    expect(find('averageDays')).toMatchObject({ isConclusive: true });
    expect(find('averageDays')?.difference).toBeLessThan(0);
    expect(find('losses')?.difference).toBeGreaterThan(0);
  });
});
