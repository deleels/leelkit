import JsBarcode from 'jsbarcode';
import jsQR from 'jsqr';
import QRCode from 'qrcode';

export type M54Mode =
  | 'date-add'
  | 'age'
  | 'date-diff'
  | 'working-days'
  | 'week-number'
  | 'iso-8601'
  | 'unix-ts'
  | 'relative-time'
  | 'time-calc'
  | 'duration'
  | 'timezone'
  | 'world-clock'
  | 'timer'
  | 'countdown'
  | 'stopwatch'
  | 'pomodoro'
  | 'qr'
  | 'wifi-qr'
  | 'vcard-qr'
  | 'qr-scan'
  | 'barcode'
  | 'ean'
  | 'upc'
  | 'dice'
  | 'random-number'
  | 'random-picker'
  | 'random-name'
  | 'random-color';

export interface M54ToolSpec {
  mode: M54Mode;
  group: 'datetime' | 'timer' | 'qr-barcode' | 'random';
}

export const M54_TOOL_SPECS: Record<string, M54ToolSpec> = {
  'add-days': { mode: 'date-add', group: 'datetime' },
  'age-calculator': { mode: 'age', group: 'datetime' },
  'date-difference': { mode: 'date-diff', group: 'datetime' },
  'working-days': { mode: 'working-days', group: 'datetime' },
  'week-number': { mode: 'week-number', group: 'datetime' },
  'iso-8601-formatter': { mode: 'iso-8601', group: 'datetime' },
  'unix-timestamp': { mode: 'unix-ts', group: 'datetime' },
  'relative-time': { mode: 'relative-time', group: 'datetime' },
  'time-calculator': { mode: 'time-calc', group: 'datetime' },
  'duration-calculator': { mode: 'duration', group: 'datetime' },
  'timezone-converter': { mode: 'timezone', group: 'datetime' },
  'world-clock': { mode: 'world-clock', group: 'datetime' },
  timer: { mode: 'timer', group: 'timer' },
  'countdown-timer': { mode: 'countdown', group: 'timer' },
  stopwatch: { mode: 'stopwatch', group: 'timer' },
  'pomodoro-timer': { mode: 'pomodoro', group: 'timer' },
  'qr-generator': { mode: 'qr', group: 'qr-barcode' },
  'wifi-qr': { mode: 'wifi-qr', group: 'qr-barcode' },
  'vcard-qr': { mode: 'vcard-qr', group: 'qr-barcode' },
  'qr-scanner': { mode: 'qr-scan', group: 'qr-barcode' },
  'barcode-generator': { mode: 'barcode', group: 'qr-barcode' },
  'ean-barcode': { mode: 'ean', group: 'qr-barcode' },
  'upc-barcode': { mode: 'upc', group: 'qr-barcode' },
  'dice-roller': { mode: 'dice', group: 'random' },
  'random-number': { mode: 'random-number', group: 'random' },
  'random-picker': { mode: 'random-picker', group: 'random' },
  'random-name': { mode: 'random-name', group: 'random' },
  'random-color': { mode: 'random-color', group: 'random' }
};

// ============================================================================
// 1. DATE / TIME / TIMEZONE ENGINE
// ============================================================================

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
] as const;

export function pad2(n: number): string {
  return String(Math.trunc(Math.abs(n))).padStart(2, '0');
}

export function pad4(n: number): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}${String(Math.trunc(Math.abs(n))).padStart(4, '0')}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function parseDateYmd(value: string): { year: number; month: number; day: number } {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error('Date must use YYYY-MM-DD format.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new Error('Invalid calendar date.');
  }
  return { year, month, day };
}

