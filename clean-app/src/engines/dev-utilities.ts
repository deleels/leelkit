/**
 * Developer Utilities Engine (Milestone M4.4)
 * Covers: Chmod, Conventional Commits, Cron, Diff, Git Branch/Commands/Gitignore,
 * NanoID, UUID v4/v7, ReDoS-safe Regex Suite, SemVer Parser/Calculator, and Timestamp Converter.
 */

import { createTwoFilesPatch, diffChars, diffLines, diffWords, diffWordsWithSpace, type Change } from 'diff';
import { customAlphabet, nanoid } from 'nanoid';

// ============================================================================
// 1. Chmod Calculator
// ============================================================================

export interface ChmodTriple {
  read: boolean;
  write: boolean;
  execute: boolean;
}

export interface ChmodPermissions {
  owner: ChmodTriple;
  group: ChmodTriple;
  other: ChmodTriple;
  special: {
    setuid: boolean;
    setgid: boolean;
    sticky: boolean;
  };
}

export interface ChmodResult {
  octal3: string;
  octal4: string;
  symbolic: string;
  symbolicFull: string;
  symbolicClause: string;
  command: string;
  permissions: ChmodPermissions;
  explanations: string[];
}

function tripleToDigit(t: ChmodTriple): number {
  return (t.read ? 4 : 0) + (t.write ? 2 : 0) + (t.execute ? 1 : 0);
}

function digitToTriple(d: number): ChmodTriple {
  return {
    read: (d & 4) !== 0,
    write: (d & 2) !== 0,
    execute: (d & 1) !== 0
  };
}

function tripleToSym(t: ChmodTriple, specialFlag: boolean, specialChar: string, altChar: string): string {
  const r = t.read ? 'r' : '-';
  const w = t.write ? 'w' : '-';
  let x = t.execute ? 'x' : '-';
  if (specialFlag) {
    x = t.execute ? specialChar : altChar;
  }
  return `${r}${w}${x}`;
}

function tripleToClause(t: ChmodTriple): string {
  return `${t.read ? 'r' : ''}${t.write ? 'w' : ''}${t.execute ? 'x' : ''}`;
}

export function chmodFromPermissions(perms: ChmodPermissions, targetPath = 'script.sh', fileTypePrefix = '-'): ChmodResult {
  const s = (perms.special.setuid ? 4 : 0) + (perms.special.setgid ? 2 : 0) + (perms.special.sticky ? 1 : 0);
  const o = tripleToDigit(perms.owner);
  const g = tripleToDigit(perms.group);
  const ot = tripleToDigit(perms.other);

  const octal3 = `${o}${g}${ot}`;
  const octal4 = `${s}${o}${g}${ot}`;

  const symOwner = tripleToSym(perms.owner, perms.special.setuid, 's', 'S');
  const symGroup = tripleToSym(perms.group, perms.special.setgid, 's', 'S');
  const symOther = tripleToSym(perms.other, perms.special.sticky, 't', 'T');
  const symbolic = `${symOwner}${symGroup}${symOther}`;
  const symbolicFull = `${fileTypePrefix}${symbolic}`;

  const clauses = [
    `u=${tripleToClause(perms.owner)}`,
    `g=${tripleToClause(perms.group)}`,
    `o=${tripleToClause(perms.other)}`
  ].join(',');

  const describe = (who: string, t: ChmodTriple): string => {
    const acts: string[] = [];
    if (t.read) acts.push('read');
    if (t.write) acts.push('write');
    if (t.execute) acts.push('execute');
    return `${who}: ${acts.length > 0 ? acts.join(', ') : 'no permissions'}`;
  };

  const explanations = [
    describe('Owner (u)', perms.owner),
    describe('Group (g)', perms.group),
    describe('Others (o)', perms.other)
  ];
  if (perms.special.setuid) explanations.push('SetUID (4000): runs with owner privileges');
  if (perms.special.setgid) explanations.push('SetGID (2000): runs with group privileges / inherits directory group');
  if (perms.special.sticky) explanations.push('Sticky bit (1000): only file owner/root can delete inside directory');

  const effectiveOctal = s > 0 ? octal4 : octal3;
  const safePath = targetPath.trim() || 'file';

  return {
    octal3,
    octal4,
    symbolic,
    symbolicFull,
    symbolicClause: clauses,
    command: `chmod ${effectiveOctal} ${safePath}`,
    permissions: perms,
    explanations
  };
}

export function parseChmodInput(raw: string, targetPath = 'script.sh'): ChmodResult {
  const cleaned = raw.trim();
  if (!cleaned) {
    throw new Error('Enter an octal mode (e.g. 755 or 0644) or symbolic mode (e.g. rwxr-xr-x).');
  }

  if (/^[0-7]{3,4}$/.test(cleaned)) {
    const padded = cleaned.length === 3 ? `0${cleaned}` : cleaned;
    const [s, o, g, ot] = padded.split('').map((c) => Number.parseInt(c, 10));
    return chmodFromPermissions(
      {
        owner: digitToTriple(o),
        group: digitToTriple(g),
        other: digitToTriple(ot),
        special: {
          setuid: (s & 4) !== 0,
          setgid: (s & 2) !== 0,
          sticky: (s & 1) !== 0
        }
      },
      targetPath
    );
  }

  let sym = cleaned;
  let prefix = '-';
  if (sym.length === 10 && /^[-dlcbps]/i.test(sym)) {
    prefix = sym[0];
    sym = sym.slice(1);
  }

  if (sym.length !== 9 || !/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(sym)) {
    throw new Error('Invalid chmod notation. Use 3-4 octal digits (755, 4755) or 9-10 symbolic chars (rwxr-xr-x).');
  }

  const perms: ChmodPermissions = {
    owner: { read: sym[0] === 'r', write: sym[1] === 'w', execute: sym[2] === 'x' || sym[2] === 's' },
    group: { read: sym[3] === 'r', write: sym[4] === 'w', execute: sym[5] === 'x' || sym[5] === 's' },
    other: { read: sym[6] === 'r', write: sym[7] === 'w', execute: sym[8] === 'x' || sym[8] === 't' },
    special: {
      setuid: sym[2] === 's' || sym[2] === 'S',
      setgid: sym[5] === 's' || sym[5] === 'S',
      sticky: sym[8] === 't' || sym[8] === 'T'
    }
  };

  return chmodFromPermissions(perms, targetPath, prefix);
}

// ============================================================================
// 2. Conventional Commit Builder & Parser
// ============================================================================

export interface ConventionalCommitTypeMeta {
  type: string;
  label: string;
  semverBump: 'MAJOR' | 'MINOR' | 'PATCH' | 'NONE';
  description: string;
}

export const CONVENTIONAL_COMMIT_TYPES: readonly ConventionalCommitTypeMeta[] = [
  { type: 'feat', label: 'Feature', semverBump: 'MINOR', description: 'A new feature for the user' },
  { type: 'fix', label: 'Bug Fix', semverBump: 'PATCH', description: 'A bug fix' },
  { type: 'docs', label: 'Documentation', semverBump: 'NONE', description: 'Documentation-only changes' },
  { type: 'refactor', label: 'Refactor', semverBump: 'NONE', description: 'Code change that neither fixes a bug nor adds a feature' },
  { type: 'perf', label: 'Performance', semverBump: 'PATCH', description: 'Code change that improves performance' },
  { type: 'test', label: 'Tests', semverBump: 'NONE', description: 'Adding or updating tests' },
  { type: 'build', label: 'Build', semverBump: 'NONE', description: 'Changes affecting build system or dependencies' },
  { type: 'ci', label: 'CI', semverBump: 'NONE', description: 'Changes to CI configuration files and scripts' },
  { type: 'chore', label: 'Chore', semverBump: 'NONE', description: 'Other changes that do not modify src or test files' },
  { type: 'style', label: 'Style', semverBump: 'NONE', description: 'Formatting, missing semicolons, whitespace' },
  { type: 'revert', label: 'Revert', semverBump: 'PATCH', description: 'Reverts a previous commit' }
] as const;

export interface ConventionalCommitBuildInput {
  type: string;
  scope?: string;
  breaking?: boolean;
  description: string;
  body?: string;
  breakingDescription?: string;
  footers?: string;
}

export interface ConventionalCommitParsed {
  valid: boolean;
  header: string;
  type: string;
  scope: string | null;
  breaking: boolean;
  description: string;
  body: string;
  footers: Array<{ token: string; value: string }>;
  semverBump: 'MAJOR' | 'MINOR' | 'PATCH' | 'NONE';
  warnings: string[];
  errors: string[];
  formatted: string;
}

