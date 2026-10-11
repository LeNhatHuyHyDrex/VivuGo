import { describeDayHours, isOpenDuring, parseDayHours, weekdayOf } from './opening-hours';

describe('opening-hours', () => {
  it('parses provider day strings and refuses to guess unknown formats', () => {
    expect(parseDayHours('9 AM–10 PM')).toEqual([{ open: 540, close: 1320 }]);
    expect(parseDayHours('9–11 AM, 1–5 PM')).toEqual([{ open: 540, close: 660 }, { open: 780, close: 1020 }]);
    expect(parseDayHours('Closed')).toBe('CLOSED');
    expect(parseDayHours('Open 24 hours')).toBe('ALL_DAY');
    expect(parseDayHours('see website')).toBeNull();
  });
  it('is certain only when hours are known', () => {
    const hours = { weekly: { thu: '9 AM–5 PM', fri: 'Closed' } };
    expect(weekdayOf('2026-10-15')).toBe('thu');
    expect(isOpenDuring(hours, '2026-10-15', 10 * 60, 11 * 60)).toBe(true);
    expect(isOpenDuring(hours, '2026-10-15', 18 * 60, 19 * 60)).toBe(false);
    expect(isOpenDuring(hours, '2026-10-16', 10 * 60, 11 * 60)).toBe(false);
    expect(isOpenDuring(hours, '2026-10-17', 10 * 60, 11 * 60)).toBeNull();
    expect(isOpenDuring(undefined, '2026-10-15', 600, 660)).toBeNull();
  });
  it('shows the day hours or the provider summary', () => {
    expect(describeDayHours({ weekly: { thu: '9 AM–5 PM' } }, '2026-10-15')).toBe('9 AM–5 PM');
    expect(describeDayHours({ summary: 'Open ⋅ Closes 10 PM' }, '2026-10-15')).toBe('Open ⋅ Closes 10 PM');
  });
});
