import { describe, expect, it } from 'vitest';
import { measure } from '../src/analysis/metrics';
import { ADDED_EMPLOYEE_PER_DAY, DAY, DEFAULT_POLICY } from '../src/simulation/config';
import { haveSameRules } from '../src/simulation/policy';
import { Simulation } from '../src/simulation/simulation';
import type { Policy, Worker } from '../src/simulation/types';

function withStaff(change: Partial<Record<Worker, number>>): Policy {
  return { ...DEFAULT_POLICY, staff: { ...DEFAULT_POLICY.staff, ...change } };
}

function runSurge(policy: Policy) {
  const simulation = new Simulation({ seed: 5, policy });
  simulation.advanceTo(10 * DAY);
  simulation.trigger('demandSurge');
  simulation.advanceTo(60 * DAY);
  return simulation;
}

describe('staffing', () => {
  it('finishes purchases sooner in a surge with a second manager and buyer', () => {
    const alone = measure(runSurge(DEFAULT_POLICY));
    const together = measure(runSurge(withStaff({ manager: 2, buyer: 2 })));
    expect(together.averageDays).toBeLessThan(alone.averageDays);
  });

  it('charges an added employee for idle time as well', () => {
    const days = 20;
    const simulation = new Simulation({ seed: 1, policy: withStaff({ warehouse: 3 }) });
    simulation.advanceTo(days * DAY);
    const firstSeats = Object.values(simulation.desks).reduce(
      (sum, desk) => sum + (desk.seats[0]?.busyMinutes ?? 0),
      0,
    );
    const addedCost = simulation.processCost - (firstSeats / DAY) * ADDED_EMPLOYEE_PER_DAY;
    expect(addedCost).toBeCloseTo(2 * days * ADDED_EMPLOYEE_PER_DAY);
  });

  it('lets a new colleague start on a waiting file at once', () => {
    const simulation = new Simulation({ seed: 5 });
    simulation.trigger('demandSurge');
    while (simulation.desks.manager.queue.length < 3) simulation.advanceTo(simulation.now + 10);
    simulation.changePolicy({ staff: withStaff({ manager: 2 }).staff });
    expect(simulation.desks.manager.queue).toHaveLength(2);
    expect(simulation.desks.manager.seats[1]?.active).not.toBeNull();
  });

  it('lets someone who leaves finish the file in hand, but take no other', () => {
    const simulation = new Simulation({ seed: 5, policy: withStaff({ manager: 2 }) });
    simulation.trigger('demandSurge');
    while (!simulation.desks.manager.seats[1]?.active) simulation.advanceTo(simulation.now + 10);
    const caseId = simulation.desks.manager.seats[1].active.caseId;
    simulation.changePolicy({ staff: DEFAULT_POLICY.staff });
    simulation.advanceTo(simulation.now + DAY);
    expect(simulation.desks.manager.seats[1].active).toBeNull();
    expect(
      simulation.log.some((entry) => entry.caseId === caseId && entry.actor === 'manager'),
    ).toBe(true);
  });

  it('recognises a different number of employees as a different policy', () => {
    expect(haveSameRules(DEFAULT_POLICY, withStaff({}))).toBe(true);
    expect(haveSameRules(DEFAULT_POLICY, withStaff({ buyer: 2 }))).toBe(false);
  });
});