export function buildConventionalCommit(input: ConventionalCommitBuildInput): {
  message: string;
  header: string;
  gitCommand: string;
  warnings: string[];
  semverBump: 'MAJOR' | 'MINOR' | 'PATCH' | 'NONE';
} {
  const type = input.type.trim().toLowerCase() || 'feat';
  const scope = (input.scope ?? '').trim().replace(/\s+/g, '-');
  const desc = input.description.trim();
  if (!desc) {
    throw new Error('Commit description is required.');
  }

  const bang = input.breaking ? '!' : '';
  const scopePart = scope ? `(${scope})` : '';
  const header = `${type}${scopePart}${bang}: ${desc}`;

  const sections: string[] = [header];
  const body = (input.body ?? '').trim();
  if (body) sections.push(body);

  const footerLines: string[] = [];
  const breakingDesc = (input.breakingDescription ?? '').trim();
  if (input.breaking && breakingDesc) {
    footerLines.push(`BREAKING CHANGE: ${breakingDesc}`);
  }
  const extraFooters = (input.footers ?? '').trim();
  if (extraFooters) {
    footerLines.push(extraFooters);
  }
  if (footerLines.length > 0) {
    sections.push(footerLines.join('\n'));
  }

  const warnings: string[] = [];
  if (header.length > 72) {
    warnings.push(`Subject line is ${header.length} chars (recommended <= 72 chars).`);
  } else if (header.length > 50) {
    warnings.push(`Subject line is ${header.length} chars (ideal <= 50 chars).`);
  }
  if (/[.!?]$/.test(desc)) {
    warnings.push('Avoid trailing punctuation at the end of the commit subject.');
  }

  const typeMeta = CONVENTIONAL_COMMIT_TYPES.find((t) => t.type === type);
  const semverBump: 'MAJOR' | 'MINOR' | 'PATCH' | 'NONE' = input.breaking || Boolean(breakingDesc)
    ? 'MAJOR'
    : (typeMeta?.semverBump ?? 'NONE');

  const message = sections.join('\n\n');
  const escapedForShell = message.replace(/"/g, '\\"');
  return {
    message,
    header,
    gitCommand: `git commit -m "${escapedForShell}"`,
    warnings,
    semverBump
  };
}

export function parseConventionalCommit(raw: string): ConventionalCommitParsed {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return {
      valid: false,
      header: '',
      type: '',
      scope: null,
      breaking: false,
      description: '',
      body: '',
      footers: [],
      semverBump: 'NONE',
      warnings: [],
      errors: ['Commit message is empty.'],
      formatted: ''
    };
  }

  const lines = normalized.split('\n');
  const header = lines[0];
  const headerMatch = /^([a-z][a-z0-9-]*)(?:\(([^()\r\n]+)\))?(!)?:\s+(.+)$/i.exec(header);

  const errors: string[] = [];
  const warnings: string[] = [];

  if (!headerMatch) {
    errors.push('Header must match "<type>[optional (scope)][!]: <description>".');
    return {
      valid: false,
      header,
      type: '',
      scope: null,
      breaking: false,
      description: '',
      body: lines.slice(1).join('\n').trim(),
      footers: [],
      semverBump: 'NONE',
      warnings,
      errors,
      formatted: normalized
    };
  }

  const type = headerMatch[1].toLowerCase();
  const scope = headerMatch[2]?.trim() || null;
  const headerBreaking = Boolean(headerMatch[3]);
  const description = headerMatch[4].trim();

  if (!CONVENTIONAL_COMMIT_TYPES.some((t) => t.type === type)) {
    warnings.push(`Non-standard commit type "${type}".`);
  }
  if (header.length > 72) {
    warnings.push(`Header exceeds 72 characters (${header.length}).`);
  }
  if (lines.length > 1 && lines[1].trim() !== '') {
    warnings.push('Separate the commit header from the body with a blank line.');
  }

  const rest = lines.slice(1).join('\n').trim();
  const paragraphs = rest ? rest.split(/\n{2,}/) : [];
  const footers: Array<{ token: string; value: string }> = [];
  const bodyParagraphs: string[] = [];

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    if (i === paragraphs.length - 1) {
      const fLines = p.split('\n');
      const parsedFooters: Array<{ token: string; value: string }> = [];
      let allFooter = true;
      for (const fl of fLines) {
        const fm = /^(BREAKING CHANGE|[A-Za-z-]+)(?:: |\s+#)(.+)$/.exec(fl);
        if (fm) {
          parsedFooters.push({ token: fm[1], value: fm[2].trim() });
        } else if (parsedFooters.length > 0 && /^\s+/.test(fl)) {
          parsedFooters[parsedFooters.length - 1].value += ` ${fl.trim()}`;
        } else {
          allFooter = false;
          break;
        }
      }
      if (allFooter && parsedFooters.length > 0) {
        footers.push(...parsedFooters);
        continue;
      }
    }
    bodyParagraphs.push(p);
  }

  const hasBreakingFooter = footers.some((f) => f.token === 'BREAKING CHANGE' || f.token === 'BREAKING-CHANGE');
  const breaking = headerBreaking || hasBreakingFooter;
  const typeMeta = CONVENTIONAL_COMMIT_TYPES.find((t) => t.type === type);
  const semverBump: 'MAJOR' | 'MINOR' | 'PATCH' | 'NONE' = breaking
    ? 'MAJOR'
    : (typeMeta?.semverBump ?? 'NONE');

  return {
    valid: errors.length === 0,
    header,
    type,
    scope,
    breaking,
    description,
    body: bodyParagraphs.join('\n\n'),
    footers,
    semverBump,
    warnings,
    errors,
    formatted: normalized
  };
}

// ============================================================================
// 3. Cron Expression Parser & Next N Run Dates
// ============================================================================

export interface CronPreset {
  label: string;
  expression: string;
  summary: string;
}

export const CRON_PRESETS: readonly CronPreset[] = [
  { label: 'Every minute', expression: '* * * * *', summary: 'Runs once every minute' },
  { label: 'Every 5 minutes', expression: '*/5 * * * *', summary: 'Runs every 5 minutes' },
  { label: 'Hourly', expression: '0 * * * *', summary: 'At minute 0 of every hour' },
  { label: 'Daily at midnight', expression: '0 0 * * *', summary: 'At 00:00 every day' },
  { label: 'Weekdays at 9:00 AM', expression: '0 9 * * 1-5', summary: 'At 09:00 on Monday through Friday' },
  { label: 'Weekly (Sunday 00:00)', expression: '0 0 * * 0', summary: 'At 00:00 on Sunday' },
  { label: 'Monthly (1st at 00:00)', expression: '0 0 1 * *', summary: 'At 00:00 on day 1 of every month' },
  { label: 'Quarterly', expression: '0 0 1 1,4,7,10 *', summary: 'At 00:00 on day 1 of Jan, Apr, Jul, Oct' },
  { label: 'Yearly', expression: '0 0 1 1 *', summary: 'At 00:00 on January 1' }
] as const;

const CRON_ALIASES: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *'
};

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOW_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

interface ParsedCronField {
  raw: string;
  isWildcard: boolean;
  values: Set<number>;
}

function replaceNamedTokens(token: string, names: string[], offset: number): string {
  return token.replace(/[A-Za-z]+/g, (word) => {
    const idx = names.indexOf(word.toUpperCase());
    if (idx === -1) {
      throw new Error(`Unknown cron token "${word}".`);
    }
    return String(idx + offset);
  });
}

function parseCronField(
  rawField: string,
  min: number,
  max: number,
  names?: string[],
  nameOffset = 0,
  mapSevenToZero = false
): ParsedCronField {
  const trimmed = rawField.trim();
  if (!trimmed) {
    throw new Error('Empty cron field.');
  }

  const values = new Set<number>();
  const isWildcard = trimmed === '*';
  const parts = trimmed.split(',');

  for (const part of parts) {
    if (!part) throw new Error(`Invalid empty list entry in "${rawField}".`);
    const [rangePart, stepPart, extra] = part.split('/');
    if (extra !== undefined) {
      throw new Error(`Invalid step syntax "${part}".`);
    }

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) throw new Error(`Invalid step "${stepPart}" in "${part}".`);
      step = Number.parseInt(stepPart, 10);
      if (step < 1) throw new Error(`Step must be >= 1 in "${part}".`);
    }

    const normalizedRange = names ? replaceNamedTokens(rangePart, names, nameOffset) : rangePart;

    let start: number;
    let end: number;

    if (normalizedRange === '*') {
      start = min;
      end = max;
    } else if (normalizedRange.includes('-')) {
      const [aRaw, bRaw, ...rest] = normalizedRange.split('-');
      if (rest.length > 0 || !/^\d+$/.test(aRaw) || !/^\d+$/.test(bRaw)) {
        throw new Error(`Invalid range "${part}".`);
      }
      start = Number.parseInt(aRaw, 10);
      end = Number.parseInt(bRaw, 10);
      if (mapSevenToZero && end === 7 && start <= 7) {
        // Handle e.g. 5-7 -> 5, 6, 0
      } else if (start > end) {
        throw new Error(`Range start exceeds end in "${part}".`);
      }
    } else {
      if (!/^\d+$/.test(normalizedRange)) {
        throw new Error(`Invalid value "${part}".`);
      }
      start = Number.parseInt(normalizedRange, 10);
      end = stepPart !== undefined ? max : start;
    }

    const maxAllowed = mapSevenToZero ? 7 : max;
    if (start < min || start > maxAllowed || end < min || end > maxAllowed) {
      throw new Error(`Value out of range (${min}-${max}) in "${part}".`);
    }

    for (let v = start; v <= end; v += step) {
      values.add(mapSevenToZero && v === 7 ? 0 : v);
    }
  }

  return { raw: trimmed, isWildcard, values };
}

export interface CronInspection {
  valid: boolean;
  normalizedExpression: string;
  fields: {
    minute: string;
    hour: string;
    dayOfMonth: string;
    month: string;
    dayOfWeek: string;
  };
  description: string;
  nextRuns: Date[];
  error?: string;
}

function describeFieldList(field: ParsedCronField, formatter: (n: number) => string): string {
  const sorted = Array.from(field.values).sort((a, b) => a - b);
  return sorted.map(formatter).join(', ');
}

