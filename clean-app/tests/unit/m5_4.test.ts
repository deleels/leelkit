import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import {
  M54_TOOL_SPECS,
  addSubtractDate,
  buildVcardPayload,
  buildWifiQrPayload,
  calculateAge,
  calculateDateDifference,
  calculateDurationBetween,
  calculateTimeArithmetic,
  calculateWorkingDays,
  computeEan13CheckDigit,
  computeEan8CheckDigit,
  computeUpcACheckDigit,
  convertTimezone,
  convertUnixTimestamp,
  cryptoRandomInt,
  formatIso8601,
  formatRelativeTime,
  formatStopwatchMs,
  formatTimerSeconds,
  generateRandomColors,
  generateRandomNames,
  generateRandomNumbers,
  getIsoWeekInfo,
  getSupportedTimezones,
  getWorldClockSnapshot,
  normalizeBarcodeInput,
  pickRandomItems,
  rollDiceExpression
} from '../../src/engines/datetime-qr-random';
import { decodeQrFromImageData, generateQrOutputs, renderBarcodeSvg } from '../../src/engines/qr-barcode';
import M54_TOOLS from '../../src/tools/utilities/batch-m5-4';

describe('M5.4 catalog completeness', () => {
  it('registers exactly 28 unique M5.4 utility tools matching engine specs', () => {
    expect(M54_TOOLS).toHaveLength(28);
    const slugs = new Set(M54_TOOLS.map((t) => t.slug));
    expect(slugs.size).toBe(28);
    for (const tool of M54_TOOLS) {
      expect(tool.category).toBe('utilities');
      expect(tool.milestone).toBe('M5.4');
      expect(M54_TOOL_SPECS[tool.slug]).toBeDefined();
    }
  });
});

describe('M5.4 Date, Time & Timezone engine', () => {
  it('adds and subtracts calendar dates accurately including month-end clamping', () => {
    const plus = addSubtractDate('2026-01-31', 'add', { months: 1 });
    expect(plus.resultDate).toBe('2026-02-28');

    const plusDays = addSubtractDate('2026-01-15', 'add', { days: 45 });
    expect(plusDays.resultDate).toBe('2026-03-01');
    expect(plusDays.totalDaysOffset).toBe(45);

    const minus = addSubtractDate('2026-03-01', 'subtract', { days: 1 });
    expect(minus.resultDate).toBe('2026-02-28');
  });

  it('calculates chronological age and leap-day birthdays', () => {
    const age = calculateAge('2000-02-29', '2026-03-01');
    expect(age.years).toBe(26);
    expect(age.months).toBe(0);
    expect(age.days).toBe(0);
    expect(age.nextBirthdayDate).toBe('2027-02-28');

    const exact = calculateAge('1995-05-20', '2026-12-07');
    expect(exact.years).toBe(31);
    expect(exact.months).toBe(6);
    expect(exact.days).toBe(17);
  });

  it('calculates date differences including weekday/weekend counts', () => {
    const diff = calculateDateDifference('2026-01-05', '2026-01-12'); // Mon -> next Mon
    expect(diff.totalDays).toBe(7);
    expect(diff.totalWeeks).toBe(1);
    expect(diff.weekdaysCount).toBe(5);
    expect(diff.weekendDaysCount).toBe(2);
  });

  it('calculates working days with configurable weekends and custom holidays', () => {
    const work = calculateWorkingDays('2026-01-01', '2026-01-10', {
      weekendDays: [0, 6],
      holidays: ['2026-01-01', '2026-01-04'], // Jan 1 is Thu (excluded), Jan 4 is Sun (already weekend)
      includeEndDate: true
    });
    expect(work.totalCalendarDays).toBe(10);
    expect(work.weekendDays).toBe(3); // Jan 3, 4, 10
    expect(work.holidayDaysExcluded).toBe(1);
    expect(work.workingDays).toBe(6);
  });

  it('computes ISO-8601 week numbers including week 53 and year boundary weeks', () => {
    const w53 = getIsoWeekInfo('2020-12-31');
    expect(w53.isoYear).toBe(2020);
    expect(w53.isoWeek).toBe(53);
    expect(w53.weeksInIsoYear).toBe(53);

    const jan1 = getIsoWeekInfo('2023-01-01'); // Sunday -> 2022-W52-7
    expect(jan1.isoYear).toBe(2022);
    expect(jan1.isoWeek).toBe(52);
    expect(jan1.isoWeekday).toBe(7);
  });

  it('formats ISO-8601 strings, unix timestamps, relative time, time math, and durations', () => {
    const iso = formatIso8601('2026-12-07T15:30:00Z');
    expect(iso.utcNoMs).toBe('2026-12-07T15:30:00Z');
    expect(iso.utcBasic).toBe('20261207T153000Z');
    expect(iso.ordinalDate).toBe('2026-341');

    const ts = convertUnixTimestamp('1765121400', 'seconds', 1765121400 * 1000);
    expect(ts.seconds).toBe(1765121400);
    expect(ts.milliseconds).toBe(1765121400000);
    expect(ts.utcIso).toBe('2025-12-07T15:30:00.000Z');

    const rel = formatRelativeTime(1000 + 3 * 86_400_000, 1000, 'en');
    expect(rel.primary).toBe('in 3 days');
    expect(rel.direction).toBe('future');

    const calc = calculateTimeArithmetic([
      { op: 'add', value: '02:30:00' },
      { op: 'add', value: '01:45:30' },
      { op: 'sub', value: '00:15:30' }
    ]);
    expect(calc.formattedHms).toBe('04:00:00');
    expect(calc.decimalHours).toBe(4);

    const dur = calculateDurationBetween('2026-12-07T09:00:00Z', '2026-12-08T17:30:00Z');
    expect(dur.formattedHms).toBe('32:30:00');
    expect(dur.days).toBe(1);
    expect(dur.hours).toBe(8);
  });

  it('converts timezones via Intl and builds world clock snapshots', () => {
    expect(getSupportedTimezones()).toContain('UTC');

    const conv = convertTimezone('2026-07-01T12:00', 'America/New_York', 'UTC');
    expect(conv.toTime24).toBe('16:00:00');
    expect(conv.hourDifference).toBe(4);

    const snap = getWorldClockSnapshot(['UTC', 'Asia/Tokyo'], new Date('2026-07-01T12:00:00Z'));
    expect(snap).toHaveLength(2);
    expect(snap[0].offsetLabel).toBe('UTC+00:00');
    expect(snap[1].offsetLabel).toBe('UTC+09:00');
    expect(snap[1].time24).toBe('21:00:00');
  });

  it('formats timer & stopwatch displays accurately', () => {
    expect(formatTimerSeconds(125)).toBe('02:05');
    expect(formatTimerSeconds(3661)).toBe('01:01:01');
    expect(formatStopwatchMs(65430)).toBe('01:05.43');
  });
});

