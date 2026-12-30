/**
 * Every random value is addressed by a key instead of being pulled from one shared stream.
 * Purchase SAT-0042 therefore has the same amount, supplier and delivery time under every
 * policy, so a difference between two runs comes from the policy and not from luck.
 */
export class KeyedRandom {
  constructor(private readonly seed: number) {}

  /** Uniform value in [0, 1). */
  unit(...key: (string | number)[]): number {
    return hash(`${this.seed}/${key.join('/')}`) / 2 ** 32;
  }

  between(min: number, max: number, ...key: (string | number)[]): number {
    return min + (max - min) * this.unit(...key);
  }

  chance(probability: number, ...key: (string | number)[]): boolean {
    return this.unit(...key) < probability;
  }

  exponential(mean: number, ...key: (string | number)[]): number {
    return -Math.log(1 - this.unit(...key)) * mean;
  }

  logNormal(median: number, sigma: number, ...key: (string | number)[]): number {
    const radius = Math.sqrt(-2 * Math.log(1 - this.unit(...key, 'radius')));
    const normal = radius * Math.cos(2 * Math.PI * this.unit(...key, 'angle'));
    return median * Math.exp(sigma * normal);
  }
}

/** FNV-1a followed by the MurmurHash3 finaliser, which spreads neighbouring keys apart. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