function buildCronDescription(
  minute: ParsedCronField,
  hour: ParsedCronField,
  dom: ParsedCronField,
  month: ParsedCronField,
  dow: ParsedCronField
): string {
  let timeDesc = '';
  if (minute.isWildcard && hour.isWildcard) {
    timeDesc = 'Every minute';
  } else if (minute.raw.startsWith('*/') && hour.isWildcard) {
    timeDesc = `Every ${minute.raw.slice(2)} minutes`;
  } else if (!minute.isWildcard && hour.isWildcard && minute.values.size === 1) {
    const m = Array.from(minute.values)[0];
    timeDesc = `At minute ${String(m).padStart(2, '0')} past every hour`;
  } else if (minute.values.size === 1 && hour.values.size === 1) {
    const h = Array.from(hour.values)[0];
    const m = Array.from(minute.values)[0];
    timeDesc = `At ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  } else {
    const minStr = minute.isWildcard ? 'every minute' : `minute(s) ${describeFieldList(minute, String)}`;
    const hrStr = hour.isWildcard ? 'every hour' : `hour(s) ${describeFieldList(hour, (h) => String(h).padStart(2, '0'))}`;
    timeDesc = `At ${minStr} during ${hrStr}`;
  }

  const extras: string[] = [];
  if (!dom.isWildcard && !dow.isWildcard) {
    extras.push(
      `on day ${describeFieldList(dom, String)} of the month or on ${describeFieldList(dow, (d) => DOW_FULL[d])}`
    );
  } else if (!dom.isWildcard) {
    extras.push(`on day ${describeFieldList(dom, String)} of the month`);
  } else if (!dow.isWildcard) {
    if (dow.raw === '1-5') {
      extras.push('on Monday through Friday');
    } else if (dow.raw === '0,6' || dow.raw === '6,0') {
      extras.push('on Saturday and Sunday');
    } else {
      extras.push(`on ${describeFieldList(dow, (d) => DOW_FULL[d])}`);
    }
  }

  if (!month.isWildcard) {
    extras.push(`in ${describeFieldList(month, (m) => MONTH_FULL[m - 1])}`);
  }

  return extras.length > 0 ? `${timeDesc} ${extras.join(' ')}` : timeDesc;
}

export function getNextCronRuns(
  expression: string,
  count = 10,
  options?: { fromDate?: Date; utc?: boolean }
): Date[] {
  const expanded = CRON_ALIASES[expression.trim().toLowerCase()] ?? expression.trim();
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error('Cron expression must have exactly 5 fields: minute hour day-of-month month day-of-week.');
  }

  const minute = parseCronField(parts[0], 0, 59);
  const hour = parseCronField(parts[1], 0, 23);
  const dom = parseCronField(parts[2], 1, 31);
  const month = parseCronField(parts[3], 1, 12, MONTH_NAMES, 1);
  const dow = parseCronField(parts[4], 0, 6, DOW_NAMES, 0, true);

  const targetCount = Math.max(1, Math.min(100, count));
  const useUtc = options?.utc ?? false;
  const startBase = options?.fromDate ? new Date(options.fromDate.getTime()) : new Date();

  // Advance to the next whole minute strictly after fromDate
  const cursor = new Date(startBase.getTime());
  if (useUtc) {
    cursor.setUTCSeconds(0, 0);
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  } else {
    cursor.setSeconds(0, 0);
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  const results: Date[] = [];
  const maxYear = (useUtc ? cursor.getUTCFullYear() : cursor.getFullYear()) + 8;
  let guard = 0;

  while (results.length < targetCount && guard < 200_000) {
    guard++;
    const y = useUtc ? cursor.getUTCFullYear() : cursor.getFullYear();
    if (y > maxYear) break;

    const mo = (useUtc ? cursor.getUTCMonth() : cursor.getMonth()) + 1;
    if (!month.values.has(mo)) {
      if (useUtc) {
        cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
        cursor.setUTCHours(0, 0, 0, 0);
      } else {
        cursor.setMonth(cursor.getMonth() + 1, 1);
        cursor.setHours(0, 0, 0, 0);
      }
      continue;
    }

    const d = useUtc ? cursor.getUTCDate() : cursor.getDate();
    const w = useUtc ? cursor.getUTCDay() : cursor.getDay();
    const dayMatch =
      !dom.isWildcard && !dow.isWildcard
        ? dom.values.has(d) || dow.values.has(w)
        : dom.values.has(d) && dow.values.has(w);

    if (!dayMatch) {
      if (useUtc) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        cursor.setUTCHours(0, 0, 0, 0);
      } else {
        cursor.setDate(cursor.getDate() + 1);
        cursor.setHours(0, 0, 0, 0);
      }
      continue;
    }

    const h = useUtc ? cursor.getUTCHours() : cursor.getHours();
    if (!hour.values.has(h)) {
      if (useUtc) {
        cursor.setUTCHours(cursor.getUTCHours() + 1, 0, 0, 0);
      } else {
        cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      }
      continue;
    }

    const mi = useUtc ? cursor.getUTCMinutes() : cursor.getMinutes();
    if (!minute.values.has(mi)) {
      if (useUtc) {
        cursor.setUTCMinutes(cursor.getUTCMinutes() + 1, 0, 0);
      } else {
        cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      }
      continue;
    }

    results.push(new Date(cursor.getTime()));
    if (useUtc) {
      cursor.setUTCMinutes(cursor.getUTCMinutes() + 1, 0, 0);
    } else {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
    }
  }

  return results;
}

export function inspectCronExpression(
  expression: string,
  count = 10,
  options?: { fromDate?: Date; utc?: boolean }
): CronInspection {
  const trimmed = expression.trim();
  const expanded = CRON_ALIASES[trimmed.toLowerCase()] ?? trimmed;
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    return {
      valid: false,
      normalizedExpression: expanded,
      fields: { minute: '', hour: '', dayOfMonth: '', month: '', dayOfWeek: '' },
      description: '',
      nextRuns: [],
      error: 'Expected 5 space-separated fields (minute hour day-of-month month day-of-week) or an @alias.'
    };
  }

  try {
    const minute = parseCronField(parts[0], 0, 59);
    const hour = parseCronField(parts[1], 0, 23);
    const dom = parseCronField(parts[2], 1, 31);
    const month = parseCronField(parts[3], 1, 12, MONTH_NAMES, 1);
    const dow = parseCronField(parts[4], 0, 6, DOW_NAMES, 0, true);
    const description = buildCronDescription(minute, hour, dom, month, dow);
    const nextRuns = getNextCronRuns(expanded, count, options);
    return {
      valid: true,
      normalizedExpression: expanded,
      fields: {
        minute: parts[0],
        hour: parts[1],
        dayOfMonth: parts[2],
        month: parts[3],
        dayOfWeek: parts[4]
      },
      description,
      nextRuns
    };
  } catch (err) {
    return {
      valid: false,
      normalizedExpression: expanded,
      fields: {
        minute: parts[0] ?? '',
        hour: parts[1] ?? '',
        dayOfMonth: parts[2] ?? '',
        month: parts[3] ?? '',
        dayOfWeek: parts[4] ?? ''
      },
      description: '',
      nextRuns: [],
      error: err instanceof Error ? err.message : 'Invalid cron expression.'
    };
  }
}

// ============================================================================
// 4. Diff Checker
// ============================================================================

export type DiffMode = 'lines' | 'words' | 'chars';

export interface DiffSideBySideRow {
  leftLine: number | null;
  rightLine: number | null;
  leftText: string;
  rightText: string;
  kind: 'equal' | 'added' | 'removed' | 'modified';
}

export interface DiffResult {
  changes: Change[];
  unifiedPatch: string;
  sideBySide: DiffSideBySideRow[];
  stats: {
    added: number;
    removed: number;
    unchanged: number;
  };
}

export function computeTextDiff(
  original: string,
  modified: string,
  options?: { mode?: DiffMode; ignoreWhitespace?: boolean; ignoreCase?: boolean }
): DiffResult {
  const mode = options?.mode ?? 'lines';
  const ignoreCase = options?.ignoreCase ?? false;
  const ignoreWhitespace = options?.ignoreWhitespace ?? false;

  const leftForLineDiff = ignoreCase ? original.toLowerCase() : original;
  const rightForLineDiff = ignoreCase ? modified.toLowerCase() : modified;

  let changes: Change[];
  if (mode === 'chars') {
    changes = diffChars(original, modified, { ignoreCase });
  } else if (mode === 'words') {
    changes = ignoreWhitespace
      ? diffWords(original, modified, { ignoreCase })
      : diffWordsWithSpace(original, modified, { ignoreCase });
  } else {
    changes = diffLines(leftForLineDiff, rightForLineDiff, { ignoreWhitespace });
  }

  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const part of changes) {
    const units = mode === 'lines' ? part.value.replace(/\n$/, '').split('\n').length : part.value.length;
    if (part.added) added += units;
    else if (part.removed) removed += units;
    else unchanged += units;
  }

  const lineChanges = mode === 'lines' ? changes : diffLines(leftForLineDiff, rightForLineDiff, { ignoreWhitespace });
  const sideBySide: DiffSideBySideRow[] = [];
  let leftNum = 1;
  let rightNum = 1;

  for (let i = 0; i < lineChanges.length; i++) {
    const curr = lineChanges[i];
    const next = lineChanges[i + 1];
    const currLines = curr.value.replace(/\r?\n$/, '').split(/\r?\n/);

    if (curr.removed && next?.added) {
      const nextLines = next.value.replace(/\r?\n$/, '').split(/\r?\n/);
      const maxLen = Math.max(currLines.length, nextLines.length);
      for (let j = 0; j < maxLen; j++) {
        const l = j < currLines.length ? currLines[j] : null;
        const r = j < nextLines.length ? nextLines[j] : null;
        sideBySide.push({
          leftLine: l !== null ? leftNum++ : null,
          rightLine: r !== null ? rightNum++ : null,
          leftText: l ?? '',
          rightText: r ?? '',
          kind: l !== null && r !== null ? 'modified' : l !== null ? 'removed' : 'added'
        });
      }
      i++;
    } else if (curr.removed) {
      for (const l of currLines) {
        sideBySide.push({ leftLine: leftNum++, rightLine: null, leftText: l, rightText: '', kind: 'removed' });
      }
    } else if (curr.added) {
      for (const r of currLines) {
        sideBySide.push({ leftLine: null, rightLine: rightNum++, leftText: '', rightText: r, kind: 'added' });
      }
    } else {
      for (const line of currLines) {
        sideBySide.push({ leftLine: leftNum++, rightLine: rightNum++, leftText: line, rightText: line, kind: 'equal' });
      }
    }
  }

  const unifiedPatch = createTwoFilesPatch('original.txt', 'modified.txt', original, modified, '', '', {
    context: 3
  });

  return {
    changes,
    unifiedPatch,
    sideBySide,
    stats: { added, removed, unchanged }
  };
}

// ============================================================================
// 5. Git Branch Name Generator & Validator
// ============================================================================

export const GIT_BRANCH_TYPES = [
  'feature',
  'bugfix',
  'hotfix',
  'release',
  'chore',
  'docs',
  'refactor',
  'test',
  'ci'
] as const;

export interface GitBranchOptions {
  type?: string;
  ticket?: string;
  description: string;
  separator?: '-' | '_';
  lowercase?: boolean;
  maxLength?: number;
}

export interface GitBranchResult {
  branchName: string;
  checkoutCmd: string;
  switchCmd: string;
  valid: boolean;
  issues: string[];
}

export function validateGitBranchName(name: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!name) {
    return { valid: false, issues: ['Branch name cannot be empty.'] };
  }
  if (/\s/.test(name)) issues.push('Cannot contain whitespace.');
  if (name.startsWith('/') || name.endsWith('/')) issues.push('Cannot start or end with "/".');
  if (name.startsWith('-')) issues.push('Cannot start with "-".');
  if (name.startsWith('.') || name.endsWith('.')) issues.push('Cannot start or end with ".". ');
  if (name.includes('..')) issues.push('Cannot contain "..".');
  if (name.includes('@{')) issues.push('Cannot contain "@{".');
  if (name.includes('//')) issues.push('Cannot contain consecutive slashes "//".');
  if (/[~^:?*[\\]/.test(name)) issues.push('Cannot contain ~, ^, :, ?, *, [, or \\.');
  if (/\.lock(\/|$)/.test(name)) issues.push('Path segments cannot end with ".lock".');
  return { valid: issues.length === 0, issues };
}

export function generateGitBranchName(opts: GitBranchOptions): GitBranchResult {
  const sep = opts.separator ?? '-';
  const lower = opts.lowercase ?? true;
  const maxLength = Math.max(12, Math.min(120, opts.maxLength ?? 64));

  const sanitizeSegment = (raw: string, preserveCase = false): string => {
    const ascii = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const cased = preserveCase ? ascii : ascii.toLowerCase();
    return cased
      .replace(/[^a-zA-Z0-9]+/g, sep)
      .replace(new RegExp(`\\${sep}+`, 'g'), sep)
      .replace(new RegExp(`^\\${sep}|\\${sep}$`, 'g'), '');
  };

  const prefix = (opts.type ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const ticketRaw = (opts.ticket ?? '').trim();
  const ticket = ticketRaw ? sanitizeSegment(ticketRaw, !lower) : '';
  const slug = sanitizeSegment(opts.description, !lower);

  const bodyParts = [ticket, slug].filter(Boolean);
  let body = bodyParts.join(sep);
  if (!body) body = 'update';

  const prefixPart = prefix ? `${prefix}/` : '';
  const maxBodyLen = Math.max(6, maxLength - prefixPart.length);
  if (body.length > maxBodyLen) {
    body = body.slice(0, maxBodyLen).replace(new RegExp(`\\${sep}$`), '');
  }

  const branchName = `${prefixPart}${body}`.replace(/\.lock$/i, '');
  const validation = validateGitBranchName(branchName);

  return {
    branchName,
    checkoutCmd: `git checkout -b ${branchName}`,
    switchCmd: `git switch -c ${branchName}`,
    valid: validation.valid,
    issues: validation.issues
  };
}

// ============================================================================
// 6. Git Commands Reference
// ============================================================================

export interface GitCommandEntry {
  id: string;
  category: string;
  title: string;
  template: string;
  description: string;
  caution?: boolean;
}

export const GIT_COMMAND_REFERENCE: readonly GitCommandEntry[] = [
  { id: 'init', category: 'Setup & Config', title: 'Initialize repository', template: 'git init -b main', description: 'Create a new local Git repository with "main" as default branch.' },
  { id: 'config-user', category: 'Setup & Config', title: 'Set user identity', template: 'git config --global user.name "{name}" && git config --global user.email "{email}"', description: 'Configure author name and email for future commits.' },
  { id: 'clone-shallow', category: 'Setup & Config', title: 'Shallow clone', template: 'git clone --depth 1 {remote}', description: 'Clone only the latest commit history for faster downloads.' },
  { id: 'switch-new', category: 'Branching', title: 'Create & switch branch', template: 'git switch -c {branch}', description: 'Modern replacement for checkout -b to create and switch to a branch.' },
  { id: 'branch-rename', category: 'Branching', title: 'Rename current branch', template: 'git branch -m {branch}', description: 'Rename the currently checked-out branch.' },
  { id: 'branch-del', category: 'Branching', title: 'Delete merged branch', template: 'git branch -d {branch}', description: 'Safely delete a local branch that has already been merged.' },
  { id: 'merge-no-ff', category: 'Branching', title: 'Merge with merge commit', template: 'git merge --no-ff {branch}', description: 'Preserve branch history with an explicit merge commit.' },
  { id: 'add-patch', category: 'Staging & Committing', title: 'Stage hunks interactively', template: 'git add -p {file}', description: 'Review and stage individual changes chunk by chunk.' },
  { id: 'commit-amend', category: 'Staging & Committing', title: 'Amend last commit', template: 'git commit --amend --no-edit', description: 'Add staged changes to the previous commit without editing its message.' },
  { id: 'commit-msg', category: 'Staging & Committing', title: 'Commit with message', template: 'git commit -m "{message}"', description: 'Record staged snapshot with an inline commit message.' },
  { id: 'restore-staged', category: 'Undo & Reset', title: 'Unstage a file', template: 'git restore --staged {file}', description: 'Remove a file from the staging area while keeping working tree edits.' },
  { id: 'restore-work', category: 'Undo & Reset', title: 'Discard local file edits', template: 'git restore {file}', description: 'Revert working directory modifications to match HEAD.', caution: true },
  { id: 'reset-soft', category: 'Undo & Reset', title: 'Undo last commit (keep staged)', template: 'git reset --soft HEAD~1', description: 'Move HEAD back one commit while preserving staged changes.' },
  { id: 'reset-hard', category: 'Undo & Reset', title: 'Hard reset to commit', template: 'git reset --hard {commit}', description: 'Reset index and working directory, discarding uncommitted edits.', caution: true },
  { id: 'revert-commit', category: 'Undo & Reset', title: 'Safe public revert', template: 'git revert {commit}', description: 'Create a new commit that inverses an earlier commit without rewriting history.' },
  { id: 'stash-push', category: 'Stashing', title: 'Stash with message', template: 'git stash push -u -m "{message}"', description: 'Temporarily shelve tracked and untracked changes with a label.' },
  { id: 'stash-pop', category: 'Stashing', title: 'Apply & drop latest stash', template: 'git stash pop', description: 'Restore the most recent stash entry and remove it from the stash list.' },
  { id: 'stash-list', category: 'Stashing', title: 'List all stashes', template: 'git stash list', description: 'Display all saved stash entries.' },
  { id: 'fetch-prune', category: 'Remotes & Sync', title: 'Fetch and prune deleted branches', template: 'git fetch --all --prune', description: 'Update remote-tracking refs and remove stale remote branches.' },
  { id: 'pull-rebase', category: 'Remotes & Sync', title: 'Pull with rebase', template: 'git pull --rebase origin {branch}', description: 'Replay local commits on top of upstream changes cleanly.' },
  { id: 'push-set-upstream', category: 'Remotes & Sync', title: 'Push & track branch', template: 'git push -u origin {branch}', description: 'Push branch to origin and configure upstream tracking.' },
  { id: 'push-force-lease', category: 'Remotes & Sync', title: 'Safe force push', template: 'git push --force-with-lease origin {branch}', description: 'Force-push only if remote tip matches your last fetched state.', caution: true },
  { id: 'log-graph', category: 'Inspection & Diff', title: 'Compact graph log', template: 'git log --oneline --graph --decorate -n 20', description: 'Visualize recent commit graph and branch pointers.' },
  { id: 'diff-staged', category: 'Inspection & Diff', title: 'View staged diff', template: 'git diff --staged', description: 'Inspect differences between the staging area and HEAD.' },
  { id: 'blame-line', category: 'Inspection & Diff', title: 'Line-by-line authorship', template: 'git blame -L 1,40 {file}', description: 'See who last modified each line of a file.' },
  { id: 'reflog', category: 'Inspection & Diff', title: 'Recover lost commits via reflog', template: 'git reflog -n 20', description: 'View recent HEAD movements to recover from accidental resets.' },
  { id: 'rebase-interactive', category: 'Rebase & Cherry-Pick', title: 'Interactive rebase last N commits', template: 'git rebase -i HEAD~3', description: 'Squash, reorder, reword, or drop recent commits.', caution: true },
  { id: 'cherry-pick', category: 'Rebase & Cherry-Pick', title: 'Apply specific commit', template: 'git cherry-pick {commit}', description: 'Copy a commit from another branch onto the current branch.' }
] as const;

export function renderGitCommand(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const val = vars[key]?.trim();
    return val ? val : `{${key}}`;
  });
}

// ============================================================================
// 7. .gitignore Generator
// ============================================================================

export interface GitignoreTemplate {
  id: string;
  label: string;
  category: 'Language' | 'Framework' | 'OS' | 'IDE' | 'DevOps';
  patterns: string[];
}

export const GITIGNORE_TEMPLATES: readonly GitignoreTemplate[] = [
  {
    id: 'node',
    label: 'Node.js',
    category: 'Language',
    patterns: ['node_modules/', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', 'pnpm-debug.log*', '.pnpm-store/', 'dist/', 'build/', 'coverage/', '.eslintcache', '*.tsbuildinfo']
  },
  {
    id: 'react-vite',
    label: 'React / Vite',
    category: 'Framework',
    patterns: ['dist/', 'dist-ssr/', '*.local', '.vite/', 'playwright-report/', 'test-results/']
  },
  {
    id: 'nextjs',
    label: 'Next.js',
    category: 'Framework',
    patterns: ['.next/', 'out/', 'next-env.d.ts', '.vercel/']
  },
  {
    id: 'python',
    label: 'Python',
    category: 'Language',
    patterns: ['__pycache__/', '*.py[cod]', '*$py.class', '.venv/', 'venv/', 'ENV/', '*.egg-info/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.coverage']
  },
  {
    id: 'rust',
    label: 'Rust',
    category: 'Language',
    patterns: ['target/', '**/*.rs.bk', 'Cargo.lock']
  },
  {
    id: 'go',
    label: 'Go',
    category: 'Language',
    patterns: ['*.exe', '*.exe~', '*.dll', '*.so', '*.dylib', '*.test', '*.out', 'vendor/', 'bin/']
  },
  {
    id: 'java',
    label: 'Java / Gradle / Maven',
    category: 'Language',
    patterns: ['*.class', '*.jar', '*.war', 'target/', '.gradle/', 'build/', 'out/']
  },
  {
    id: 'cpp',
    label: 'C / C++ / CMake',
    category: 'Language',
    patterns: ['*.o', '*.obj', '*.a', '*.lib', '*.so', '*.dylib', '*.exe', 'cmake-build-*/', 'CMakeFiles/', 'CMakeCache.txt']
  },
  {
    id: 'docker',
    label: 'Docker',
    category: 'DevOps',
    patterns: ['.docker/', '*.tar', 'docker-compose.override.yml']
  },
  {
    id: 'terraform',
    label: 'Terraform',
    category: 'DevOps',
    patterns: ['.terraform/', '*.tfstate', '*.tfstate.*', 'crash.log', '*.tfvars', 'override.tf']
  },
  {
    id: 'env',
    label: 'Secrets & .env',
    category: 'DevOps',
    patterns: ['.env', '.env.local', '.env.*.local', '*.pem', '*.key']
  },
  {
    id: 'macos',
    label: 'macOS',
    category: 'OS',
    patterns: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.Spotlight-V100', '.Trashes']
  },
  {
    id: 'windows',
    label: 'Windows',
    category: 'OS',
    patterns: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.lnk']
  },
  {
    id: 'linux',
    label: 'Linux',
    category: 'OS',
    patterns: ['*~', '.fuse_hidden*', '.directory', '.Trash-*', '.nfs*']
  },
  {
    id: 'vscode',
    label: 'VS Code',
    category: 'IDE',
    patterns: ['.vscode/*', '!.vscode/extensions.json', '!.vscode/settings.json', '*.code-workspace']
  },
  {
    id: 'jetbrains',
    label: 'JetBrains IDEs',
    category: 'IDE',
    patterns: ['.idea/', '*.iml', '*.iws', '*.ipr', 'cmake-build-*/']
  }
] as const;

export function generateGitignore(selectedIds: string[], customLines = ''): string {
  const seen = new Set<string>();
  const sections: string[] = [];

  for (const id of selectedIds) {
    const tpl = GITIGNORE_TEMPLATES.find((t) => t.id === id);
    if (!tpl) continue;
    const uniqueLines: string[] = [];
    for (const pat of tpl.patterns) {
      if (!seen.has(pat)) {
        seen.add(pat);
        uniqueLines.push(pat);
      }
    }
    if (uniqueLines.length > 0) {
      sections.push(`# === ${tpl.label} ===\n${uniqueLines.join('\n')}`);
    }
  }

  const custom = customLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !seen.has(l));
  if (custom.length > 0) {
    sections.push(`# === Custom ===\n${custom.join('\n')}`);
  }

  return sections.join('\n\n') + (sections.length > 0 ? '\n' : '');
}