export function toYmdUtc(date: Date): string {
  return `${pad4(date.getUTCFullYear())}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function ymdToUtcDate(ymd: string): Date {
  const { year, month, day } = parseDateYmd(ymd);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

export function parseFlexibleDateTime(input: string): Date {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Enter a date or timestamp.');
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return ymdToUtcDate(trimmed);
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = Math.abs(num) >= 1e12 ? num : num * 1000;
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) throw new Error('Invalid numeric timestamp.');
    return d;
  }
  const d = new Date(trimmed);
  if (!Number.isFinite(d.getTime())) {
    throw new Error('Unable to parse date/time string.');
  }
  return d;
}

export interface AddDaysResult {
  resultDate: string;
  resultIso: string;
  weekday: string;
  isoWeek: number;
  isoYear: number;
  dayOfYear: number;
  totalDaysOffset: number;
}

export function addSubtractDate(
  startYmd: string,
  operation: 'add' | 'subtract',
  delta: { years?: number; months?: number; weeks?: number; days?: number }
): AddDaysResult {
  const { year, month, day } = parseDateYmd(startYmd);
  const mult = operation === 'subtract' ? -1 : 1;
  const years = Math.trunc(delta.years ?? 0) * mult;
  const months = Math.trunc(delta.months ?? 0) * mult;
  const weeks = Math.trunc(delta.weeks ?? 0) * mult;
  const days = Math.trunc(delta.days ?? 0) * mult;

  const targetMonthIndex = year * 12 + (month - 1) + years * 12 + months;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12 + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));

  const baseUtc = new Date(Date.UTC(targetYear, targetMonth - 1, clampedDay));
  baseUtc.setUTCDate(baseUtc.getUTCDate() + weeks * 7 + days);

  const startUtc = ymdToUtcDate(startYmd);
  const totalDaysOffset = Math.round((baseUtc.getTime() - startUtc.getTime()) / 86_400_000);
  const weekInfo = getIsoWeekInfo(toYmdUtc(baseUtc));

  return {
    resultDate: toYmdUtc(baseUtc),
    resultIso: baseUtc.toISOString(),
    weekday: WEEKDAY_NAMES[baseUtc.getUTCDay()],
    isoWeek: weekInfo.isoWeek,
    isoYear: weekInfo.isoYear,
    dayOfYear: weekInfo.dayOfYear,
    totalDaysOffset
  };
}

export interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalHours: number;
  totalMinutes: number;
  birthWeekday: string;
  nextBirthdayDate: string;
  daysUntilNextBirthday: number;
}

export function calculateAge(birthYmd: string, asOfYmd: string): AgeResult {
  const birth = parseDateYmd(birthYmd);
  const asOf = parseDateYmd(asOfYmd);
  const birthUtc = ymdToUtcDate(birthYmd);
  const asOfUtc = ymdToUtcDate(asOfYmd);

  if (birthUtc.getTime() > asOfUtc.getTime()) {
    throw new Error('Birth date cannot be after the target reference date.');
  }

  let years = asOf.year - birth.year;
  let months = asOf.month - birth.month;
  let days = asOf.day - birth.day;

  if (days < 0) {
    months -= 1;
    const prevMonth = asOf.month === 1 ? 12 : asOf.month - 1;
    const prevMonthYear = asOf.month === 1 ? asOf.year - 1 : asOf.year;
    days += daysInMonth(prevMonthYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalDays = Math.round((asOfUtc.getTime() - birthUtc.getTime()) / 86_400_000);

  let nextBdayYear = asOf.year;
  const makeBday = (yr: number): Date => {
    const bDay = birth.month === 2 && birth.day === 29 && !isLeapYear(yr) ? 28 : birth.day;
    return new Date(Date.UTC(yr, birth.month - 1, bDay));
  };
  let nextBdayUtc = makeBday(nextBdayYear);
  if (nextBdayUtc.getTime() <= asOfUtc.getTime()) {
    nextBdayYear += 1;
    nextBdayUtc = makeBday(nextBdayYear);
  }

  const daysUntilNextBirthday = Math.round(
    (nextBdayUtc.getTime() - asOfUtc.getTime()) / 86_400_000
  );

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks: Math.floor(totalDays / 7),
    totalHours: totalDays * 24,
    totalMinutes: totalDays * 1440,
    birthWeekday: WEEKDAY_NAMES[birthUtc.getUTCDay()],
    nextBirthdayDate: toYmdUtc(nextBdayUtc),
    daysUntilNextBirthday
  };
}

export interface DateDifferenceResult {
  direction: 'forward' | 'backward' | 'same';
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  remainderDays: number;
  totalHours: number;
  totalMinutes: number;
  totalSeconds: number;
  weekdaysCount: number;
  weekendDaysCount: number;
}

export function calculateDateDifference(startYmd: string, endYmd: string): DateDifferenceResult {
  const startUtc = ymdToUtcDate(startYmd);
  const endUtc = ymdToUtcDate(endYmd);
  const diffMs = endUtc.getTime() - startUtc.getTime();
  const direction: DateDifferenceResult['direction'] =
    diffMs > 0 ? 'forward' : diffMs < 0 ? 'backward' : 'same';

  const earlierYmd = diffMs >= 0 ? startYmd : endYmd;
  const laterYmd = diffMs >= 0 ? endYmd : startYmd;
  const e = parseDateYmd(earlierYmd);
  const l = parseDateYmd(laterYmd);

  let years = l.year - e.year;
  let months = l.month - e.month;
  let days = l.day - e.day;

  if (days < 0) {
    months -= 1;
    const prevMonth = l.month === 1 ? 12 : l.month - 1;
    const prevMonthYear = l.month === 1 ? l.year - 1 : l.year;
    days += daysInMonth(prevMonthYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalDays = Math.round(Math.abs(diffMs) / 86_400_000);
  const totalWeeks = Math.floor(totalDays / 7);
  const remainderDays = totalDays % 7;

  // Compute weekday/weekend counts mathematically without slow long-range loops
  const startDow = ymdToUtcDate(earlierYmd).getUTCDay();
  const fullWeeks = Math.floor(totalDays / 7);
  let weekendDaysCount = fullWeeks * 2;
  let weekdaysCount = fullWeeks * 5;
  for (let i = 0; i < totalDays % 7; i++) {
    const dow = (startDow + i) % 7;
    if (dow === 0 || dow === 6) weekendDaysCount += 1;
    else weekdaysCount += 1;
  }

  return {
    direction,
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    remainderDays,
    totalHours: totalDays * 24,
    totalMinutes: totalDays * 1440,
    totalSeconds: totalDays * 86400,
    weekdaysCount,
    weekendDaysCount
  };
}

export interface WorkingDaysResult {
  workingDays: number;
  totalCalendarDays: number;
  weekendDays: number;
  holidayDaysExcluded: number;
  matchedHolidays: string[];
}

export function calculateWorkingDays(
  startYmd: string,
  endYmd: string,
  options?: {
    weekendDays?: number[]; // 0=Sun..6=Sat, default [0, 6]
    holidays?: string[];
    includeEndDate?: boolean;
  }
): WorkingDaysResult {
  const startUtc = ymdToUtcDate(startYmd);
  const endUtc = ymdToUtcDate(endYmd);
  const earlier = startUtc.getTime() <= endUtc.getTime() ? startUtc : endUtc;
  const later = startUtc.getTime() <= endUtc.getTime() ? endUtc : startUtc;

  const weekendSet = new Set(options?.weekendDays ?? [0, 6]);
  const includeEndDate = options?.includeEndDate ?? true;

  const holidaySet = new Set<string>();
  for (const h of options?.holidays ?? []) {
    const trimmed = h.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      holidaySet.add(trimmed);
    }
  }

  const totalCalendarDays =
    Math.round((later.getTime() - earlier.getTime()) / 86_400_000) + (includeEndDate ? 1 : 0);

  if (totalCalendarDays <= 0) {
    return {
      workingDays: 0,
      totalCalendarDays: 0,
      weekendDays: 0,
      holidayDaysExcluded: 0,
      matchedHolidays: []
    };
  }

  const startDow = earlier.getUTCDay();
  const fullWeeks = Math.floor(totalCalendarDays / 7);
  let weekendDays = fullWeeks * weekendSet.size;
  for (let i = 0; i < totalCalendarDays % 7; i++) {
    if (weekendSet.has((startDow + i) % 7)) {
      weekendDays += 1;
    }
  }

  const earlierMs = earlier.getTime();
  const limitMs = later.getTime() + (includeEndDate ? 0 : -86_400_000);
  const matchedHolidays: string[] = [];

  for (const h of holidaySet) {
    const hUtc = ymdToUtcDate(h);
    const ms = hUtc.getTime();
    if (ms >= earlierMs && ms <= limitMs && !weekendSet.has(hUtc.getUTCDay())) {
      matchedHolidays.push(h);
    }
  }
  matchedHolidays.sort();

  const workingDays = Math.max(0, totalCalendarDays - weekendDays - matchedHolidays.length);

  return {
    workingDays,
    totalCalendarDays,
    weekendDays,
    holidayDaysExcluded: matchedHolidays.length,
    matchedHolidays
  };
}

export interface IsoWeekInfo {
  date: string;
  isoWeek: number;
  isoYear: number;
  isoWeekday: number; // 1=Mon..7=Sun
  weekdayName: string;
  dayOfYear: number;
  daysInYear: number;
  quarter: number;
  leapYear: boolean;
  weekStart: string;
  weekEnd: string;
  weeksInIsoYear: number;
}

export function getIsoWeeksInYear(isoYear: number): number {
  const jan1 = new Date(Date.UTC(isoYear, 0, 1)).getUTCDay();
  const dec31 = new Date(Date.UTC(isoYear, 11, 31)).getUTCDay();
  // ISO year has 53 weeks if Jan 1 or Dec 31 is Thursday (4)
  return jan1 === 4 || dec31 === 4 ? 53 : 52;
}

export function getIsoWeekInfo(ymd: string): IsoWeekInfo {
  const { year, month, day } = parseDateYmd(ymd);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const isoWeekday = utc.getUTCDay() === 0 ? 7 : utc.getUTCDay();

  // Move to Thursday of current ISO week
  const thursday = new Date(utc.getTime());
  thursday.setUTCDate(utc.getUTCDate() + (4 - isoWeekday));
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);

  const calYearStart = new Date(Date.UTC(year, 0, 1));
  const dayOfYear = Math.floor((utc.getTime() - calYearStart.getTime()) / 86_400_000) + 1;

  const weekStart = new Date(utc.getTime());
  weekStart.setUTCDate(utc.getUTCDate() - (isoWeekday - 1));
  const weekEnd = new Date(weekStart.getTime());
  weekEnd.setUTCDate(weekStart.getUTCDate() + 6);

  return {
    date: ymd,
    isoWeek,
    isoYear,
    isoWeekday,
    weekdayName: WEEKDAY_NAMES[utc.getUTCDay()],
    dayOfYear,
    daysInYear: isLeapYear(year) ? 366 : 365,
    quarter: Math.floor((month - 1) / 3) + 1,
    leapYear: isLeapYear(year),
    weekStart: toYmdUtc(weekStart),
    weekEnd: toYmdUtc(weekEnd),
    weeksInIsoYear: getIsoWeeksInYear(isoYear)
  };
}

export interface Iso8601Result {
  utcIso: string;
  utcNoMs: string;
  utcBasic: string;
  localOffsetIso: string;
  dateOnly: string;
  timeOnlyUtc: string;
  weekDate: string;
  ordinalDate: string;
  rfc2822: string;
  unixSeconds: number;
  unixMilliseconds: number;
}

export function formatIso8601(input: Date | string): Iso8601Result {
  const d = typeof input === 'string' ? parseFlexibleDateTime(input) : input;
  if (!Number.isFinite(d.getTime())) {
    throw new Error('Invalid date provided.');
  }

  const utcIso = d.toISOString();
  const utcNoMs = utcIso.replace(/\.\d{3}Z$/, 'Z');
  const utcBasic = utcNoMs.replace(/[-:]/g, '');

  const offsetMin = -d.getTimezoneOffset();
  const offsetSign = offsetMin >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMin);
  const offsetStr = `${offsetSign}${pad2(Math.floor(absOffset / 60))}:${pad2(absOffset % 60)}`;

  const localOffsetIso = `${pad4(d.getFullYear())}-${pad2(d.getMonth() + 1)}-${pad2(
    d.getDate()
  )}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}${offsetStr}`;

  const dateOnly = toYmdUtc(d);
  const timeOnlyUtc = utcNoMs.slice(11, 19);
  const weekInfo = getIsoWeekInfo(dateOnly);
  const weekDate = `${weekInfo.isoYear}-W${pad2(weekInfo.isoWeek)}-${weekInfo.isoWeekday}`;
  const ordinalDate = `${d.getUTCFullYear()}-${String(weekInfo.dayOfYear).padStart(3, '0')}`;

  return {
    utcIso,
    utcNoMs,
    utcBasic,
    localOffsetIso,
    dateOnly,
    timeOnlyUtc,
    weekDate,
    ordinalDate,
    rfc2822: d.toUTCString(),
    unixSeconds: Math.floor(d.getTime() / 1000),
    unixMilliseconds: d.getTime()
  };
}

export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds' | 'microseconds' | 'nanoseconds';

export interface UnixTimestampResult {
  detectedUnit: Exclude<TimestampUnit, 'auto'>;
  seconds: number;
  milliseconds: number;
  microseconds: string;
  nanoseconds: string;
  utcIso: string;
  utcFormatted: string;
  localFormatted: string;
  relative: string;
}

export function convertUnixTimestamp(
  rawValue: string,
  unit: TimestampUnit = 'auto',
  referenceNowMs = Date.now()
): UnixTimestampResult {
  const trimmed = rawValue.trim();
  if (!trimmed) throw new Error('Enter a Unix timestamp or ISO date.');

  let ms: number;
  let detectedUnit: Exclude<TimestampUnit, 'auto'> = 'seconds';

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) throw new Error('Timestamp must be a finite number.');

    if (unit === 'auto') {
      const abs = Math.abs(num);
      if (abs >= 1e17) detectedUnit = 'nanoseconds';
      else if (abs >= 1e14) detectedUnit = 'microseconds';
      else if (abs >= 1e11) detectedUnit = 'milliseconds';
      else detectedUnit = 'seconds';
    } else {
      detectedUnit = unit;
    }

    if (detectedUnit === 'seconds') ms = num * 1000;
    else if (detectedUnit === 'milliseconds') ms = num;
    else if (detectedUnit === 'microseconds') ms = num / 1000;
    else ms = num / 1_000_000;
  } else {
    const parsed = new Date(trimmed);
    if (!Number.isFinite(parsed.getTime())) {
      throw new Error('Invalid timestamp or date string.');
    }
    ms = parsed.getTime();
    detectedUnit = 'milliseconds';
  }

  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) {
    throw new Error('Timestamp falls outside valid JavaScript Date range.');
  }

  const utcFormatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    dateStyle: 'full',
    timeStyle: 'long'
  }).format(d);

  const localFormatted = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeStyle: 'long'
  }).format(d);

  const rel = formatRelativeTime(d.getTime(), referenceNowMs, 'en');

  return {
    detectedUnit,
    seconds: Math.floor(ms / 1000),
    milliseconds: Math.round(ms),
    microseconds: `${Math.round(ms) * 1000}`,
    nanoseconds: `${BigInt(Math.round(ms)) * 1_000_000n}`,
    utcIso: d.toISOString(),
    utcFormatted,
    localFormatted,
    relative: rel.primary
  };
}

export interface RelativeTimeResult {
  primary: string;
  short: string;
  narrow: string;
  direction: 'past' | 'future' | 'now';
  diffSeconds: number;
  breakdown: string;
}

export function formatRelativeTime(
  targetMs: number,
  referenceMs = Date.now(),
  locale = 'en'
): RelativeTimeResult {
  const diffMs = targetMs - referenceMs;
  const diffSeconds = Math.round(diffMs / 1000);
  const absSeconds = Math.abs(diffSeconds);

  const rtfLong = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'long' });
  const rtfShort = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  const rtfNarrow = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });

  let value: number;
  let unit: Intl.RelativeTimeFormatUnit;

  if (absSeconds < 60) {
    value = diffSeconds;
    unit = 'second';
  } else if (absSeconds < 3600) {
    value = Math.round(diffSeconds / 60);
    unit = 'minute';
  } else if (absSeconds < 86400) {
    value = Math.round(diffSeconds / 3600);
    unit = 'hour';
  } else if (absSeconds < 86400 * 30) {
    value = Math.round(diffSeconds / 86400);
    unit = 'day';
  } else if (absSeconds < 86400 * 365) {
    value = Math.round(diffSeconds / (86400 * 30));
    unit = 'month';
  } else {
    value = Math.round(diffSeconds / (86400 * 365));
    unit = 'year';
  }

  const days = Math.floor(absSeconds / 86400);
  const hours = Math.floor((absSeconds % 86400) / 3600);
  const mins = Math.floor((absSeconds % 3600) / 60);
  const secs = absSeconds % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (mins) parts.push(`${mins}m`);
  if (secs || parts.length === 0) parts.push(`${secs}s`);

  return {
    primary: rtfLong.format(value, unit),
    short: rtfShort.format(value, unit),
    narrow: rtfNarrow.format(value, unit),
    direction: diffSeconds === 0 ? 'now' : diffSeconds > 0 ? 'future' : 'past',
    diffSeconds,
    breakdown: parts.join(' ')
  };
}

export interface TimeArithmeticResult {
  totalSeconds: number;
  sign: '' | '-';
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formattedHms: string;
  formattedDaysHms: string;
  decimalHours: number;
}

export function parseHmsDuration(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const neg = trimmed.startsWith('-');
  const clean = trimmed.replace(/^[+-]/, '');
  const parts = clean.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error('Time must use HH:MM:SS, MM:SS, or numeric seconds.');
  }
  let secs = 0;
  if (parts.length === 1) secs = parts[0];
  else if (parts.length === 2) secs = parts[0] * 3600 + parts[1] * 60;
  else if (parts.length === 3) secs = parts[0] * 3600 + parts[1] * 60 + parts[2];
  else throw new Error('Too many colon-separated segments in time.');
  return Math.round(secs) * (neg ? -1 : 1);
}

export function formatSecondsBreakdown(totalSeconds: number): TimeArithmeticResult {
  const rounded = Math.round(totalSeconds);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const totalHours = Math.floor(abs / 3600);
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = abs % 60;

  return {
    totalSeconds: rounded,
    sign,
    days,
    hours,
    minutes,
    seconds,
    formattedHms: `${sign}${String(totalHours).padStart(2, '0')}:${pad2(minutes)}:${pad2(seconds)}`,
    formattedDaysHms:
      days > 0
        ? `${sign}${days}d ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
        : `${sign}${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`,
    decimalHours: rounded / 3600
  };
}

