import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m44Tools from '../../src/tools/developer/batch-m4-4';
import m44I18n from '../../src/i18n/tools/m4_4.json';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM44Ui from '../../src/tools/developer/batch-m4-4-ui';
import {
  computeAllHashes,
  decodeJwt,
  hashText,
  hmacText,
  md5Hex,
  signJwt
} from '../../src/engines/encoding-crypto';
import {
  GIT_COMMAND_REFERENCE,
  REGEX_LIBRARY,
  ReDoSGuardError,
  assertSafeRegex,
  buildConventionalCommit,
  bumpSemver,
  compareSemver,
  computeTextDiff,
  convertTimestamp,
  escapeRegexString,
  evaluateSemverRange,
  extractRegexMatches,
  generateGitBranchName,
  generateGitignore,
  generateNanoids,
  generateUuidV4,
  generateUuidV7,
  getNextCronRuns,
  inspectCronExpression,
  inspectUuid,
  parseChmodInput,
  parseConventionalCommit,
  parseSemver,
  renderGitCommand,
  satisfiesSemverRange,
  splitByRegex,
  testRegex,
  unescapeRegexString,
  validateGitBranchName
} from '../../src/engines/dev-utilities';

const EXPECTED_SLUGS = [
  'chmod-calculator',
  'conventional-commit',
  'cron-helper',
  'diff-checker',
  'git-branch-name',
  'git-commands',
  'gitignore-generator',
  'hash-generator',
  'jwt-decoder',
  'jwt-generator',
  'nanoid-generator',
  'regex-escape',
  'regex-library',
  'regex-match-extractor',
  'regex-splitter',
  'regex-tester',
  'semver-calculator',
  'semver-parser',
  'timestamp-converter',
  'uuid-generator'
] as const;

describe('M4.4 Batch Manifest & i18n Coverage', () => {
  it('registers all 20 M4.4 developer tools with valid i18n metadata and lazy UI loader', () => {
    expect(m44Tools).toHaveLength(20);
    const slugs = m44Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m44Tools) {
      expect(tool.category).toBe('developer');
      expect(tool.milestone).toBe('M4.4');
      expect(typeof tool.load).toBe('function');
      const meta = (m44I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(2);
      expect(meta.shortDesc.length).toBeGreaterThan(10);
    }
  });
});

describe('M4.4 Hashing, HMAC & JWT Engine', () => {
  it('computes RFC 1321 MD5 test vectors accurately', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex('message digest')).toBe('f96b697d7cb7938d525a2f31aaf161d0');
    expect(md5Hex('abcdefghijklmnopqrstuvwxyz')).toBe('c3fcd3d76192e4007dfb496cca67e13b');
  });

  it('computes Web Crypto SHA digests and HMAC digests', async () => {
    const sha256 = await hashText('SHA-256', 'abc');
    expect(sha256.hex).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

    const all = await computeAllHashes('hello');
    expect(all.map((d) => d.algorithm)).toEqual(['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']);
    expect(all[0].hex).toBe('5d41402abc4b2a76b9719d911017c592');

    const mac = await hmacText('SHA-256', 'key', 'The quick brown fox jumps over the lazy dog');
    expect(mac.hex).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });

  it('signs and verifies HS256/HS384/HS512 JWTs and detects expiry/tampering', async () => {
    const nowMs = 1_700_000_000_000;
    for (const alg of ['HS256', 'HS384', 'HS512'] as const) {
      const signed = await signJwt(
        { sub: 'u_1', role: 'admin' },
        'top-secret',
        { algorithm: alg, autoIat: true, expiresInSeconds: 600, nowMs }
      );
      expect(signed.token.split('.')).toHaveLength(3);

      const verified = await decodeJwt(`Bearer ${signed.token}`, {
        secret: 'top-secret',
        nowMs: nowMs + 100_000
      });
      expect(verified.strippedBearer).toBe(true);
      expect(verified.algorithm).toBe(alg);
      expect(verified.signatureVerified).toBe(true);
      expect(verified.isExpired).toBe(false);

      const wrongSecret = await decodeJwt(signed.token, { secret: 'wrong-secret', nowMs });
      expect(wrongSecret.signatureVerified).toBe(false);

      const expired = await decodeJwt(signed.token, {
        secret: 'top-secret',
        nowMs: nowMs + 700_000
      });
      expect(expired.isExpired).toBe(true);
    }

    const unsigned = await decodeJwt('eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxMjMifQ.');
    expect(unsigned.warnings.some((w) => w.includes('alg is "none"'))).toBe(true);
  });
});

