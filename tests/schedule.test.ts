import { expect, it } from 'vitest';
import { Schedule } from '../src/simulation/schedule';

it('returns events by time and keeps insertion order for ties', () => {
  const schedule = new Schedule<string>();
  schedule.add(5, 'late');
  schedule.add(1, 'first');
  schedule.add(3, 'tie A');
  schedule.add(3, 'tie B');
  schedule.add(2, 'second');

  const order = Array.from({ length: 5 }, () => schedule.take());
  expect(order).toEqual(['first', 'second', 'tie A', 'tie B', 'late']);
  expect(schedule.take()).toBeUndefined();
  expect(schedule.nextTime).toBe(Infinity);
});
