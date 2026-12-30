import { DAY } from '../simulation/config';
import type { Simulation } from '../simulation/simulation';
import { findBreaches } from './conformance';

export const ON_TIME_DAYS = 8;

export interface Metrics {
  completed: number;
  open: number;
  averageDays: number;
  /** Share of purchases finished within the target, from 0 to 1. */
  onTimeShare: number;
  losses: number;
  processCost: number;
  breaches: number;
}

export function measure(simulation: Simulation): Metrics {
  const target = ON_TIME_DAYS * DAY;
  let completed = 0;
  let open = 0;
  let totalMinutes = 0;
  let judged = 0;
  let onTime = 0;

  for (const purchase of simulation.cases.values()) {
    if (purchase.closedAt === null) open++;
    if (purchase.isFake || purchase.outcome === 'rejected') continue;

    const duration = (purchase.closedAt ?? simulation.now) - purchase.createdAt;
    if (purchase.outcome === 'completed') {
      completed++;
      totalMinutes += duration;
    }
    // Purchases younger than the target cannot be judged yet. Counting only the finished
    // ones among them would make an overloaded company look faster than it is.
    if (simulation.now - purchase.createdAt >= target) {
      judged++;
      if (purchase.outcome === 'completed' && duration <= target) onTime++;
    }
  }

  return {
    completed,
    open,
    averageDays: completed ? totalMinutes / completed / DAY : 0,
    onTimeShare: judged ? onTime / judged : 1,
    losses: simulation.losses.reduce((sum, loss) => sum + loss.amount, 0),
    processCost: simulation.processCost,
    breaches: findBreaches(simulation.log, simulation.policyHistory).length,
  };
}
