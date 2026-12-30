interface Entry<T> {
  time: number;
  order: number;
  value: T;
}

/** Binary min-heap of future events. Events at the same time keep their insertion order. */
export class Schedule<T> {
  private readonly heap: Entry<T>[] = [];
  private inserted = 0;

  get nextTime(): number {
    return this.heap[0]?.time ?? Infinity;
  }

  add(time: number, value: T): void {
    const entry = { time, order: this.inserted++, value };
    let index = this.heap.push(entry) - 1;

    while (index > 0) {
      const parentIndex = (index - 1) >> 1;
      const parent = this.heap[parentIndex] as Entry<T>;
      if (!isBefore(entry, parent)) break;
      this.heap[index] = parent;
      index = parentIndex;
    }
    this.heap[index] = entry;
  }

  take(): T | undefined {
    const first = this.heap[0];
    const last = this.heap.pop();
    if (!first || !last) return undefined;
    if (this.heap.length > 0) this.sink(last);
    return first.value;
  }

  private sink(entry: Entry<T>): void {
    let index = 0;
    for (;;) {
      let childIndex = index * 2 + 1;
      let child = this.heap[childIndex];
      const right = this.heap[childIndex + 1];
      if (child && right && isBefore(right, child)) {
        child = right;
        childIndex++;
      }
      if (!child || !isBefore(child, entry)) break;
      this.heap[index] = child;
      index = childIndex;
    }
    this.heap[index] = entry;
  }
}

function isBefore(a: Entry<unknown>, b: Entry<unknown>): boolean {
  return a.time < b.time || (a.time === b.time && a.order < b.order);
}