export function calculateTimeArithmetic(
  entries: Array<{ op: 'add' | 'sub'; value: string }>
): TimeArithmeticResult {
  let total = 0;
  for (const entry of entries) {
    const secs = parseHmsDuration(entry.value);
    total += entry.op === 'sub' ? -secs : secs;
  }
  return formatSecondsBreakdown(total);
}

export interface DurationCalcResult {
  totalMs: number;
  totalSeconds: number;
  totalMinutes: number;
  totalHours: number;
  totalDays: number;
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formattedHms: string;
}

export function calculateDurationBetween(startIso: string, endIso: string): DurationCalcResult {
  const start = parseFlexibleDateTime(startIso);
  const end = parseFlexibleDateTime(endIso);
  const totalMs = Math.abs(end.getTime() - start.getTime());
  const totalSeconds = Math.floor(totalMs / 1000);
  const weeks = Math.floor(totalSeconds / (7 * 86400));
  const days = Math.floor((totalSeconds % (7 * 86400)) / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const totalHoursInt = Math.floor(totalSeconds / 3600);

  return {
    totalMs,
    totalSeconds,
    totalMinutes: totalMs / 60_000,
    totalHours: totalMs / 3_600_000,
    totalDays: totalMs / 86_400_000,
    weeks,
    days,
    hours,
    minutes,
    seconds,
    formattedHms: `${String(totalHoursInt).padStart(2, '0')}:${pad2(minutes)}:${pad2(seconds)}`
  };
}

export const CURATED_TIMEZONES: readonly string[] = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Warsaw',
  'Europe/Moscow',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland'
] as const;

