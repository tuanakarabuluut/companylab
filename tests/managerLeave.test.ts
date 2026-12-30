import { describe, expect, it } from 'vitest';
import { DAY, DEFAULT_POLICY } from '../src/simulation/config';
import { Simulation } from '../src/simulation/simulation';

function startLeave(managers: number) {
  const policy = { ...DEFAULT_POLICY, staff: { ...DEFAULT_POLICY.staff, manager: managers } };
  const simulation = new Simulation({ seed: 2, policy });
  simulation.advanceTo(10 * DAY);
  simulation.trigger('managerLeave');
  // The manager still finishes the file in hand on the first day.
  simulation.advanceTo(11 * DAY);
  return simulation;
}

const countApprovals = (simulation: Simulation, from: number, to: number) =>
  simulation.log.filter(
    ({ activity, time }) => activity === 'approved' && time > from * DAY && time <= to * DAY,
  ).length;

describe('manager on leave', () => {
  it('stops approvals until the manager returns', () => {
    const simulation = startLeave(1);
    simulation.advanceTo(15 * DAY - 1);
    expect(simulation.isManagerAway).toBe(true);
    expect(countApprovals(simulation, 11, 15)).toBe(0);
    expect(simulation.desks.manager.queue.length).toBeGreaterThan(0);

    simulation.advanceTo(16 * DAY);
    expect(simulation.isManagerAway).toBe(false);
    expect(countApprovals(simulation, 15, 16)).toBeGreaterThan(0);
  });

  it('lets a second manager keep approving', () => {
    const simulation = startLeave(2);
    simulation.advanceTo(15 * DAY - 1);
    expect(countApprovals(simulation, 11, 15)).toBeGreaterThan(0);
  });
});