// ============================================================================
// 8. NanoID Generator
// ============================================================================

export type NanoidPresetId =
  | 'url-safe'
  | 'alphanumeric'
  | 'no-lookalikes'
  | 'hex-lower'
  | 'hex-upper'
  | 'lowercase'
  | 'numbers'
  | 'custom';

export const NANOID_ALPHABETS: Record<Exclude<NanoidPresetId, 'custom'>, string> = {
  'url-safe': '_-0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  alphanumeric: '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  'no-lookalikes': '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz',
  'hex-lower': '0123456789abcdef',
  'hex-upper': '0123456789ABCDEF',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789'
};

export interface NanoidOptions {
  size?: number;
  count?: number;
  preset?: NanoidPresetId;
  customAlphabetStr?: string;
}

export interface NanoidBatchResult {
  ids: string[];
  alphabetLength: number;
  entropyBits: number;
  size: number;
}

export function generateNanoids(opts: NanoidOptions = {}): NanoidBatchResult {
  const size = Math.max(1, Math.min(128, Math.floor(opts.size ?? 21)));
  const count = Math.max(1, Math.min(500, Math.floor(opts.count ?? 5)));
  const preset = opts.preset ?? 'url-safe';

  let ids: string[];
  let alphabetLen: number;

  if (preset === 'url-safe') {
    alphabetLen = 64;
    ids = Array.from({ length: count }, () => nanoid(size));
  } else {
    const rawAlphabet =
      preset === 'custom'
        ? (opts.customAlphabetStr ?? '')
        : NANOID_ALPHABETS[preset];
    const deduped = Array.from(new Set(Array.from(rawAlphabet))).join('');
    if (deduped.length < 2 || deduped.length > 256) {
      throw new Error('Alphabet must contain between 2 and 256 unique characters.');
    }
    alphabetLen = deduped.length;
    const gen = customAlphabet(deduped, size);
    ids = Array.from({ length: count }, () => gen());
  }

  const entropyBits = Math.round(size * Math.log2(alphabetLen) * 10) / 10;
  return { ids, alphabetLength: alphabetLen, entropyBits, size };
}