export function getSupportedTimezones(): string[] {
  const intlWithSupported = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[];
  };
  if (typeof intlWithSupported.supportedValuesOf === 'function') {
    try {
      const list = intlWithSupported.supportedValuesOf('timeZone');
      if (Array.isArray(list) && list.length > 0) {
        return list.includes('UTC') ? list : ['UTC', ...list];
      }
    } catch {
      // Fallback to curated list
    }
  }
  return [...CURATED_TIMEZONES];
}

function getZoneParts(date: Date, timeZone: string) {
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const map: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second)
  };
}

export function getTimezoneOffsetMinutes(date: Date, timeZone: string): number {
  const p = getZoneParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const cleanUtc = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - cleanUtc) / 60_000);
}

export function formatOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  return `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

/**
 * Converts a wall-clock datetime string (`YYYY-MM-DDTHH:mm` or `YYYY-MM-DD HH:mm:ss`)
 * interpreted in `fromTimeZone` into an exact UTC Date, iteratively handling DST boundaries.
 */
export function wallClockInTimezoneToUtc(wallClock: string, fromTimeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    wallClock.trim()
  );
  if (!match) {
    return parseFlexibleDateTime(wallClock);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? '0');

  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let guessMs = targetAsUtcMs;
  for (let i = 0; i < 3; i++) {
    const offsetMin = getTimezoneOffsetMinutes(new Date(guessMs), fromTimeZone);
    const nextMs = targetAsUtcMs - offsetMin * 60_000;
    if (nextMs === guessMs) break;
    guessMs = nextMs;
  }
  return new Date(guessMs);
}

export interface TimezoneConversionResult {
  utcIso: string;
  fromFormatted: string;
  toFormatted: string;
  toDateOnly: string;
  toTime24: string;
  fromOffsetLabel: string;
  toOffsetLabel: string;
  hourDifference: number;
  toZoneShortName: string;
}

export function convertTimezone(
  wallClockOrIso: string,
  fromTimeZone: string,
  toTimeZone: string
): TimezoneConversionResult {
  const instant = wallClockInTimezoneToUtc(wallClockOrIso, fromTimeZone);

  const fmtFull = (tz: string) =>
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(instant);

  const toParts = getZoneParts(instant, toTimeZone);
  const fromOffset = getTimezoneOffsetMinutes(instant, fromTimeZone);
  const toOffset = getTimezoneOffsetMinutes(instant, toTimeZone);

  let toZoneShortName = toTimeZone;
  try {
    const tzNamePart = new Intl.DateTimeFormat('en-US', {
      timeZone: toTimeZone,
      timeZoneName: 'short'
    })
      .formatToParts(instant)
      .find((p) => p.type === 'timeZoneName');
    if (tzNamePart?.value) toZoneShortName = tzNamePart.value;
  } catch {
    // Keep zone ID
  }

  return {
    utcIso: instant.toISOString(),
    fromFormatted: fmtFull(fromTimeZone),
    toFormatted: fmtFull(toTimeZone),
    toDateOnly: `${pad4(toParts.year)}-${pad2(toParts.month)}-${pad2(toParts.day)}`,
    toTime24: `${pad2(toParts.hour)}:${pad2(toParts.minute)}:${pad2(toParts.second)}`,
    fromOffsetLabel: formatOffsetLabel(fromOffset),
    toOffsetLabel: formatOffsetLabel(toOffset),
    hourDifference: (toOffset - fromOffset) / 60,
    toZoneShortName
  };
}

export interface WorldClockEntry {
  timeZone: string;
  city: string;
  time24: string;
  time12: string;
  dateLabel: string;
  offsetLabel: string;
  isDaytime: boolean;
}

export function getWorldClockSnapshot(
  timeZones: readonly string[],
  now = new Date()
): WorldClockEntry[] {
  return timeZones.map((tz) => {
    const parts = getZoneParts(now, tz);
    const offsetMin = getTimezoneOffsetMinutes(now, tz);
    const time12 = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(now);
    const dateLabel = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      month: 'short',
      day: '2-digit'
    }).format(now);
    const city = (tz.split('/').pop() ?? tz).replace(/_/g, ' ');
    return {
      timeZone: tz,
      city,
      time24: `${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`,
      time12,
      dateLabel,
      offsetLabel: formatOffsetLabel(offsetMin),
      isDaytime: parts.hour >= 6 && parts.hour < 19
    };
  });
}

// ============================================================================
// 2. TIMERS & WEB AUDIO CHIME
// ============================================================================

export function formatStopwatchMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safe / 3_600_000);
  const mins = Math.floor((safe % 3_600_000) / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  if (hours > 0) {
    return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}.${pad2(centis)}`;
  }
  return `${pad2(mins)}:${pad2(secs)}.${pad2(centis)}`;
}