describe('M4.4 Chmod, Conventional Commit, Cron & Diff', () => {
  it('converts chmod octal and symbolic permissions bidirectionally', () => {
    const res755 = parseChmodInput('755', 'run.sh');
    expect(res755.octal3).toBe('755');
    expect(res755.symbolic).toBe('rwxr-xr-x');
    expect(res755.command).toBe('chmod 755 run.sh');

    const resSym = parseChmodInput('-rw-r--r--', 'README.md');
    expect(resSym.octal3).toBe('644');

    const resSpecial = parseChmodInput('4755', 'sudo-bin');
    expect(resSpecial.symbolic).toBe('rwsr-xr-x');
    expect(resSpecial.permissions.special.setuid).toBe(true);
    expect(parseChmodInput('rwsr-xr-t').octal4).toBe('5755');
  });

  it('builds and parses Conventional Commits', () => {
    const built = buildConventionalCommit({
      type: 'feat',
      scope: 'cli',
      breaking: true,
      description: 'drop legacy flag',
      breakingDescription: 'Use --json instead.'
    });
    expect(built.header).toBe('feat(cli)!: drop legacy flag');
    expect(built.semverBump).toBe('MAJOR');

    const parsed = parseConventionalCommit(built.message);
    expect(parsed.valid).toBe(true);
    expect(parsed.type).toBe('feat');
    expect(parsed.scope).toBe('cli');
    expect(parsed.breaking).toBe(true);
    expect(parsed.footers).toEqual([{ token: 'BREAKING CHANGE', value: 'Use --json instead.' }]);

    expect(parseConventionalCommit('bad commit without colon').valid).toBe(false);
  });

  it('parses cron expressions and computes deterministic next runs', () => {
    const fromDate = new Date('2026-01-01T00:00:00Z');
    const runs = getNextCronRuns('*/15 * * * *', 4, { fromDate, utc: true });
    expect(runs.map((d) => d.toISOString())).toEqual([
      '2026-01-01T00:15:00.000Z',
      '2026-01-01T00:30:00.000Z',
      '2026-01-01T00:45:00.000Z',
      '2026-01-01T01:00:00.000Z'
    ]);

    const weekdays = inspectCronExpression('0 9 * * MON-FRI', 3, { fromDate, utc: true });
    expect(weekdays.valid).toBe(true);
    expect(weekdays.description).toContain('09:00');

    // Leap day check: 2028 is the next leap year after 2026
    const leapRuns = getNextCronRuns('0 0 29 2 *', 1, { fromDate, utc: true });
    expect(leapRuns[0].toISOString()).toBe('2028-02-29T00:00:00.000Z');

    expect(inspectCronExpression('99 * * * *').valid).toBe(false);
  });

  it('computes line/word/char diffs and unified patches', () => {
    const diff = computeTextDiff('a\nb\nc\n', 'a\nx\nc\nd\n', { mode: 'lines' });
    expect(diff.stats.added).toBe(2);
    expect(diff.stats.removed).toBe(1);
    expect(diff.unifiedPatch).toContain('-b');
    expect(diff.unifiedPatch).toContain('+x');
    expect(diff.sideBySide.some((r) => r.kind === 'modified')).toBe(true);
  });
});

