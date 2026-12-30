import { describe, expect, it } from 'vitest';
import { DAY, DEFAULT_POLICY } from '../src/simulation/config';
import { Simulation } from '../src/simulation/simulation';
import type { Crisis, Policy } from '../src/simulation/types';

function run(options: { seed?: number; policy?: Partial<Policy>; crisis?: Crisis; days?: number }) {
  const { seed = 1, policy, crisis, days = 40 } = options;
  const simulation = new Simulation({ seed, policy: { ...DEFAULT_POLICY, ...policy } });
  simulation.advanceTo(10 * DAY);
  if (crisis) simulation.trigger(crisis);
  simulation.advanceTo(days * DAY);
  return simulation;
}

const fraudLosses = (simulation: Simulation) =>
  simulation.losses.filter((loss) => loss.kind === 'fraud');

describe('Simulation', () => {
  it('repeats exactly for the same seed', () => {
    expect(run({ seed: 7 }).log).toEqual(run({ seed: 7 }).log);
    expect(run({ seed: 7 }).log).not.toEqual(run({ seed: 8 }).log);
  });

  it('does not depend on how often it is advanced', () => {
    const inSmallSteps = new Simulation({ seed: 3 });
    for (let time = 0; time <= 20 * DAY; time += 7) inSmallSteps.advanceTo(time);
    inSmallSteps.advanceTo(20 * DAY);

    const inOneStep = new Simulation({ seed: 3 });
    inOneStep.advanceTo(20 * DAY);
    expect(inSmallSteps.log).toEqual(inOneStep.log);
  });

  it('gives a purchase the same amount and supplier under every policy', () => {
    const strict = run({ policy: { approvalLimit: 0 } });
    const loose = run({ policy: { approvalLimit: 200_000, threeWayMatch: false } });
    for (const [id, purchase] of strict.cases) {
      expect(loose.cases.get(id)?.amount).toBe(purchase.amount);
      expect(loose.cases.get(id)?.supplier).toBe(purchase.supplier);
    }
  });

  it('blocks every fake invoice when the three-way match is on', () => {
    const simulation = run({ crisis: 'fakeInvoices' });
    const fakes = [...simulation.cases.values()].filter((purchase) => purchase.isFake);
    expect(fakes).toHaveLength(6);
    expect(fakes.every((purchase) => purchase.outcome === 'blocked')).toBe(true);
    expect(fraudLosses(simulation)).toHaveLength(0);
  });

  it('loses money to fake invoices when the match is off', () => {
    const simulation = run({ crisis: 'fakeInvoices', policy: { threeWayMatch: false } });
    expect(fraudLosses(simulation).length).toBeGreaterThan(0);
  });

  it('reorders undelivered goods after the main supplier fails', () => {
    const simulation = run({ crisis: 'supplierFailure', policy: { backupSupplier: true } });
    const cancelled = simulation.log.filter((entry) => entry.activity === 'orderCancelled');
    expect(cancelled.length).toBeGreaterThan(0);
    for (const { caseId } of cancelled) {
      expect(simulation.cases.get(caseId)?.supplier).toBe('backup');
    }
  });

  it('pays each purchase once per valid order, even when rules change mid-flight', () => {
    for (let seed = 0; seed < 20; seed++) {
      const simulation = new Simulation({ seed });
      for (let day = 1; day <= 60; day++) {
        simulation.advanceTo(day * DAY);
        simulation.changePolicy({ threeWayMatch: day % 3 !== 0, budgetCheck: day % 2 === 0 });
        if (day === 15) simulation.trigger('supplierFailure');
        if (day === 30) simulation.trigger('demandSurge');
      }
      const payments = new Map<string, number>();
      for (const { activity, caseId } of simulation.log) {
        if (activity === 'paid') payments.set(caseId, (payments.get(caseId) ?? 0) + 1);
      }
      for (const purchase of simulation.cases.values()) {
        if (purchase.outcome !== 'completed') continue;
        const wasPrepaid = simulation.losses.some(
          (loss) => loss.caseId === purchase.id && loss.kind === 'prepaidToFailedSupplier',
        );
        expect(payments.get(purchase.id)).toBe(wasPrepaid ? 2 : 1);
        expect(purchase.isReceived).toBe(true);
      }
      const stuck = [...simulation.cases.values()].filter(
        (purchase) => !purchase.closedAt && purchase.createdAt < 25 * DAY,
      );
      expect(stuck).toEqual([]);
    }
  });
});
