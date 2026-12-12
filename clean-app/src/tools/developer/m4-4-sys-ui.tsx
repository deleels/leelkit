import { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Lock, XCircle } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CRON_PRESETS,
  bumpSemver,
  chmodFromPermissions,
  compareSemver,
  evaluateSemverRange,
  inspectCronExpression,
  parseChmodInput,
  parseSemver,
  type ChmodPermissions,
  type SemverBumpType
} from '../../engines/dev-utilities';
import { CopyButton, ErrorBanner, SM_RADIUS } from './m4-4-shared';

const INITIAL_PERMS: ChmodPermissions = {
  owner: { read: true, write: true, execute: true },
  group: { read: true, write: false, execute: true },
  other: { read: true, write: false, execute: true },
  special: { setuid: false, setgid: false, sticky: false }
};

export function ChmodCalculatorView() {
  const { setStatusText } = useToolShell();
  const [perms, setPerms] = useState<ChmodPermissions>(INITIAL_PERMS);
  const [targetPath, setTargetPath] = useState('deploy.sh');
  const [quickInput, setQuickInput] = useState('755');
  const [inputError, setInputError] = useState<string | null>(null);

  const result = useMemo(() => chmodFromPermissions(perms, targetPath), [perms, targetPath]);

  useEffect(() => {
    setStatusText(`chmod ${result.octal3} (${result.symbolic})`);
  }, [result.octal3, result.symbolic, setStatusText]);

  const applyQuick = (raw: string) => {
    setQuickInput(raw);
    try {
      const parsed = parseChmodInput(raw, targetPath);
      setPerms(parsed.permissions);
      setInputError(null);
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Invalid chmod input');
    }
  };

  function chmodHasSpecial(p: ChmodPermissions) {
    return p.special.setuid || p.special.setgid || p.special.sticky;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-xs font-bold">
          <span>Octal / Symbolic Input:</span>
          <input
            type="text"
            aria-label="Chmod octal or symbolic input"
            value={quickInput}
            onChange={(e) => applyQuick(e.target.value)}
            placeholder="755 or rwxr-xr-x"
            className="jk-input py-1 px-2.5 w-36 font-mono-jk text-xs"
          />
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-bold">
          <span>Target Path:</span>
          <input
            type="text"
            aria-label="Target file path"
            value={targetPath}
            onChange={(e) => setTargetPath(e.target.value)}
            className="jk-input py-1 px-2.5 w-40 font-mono-jk text-xs"
          />
        </label>
        <div className="flex flex-wrap gap-1.5 ms-auto">
          {['644', '755', '600', '775', '4755'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyQuick(preset)}
              className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={SM_RADIUS}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {inputError && <ErrorBanner message={inputError} />}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['owner', 'group', 'other'] as const).map((who) => (
          <div key={who} className="p-4 jk-surface space-y-2.5">
            <div className="font-extrabold text-sm uppercase">{who === 'other' ? 'Others (Public)' : `${who}`}</div>
            {(['read', 'write', 'execute'] as const).map((bit) => (
              <label key={bit} className="flex items-center justify-between text-xs font-bold cursor-pointer">
                <span className="capitalize">{bit} ({bit === 'read' ? '4' : bit === 'write' ? '2' : '1'})</span>
                <input
                  type="checkbox"
                  checked={perms[who][bit]}
                  onChange={() => {
                    const next: ChmodPermissions = {
                      ...perms,
                      [who]: { ...perms[who], [bit]: !perms[who][bit] }
                    };
                    setPerms(next);
                    const calc = chmodFromPermissions(next, targetPath);
                    setQuickInput(chmodHasSpecial(next) ? calc.octal4 : calc.octal3);
                    setInputError(null);
                  }}
                />
              </label>
            ))}
          </div>
        ))}
      </div>

      {/* Special bits */}
      <div className="p-3 jk-surface flex flex-wrap items-center gap-4">
        <span className="text-xs font-extrabold uppercase flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Special Bits:</span>
        </span>
        {(['setuid', 'setgid', 'sticky'] as const).map((sp) => (
          <label key={sp} className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={perms.special[sp]}
              onChange={() => {
                const next: ChmodPermissions = {
                  ...perms,
                  special: { ...perms.special, [sp]: !perms.special[sp] }
                };
                setPerms(next);
                const calc = chmodFromPermissions(next, targetPath);
                setQuickInput(chmodHasSpecial(next) ? calc.octal4 : calc.octal3);
              }}
            />
            <span className="uppercase">{sp}</span>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3" data-testid="chmod-output">
        {[
          ['Octal', chmodHasSpecial(perms) ? result.octal4 : result.octal3],
          ['Symbolic', result.symbolic],
          ['Command', result.command]
        ].map(([label, val]) => (
          <div key={label} className="p-3.5 jk-surface flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">{label}</div>
              <div className="font-mono-jk text-sm font-extrabold">{val}</div>
            </div>
            <CopyButton text={val} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CronHelperView() {
  const { setStatusText } = useToolShell();
  const [expr, setExpr] = useState('0 9 * * 1-5');
  const [count, setCount] = useState(8);
  const [utc, setUtc] = useState(false);

  const inspection = useMemo(() => inspectCronExpression(expr, count, { utc }), [expr, count, utc]);

  useEffect(() => {
    setStatusText(inspection.valid ? inspection.description : 'Invalid cron expression');
  }, [inspection, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            aria-label="Cron expression"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="*/5 * * * * or @daily"
            className="jk-input font-mono-jk text-base font-bold flex-1 min-w-[220px]"
          />
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Next Runs:</span>
            <input type="number" min={1} max={50} aria-label="Next run count" value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 8)))} className="jk-input py-1.5 w-20 font-mono-jk text-xs" />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={utc} onChange={(e) => setUtc(e.target.checked)} />
            <span>UTC</span>
          </label>
          <CopyButton text={inspection.normalizedExpression} label="Copy Cron" />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CRON_PRESETS.map((p) => (
            <button
              key={p.expression}
              type="button"
              onClick={() => setExpr(p.expression)}
              className="px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
              style={SM_RADIUS}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {!inspection.valid ? (
        <ErrorBanner title="Invalid Cron Schedule" message={inspection.error ?? 'Invalid syntax'} />
      ) : (
        <>
          <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111] space-y-2" data-testid="cron-description">
            <div className="text-xs font-extrabold uppercase">Human-Readable Schedule</div>
            <div className="text-lg font-extrabold">{inspection.description}</div>
            <div className="grid grid-cols-5 gap-2 pt-1 font-mono-jk text-xs">
              {[
                ['MIN', inspection.fields.minute],
                ['HOUR', inspection.fields.hour],
                ['DOM', inspection.fields.dayOfMonth],
                ['MONTH', inspection.fields.month],
                ['DOW', inspection.fields.dayOfWeek]
              ].map(([k, v]) => (
                <div key={k} className="p-2 bg-[var(--surface)] text-[var(--ink)] text-center" style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}>
                  <div className="text-[10px] font-bold text-[var(--ink-muted)]">{k}</div>
                  <div className="font-extrabold">{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="jk-surface overflow-hidden">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase flex items-center gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
              <Calendar className="w-4 h-4" aria-hidden="true" />
              <span>Upcoming {inspection.nextRuns.length} Executions ({utc ? 'UTC' : 'Local Time'})</span>
            </div>
            <ol data-testid="cron-next-runs" className="divide-y divide-[var(--bg-subtle)] font-mono-jk text-xs">
              {inspection.nextRuns.map((d, i) => (
                <li key={d.toISOString()} className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-muted)] w-8">#{i + 1}</span>
                  <span className="font-bold flex-1">{utc ? d.toUTCString() : d.toLocaleString()}</span>
                  <span className="text-[var(--ink-muted)] hidden sm:inline">{d.toISOString()}</span>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </div>
  );
}

export function SemverParserView() {
  const { setStatusText } = useToolShell();
  const [versionA, setVersionA] = useState('v2.4.1-beta.2+build.109');
  const [versionB, setVersionB] = useState('2.4.1-rc.1');

  const parsedA = useMemo(() => parseSemver(versionA), [versionA]);
  const parsedB = useMemo(() => parseSemver(versionB), [versionB]);

  const comparison = useMemo(() => {
    if (!parsedA.valid || !parsedB.valid) return null;
    const cmp = compareSemver(versionA, versionB);
    return cmp === 0 ? 'A == B (equal precedence)' : cmp > 0 ? 'A > B (A is newer)' : 'A < B (B is newer)';
  }, [parsedA.valid, parsedB.valid, versionA, versionB]);

  useEffect(() => {
    setStatusText(parsedA.valid ? `Parsed ${parsedA.normalized}` : 'Invalid SemVer');
  }, [parsedA, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 jk-surface space-y-2">
          <label htmlFor="semver-a" className="text-xs font-extrabold uppercase block">Primary Version (A)</label>
          <input id="semver-a" type="text" value={versionA} onChange={(e) => setVersionA(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
        <div className="p-4 jk-surface space-y-2">
          <label htmlFor="semver-b" className="text-xs font-extrabold uppercase block">Compare With (B)</label>
          <input id="semver-b" type="text" value={versionB} onChange={(e) => setVersionB(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
      </div>

      {!parsedA.valid ? (
        <ErrorBanner title="Invalid SemVer A" message={parsedA.error ?? 'Invalid SemVer'} />
      ) : (
        <div className="p-4 jk-surface space-y-3" data-testid="semver-parser-output">
          <div className="flex flex-wrap items-center gap-2">
            <span className="jk-pill jk-pill-mint">Normalized: {parsedA.normalized}</span>
            {comparison && <span className="jk-pill jk-pill-yellow">{comparison}</span>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono-jk text-xs">
            {[
              ['Major', String(parsedA.major)],
              ['Minor', String(parsedA.minor)],
              ['Patch', String(parsedA.patch)],
              ['Prerelease', parsedA.prerelease.length ? parsedA.prerelease.join('.') : '—'],
              ['Build', parsedA.build.length ? parsedA.build.join('.') : '—']
            ].map(([k, v]) => (
              <div key={k} className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">{k}</div>
                <div className="font-extrabold text-sm break-all">{v}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SemverCalculatorView() {
  const { setStatusText } = useToolShell();
  const [baseVersion, setBaseVersion] = useState('1.4.2');
  const [preid, setPreid] = useState('beta');
  const [range, setRange] = useState('^1.4.0 || ~2.0.0');
  const [versionsText, setVersionsText] = useState('1.3.9\n1.4.0\n1.4.2\n1.9.0\n2.0.0\n2.0.5\n2.1.0\n3.0.0');
  const [includePre, setIncludePre] = useState(false);

  const bumps = useMemo(() => {
    const types: SemverBumpType[] = ['patch', 'minor', 'major', 'prepatch', 'preminor', 'premajor', 'prerelease'];
    try {
      return {
        items: types.map((t) => ({ type: t, next: bumpSemver(baseVersion, t, preid) })),
        error: null as string | null
      };
    } catch (err) {
      return { items: [], error: err instanceof Error ? err.message : 'Invalid version' };
    }
  }, [baseVersion, preid]);

  const evalRes = useMemo(
    () => evaluateSemverRange(range, versionsText, includePre),
    [range, versionsText, includePre]
  );

  useEffect(() => {
    setStatusText(
      evalRes.validRange
        ? `${evalRes.matching.length} matching · max ${evalRes.maxSatisfying ?? 'none'}`
        : 'Invalid SemVer range'
    );
  }, [evalRes, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <span>Base Version:</span>
            <input type="text" aria-label="Base version" value={baseVersion} onChange={(e) => setBaseVersion(e.target.value)} className="jk-input py-1 w-36 font-mono-jk text-xs" />
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <span>Pre-ID:</span>
            <input type="text" aria-label="Prerelease identifier" value={preid} onChange={(e) => setPreid(e.target.value)} className="jk-input py-1 w-28 font-mono-jk text-xs" />
          </label>
        </div>
        {bumps.error ? (
          <ErrorBanner message={bumps.error} />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {bumps.items.map((b) => (
              <div key={b.type} className="p-2 bg-[var(--bg-subtle)] space-y-1" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <div className="text-[10px] font-extrabold uppercase text-[var(--ink-muted)]">{b.type}</div>
                <div className="font-mono-jk text-xs font-extrabold">{b.next}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 jk-surface space-y-3">
          <label htmlFor="semver-range-input" className="text-xs font-extrabold uppercase block">SemVer Range Expression</label>
          <input id="semver-range-input" type="text" value={range} onChange={(e) => setRange(e.target.value)} placeholder="^1.2.3 || >=2.0.0 <3.0.0" className="jk-input font-mono-jk text-xs" />
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={includePre} onChange={(e) => setIncludePre(e.target.checked)} />
            <span>Include prerelease tags</span>
          </label>
          <label htmlFor="semver-list-input" className="text-xs font-extrabold uppercase block pt-1">Candidate Versions (one per line)</label>
          <textarea id="semver-list-input" value={versionsText} onChange={(e) => setVersionsText(e.target.value)} rows={7} className="jk-input font-mono-jk text-xs" />
        </div>

        <div className="p-4 jk-surface space-y-3" data-testid="semver-range-output">
          {!evalRes.validRange ? (
            <ErrorBanner title="Invalid Range" message={evalRes.error ?? 'Invalid range'} />
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="jk-pill jk-pill-mint">Max Satisfying: {evalRes.maxSatisfying ?? 'None'}</span>
                <span className="jk-pill jk-pill-yellow">Min Satisfying: {evalRes.minSatisfying ?? 'None'}</span>
              </div>
              <div className="space-y-1 font-mono-jk text-xs">
                <div className="font-extrabold uppercase text-[11px] text-[var(--ink-muted)]">Matching ({evalRes.matching.length})</div>
                {evalRes.matching.map((v) => (
                  <div key={v} className="flex items-center gap-1.5 text-[#047857] dark:text-[#6ee7b7] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{v}</span>
                  </div>
                ))}
                {evalRes.nonMatching.length > 0 && (
                  <>
                    <div className="font-extrabold uppercase text-[11px] text-[var(--ink-muted)] pt-2">Non-Matching ({evalRes.nonMatching.length})</div>
                    {evalRes.nonMatching.map((v) => (
                      <div key={v} className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{v}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