// ============================================================================
// 9. UUID v4 / v7 Generator & Inspector
// ============================================================================

export type UuidVersion = 'v4' | 'v7' | 'nil';
export type UuidFormat = 'standard' | 'uppercase' | 'no-hyphens' | 'braces' | 'urn';

let lastV7Ms = 0;
let lastV7Seq = 0;

function bytesToUuidHex(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function generateUuidV4(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytesToUuidHex(bytes);
}

export function generateUuidV7(nowMs = Date.now()): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  const ms = Math.floor(nowMs);
  if (ms === lastV7Ms) {
    lastV7Seq = (lastV7Seq + 1) & 0x0fff;
  } else {
    lastV7Ms = ms;
    lastV7Seq = ((bytes[6] & 0x0f) << 8) | bytes[7];
  }

  // 48-bit big-endian Unix ms timestamp
  const hi = Math.floor(ms / 0x100000000);
  const lo = ms >>> 0;
  bytes[0] = (hi >>> 8) & 0xff;
  bytes[1] = hi & 0xff;
  bytes[2] = (lo >>> 24) & 0xff;
  bytes[3] = (lo >>> 16) & 0xff;
  bytes[4] = (lo >>> 8) & 0xff;
  bytes[5] = lo & 0xff;

  // Version 7 (0111) + 12-bit monotonic sequence in rand_a
  bytes[6] = 0x70 | ((lastV7Seq >>> 8) & 0x0f);
  bytes[7] = lastV7Seq & 0xff;

  // RFC 4122/9562 Variant (10xx)
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytesToUuidHex(bytes);
}

export function formatUuidString(uuid: string, format: UuidFormat): string {
  const clean = uuid.replace(/^urn:uuid:/i, '').replace(/[{}]/g, '').toLowerCase();
  switch (format) {
    case 'uppercase':
      return clean.toUpperCase();
    case 'no-hyphens':
      return clean.replace(/-/g, '');
    case 'braces':
      return `{${clean}}`;
    case 'urn':
      return `urn:uuid:${clean}`;
    default:
      return clean;
  }
}

export function generateUuidBatch(options?: {
  version?: UuidVersion;
  count?: number;
  format?: UuidFormat;
  nowMs?: number;
}): string[] {
  const version = options?.version ?? 'v4';
  const count = Math.max(1, Math.min(500, Math.floor(options?.count ?? 5)));
  const format = options?.format ?? 'standard';
  const out: string[] = [];

  for (let i = 0; i < count; i++) {
    let raw: string;
    if (version === 'nil') {
      raw = '00000000-0000-0000-0000-000000000000';
    } else if (version === 'v7') {
      raw = generateUuidV7(options?.nowMs);
    } else {
      raw = generateUuidV4();
    }
    out.push(formatUuidString(raw, format));
  }
  return out;
}

export interface UuidInspection {
  valid: boolean;
  canonical: string;
  version: number | 'Nil' | 'Max';
  variant: string;
  timestampIso?: string;
  error?: string;
}

export function inspectUuid(raw: string): UuidInspection {
  const stripped = raw.trim().replace(/^urn:uuid:/i, '').replace(/^\{|\}$/g, '');
  const normalized = /^[0-9a-fA-F]{32}$/.test(stripped)
    ? `${stripped.slice(0, 8)}-${stripped.slice(8, 12)}-${stripped.slice(12, 16)}-${stripped.slice(16, 20)}-${stripped.slice(20, 32)}`.toLowerCase()
    : stripped.toLowerCase();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(normalized)) {
    return { valid: false, canonical: '', version: 0, variant: 'Invalid', error: 'Invalid UUID format.' };
  }

  if (normalized === '00000000-0000-0000-0000-000000000000') {
    return { valid: true, canonical: normalized, version: 'Nil', variant: 'Nil UUID' };
  }
  if (normalized === 'ffffffff-ffff-ffff-ffff-ffffffffffff') {
    return { valid: true, canonical: normalized, version: 'Max', variant: 'Max UUID' };
  }

  const versionNibble = Number.parseInt(normalized[14], 16);
  const variantNibble = Number.parseInt(normalized[19], 16);
  let variant = 'Reserved';
  if ((variantNibble & 0x8) === 0) variant = 'NCS backward compatibility';
  else if ((variantNibble & 0xc) === 0x8) variant = 'RFC 4122 / RFC 9562';
  else if ((variantNibble & 0xe) === 0xc) variant = 'Microsoft COM/DCOM';

  let timestampIso: string | undefined;
  if (versionNibble === 7) {
    const hex48 = normalized.slice(0, 8) + normalized.slice(9, 13);
    const ms = Number.parseInt(hex48, 16);
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      timestampIso = d.toISOString();
    }
  }

  return {
    valid: true,
    canonical: normalized,
    version: versionNibble,
    variant,
    timestampIso
  };
}

// ============================================================================
// 10. ReDoS-Safe Regex Engine (Tester, Extractor, Splitter, Escape, Library)
// ============================================================================

export class ReDoSGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReDoSGuardError';
  }
}

export const REGEX_MAX_PATTERN_LENGTH = 1000;
export const REGEX_MAX_INPUT_LENGTH = 250_000;
const REGEX_MAX_MATCH_ITERATIONS = 10_000;
const REGEX_MAX_EXEC_MS = 250;

function readQuantifierAt(pattern: string, idx: number): { unbounded: boolean; repeatsMoreThanOne: boolean; nextIdx: number } | null {
  const ch = pattern[idx];
  if (ch === '+' || ch === '*') {
    let nextIdx = idx + 1;
    if (pattern[nextIdx] === '?' || pattern[nextIdx] === '+') nextIdx++;
    return { unbounded: true, repeatsMoreThanOne: true, nextIdx };
  }
  if (ch === '?') {
    let nextIdx = idx + 1;
    if (pattern[nextIdx] === '?' || pattern[nextIdx] === '+') nextIdx++;
    return { unbounded: false, repeatsMoreThanOne: false, nextIdx };
  }
  if (ch === '{') {
    const slice = pattern.slice(idx);
    const m = /^\{(\d+)(?:,(\d*))?\}/.exec(slice);
    if (m) {
      let nextIdx = idx + m[0].length;
      if (pattern[nextIdx] === '?' || pattern[nextIdx] === '+') nextIdx++;
      const min = Number.parseInt(m[1], 10);
      const maxStr = m[2];
      const unbounded = maxStr === '';
      const hasRange = maxStr !== undefined && maxStr !== '' && Number.parseInt(maxStr, 10) > min;
      const repeatsMoreThanOne = unbounded || (hasRange && Number.parseInt(maxStr, 10) > 1);
      return { unbounded, repeatsMoreThanOne, nextIdx };
    }
  }
  return null;
}

interface GroupFrame {
  hasQuantifierInside: boolean;
  hasAlternation: boolean;
  branchCount: number;
  hasVariableAtom: boolean;
}

/**
 * Structural ReDoS guard scanning regex syntax outside character classes & escapes
 * for nested quantifiers, quantified ambiguous alternations, and extreme nesting.
 */
export function assertSafeRegex(pattern: string, inputText?: string): void {
  if (pattern.length > REGEX_MAX_PATTERN_LENGTH) {
    throw new ReDoSGuardError(`Pattern exceeds maximum safe length (${REGEX_MAX_PATTERN_LENGTH} chars).`);
  }
  if (inputText !== undefined && inputText.length > REGEX_MAX_INPUT_LENGTH) {
    throw new ReDoSGuardError(`Input exceeds maximum safe length (${REGEX_MAX_INPUT_LENGTH.toLocaleString()} chars).`);
  }

  const stack: GroupFrame[] = [
    { hasQuantifierInside: false, hasAlternation: false, branchCount: 1, hasVariableAtom: false }
  ];
  let inCharClass = false;
  let lastAtomWasGroupFrame: GroupFrame | null = null;

  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\') {
      i++;
      lastAtomWasGroupFrame = null;
      continue;
    }

    if (inCharClass) {
      if (ch === ']') {
        inCharClass = false;
      }
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
      lastAtomWasGroupFrame = null;
      continue;
    }

    if (ch === '(') {
      if (stack.length >= 16) {
        throw new ReDoSGuardError('Regex group nesting is too deep (max 15 levels).');
      }
      stack.push({ hasQuantifierInside: false, hasAlternation: false, branchCount: 1, hasVariableAtom: false });
      lastAtomWasGroupFrame = null;
      continue;
    }

    if (ch === ')') {
      if (stack.length > 1) {
        const closed = stack.pop()!;
        const parent = stack[stack.length - 1];
        if (closed.hasQuantifierInside) parent.hasQuantifierInside = true;
        if (closed.hasVariableAtom) parent.hasVariableAtom = true;
        lastAtomWasGroupFrame = closed;
      } else {
        lastAtomWasGroupFrame = null;
      }
      continue;
    }

    if (ch === '|') {
      const top = stack[stack.length - 1];
      top.hasAlternation = true;
      top.branchCount++;
      lastAtomWasGroupFrame = null;
      continue;
    }

    const q = readQuantifierAt(pattern, i);
    if (q) {
      const top = stack[stack.length - 1];
      if (q.repeatsMoreThanOne) {
        top.hasQuantifierInside = true;
        top.hasVariableAtom = true;
        if (lastAtomWasGroupFrame) {
          if (lastAtomWasGroupFrame.hasQuantifierInside) {
            throw new ReDoSGuardError(
              'Blocked potentially catastrophic nested quantifier (e.g. (a+)+). Simplify or flatten the inner repetition.'
            );
          }
          if (lastAtomWasGroupFrame.hasAlternation && q.unbounded) {
            throw new ReDoSGuardError(
              'Blocked unbounded quantifier on alternation group (e.g. (a|b)+). Use a character class like [ab]+ or bounded repetition.'
            );
          }
        }
      }
      i = q.nextIdx - 1;
      lastAtomWasGroupFrame = null;
      continue;
    }

    lastAtomWasGroupFrame = null;
  }
}