describe('M4.4 Git Tools, NanoID, UUID, SemVer & Timestamp', () => {
  it('generates and validates git branch names, commands, and gitignore', () => {
    const branch = generateGitBranchName({
      type: 'feature',
      ticket: 'JELLY-99',
      description: 'Add Café & Regex Support!'
    });
    expect(branch.valid).toBe(true);
    expect(branch.branchName).toBe('feature/jelly-99-add-cafe-regex-support');
    expect(validateGitBranchName('bad..branch').valid).toBe(false);

    expect(renderGitCommand(GIT_COMMAND_REFERENCE[3].template, { branch: 'feat/x' })).toBe('git switch -c feat/x');

    const gi = generateGitignore(['node', 'macos'], 'custom.tmp\nnode_modules/');
    expect(gi).toContain('node_modules/');
    expect(gi).toContain('.DS_Store');
    expect(gi).toContain('custom.tmp');
    // Deduplicated node_modules/
    expect(gi.match(/node_modules\//g)).toHaveLength(1);
  });

  it('generates NanoIDs and RFC 4122/9562 UUID v4 & v7', () => {
    const nano = generateNanoids({ size: 12, count: 4, preset: 'hex-lower' });
    expect(nano.ids).toHaveLength(4);
    expect(nano.ids.every((id) => /^[0-9a-f]{12}$/.test(id))).toBe(true);

    const v4 = generateUuidV4();
    const v4Info = inspectUuid(v4);
    expect(v4Info.valid).toBe(true);
    expect(v4Info.version).toBe(4);

    const v7a = generateUuidV7(1_700_000_000_000);
    const v7b = generateUuidV7(1_700_000_000_000);
    expect(v7a < v7b).toBe(true);
    const v7Info = inspectUuid(v7a);
    expect(v7Info.version).toBe(7);
    expect(v7Info.timestampIso).toBe('2023-11-14T22:13:20.000Z');
  });

  it('parses, compares, bumps, and evaluates SemVer 2.0.0 ranges', () => {
    expect(parseSemver('01.2.3').valid).toBe(false);
    expect(parseSemver('v1.2.3-alpha.1+build.9').major).toBe(1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.beta')).toBe(-1);
    expect(compareSemver('1.0.0-rc.1', '1.0.0')).toBe(-1);
    expect(compareSemver('1.0.0+a', '1.0.0+b')).toBe(0);

    expect(bumpSemver('1.2.3', 'minor')).toBe('1.3.0');
    expect(bumpSemver('1.2.3-alpha.0', 'prerelease')).toBe('1.2.3-alpha.1');

    expect(satisfiesSemverRange('1.5.2', '^1.2.0')).toBe(true);
    expect(satisfiesSemverRange('2.0.0', '^1.2.0')).toBe(false);
    expect(satisfiesSemverRange('0.2.5', '^0.2.3')).toBe(true);
    expect(satisfiesSemverRange('0.3.0', '^0.2.3')).toBe(false);
    expect(satisfiesSemverRange('1.2.9', '~1.2.3')).toBe(true);
    expect(satisfiesSemverRange('1.5.0', '1.2.0 - 2.0.0')).toBe(true);

    const evalRes = evaluateSemverRange('^1.0.0 || ~2.1.0', '0.9.0\n1.0.0\n1.9.4\n2.1.3\n2.2.0');
    expect(evalRes.matching).toEqual(['1.0.0', '1.9.4', '2.1.3']);
    expect(evalRes.maxSatisfying).toBe('2.1.3');
  });

  it('converts timestamps across s/ms/us/ns and ISO dates', () => {
    const res = convertTimestamp('1700000000', { nowMs: 1_700_003_600_000 });
    expect(res.valid).toBe(true);
    expect(res.detectedUnit).toBe('s');
    expect(res.isoUtc).toBe('2023-11-14T22:13:20.000Z');
    expect(res.relative).toBe('1 hour ago');

    const nsRes = convertTimestamp('1700000000000000000');
    expect(nsRes.detectedUnit).toBe('ns');
    expect(nsRes.epochSeconds).toBe(1700000000);
  });
});

describe('M4.4 ReDoS-Safe Regex Suite', () => {
  it('blocks catastrophic nested quantifiers and ambiguous quantified alternations', () => {
    expect(() => assertSafeRegex('(a+)+')).toThrow(ReDoSGuardError);
    expect(() => assertSafeRegex('(a*)*')).toThrow(ReDoSGuardError);
    expect(() => assertSafeRegex('([a-z]+)+')).toThrow(ReDoSGuardError);
    expect(() => assertSafeRegex('(a|aa)+')).toThrow(ReDoSGuardError);

    const blocked = testRegex('(a+)+$', 'g', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaa!');
    expect(blocked.valid).toBe(false);
    expect(blocked.redosBlocked).toBe(true);
    expect(blocked.error).toContain('nested quantifier');
  });

  it('tests, extracts, splits, escapes, and verifies regex library presets safely', () => {
    const tested = testRegex('(\\w+)=(\\d+)', 'g', 'a=1 b=22', '$1:$2');
    expect(tested.valid).toBe(true);
    expect(tested.matches).toHaveLength(2);
    expect(tested.replacedText).toBe('a:1 b:22');

    const extracted = extractRegexMatches('id:(\\d+)', 'g', 'id:2 id:1 id:2', {
      groupIndex: 1,
      deduplicate: true,
      sort: true,
      format: 'json'
    });
    expect(JSON.parse(extracted.output)).toEqual(['1', '2']);

    const split = splitByRegex('[,;]+', '', ' a , ; b , ', { trimParts: true, omitEmpty: true });
    expect(split.parts).toEqual(['a', 'b']);

    const escaped = escapeRegexString('a.b(c)[1]/x', 'js');
    expect(escaped).toBe('a\\.b\\(c\\)\\[1\\]\\/x');
    expect(unescapeRegexString(escaped)).toBe('a.b(c)[1]/x');

    for (const entry of REGEX_LIBRARY) {
      const check = testRegex(entry.pattern, entry.flags, entry.sample);
      expect(check.valid).toBe(true);
      expect(check.matches.length).toBeGreaterThan(0);
    }
  });
});

describe('M4.4 UI Component Integration', () => {
  it('mounts BatchM44Ui for regex-tester and hash-generator cleanly', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const regexTool = m44Tools.find((t) => t.slug === 'regex-tester')!;
    await act(async () => {
      root.render(createElement(BatchM44Ui, { tool: regexTool }));
    });
    expect(container.querySelector('[data-testid="regex-output"]')?.textContent).toContain('alice@example.com');

    const hashTool = m44Tools.find((t) => t.slug === 'hash-generator')!;
    await act(async () => {
      root.render(createElement(BatchM44Ui, { tool: hashTool }));
    });
    await vi.waitFor(() => {
      const sha = container.querySelector('[data-testid="hash-sha-256"]')?.textContent ?? '';
      expect(sha).toBe('b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
    });

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