export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function playWebAudioChime(): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.46);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1200);
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// 3. QR CODES & BARCODES
// ============================================================================

export type QrErrorLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrRenderOptions {
  errorCorrectionLevel?: QrErrorLevel;
  margin?: number;
  width?: number;
  darkColor?: string;
  lightColor?: string;
}

export interface QrRenderResult {
  svg: string;
  pngDataUrl: string;
  payloadLength: number;
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiQrPayload(params: {
  ssid: string;
  password: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}): string {
  const ssid = escapeWifiField(params.ssid.trim());
  const enc = params.encryption;
  const pwd = enc === 'nopass' ? '' : escapeWifiField(params.password);
  const hiddenPart = params.hidden ? 'H:true;' : '';
  return `WIFI:T:${enc};S:${ssid};P:${pwd};${hiddenPart};`;
}

export function buildVcardPayload(params: {
  firstName: string;
  lastName: string;
  organization?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
}): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${params.lastName.trim()};${params.firstName.trim()};;;`,
    `FN:${`${params.firstName.trim()} ${params.lastName.trim()}`.trim()}`
  ];
  if (params.organization?.trim()) lines.push(`ORG:${params.organization.trim()}`);
  if (params.title?.trim()) lines.push(`TITLE:${params.title.trim()}`);
  if (params.phone?.trim()) lines.push(`TEL;TYPE=CELL:${params.phone.trim()}`);
  if (params.email?.trim()) lines.push(`EMAIL:${params.email.trim()}`);
  if (params.website?.trim()) lines.push(`URL:${params.website.trim()}`);
  if (params.address?.trim()) lines.push(`ADR:;;${params.address.trim()};;;;`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export async function generateQrOutputs(
  text: string,
  options?: QrRenderOptions
): Promise<QrRenderResult> {
  if (!text) {
    throw new Error('Enter content to encode in the QR code.');
  }
  const color = {
    dark: options?.darkColor ?? '#111111',
    light: options?.lightColor ?? '#ffffff'
  };
  const margin = options?.margin ?? 2;
  const errorCorrectionLevel = options?.errorCorrectionLevel ?? 'M';
  const width = options?.width ?? 320;

  const svg = await QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel,
    margin,
    width,
    color
  });

  const pngDataUrl = await QRCode.toDataURL(text, {
    type: 'image/png',
    errorCorrectionLevel,
    margin,
    width,
    color
  });

  return {
    svg,
    pngDataUrl,
    payloadLength: text.length
  };
}

export interface QrDecodeResult {
  data: string;
  version: number;
  binaryLength: number;
}

export function decodeQrFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number
): QrDecodeResult | null {
  const decoded = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  if (!decoded) return null;
  return {
    data: decoded.data,
    version: decoded.version,
    binaryLength: decoded.binaryData.length
  };
}

export function computeEan13CheckDigit(digits12: string): string {
  if (!/^\d{12}$/.test(digits12)) {
    throw new Error('EAN-13 requires 12 base digits (or 13 digits with valid check digit).');
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function computeEan8CheckDigit(digits7: string): string {
  if (!/^\d{7}$/.test(digits7)) {
    throw new Error('EAN-8 requires 7 base digits (or 8 digits with valid check digit).');
  }
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    sum += Number(digits7[i]) * (i % 2 === 0 ? 3 : 1);
  }
  return String((10 - (sum % 10)) % 10);
}

export function computeUpcACheckDigit(digits11: string): string {
  if (!/^\d{11}$/.test(digits11)) {
    throw new Error('UPC-A requires 11 base digits (or 12 digits with valid check digit).');
  }
  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < 11; i++) {
    if (i % 2 === 0) oddSum += Number(digits11[i]);
    else evenSum += Number(digits11[i]);
  }
  return String((10 - ((oddSum * 3 + evenSum) % 10)) % 10);
}

export type SupportedBarcodeFormat =
  | 'CODE128'
  | 'CODE39'
  | 'ITF'
  | 'MSI'
  | 'EAN13'
  | 'EAN8'
  | 'UPC';

export interface BarcodeRenderResult {
  svg: string;
  normalizedValue: string;
  checkDigit: string | null;
  format: SupportedBarcodeFormat;
}

export function normalizeBarcodeInput(
  value: string,
  format: SupportedBarcodeFormat
): { normalizedValue: string; checkDigit: string | null } {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Enter a barcode value.');
  }

  if (format === 'EAN13') {
    const digits = trimmed.replace(/\s+/g, '');
    if (/^\d{12}$/.test(digits)) {
      const cd = computeEan13CheckDigit(digits);
      return { normalizedValue: `${digits}${cd}`, checkDigit: cd };
    }
    if (/^\d{13}$/.test(digits)) {
      const expected = computeEan13CheckDigit(digits.slice(0, 12));
      if (digits[12] !== expected) {
        throw new Error(`Invalid EAN-13 check digit (expected ${expected}, got ${digits[12]}).`);
      }
      return { normalizedValue: digits, checkDigit: expected };
    }
    throw new Error('EAN-13 requires 12 or 13 numeric digits.');
  }

  if (format === 'EAN8') {
    const digits = trimmed.replace(/\s+/g, '');
    if (/^\d{7}$/.test(digits)) {
      const cd = computeEan8CheckDigit(digits);
      return { normalizedValue: `${digits}${cd}`, checkDigit: cd };
    }
    if (/^\d{8}$/.test(digits)) {
      const expected = computeEan8CheckDigit(digits.slice(0, 7));
      if (digits[7] !== expected) {
        throw new Error(`Invalid EAN-8 check digit (expected ${expected}, got ${digits[7]}).`);
      }
      return { normalizedValue: digits, checkDigit: expected };
    }
    throw new Error('EAN-8 requires 7 or 8 numeric digits.');
  }

  if (format === 'UPC') {
    const digits = trimmed.replace(/\s+/g, '');
    if (/^\d{11}$/.test(digits)) {
      const cd = computeUpcACheckDigit(digits);
      return { normalizedValue: `${digits}${cd}`, checkDigit: cd };
    }
    if (/^\d{12}$/.test(digits)) {
      const expected = computeUpcACheckDigit(digits.slice(0, 11));
      if (digits[11] !== expected) {
        throw new Error(`Invalid UPC-A check digit (expected ${expected}, got ${digits[11]}).`);
      }
      return { normalizedValue: digits, checkDigit: expected };
    }
    throw new Error('UPC-A requires 11 or 12 numeric digits.');
  }

  if (format === 'ITF') {
    if (!/^\d+$/.test(trimmed) || trimmed.length % 2 !== 0) {
      throw new Error('ITF requires an even number of numeric digits.');
    }
  } else if (format === 'MSI') {
    if (!/^\d+$/.test(trimmed)) {
      throw new Error('MSI requires numeric digits only.');
    }
  } else if (format === 'CODE39') {
    if (!/^[0-9A-Z\-. $/+%]+$/.test(trimmed)) {
      throw new Error('CODE39 supports uppercase 0-9, A-Z, space, and - . $ / + %.');
    }
  }

  return { normalizedValue: trimmed, checkDigit: null };
}

export function renderBarcodeSvg(
  value: string,
  format: SupportedBarcodeFormat,
  options?: {
    width?: number;
    height?: number;
    displayValue?: boolean;
    lineColor?: string;
    background?: string;
    margin?: number;
  }
): BarcodeRenderResult {
  const { normalizedValue, checkDigit } = normalizeBarcodeInput(value, format);
  if (typeof document === 'undefined') {
    throw new Error('DOM SVG rendering requires a browser or jsdom environment.');
  }
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  let valid = true;
  JsBarcode(svgEl, normalizedValue, {
    format,
    width: options?.width ?? 2,
    height: options?.height ?? 90,
    displayValue: options?.displayValue ?? true,
    lineColor: options?.lineColor ?? '#111111',
    background: options?.background ?? '#ffffff',
    margin: options?.margin ?? 10,
    valid: (isOk) => {
      valid = isOk;
    }
  });
  if (!valid) {
    throw new Error(`Invalid value "${normalizedValue}" for ${format} barcode.`);
  }
  if (!svgEl.getAttribute('xmlns')) {
    svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const svg = new XMLSerializer().serializeToString(svgEl);
  return {
    svg,
    normalizedValue,
    checkDigit,
    format
  };
}

// ============================================================================
// 4. CSPRNG RANDOMIZERS (crypto.getRandomValues)
// ============================================================================

export function cryptoRandomFloat(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 4_294_967_296;
}

export function cryptoRandomInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  const span = hi - lo + 1;
  if (span <= 0) throw new Error('Invalid integer bounds.');
  if (span === 1) return lo;
  const maxValid = Math.floor(4_294_967_296 / span) * span;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxValid) {
      return lo + (buf[0] % span);
    }
  }
}

export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(0, i);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export interface DiceRollResult {
  expression: string;
  count: number;
  sides: number;
  modifier: number;
  rolls: number[];
  subtotal: number;
  total: number;
  minPossible: number;
  maxPossible: number;
}

export function rollDiceExpression(expression: string): DiceRollResult {
  const clean = expression.trim().toLowerCase().replace(/\s+/g, '');
  const match = /^(\d*)d(\d+)([+-]\d+)?$/.exec(clean);
  if (!match) {
    throw new Error('Use dice notation like 2d6, d20, or 3d8+4.');
  }
  const count = match[1] ? Number(match[1]) : 1;
  const sides = Number(match[2]);
  const modifier = match[3] ? Number(match[3]) : 0;
  if (count < 1 || count > 200) throw new Error('Dice count must be between 1 and 200.');
  if (sides < 2 || sides > 10000) throw new Error('Dice sides must be between 2 and 10,000.');

  const rolls: number[] = [];
  let subtotal = 0;
  for (let i = 0; i < count; i++) {
    const r = cryptoRandomInt(1, sides);
    rolls.push(r);
    subtotal += r;
  }

  return {
    expression: `${count}d${sides}${modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : `${modifier}`}`,
    count,
    sides,
    modifier,
    rolls,
    subtotal,
    total: subtotal + modifier,
    minPossible: count + modifier,
    maxPossible: count * sides + modifier
  };
}

export function generateRandomNumbers(options: {
  min: number;
  max: number;
  count: number;
  allowDuplicates: boolean;
  decimals: number;
  sortOrder?: 'none' | 'asc' | 'desc';
}): number[] {
  const { min, max, count, allowDuplicates, decimals, sortOrder = 'none' } = options;
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    throw new Error('Minimum and maximum must be finite numbers.');
  }
  if (count < 1 || count > 500) {
    throw new Error('Count must be between 1 and 500.');
  }
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);

  let results: number[] = [];

  if (decimals <= 0) {
    const intLo = Math.ceil(lo);
    const intHi = Math.floor(hi);
    if (intLo > intHi) throw new Error('No integers exist inside that range.');
    const available = intHi - intLo + 1;
    if (!allowDuplicates && count > available) {
      throw new Error(`Cannot pick ${count} unique integers from ${available} values.`);
    }
    if (allowDuplicates) {
      for (let i = 0; i < count; i++) results.push(cryptoRandomInt(intLo, intHi));
    } else if (available <= 5000) {
      const pool = Array.from({ length: available }, (_, i) => intLo + i);
      results = cryptoShuffle(pool).slice(0, count);
    } else {
      const seen = new Set<number>();
      while (seen.size < count) {
        seen.add(cryptoRandomInt(intLo, intHi));
      }
      results = Array.from(seen);
    }
  } else {
    const factor = 10 ** Math.min(6, decimals);
    const seen = new Set<number>();
    let guard = 0;
    while (results.length < count && guard < count * 25) {
      guard += 1;
      const val = Math.round((lo + cryptoRandomFloat() * (hi - lo)) * factor) / factor;
      if (allowDuplicates || !seen.has(val)) {
        seen.add(val);
        results.push(val);
      }
    }
  }

  if (sortOrder === 'asc') results.sort((a, b) => a - b);
  else if (sortOrder === 'desc') results.sort((a, b) => b - a);
  return results;
}

export function pickRandomItems(
  items: readonly string[],
  count: number,
  allowDuplicates = false
): string[] {
  const clean = items.map((s) => s.trim()).filter(Boolean);
  if (clean.length === 0) throw new Error('Provide at least one item to pick from.');
  if (count < 1 || count > 200) throw new Error('Pick count must be between 1 and 200.');
  if (!allowDuplicates && count > clean.length) {
    throw new Error(`Cannot pick ${count} unique items from ${clean.length} candidates.`);
  }
  if (!allowDuplicates) {
    return cryptoShuffle(clean).slice(0, count);
  }
  const picked: string[] = [];
  for (let i = 0; i < count; i++) {
    picked.push(clean[cryptoRandomInt(0, clean.length - 1)]);
  }
  return picked;
}

const FIRST_NAMES_NEUTRAL = [
  'Avery', 'Rowan', 'Quinn', 'Jordan', 'Sage', 'Kai', 'Morgan', 'Ellis', 'Dakota', 'Reese',
  'Taylor', 'Devon', 'Phoenix', 'River', 'Skyler', 'Emerson', 'Finley', 'Hayden', 'Remy', 'Blake'
] as const;

const FIRST_NAMES_FEM = [
  'Elena', 'Maya', 'Clara', 'Nadia', 'Priya', 'Sofia', 'Amina', 'Hana', 'Zoe', 'Camille',
  'Freya', 'Lydia', 'Nora', 'Tessa', 'Yuna', 'Aria', 'Ines', 'Meera', 'Sienna', 'Vera'
] as const;

const FIRST_NAMES_MASC = [
  'Liam', 'Mateo', 'Arjun', 'Noah', 'Soren', 'Kieran', 'Lucas', 'Tariq', 'Elias', 'Rafael',
  'Julian', 'Darius', 'Henrik', 'Milo', 'Omar', 'Theo', 'Victor', 'Caleb', 'Kenji', 'Gideon'
] as const;

const LAST_NAMES = [
  'Vance', 'Patel', 'Lindqvist', 'Morales', 'Nakamura', 'Okafor', 'Bennett', 'Kowalski',
  'Mercer', 'Chen', 'Alvarez', 'Haddad', 'Sato', 'Keller', 'Sterling', 'Bhatia',
  'Fontaine', 'Reyes', 'Gallagher', 'Mendez', 'Solis', 'Takahashi', 'Novak', 'Castellano'
] as const;

export type NameStyle = 'any' | 'neutral' | 'feminine' | 'masculine';

export function generateRandomNames(options: {
  count: number;
  style?: NameStyle;
  includeLastName?: boolean;
  includeHandle?: boolean;
}): Array<{ fullName: string; handle?: string }> {
  const { count, style = 'any', includeLastName = true, includeHandle = false } = options;
  if (count < 1 || count > 100) throw new Error('Count must be between 1 and 100.');

  const pool =
    style === 'neutral'
      ? [...FIRST_NAMES_NEUTRAL]
      : style === 'feminine'
        ? [...FIRST_NAMES_FEM]
        : style === 'masculine'
          ? [...FIRST_NAMES_MASC]
          : [...FIRST_NAMES_NEUTRAL, ...FIRST_NAMES_FEM, ...FIRST_NAMES_MASC];

  const results: Array<{ fullName: string; handle?: string }> = [];
  for (let i = 0; i < count; i++) {
    const first = pool[cryptoRandomInt(0, pool.length - 1)];
    const last = LAST_NAMES[cryptoRandomInt(0, LAST_NAMES.length - 1)];
    const fullName = includeLastName ? `${first} ${last}` : first;
    const suffix = cryptoRandomInt(10, 999);
    const handle = includeHandle
      ? `@${first.toLowerCase()}${includeLastName ? `.${last.toLowerCase()}` : ''}${suffix}`
      : undefined;
    results.push({ fullName, handle });
  }
  return results;
}

export type ColorHarmonyMode = 'random' | 'pastel' | 'vibrant' | 'dark' | 'monochrome';

export interface RandomColorItem {
  hex: string;
  rgb: string;
  hsl: string;
  r: number;
  g: number;
  b: number;
  h: number;
  s: number;
  l: number;
  contrastInk: '#111111' | '#ffffff';
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255)
  };
}

export function generateRandomColors(
  count = 5,
  mode: ColorHarmonyMode = 'random'
): RandomColorItem[] {
  const safeCount = Math.max(1, Math.min(24, count));
  const baseHue = cryptoRandomInt(0, 359);
  const colors: RandomColorItem[] = [];

  for (let i = 0; i < safeCount; i++) {
    let h = cryptoRandomInt(0, 359);
    let s = cryptoRandomInt(25, 95);
    let l = cryptoRandomInt(20, 82);

    if (mode === 'pastel') {
      s = cryptoRandomInt(55, 85);
      l = cryptoRandomInt(75, 90);
    } else if (mode === 'vibrant') {
      s = cryptoRandomInt(78, 100);
      l = cryptoRandomInt(45, 62);
    } else if (mode === 'dark') {
      s = cryptoRandomInt(20, 70);
      l = cryptoRandomInt(12, 32);
    } else if (mode === 'monochrome') {
      h = baseHue;
      s = cryptoRandomInt(45, 75);
      l = Math.round(18 + (i / Math.max(1, safeCount - 1)) * 66);
    }

    const { r, g, b } = hslToRgb(h, s, l);
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    colors.push({
      hex,
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: `hsl(${h}, ${s}%, ${l}%)`,
      r,
      g,
      b,
      h,
      s,
      l,
      contrastInk: luminance > 0.58 ? '#111111' : '#ffffff'
    });
  }

  return colors;
}