export function compileSafeRegex(pattern: string, flags: string, inputText?: string): RegExp {
  assertSafeRegex(pattern, inputText);
  const cleanFlags = Array.from(new Set(flags.replace(/[^dgimsuvy]/g, ''))).join('');
  return new RegExp(pattern, cleanFlags);
}

export interface RegexMatchEntry {
  index: number;
  endIndex: number;
  match: string;
  groups: string[];
  namedGroups: Record<string, string>;
}

export interface RegexHighlightSegment {
  text: string;
  isMatch: boolean;
  matchIdx?: number;
}

export interface RegexTestResult {
  valid: boolean;
  redosBlocked: boolean;
  error: string | null;
  matches: RegexMatchEntry[];
  segments: RegexHighlightSegment[];
  replacedText: string;
  durationMs: number;
}

export function testRegex(
  pattern: string,
  flags: string,
  text: string,
  replacement?: string
): RegexTestResult {
  if (!pattern) {
    return {
      valid: true,
      redosBlocked: false,
      error: null,
      matches: [],
      segments: text ? [{ text, isMatch: false }] : [],
      replacedText: text,
      durationMs: 0
    };
  }

  let re: RegExp;
  try {
    re = compileSafeRegex(pattern, flags, text);
  } catch (err) {
    return {
      valid: false,
      redosBlocked: err instanceof ReDoSGuardError,
      error: err instanceof Error ? err.message : 'Invalid regular expression.',
      matches: [],
      segments: text ? [{ text, isMatch: false }] : [],
      replacedText: text,
      durationMs: 0
    };
  }

  const start = performance.now();
  const matches: RegexMatchEntry[] = [];
  const isGlobal = re.global;
  const execRe = new RegExp(re.source, re.flags);

  if (isGlobal) {
    let m: RegExpExecArray | null;
    while ((m = execRe.exec(text)) !== null) {
      matches.push({
        index: m.index,
        endIndex: m.index + m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => g ?? ''),
        namedGroups: m.groups ? { ...m.groups } : {}
      });
      if (m[0].length === 0) {
        execRe.lastIndex++;
      }
      if (matches.length >= REGEX_MAX_MATCH_ITERATIONS || performance.now() - start > REGEX_MAX_EXEC_MS) {
        return {
          valid: false,
          redosBlocked: true,
          error: `Regex execution aborted after ${matches.length} matches or ${REGEX_MAX_EXEC_MS}ms budget.`,
          matches,
          segments: [{ text, isMatch: false }],
          replacedText: text,
          durationMs: Math.round((performance.now() - start) * 100) / 100
        };
      }
    }
  } else {
    const m = execRe.exec(text);
    if (m) {
      matches.push({
        index: m.index,
        endIndex: m.index + m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => g ?? ''),
        namedGroups: m.groups ? { ...m.groups } : {}
      });
    }
  }

  const segments: RegexHighlightSegment[] = [];
  let cursor = 0;
  matches.forEach((m, idx) => {
    if (m.index > cursor) {
      segments.push({ text: text.slice(cursor, m.index), isMatch: false });
    }
    if (m.endIndex > m.index) {
      segments.push({ text: text.slice(m.index, m.endIndex), isMatch: true, matchIdx: idx });
    }
    cursor = Math.max(cursor, m.endIndex);
  });
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), isMatch: false });
  }

  let replacedText = text;
  if (replacement !== undefined) {
    try {
      replacedText = text.replace(new RegExp(re.source, re.flags), replacement);
    } catch {
      replacedText = text;
    }
  }

  return {
    valid: true,
    redosBlocked: false,
    error: null,
    matches,
    segments,
    replacedText,
    durationMs: Math.round((performance.now() - start) * 100) / 100
  };
}

export function extractRegexMatches(
  pattern: string,
  flags: string,
  text: string,
  options?: {
    groupIndex?: number;
    deduplicate?: boolean;
    sort?: boolean;
    format?: 'lines' | 'json' | 'csv';
  }
): { items: string[]; output: string; error: string | null; redosBlocked: boolean } {
  const effectiveFlags = flags.includes('g') ? flags : `${flags}g`;
  const tested = testRegex(pattern, effectiveFlags, text);
  if (!tested.valid) {
    return { items: [], output: '', error: tested.error, redosBlocked: tested.redosBlocked };
  }

  const groupIdx = Math.max(0, options?.groupIndex ?? 0);
  let items = tested.matches.map((m) => (groupIdx === 0 ? m.match : (m.groups[groupIdx - 1] ?? ''))).filter((v) => v !== '');

  if (options?.deduplicate) {
    items = Array.from(new Set(items));
  }
  if (options?.sort) {
    items = [...items].sort((a, b) => a.localeCompare(b));
  }

  const format = options?.format ?? 'lines';
  let output: string;
  if (format === 'json') {
    output = JSON.stringify(items, null, 2);
  } else if (format === 'csv') {
    output = items.map((item) => `"${item.replace(/"/g, '""')}"`).join('\n');
  } else {
    output = items.join('\n');
  }

  return { items, output, error: null, redosBlocked: false };
}

export function splitByRegex(
  pattern: string,
  flags: string,
  text: string,
  options?: {
    trimParts?: boolean;
    omitEmpty?: boolean;
    limit?: number;
    format?: 'lines' | 'json' | 'csv';
  }
): { parts: string[]; output: string; error: string | null; redosBlocked: boolean } {
  if (!pattern) {
    return { parts: text ? [text] : [], output: text, error: null, redosBlocked: false };
  }

  let re: RegExp;
  try {
    re = compileSafeRegex(pattern, flags.replace(/g/g, ''), text);
  } catch (err) {
    return {
      parts: [],
      output: '',
      error: err instanceof Error ? err.message : 'Invalid regular expression.',
      redosBlocked: err instanceof ReDoSGuardError
    };
  }

  let parts = options?.limit && options.limit > 0 ? text.split(re, options.limit) : text.split(re);
  if (options?.trimParts) {
    parts = parts.map((p) => p.trim());
  }
  if (options?.omitEmpty) {
    parts = parts.filter((p) => p.length > 0);
  }

  const format = options?.format ?? 'lines';
  let output: string;
  if (format === 'json') {
    output = JSON.stringify(parts, null, 2);
  } else if (format === 'csv') {
    output = parts.map((p) => `"${p.replace(/"/g, '""')}"`).join(',');
  } else {
    output = parts.join('\n');
  }

  return { parts, output, error: null, redosBlocked: false };
}

export type RegexEscapeMode = 'escape' | 'unescape';
export type RegexEscapeFlavor = 'js' | 'pcre' | 'python' | 're2';

