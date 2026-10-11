import type { CatalogOpeningHours, Weekday } from '../catalog/catalog.types';

const DAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const weekdayOf = (isoDate: string): Weekday => DAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];

/** "9 AM", "9:30 PM", "21:00" -> minutes after midnight, or null. */
function toMinutes(text: string): number | null {
  const match = text.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  if (hours > 24 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export type DayHours = 'CLOSED' | 'ALL_DAY' | Array<{ open: number; close: number }> | null;

/** Parses one provider day string such as "9 AM–10 PM", "Open 24 hours", "Closed". Unknown -> null. */
export function parseDayHours(raw: string | undefined): DayHours {
  if (!raw) return null;
  const text = raw.replace(/[  ]/g, ' ').trim();
  if (/^closed$/i.test(text) || /^đóng cửa$/i.test(text)) return 'CLOSED';
  if (/open 24 hours|24 hours|cả ngày|24\/24/i.test(text)) return 'ALL_DAY';
  const ranges: Array<{ open: number; close: number }> = [];
  for (const part of text.split(',')) {
    const [from, to] = part.split(/\s*[–—-]\s*/);
    if (!from || !to) return null;
    // "9–11 AM" style: the first side inherits the other side's meridiem.
    const meridiem = to.match(/(am|pm)/i)?.[1];
    const open = toMinutes(/(am|pm)/i.test(from) || !meridiem ? from : `${from} ${meridiem}`);
    const close = toMinutes(to);
    if (open === null || close === null) return null;
    ranges.push({ open, close: close <= open ? close + 24 * 60 : close });
  }
  return ranges.length > 0 ? ranges : null;
}

/**
 * true/false only when the provider hours make it certain; null when unknown
 * (we never guess that a venue is open or closed).
 */
export function isOpenDuring(
  hours: CatalogOpeningHours | undefined,
  isoDate: string,
  startMinute: number,
  endMinute: number,
): boolean | null {
  const parsed = parseDayHours(hours?.weekly?.[weekdayOf(isoDate)]);
  if (parsed === null) return null;
  if (parsed === 'ALL_DAY') return true;
  if (parsed === 'CLOSED') return false;
  return parsed.some((range) => startMinute >= range.open && startMinute < range.close);
}

export function describeDayHours(hours: CatalogOpeningHours | undefined, isoDate: string): string | undefined {
  return hours?.weekly?.[weekdayOf(isoDate)] ?? hours?.summary;
}
