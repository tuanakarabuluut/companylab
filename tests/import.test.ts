import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/analysis/csv';
import {
  guessColumns,
  orderActivities,
  parseTime,
  readEvents,
  summarise,
} from '../src/analysis/eventLog';
import { createSampleCsv } from '../src/analysis/sampleLog';

describe('parseCsv', () => {
  it('reads quoted fields, escaped quotes and line breaks inside a field', () => {
    const table = parseCsv('\uFEFFid,note\r\n1,"a, ""b""\nc"\r\n\r\n2,d');
    expect(table).toEqual({
      header: ['id', 'note'],
      rows: [
        ['1', 'a, "b"\nc'],
        ['2', 'd'],
      ],
    });
  });

  it('detects semicolons and refuses text without a table', () => {
    expect(parseCsv('a;b\n1,5;2')?.rows).toEqual([['1,5', '2']]);
    expect(parseCsv('just a sentence')).toBeNull();
    expect(parseCsv('')).toBeNull();
  });
});

describe('parseTime', () => {
  it('reads Turkish and ISO notation as the same local time', () => {
    const expected = new Date(2026, 11, 24, 21, 54).getTime() / 60_000;
    expect(parseTime('24.12.2026 21:54')).toBe(expected);
    expect(parseTime('2026-12-24 21:54:00')).toBe(expected);
    expect(parseTime('2026-12-24')).toBe(parseTime('24.12.2026'));
  });

  it('refuses dates that do not exist', () => {
    expect(parseTime('31.02.2026')).toBeNull();
    expect(parseTime('yesterday')).toBeNull();
  });
});

describe('event log', () => {
  it('recognises common column names in Turkish and English', () => {
    expect(guessColumns(['Talep No', 'Durum', 'Tarih'])).toEqual({
      caseId: 0,
      activity: 1,
      time: 2,
    });
    expect(guessColumns(['event_time', 'event', 'case_id'])).toEqual({
      time: 0,
      activity: 1,
      caseId: 2,
    });
  });

  it('sorts events by time and counts unusable rows', () => {
    const table = {
      header: [],
      rows: [
        ['A', 'end', '02.01.2026'],
        ['A', 'start', '01.01.2026'],
        ['A', 'broken', '?'],
        ['', 'nobody', '01.01.2026'],
      ],
    };
    const { events, skippedRows } = readEvents(table, { caseId: 0, activity: 1, time: 2 });
    expect(events.map(({ activity }) => activity)).toEqual(['start', 'end']);
    expect(skippedRows).toBe(2);
    expect(summarise(events)).toEqual({
      caseCount: 1,
      medianMinutes: 24 * 60,
      variants: [{ path: ['start', 'end'], count: 1 }],
    });
  });

  it('takes the sample through the whole import without losing a row', () => {
    const names = {
      submitted: 'submitted',
      reviewed: 'reviewed',
      returned: 'returned',
      approved: 'approved',
      rejected: 'rejected',
      recorded: 'recorded',
    };
    const table = parseCsv(createSampleCsv(['case', 'activity', 'time'], names));
    expect(table).not.toBeNull();
    if (!table) return;
    const { events, skippedRows } = readEvents(table, { caseId: 0, activity: 1, time: 2 });
    expect(skippedRows).toBe(0);
    expect(summarise(events).caseCount).toBe(150);
    expect(orderActivities(events)[0]?.name).toBe('submitted');
  });
});