export function escapeRegexString(input: string, flavor: RegexEscapeFlavor = 'js'): string {
  // Standard metacharacters: . * + ? ^ $ { } ( ) | [ ] \
  // For JS/PCRE also optionally escape / if used inside /.../ literals
  const escaped = input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (flavor === 'js') {
    return escaped.replace(/\//g, '\\/');
  }
  return escaped;
}

export function unescapeRegexString(input: string): string {
  return input.replace(/\\([.*+?^${}()|[\]\\/])/g, '$1');
}

export interface RegexLibraryEntry {
  id: string;
  title: string;
  category: string;
  pattern: string;
  flags: string;
  description: string;
  sample: string;
}

export const REGEX_LIBRARY: readonly RegexLibraryEntry[] = [
  { id: 'email', title: 'Email Address (Standard)', category: 'Web & Identity', pattern: '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$', flags: 'gm', description: 'Validates standard email format without nested backtracking.', sample: 'ada@jellykit.dev\ninvalid@@email\nuser.name+tag@sub.example.org' },
  { id: 'url', title: 'HTTP / HTTPS URL', category: 'Web & Identity', pattern: 'https?:\\/\\/[A-Za-z0-9.-]+(?::\\d{1,5})?(?:\\/[^\\s"\'<>]*)?', flags: 'g', description: 'Matches HTTP and HTTPS URLs with optional port and path.', sample: 'Visit https://jellykitsite.github.io/tools/regex-tester/ or http://127.0.0.1:4179/health' },
  { id: 'ipv4', title: 'IPv4 Address', category: 'Networking', pattern: '\\b(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)){3}\\b', flags: 'g', description: 'Matches valid IPv4 dotted-quad addresses (0.0.0.0–255.255.255.255).', sample: '192.168.1.1\n10.0.0.255\n999.1.2.3' },
  { id: 'uuid', title: 'UUID (v1–v8)', category: 'Identifiers', pattern: '\\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\\b', flags: 'g', description: 'Matches canonical RFC 4122 / RFC 9562 UUID strings.', sample: '550e8400-e29b-41d4-a716-446655440000' },
  { id: 'semver', title: 'Semantic Version (SemVer 2.0)', category: 'DevOps', pattern: '^v?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?$', flags: 'gm', description: 'Matches SemVer 2.0.0 versions with optional prerelease and build metadata.', sample: '1.4.0\nv2.10.3-beta.1+build.42\n01.2.3' },
  { id: 'iso-date', title: 'ISO 8601 Date (YYYY-MM-DD)', category: 'Date & Time', pattern: '\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b', flags: 'g', description: 'Matches ISO calendar dates with valid month and day bounds.', sample: '2026-12-07\n2026-13-40\n1999-01-31' },
  { id: 'hex-color', title: 'CSS Hex Color (#RGB / #RRGGBB / #RRGGBBAA)', category: 'Design & CSS', pattern: '#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\\b', flags: 'g', description: 'Matches 3, 4, 6, or 8 digit hexadecimal color codes.', sample: 'color: #ffd84d; border: #111; overlay: #5b7cfa80;' },
  { id: 'slug', title: 'URL Slug (kebab-case)', category: 'Web & Identity', pattern: '^(?!-)(?!.*--)[a-z0-9-]+(?<!-)$', flags: 'gm', description: 'Matches lowercase alphanumeric kebab-case URL slugs.', sample: 'regex-library\njwt-decoder\nInvalid_Slug' },
  { id: 'jwt', title: 'JSON Web Token (JWT)', category: 'Security', pattern: '\\beyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*\\b', flags: 'g', description: 'Detects 3-part Base64URL JWT tokens starting with JSON header.', sample: 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature123' },
  { id: 'mac', title: 'MAC Address (Colon or Hyphen)', category: 'Networking', pattern: '\\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\\b', flags: 'g', description: 'Matches IEEE 802 6-octet hardware MAC addresses.', sample: '00:1A:2B:3C:4D:5E or AA-BB-CC-DD-EE-FF' },
  { id: 'e164', title: 'E.164 International Phone', category: 'Web & Identity', pattern: '^\\+[1-9]\\d{6,14}$', flags: 'gm', description: 'Matches international phone numbers in E.164 format.', sample: '+14155552671\n+442071838750\n415-555-2671' },
  { id: 'strong-pw', title: 'Strong Password (>=10 chars, mixed)', category: 'Security', pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{10,}$', flags: 'gm', description: 'Requires upper, lower, digit, symbol, and minimum length 10.', sample: 'Str0ng!Pass2026\nweakpass' }
] as const;

// ============================================================================
// 11. SemVer 2.0.0 Parser & Range Calculator
// ============================================================================

export interface ParsedSemver {
  valid: boolean;
  raw: string;
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<string | number>;
  build: string[];
  normalized: string;
  error?: string;
}

const SEMVER_REGEX = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseSemver(raw: string, allowLeadingEquals = false): ParsedSemver {
  let cleaned = raw.trim();
  if (allowLeadingEquals) cleaned = cleaned.replace(/^=\s*/, '');
  const m = SEMVER_REGEX.exec(cleaned);
  if (!m) {
    return {
      valid: false,
      raw,
      major: 0,
      minor: 0,
      patch: 0,
      prerelease: [],
      build: [],
      normalized: '',
      error: `Invalid SemVer 2.0.0 string: "${raw.trim()}". Expected MAJOR.MINOR.PATCH[-prerelease][+build] without leading zeros.`
    };
  }

  const major = Number.parseInt(m[1], 10);
  const minor = Number.parseInt(m[2], 10);
  const patch = Number.parseInt(m[3], 10);
  const prereleaseRaw = m[4] ? m[4].split('.') : [];

  for (const id of prereleaseRaw) {
    if (/^\d+$/.test(id) && id.length > 1 && id.startsWith('0')) {
      return {
        valid: false,
        raw,
        major: 0,
        minor: 0,
        patch: 0,
        prerelease: [],
        build: [],
        normalized: '',
        error: `Numeric prerelease identifier "${id}" cannot have leading zeros.`
      };
    }
  }

  const prerelease = prereleaseRaw.map((id) => (/^\d+$/.test(id) ? Number.parseInt(id, 10) : id));
  const build = m[5] ? m[5].split('.') : [];
  const preSuffix = prerelease.length > 0 ? `-${prerelease.join('.')}` : '';
  const buildSuffix = build.length > 0 ? `+${build.join('.')}` : '';

  return {
    valid: true,
    raw,
    major,
    minor,
    patch,
    prerelease,
    build,
    normalized: `${major}.${minor}.${patch}${preSuffix}${buildSuffix}`
  };
}

export function compareParsedSemver(a: ParsedSemver, b: ParsedSemver): -1 | 0 | 1 {
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;

  // No prerelease > having prerelease
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;

  const len = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < len; i++) {
    if (i >= a.prerelease.length) return -1;
    if (i >= b.prerelease.length) return 1;
    const ai = a.prerelease[i];
    const bi = b.prerelease[i];
    if (ai === bi) continue;
    const aNum = typeof ai === 'number';
    const bNum = typeof bi === 'number';
    if (aNum && bNum) return (ai as number) > (bi as number) ? 1 : -1;
    if (aNum) return -1; // numeric < alphanumeric
    if (bNum) return 1;
    return String(ai) > String(bi) ? 1 : -1;
  }
  return 0;
}

export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa.valid) throw new Error(pa.error);
  if (!pb.valid) throw new Error(pb.error);
  return compareParsedSemver(pa, pb);
}

export type SemverBumpType = 'major' | 'minor' | 'patch' | 'premajor' | 'preminor' | 'prepatch' | 'prerelease';

export function bumpSemver(version: string, bump: SemverBumpType, preid = 'alpha'): string {
  const p = parseSemver(version);
  if (!p.valid) throw new Error(p.error);

  let { major, minor, patch, prerelease } = p;
  const tag = preid.trim() || 'alpha';

  switch (bump) {
    case 'major':
      if (minor === 0 && patch === 0 && prerelease.length > 0) return `${major}.0.0`;
      return `${major + 1}.0.0`;
    case 'minor':
      if (patch === 0 && prerelease.length > 0) return `${major}.${minor}.0`;
      return `${major}.${minor + 1}.0`;
    case 'patch':
      if (prerelease.length > 0) return `${major}.${minor}.${patch}`;
      return `${major}.${minor}.${patch + 1}`;
    case 'premajor':
      return `${major + 1}.0.0-${tag}.0`;
    case 'preminor':
      return `${major}.${minor + 1}.0-${tag}.0`;
    case 'prepatch':
      return `${major}.${minor}.${patch + 1}-${tag}.0`;
    case 'prerelease': {
      if (prerelease.length === 0) {
        return `${major}.${minor}.${patch + 1}-${tag}.0`;
      }
      const nextPre = [...prerelease];
      for (let i = nextPre.length - 1; i >= 0; i--) {
        if (typeof nextPre[i] === 'number') {
          nextPre[i] = (nextPre[i] as number) + 1;
          return `${major}.${minor}.${patch}-${nextPre.join('.')}`;
        }
      }
      nextPre.push(0);
      return `${major}.${minor}.${patch}-${nextPre.join('.')}`;
    }
  }
}

interface PrimitiveComparator {
  op: '<' | '<=' | '>' | '>=' | '=';
  version: ParsedSemver;
}

function parsePartialTuple(raw: string): { major: number | null; minor: number | null; patch: number | null; prerelease: Array<string | number> } | null {
  const clean = raw.trim().replace(/^v/, '');
  if (!clean || clean === '*' || clean.toLowerCase() === 'x') {
    return { major: null, minor: null, patch: null, prerelease: [] };
  }
  const [mainPart, prePart] = clean.split('-', 2);
  const segs = mainPart.split('.');
  if (segs.length > 3) return null;

  const parseSeg = (s: string | undefined): number | null => {
    if (s === undefined || s === '*' || s.toLowerCase() === 'x') return null;
    if (!/^(0|[1-9]\d*)$/.test(s)) return Number.NaN;
    return Number.parseInt(s, 10);
  };

  const major = parseSeg(segs[0]);
  const minor = parseSeg(segs[1]);
  const patch = parseSeg(segs[2]);
  if (Number.isNaN(major) || Number.isNaN(minor) || Number.isNaN(patch)) return null;

  const prerelease = prePart
    ? prePart.split('.').map((id) => (/^\d+$/.test(id) ? Number.parseInt(id, 10) : id))
    : [];

  return { major, minor, patch, prerelease };
}

function makeSemver(major: number, minor: number, patch: number, prerelease: Array<string | number> = []): ParsedSemver {
  return {
    valid: true,
    raw: `${major}.${minor}.${patch}`,
    major,
    minor,
    patch,
    prerelease,
    build: [],
    normalized: `${major}.${minor}.${patch}${prerelease.length ? `-${prerelease.join('.')}` : ''}`
  };
}

function expandComparatorToken(token: string): PrimitiveComparator[] {
  const t = token.trim();
  if (!t || t === '*' || t.toLowerCase() === 'x') {
    return [{ op: '>=', version: makeSemver(0, 0, 0) }];
  }

  // Caret range ^
  if (t.startsWith('^')) {
    const p = parsePartialTuple(t.slice(1));
    if (!p) throw new Error(`Invalid caret range "${t}".`);
    if (p.major === null) return [{ op: '>=', version: makeSemver(0, 0, 0) }];
    const min = makeSemver(p.major, p.minor ?? 0, p.patch ?? 0, p.prerelease);
    let max: ParsedSemver;
    if (p.major > 0) {
      max = makeSemver(p.major + 1, 0, 0, [0]);
    } else if (p.minor !== null && p.minor > 0) {
      max = makeSemver(0, p.minor + 1, 0, [0]);
    } else if (p.minor === null) {
      max = makeSemver(1, 0, 0, [0]);
    } else if (p.patch === null) {
      max = makeSemver(0, 1, 0, [0]);
    } else {
      max = makeSemver(0, 0, p.patch + 1, [0]);
    }
    return [{ op: '>=', version: min }, { op: '<', version: max }];
  }

  // Tilde range ~
  if (t.startsWith('~')) {
    const p = parsePartialTuple(t.slice(1));
    if (!p) throw new Error(`Invalid tilde range "${t}".`);
    if (p.major === null) return [{ op: '>=', version: makeSemver(0, 0, 0) }];
    const min = makeSemver(p.major, p.minor ?? 0, p.patch ?? 0, p.prerelease);
    const max =
      p.minor === null
        ? makeSemver(p.major + 1, 0, 0, [0])
        : makeSemver(p.major, p.minor + 1, 0, [0]);
    return [{ op: '>=', version: min }, { op: '<', version: max }];
  }

  // Explicit comparator operator
  const opMatch = /^(>=|<=|>|<|=)\s*(.+)$/.exec(t);
  if (opMatch) {
    const op = opMatch[1] as PrimitiveComparator['op'];
    const parsed = parseSemver(opMatch[2]);
    if (!parsed.valid) {
      const partial = parsePartialTuple(opMatch[2]);
      if (!partial || partial.major === null) throw new Error(`Invalid comparator "${t}".`);
      return [{ op, version: makeSemver(partial.major, partial.minor ?? 0, partial.patch ?? 0, partial.prerelease) }];
    }
    return [{ op, version: parsed }];
  }

  // Plain or x-range e.g. 1.2.x or 1.2.3
  const partial = parsePartialTuple(t);
  if (!partial) throw new Error(`Invalid version/range "${t}".`);
  if (partial.major === null) return [{ op: '>=', version: makeSemver(0, 0, 0) }];
  if (partial.minor === null) {
    return [
      { op: '>=', version: makeSemver(partial.major, 0, 0) },
      { op: '<', version: makeSemver(partial.major + 1, 0, 0, [0]) }
    ];
  }
  if (partial.patch === null) {
    return [
      { op: '>=', version: makeSemver(partial.major, partial.minor, 0) },
      { op: '<', version: makeSemver(partial.major, partial.minor + 1, 0, [0]) }
    ];
  }
  return [{ op: '=', version: makeSemver(partial.major, partial.minor, partial.patch, partial.prerelease) }];
}

