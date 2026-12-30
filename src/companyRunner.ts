import { DAY } from './simulation/config';
import { Simulation } from './simulation/simulation';
import type { Crisis, Policy } from './simulation/types';

const SECONDS_PER_DAY = 6;
const UPDATES_PER_SECOND = 5;
/** Start with work already on the desks instead of an empty company. */
const WARM_UP_DAYS = 8;
/** After a hidden tab returns, continue from where it was instead of jumping ahead. */
const LONGEST_FRAME_SECONDS = 0.1;

export const SPEEDS = [1, 3, 8] as const;
export type Speed = (typeof SPEEDS)[number];

type FrameListener = (simulation: Simulation, seconds: number) => void;

/** Connects simulated time to real time and tells the scene and the interface about changes. */
export class CompanyRunner {
  simulation = createCompany(1);
  isRunning = true;
  speed: Speed = 1;

  private seed = 1;
  private version = 0;
  private frame = 0;
  private lastFrameAt = 0;
  private lastUpdateAt = 0;
  private readonly subscribers = new Set<() => void>();
  private readonly frameListeners = new Set<FrameListener>();

  start(): void {
    this.lastFrameAt = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
  }

  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  };

  readonly getVersion = (): number => this.version;

  toggleRunning(): void {
    this.isRunning = !this.isRunning;
    this.notify();
  }

  setSpeed(speed: Speed): void {
    this.speed = speed;
    this.isRunning = true;
    this.notify();
  }

  changePolicy(change: Partial<Policy>): void {
    this.simulation.changePolicy(change);
    this.notify();
  }

  trigger(crisis: Crisis): void {
    this.simulation.trigger(crisis);
    this.isRunning = true;
    this.notify();
  }

  /** Opens a new company with different purchases and keeps the current rules. */
  restart(): void {
    this.simulation = createCompany(++this.seed, this.simulation.policy);
    this.notify();
  }

  private readonly tick = (time: number): void => {
    const seconds = Math.min((time - this.lastFrameAt) / 1000, LONGEST_FRAME_SECONDS);
    this.lastFrameAt = time;

    if (this.isRunning) {
      const elapsed = (seconds * this.speed * DAY) / SECONDS_PER_DAY;
      this.simulation.advanceTo(this.simulation.now + elapsed);
      if (time - this.lastUpdateAt > 1000 / UPDATES_PER_SECOND) {
        this.lastUpdateAt = time;
        this.notify();
      }
    }
    // A paused company stands still, but the camera can still move around it.
    const animatedSeconds = this.isRunning ? seconds : 0;
    for (const listener of this.frameListeners) listener(this.simulation, animatedSeconds);
    this.frame = requestAnimationFrame(this.tick);
  };

  private notify(): void {
    this.version++;
    for (const listener of this.subscribers) listener();
  }
}

function createCompany(seed: number, policy?: Policy): Simulation {
  const simulation = new Simulation({ seed, policy });
  simulation.advanceTo(WARM_UP_DAYS * DAY);
  return simulation;
}