describe('M5.4 QR & Barcode engine', () => {
  it('builds escaped Wi-Fi and vCard payloads and generates SVG/PNG QR codes', async () => {
    const wifi = buildWifiQrPayload({
      ssid: 'Office;Net',
      password: 'p@ss:word',
      encryption: 'WPA',
      hidden: true
    });
    expect(wifi).toBe('WIFI:T:WPA;S:Office\\;Net;P:p@ss\\:word;H:true;;');

    const vcard = buildVcardPayload({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com'
    });
    expect(vcard).toContain('BEGIN:VCARD');
    expect(vcard).toContain('FN:Jane Doe');

    const qr = await generateQrOutputs(wifi, { errorCorrectionLevel: 'M' });
    expect(qr.svg).toContain('<svg');
    expect(qr.pngDataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('decodes QR pixel buffers round-trip via jsQR', () => {
    const payload = 'https://example.com/tools/qr-scanner/';
    const matrix = QRCode.create(payload, { errorCorrectionLevel: 'M' }).modules;
    const scale = 4;
    const margin = 4;
    const dim = (matrix.size + margin * 2) * scale;
    const rgba = new Uint8ClampedArray(dim * dim * 4);
    rgba.fill(255);

    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (matrix.get(r, c)) {
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              const y = (r + margin) * scale + dy;
              const x = (c + margin) * scale + dx;
              const idx = (y * dim + x) * 4;
              rgba[idx] = 0;
              rgba[idx + 1] = 0;
              rgba[idx + 2] = 0;
              rgba[idx + 3] = 255;
            }
          }
        }
      }
    }

    const decoded = decodeQrFromImageData(rgba, dim, dim);
    expect(decoded).not.toBeNull();
    expect(decoded?.data).toBe(payload);
  });

  it('computes EAN-13, EAN-8, UPC-A check digits and renders barcodes via JsBarcode', () => {
    expect(computeEan13CheckDigit('590123412345')).toBe('7');
    expect(computeEan8CheckDigit('9638507')).toBe('4');
    expect(computeUpcACheckDigit('03600029145')).toBe('2');

    expect(normalizeBarcodeInput('590123412345', 'EAN13').normalizedValue).toBe('5901234123457');
    expect(() => normalizeBarcodeInput('5901234123459', 'EAN13')).toThrow(/check digit/i);

    const code128 = renderBarcodeSvg('LEELKIT-2026', 'CODE128', { displayValue: false });
    expect(code128.svg).toContain('<svg');
    expect(code128.svg).toContain('<rect');

    const ean = renderBarcodeSvg('590123412345', 'EAN13', { displayValue: false });
    expect(ean.normalizedValue).toBe('5901234123457');
    expect(ean.checkDigit).toBe('7');

    const upc = renderBarcodeSvg('03600029145', 'UPC', { displayValue: false });
    expect(upc.normalizedValue).toBe('036000291452');
    expect(upc.checkDigit).toBe('2');
  });
});

describe('M5.4 CSPRNG Randomizer engine', () => {
  it('samples unbiased integers within closed bounds and rolls dice expressions', () => {
    for (let i = 0; i < 40; i++) {
      const n = cryptoRandomInt(10, 20);
      expect(n).toBeGreaterThanOrEqual(10);
      expect(n).toBeLessThanOrEqual(20);
    }
    const roll = rollDiceExpression('3d6+2');
    expect(roll.rolls).toHaveLength(3);
    expect(roll.total).toBe(roll.subtotal + 2);
    expect(roll.total).toBeGreaterThanOrEqual(5);
    expect(roll.total).toBeLessThanOrEqual(20);
  });

  it('generates unique sorted random numbers, picks list items, names, and colors', () => {
    const nums = generateRandomNumbers({
      min: 1,
      max: 10,
      count: 6,
      allowDuplicates: false,
      decimals: 0,
      sortOrder: 'asc'
    });
    expect(nums).toHaveLength(6);
    expect(new Set(nums).size).toBe(6);
    for (let i = 1; i < nums.length; i++) {
      expect(nums[i]).toBeGreaterThan(nums[i - 1]);
    }

    const picked = pickRandomItems(['Alpha', 'Beta', 'Gamma', 'Delta'], 3, false);
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);

    const names = generateRandomNames({ count: 5, style: 'neutral', includeHandle: true });
    expect(names).toHaveLength(5);
    expect(names[0].handle).toMatch(/^@/);

    const colors = generateRandomColors(4, 'pastel');
    expect(colors).toHaveLength(4);
    expect(colors[0].hex).toMatch(/^#[0-9A-F]{6}$/);
  });
});
