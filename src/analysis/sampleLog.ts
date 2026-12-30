import { KeyedRandom } from '../simulation/random';

export type SampleActivity =
  'submitted' | 'reviewed' | 'returned' | 'approved' | 'rejected' | 'recorded';

const CASES = 150;
const HOUR = 3_600_000;
const FIRST_DAY = new Date(2026, 8, 1, 9).getTime();

/** Fictional leave requests in CSV form, so the sample takes the same way in as a real file. */
export function createSampleCsv(
  header: readonly string[],
  names: Record<SampleActivity, string>,
): string {
  const random = new KeyedRandom(2026);
  const lines = [header.join(';')];

  for (let i = 1; i <= CASES; i++) {
    const id = `IZN-${String(i).padStart(3, '0')}`;
    let time = FIRST_DAY + random.between(0, 60 * 24, id, 'start') * HOUR;
    let step = 0;
    const add = (activity: SampleActivity, averageHours: number) => {
      time += random.exponential(averageHours, id, step++) * HOUR;
      lines.push([id, names[activity], formatTime(new Date(time))].join(';'));
    };

    add('submitted', 0);
    if (random.chance(0.9, id, 'isReviewed')) add('reviewed', 30);
    if (random.chance(0.22, id, 'isReturned')) {
      add('returned', 3);
      add('submitted', 20);
      add('reviewed', 26);
    }
    if (random.chance(0.12, id, 'isRejected')) {
      add('rejected', 4);
    } else {
      add('approved', 5);
      add('recorded', 52);
    }
  }
  return lines.join('\n');
}

function formatTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const day = [pad(date.getDate()), pad(date.getMonth() + 1), date.getFullYear()].join('.');
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