function parseComparatorSet(setExpr: string): PrimitiveComparator[] {
  const trimmed = setExpr.trim();
  if (!trimmed) return [{ op: '>=', version: makeSemver(0, 0, 0) }];

  // Hyphen range: A - B
  const hyphenParts = trimmed.split(/\s+-\s+/);
  if (hyphenParts.length === 2) {
    const left = parsePartialTuple(hyphenParts[0]);
    const right = parsePartialTuple(hyphenParts[1]);
    if (!left || !right || left.major === null || right.major === null) {
      throw new Error(`Invalid hyphen range "${trimmed}".`);
    }
    const min = makeSemver(left.major, left.minor ?? 0, left.patch ?? 0, left.prerelease);
    const out: PrimitiveComparator[] = [{ op: '>=', version: min }];
    if (right.minor === null) {
      out.push({ op: '<', version: makeSemver(right.major + 1, 0, 0, [0]) });
    } else if (right.patch === null) {
      out.push({ op: '<', version: makeSemver(right.major, right.minor + 1, 0, [0]) });
    } else {
      out.push({ op: '<=', version: makeSemver(right.major, right.minor, right.patch, right.prerelease) });
    }
    return out;
  }

  // Normalize spaces after operators like ">= 1.2.0" -> ">=1.2.0"
  const normalized = trimmed.replace(/(>=|<=|>|<|=)\s+/g, '$1');
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const comps: PrimitiveComparator[] = [];
  for (const tok of tokens) {
    comps.push(...expandComparatorToken(tok));
  }
  return comps;
}

function matchesComparator(ver: ParsedSemver, comp: PrimitiveComparator): boolean {
  const cmp = compareParsedSemver(ver, comp.version);
  switch (comp.op) {
    case '=':
      return cmp === 0;
    case '>':
      return cmp > 0;
    case '>=':
      return cmp >= 0;
    case '<':
      return cmp < 0;
    case '<=':
      return cmp <= 0;
  }
}

export function satisfiesSemverRange(version: string, range: string, includePrerelease = false): boolean {
  const ver = parseSemver(version);
  if (!ver.valid) throw new Error(ver.error);

  const orBranches = range.split('||');
  for (const branch of orBranches) {
    const comps = parseComparatorSet(branch);
    const allMatch = comps.every((c) => matchesComparator(ver, c));
    if (!allMatch) continue;

    if (ver.prerelease.length > 0 && !includePrerelease) {
      const hasMatchingTuplePre = comps.some(
        (c) =>
          c.version.prerelease.length > 0 &&
          c.version.major === ver.major &&
          c.version.minor === ver.minor &&
          c.version.patch === ver.patch
      );
      if (!hasMatchingTuplePre) continue;
    }
    return true;
  }
  return false;
}

export interface SemverRangeEvaluation {
  validRange: boolean;
  error?: string;
  matching: string[];
  nonMatching: string[];
  invalidVersions: string[];
  maxSatisfying: string | null;
  minSatisfying: string | null;
}

export function evaluateSemverRange(
  range: string,
  versionsText: string,
  includePrerelease = false
): SemverRangeEvaluation {
  try {
    // Validate range syntax first
    range.split('||').forEach((b) => parseComparatorSet(b));
  } catch (err) {
    return {
      validRange: false,
      error: err instanceof Error ? err.message : 'Invalid SemVer range.',
      matching: [],
      nonMatching: [],
      invalidVersions: [],
      maxSatisfying: null,
      minSatisfying: null
    };
  }

  const lines = versionsText
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const matchingParsed: ParsedSemver[] = [];
  const nonMatching: string[] = [];
  const invalidVersions: string[] = [];

  for (const v of lines) {
    const p = parseSemver(v);
    if (!p.valid) {
      invalidVersions.push(v);
      continue;
    }
    if (satisfiesSemverRange(p.normalized, range, includePrerelease)) {
      matchingParsed.push(p);
    } else {
      nonMatching.push(p.normalized);
    }
  }

  matchingParsed.sort(compareParsedSemver);
  const matching = matchingParsed.map((p) => p.normalized);

  return {
    validRange: true,
    matching,
    nonMatching,
    invalidVersions,
    maxSatisfying: matching.length > 0 ? matching[matching.length - 1] : null,
    minSatisfying: matching.length > 0 ? matching[0] : null
  };
}

// ============================================================================
// 12. Timestamp Converter
// ============================================================================

export type TimestampInputUnit = 'auto' | 's' | 'ms' | 'us' | 'ns';

export interface TimestampTimezoneRow {
  zone: string;
  label: string;
  formatted: string;
}

export interface TimestampConversionResult {
  valid: boolean;
  detectedUnit: 's' | 'ms' | 'us' | 'ns' | 'date';
  epochSeconds: number;
  epochMillis: number;
  epochMicros: string;
  epochNanos: string;
  isoUtc: string;
  isoLocal: string;
  rfc2822: string;
  relative: string;
  dayOfYear: number;
  weekNumber: number;
  isLeapYear: boolean;
  timezoneRows: TimestampTimezoneRow[];
  error?: string;
}

const DEFAULT_TIMEZONES: ReadonlyArray<{ zone: string; label: string }> = [
  { zone: 'UTC', label: 'UTC' },
  { zone: 'America/New_York', label: 'New York (ET)' },
  { zone: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
  { zone: 'Europe/London', label: 'London (UK)' },
  { zone: 'Europe/Berlin', label: 'Berlin (CET)' },
  { zone: 'Asia/Kolkata', label: 'India (IST)' },
  { zone: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { zone: 'Australia/Sydney', label: 'Sydney (AEST)' }
];

function formatRelativeTime(diffMs: number): string {
  const absSec = Math.round(Math.abs(diffMs) / 1000);
  if (absSec < 5) return 'just now';
  const units: Array<[string, number]> = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
    ['second', 1]
  ];
  for (const [name, size] of units) {
    if (absSec >= size) {
      const n = Math.floor(absSec / size);
      const plural = n === 1 ? name : `${name}s`;
      return diffMs >= 0 ? `in ${n} ${plural}` : `${n} ${plural} ago`;
    }
  }
  return 'just now';
}

function toLocalIsoString(date: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absOff = Math.abs(offsetMin);
  const offH = pad(Math.floor(absOff / 60));
  const offM = pad(absOff % 60);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}${sign}${offH}:${offM}`;
}

function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export function convertTimestamp(
  rawInput: string,
  options?: { unit?: TimestampInputUnit; nowMs?: number; extraDeltaSeconds?: number }
): TimestampConversionResult {
  const trimmed = rawInput.trim();
  const nowMs = options?.nowMs ?? Date.now();
  const unit = options?.unit ?? 'auto';
  const deltaMs = Math.round((options?.extraDeltaSeconds ?? 0) * 1000);

  let ms: number;
  let detectedUnit: TimestampConversionResult['detectedUnit'] = 'date';

  if (!trimmed || trimmed.toLowerCase() === 'now') {
    ms = nowMs;
    detectedUnit = 'ms';
  } else if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      return {
        valid: false,
        detectedUnit: 's',
        epochSeconds: 0,
        epochMillis: 0,
        epochMicros: '0',
        epochNanos: '0',
        isoUtc: '',
        isoLocal: '',
        rfc2822: '',
        relative: '',
        dayOfYear: 0,
        weekNumber: 0,
        isLeapYear: false,
        timezoneRows: [],
        error: 'Timestamp number is out of range.'
      };
    }

    let resolvedUnit: 's' | 'ms' | 'us' | 'ns';
    if (unit !== 'auto') {
      resolvedUnit = unit;
    } else {
      const intDigits = trimmed.replace(/^-/, '').split('.')[0].length;
      if (intDigits >= 17) resolvedUnit = 'ns';
      else if (intDigits >= 14) resolvedUnit = 'us';
      else if (intDigits >= 11) resolvedUnit = 'ms';
      else resolvedUnit = 's';
    }

    detectedUnit = resolvedUnit;
    if (resolvedUnit === 's') ms = Math.round(num * 1000);
    else if (resolvedUnit === 'ms') ms = Math.round(num);
    else if (resolvedUnit === 'us') ms = Math.round(num / 1000);
    else ms = Math.round(num / 1_000_000);
  } else {
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) {
      return {
        valid: false,
        detectedUnit: 'date',
        epochSeconds: 0,
        epochMillis: 0,
        epochMicros: '0',
        epochNanos: '0',
        isoUtc: '',
        isoLocal: '',
        rfc2822: '',
        relative: '',
        dayOfYear: 0,
        weekNumber: 0,
        isLeapYear: false,
        timezoneRows: [],
        error: 'Could not parse timestamp or date string. Try a Unix epoch (e.g. 1700000000) or ISO 8601 date.'
      };
    }
    ms = parsed;
    detectedUnit = 'date';
  }

  ms += deltaMs;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return {
      valid: false,
      detectedUnit,
      epochSeconds: 0,
      epochMillis: 0,
      epochMicros: '0',
      epochNanos: '0',
      isoUtc: '',
      isoLocal: '',
      rfc2822: '',
      relative: '',
      dayOfYear: 0,
      weekNumber: 0,
      isLeapYear: false,
      timezoneRows: [],
      error: 'Date is outside valid ECMAScript Date range.'
    };
  }

  const year = date.getUTCFullYear();
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const startOfYear = Date.UTC(year, 0, 0);
  const dayOfYear = Math.floor((Date.UTC(year, date.getUTCMonth(), date.getUTCDate()) - startOfYear) / 86_400_000);

  const timezoneRows: TimestampTimezoneRow[] = DEFAULT_TIMEZONES.map(({ zone, label }) => {
    let formatted: string;
    try {
      formatted = new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZoneName: 'short'
      }).format(date);
    } catch {
      formatted = date.toISOString();
    }
    return { zone, label, formatted };
  });

  const epochMillis = date.getTime();
  const epochSeconds = Math.floor(epochMillis / 1000);

  return {
    valid: true,
    detectedUnit,
    epochSeconds,
    epochMillis,
    epochMicros: (BigInt(epochMillis) * 1000n).toString(),
    epochNanos: (BigInt(epochMillis) * 1_000_000n).toString(),
    isoUtc: date.toISOString(),
    isoLocal: toLocalIsoString(date),
    rfc2822: date.toUTCString(),
    relative: formatRelativeTime(epochMillis - nowMs),
    dayOfYear,
    weekNumber: getIsoWeekNumber(date),
    isLeapYear,
    timezoneRows
  };
}
