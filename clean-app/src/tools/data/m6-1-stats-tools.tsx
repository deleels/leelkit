import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Check, Copy, Download, FileUp, Play, RotateCcw } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  computeDescriptiveStats,
  computePercentile,
  computePercentileRank,
  computeStdDevDetails,
  parseNumberSeries,
  readFileAsText,
  type PercentileMethod
} from '../../engines/csv-json-engine';

const SAMPLE_NUMBERS = '72, 78, 81, 84, 85, 86, 88, 90, 91, 92, 94, 95, 97, 99, 120';

function fmtNum(n: number | null | undefined, digits = 4): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n.toFixed(digits)).toString();
}

export function StatsDataTools({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState(SAMPLE_NUMBERS);
  const [copied, setCopied] = useState(false);

  // StdDev options
  const [stdMode, setStdMode] = useState<'sample' | 'population'>('sample');

  // Percentile options
  const [targetPercentile, setTargetPercentile] = useState(90);
  const [pctMethod, setPctMethod] = useState<PercentileMethod>('linear');
  const [lookupValue, setLookupValue] = useState('90');

  // Histogram bins
  const [bins, setBins] = useState(6);

  useEffect(() => {
    setCopied(false);
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileAsText(initialFile).then((txt) => {
      if (!active) return;
      setInput(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const parsed = useMemo(() => parseNumberSeries(input), [input]);
  const stats = useMemo(
    () => computeDescriptiveStats(parsed.values, { histogramBins: bins }),
    [parsed.values, bins]
  );
  const stdDetails = useMemo(
    () => (tool.slug === 'standard-deviation' ? computeStdDevDetails(parsed.values, { mode: stdMode }) : null),
    [tool.slug, parsed.values, stdMode]
  );

  const customPercentileVal = useMemo(
    () => (parsed.values.length ? computePercentile(parsed.values, targetPercentile, pctMethod) : NaN),
    [parsed.values, targetPercentile, pctMethod]
  );

  const rankLookup = useMemo(() => {
    const score = Number(lookupValue);
    if (!parsed.values.length || !Number.isFinite(score) || lookupValue.trim() === '') return null;
    return computePercentileRank(parsed.values, score);
  }, [parsed.values, lookupValue]);

  useEffect(() => {
    if (!stats) {
      setStatusText('Enter numeric values separated by commas, spaces, or newlines');
      return;
    }
    if (tool.slug === 'standard-deviation' && stdDetails) {
      setStatusText(`n=${stats.count} · ${stdMode === 'sample' ? 's' : 'σ'}=${fmtNum(stdDetails.stdDev)} · μ=${fmtNum(stdDetails.mean)}`);
    } else if (tool.slug === 'percentile-calculator') {
      setStatusText(`n=${stats.count} · P${targetPercentile}=${fmtNum(customPercentileVal)} · IQR=${fmtNum(stats.iqr)}`);
    } else {
      setStatusText(`n=${stats.count} · Mean=${fmtNum(stats.mean)} · Median=${fmtNum(stats.median)} · SD=${fmtNum(stats.sampleStdDev)}`);
    }
  }, [stats, stdDetails, stdMode, tool.slug, targetPercentile, customPercentileVal, setStatusText]);

  const reportJson = useMemo(() => {
    if (!stats) return '';
    return JSON.stringify(
      {
        count: stats.count,
        mean: stats.mean,
        median: stats.median,
        modes: stats.modes,
        min: stats.min,
        max: stats.max,
        range: stats.range,
        sampleStdDev: stats.sampleStdDev,
        populationStdDev: stats.populationStdDev,
        sampleVariance: stats.sampleVariance,
        populationVariance: stats.populationVariance,
        q1: stats.q1,
        q3: stats.q3,
        iqr: stats.iqr,
        outliers: stats.outliers,
        percentiles: stats.percentiles
      },
      null,
      2
    );
  }, [stats]);

  const handleFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileAsText(file).then((txt) => setInput(txt));
    e.target.value = '';
  }, []);

  const handleCopy = useCallback(async () => {
    if (!reportJson) return;
    try {
      await navigator.clipboard.writeText(reportJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }, [reportJson]);

  const handleDownload = useCallback(() => {
    if (!reportJson) return;
    const blob = new Blob([reportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [reportJson, tool.slug]);

  const maxBinCount = useMemo(() => (stats ? Math.max(1, ...stats.histogram.map((b) => b.count)) : 1), [stats]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input ref={fileRef} type="file" aria-label="Upload numbers file" accept=".txt,.csv" className="sr-only" onChange={handleFile} />

      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setInput(SAMPLE_NUMBERS)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Sample</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload File</span>
          </button>
          <button
            type="button"
            onClick={() => setInput('')}
            disabled={!input}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>

          {tool.slug === 'standard-deviation' && (
            <div className="flex items-center gap-1 ms-2">
              {(['sample', 'population'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setStdMode(m)}
                  className={`px-2.5 py-1 text-xs font-extrabold uppercase cursor-pointer ${
                    stdMode === m ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  {m === 'sample' ? 'Sample (n-1)' : 'Population (n)'}
                </button>
              ))}
            </div>
          )}

          {tool.slug === 'statistics-calculator' && (
            <label className="inline-flex items-center gap-1.5 text-xs font-bold ms-2">
              <span>Bins:</span>
              <input type="number" min={3} max={20} value={bins} onChange={(e) => setBins(Math.max(3, Math.min(20, Number(e.target.value) || 6)))} className="jk-input py-1 px-2 text-xs w-16" />
            </label>
          )}

          <div className="flex items-center gap-1.5 ms-auto">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!reportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!reportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        </div>

        <label htmlFor="m61-input" className="block text-xs font-extrabold uppercase font-mono-jk">
          Dataset Numbers (comma, space, tab, or newline separated)
        </label>
        <textarea
          id="m61-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={3}
          spellCheck={false}
          placeholder="e.g. 12, 15, 18, 22, 24, 29, 31"
          className="jk-input font-mono-jk text-xs leading-6"
        />
        {parsed.invalidTokens.length > 0 && (
          <div className="text-xs font-mono-jk text-[var(--danger-text)] font-bold">
            Ignored {parsed.invalidTokens.length} non-numeric token(s): {parsed.invalidTokens.slice(0, 5).join(', ')}
          </div>
        )}
      </div>

      {stats && (
        <div data-testid="m61-output" className="space-y-4">
          {tool.slug === 'statistics-calculator' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 font-mono-jk">
                {[
                  { label: 'Count (n)', val: String(stats.count) },
                  { label: 'Sum', val: fmtNum(stats.sum) },
                  { label: 'Mean (μ)', val: fmtNum(stats.mean) },
                  { label: 'Median', val: fmtNum(stats.median) },
                  { label: 'Mode', val: stats.modes.length ? stats.modes.join(', ') : 'None' },
                  { label: 'Range', val: fmtNum(stats.range) },
                  { label: 'Sample SD (s)', val: fmtNum(stats.sampleStdDev) },
                  { label: 'Pop SD (σ)', val: fmtNum(stats.populationStdDev) },
                  { label: 'Q1 (25%)', val: fmtNum(stats.q1) },
                  { label: 'Q3 (75%)', val: fmtNum(stats.q3) },
                  { label: 'IQR', val: fmtNum(stats.iqr) },
                  { label: 'Skewness', val: fmtNum(stats.skewness) }
                ].map((card) => (
                  <div key={card.label} className="p-3 jk-surface">
                    <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">{card.label}</div>
                    <div className="text-base font-extrabold mt-0.5 truncate">{card.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="jk-surface p-4 space-y-2">
                  <h3 className="text-xs font-extrabold uppercase font-mono-jk">Distribution Histogram</h3>
                  <svg viewBox="0 0 460 200" className="w-full h-auto bg-[#ffffff] border border-[var(--line-strong)] rounded" role="img" aria-label="Histogram">
                    {stats.histogram.map((bin, i) => {
                      const barW = 410 / stats.histogram.length;
                      const h = (bin.count / maxBinCount) * 140;
                      const x = 25 + i * barW;
                      const y = 165 - h;
                      return (
                        <g key={i}>
                          <rect x={x + 2} y={y} width={Math.max(4, barW - 4)} height={h} fill="#5b7cfa" stroke="#111111" strokeWidth="1.5" />
                          <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="#111111">{bin.count}</text>
                          <text x={x + barW / 2} y={182} textAnchor="middle" fontSize="8" fill="#4a4740">{bin.label}</text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="jk-surface p-4 space-y-2 font-mono-jk text-xs">
                  <h3 className="font-extrabold uppercase">Quartiles, Fences &amp; Outliers</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Min / Max: <strong>{fmtNum(stats.min)} .. {fmtNum(stats.max)}</strong></div>
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Geometric Mean: <strong>{fmtNum(stats.geometricMean)}</strong></div>
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Lower Fence: <strong>{fmtNum(stats.lowerFence)}</strong></div>
                    <div className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded">Upper Fence: <strong>{fmtNum(stats.upperFence)}</strong></div>
                  </div>
                  <div className="p-2.5 bg-[var(--accent-primary)]/45 text-[var(--ink)] dark:bg-[var(--accent-primary)] dark:text-[#111111] border border-[var(--line)] rounded">
                    <strong>Tukey Outliers (1.5×IQR):</strong>{' '}
                    {stats.outliers.length > 0 ? stats.outliers.join(', ') : 'None detected'}
                  </div>
                </div>
              </div>
            </>
          )}

          {tool.slug === 'standard-deviation' && stdDetails && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono-jk">
                <div className="p-3 jk-surface bg-[var(--accent-lime)] text-[#111111]">
                  <div className="text-[10px] font-bold uppercase">{stdMode === 'sample' ? 'Sample SD (s)' : 'Population SD (σ)'}</div>
                  <div className="text-xl font-extrabold">{fmtNum(stdDetails.stdDev)}</div>
                </div>
                <div className="p-3 jk-surface">
                  <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Variance ({stdMode === 'sample' ? 's²' : 'σ²'})</div>
                  <div className="text-lg font-extrabold">{fmtNum(stdDetails.variance)}</div>
                </div>
                <div className="p-3 jk-surface">
                  <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Mean</div>
                  <div className="text-lg font-extrabold">{fmtNum(stdDetails.mean)}</div>
                </div>
                <div className="p-3 jk-surface">
                  <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Sum of Squares</div>
                  <div className="text-lg font-extrabold">{fmtNum(stdDetails.sumOfSquares)}</div>
                </div>
                <div className="p-3 jk-surface">
                  <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Std Error (SEM)</div>
                  <div className="text-lg font-extrabold">{fmtNum(stdDetails.sem)}</div>
                </div>
              </div>

              <div className="jk-surface p-3 flex flex-wrap gap-3 font-mono-jk text-xs">
                <span className="jk-pill jk-pill-mint">Within ±1 SD: {stdDetails.within1SigmaPct.toFixed(1)}%</span>
                <span className="jk-pill jk-pill-yellow">Within ±2 SD: {stdDetails.within2SigmaPct.toFixed(1)}%</span>
                <span className="jk-pill">Within ±3 SD: {stdDetails.within3SigmaPct.toFixed(1)}%</span>
              </div>

              <div className="jk-surface overflow-auto max-h-[340px]">
                <table className="w-full border-collapse font-mono-jk text-xs">
                  <thead>
                    <tr className="bg-[var(--bg-subtle)]">
                      <th className="p-2 text-start border border-[var(--line)]">#</th>
                      <th className="p-2 text-end border border-[var(--line)]">Value (x)</th>
                      <th className="p-2 text-end border border-[var(--line)]">Deviation (x - μ)</th>
                      <th className="p-2 text-end border border-[var(--line)]">Squared (x - μ)²</th>
                      <th className="p-2 text-end border border-[var(--line)]">Z-Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stdDetails.rows.map((r) => (
                      <tr key={r.index}>
                        <td className="p-2 border border-[var(--line)]/30">{r.index}</td>
                        <td className="p-2 border border-[var(--line)]/30 text-end font-bold">{r.value}</td>
                        <td className="p-2 border border-[var(--line)]/30 text-end">{fmtNum(r.deviation)}</td>
                        <td className="p-2 border border-[var(--line)]/30 text-end">{fmtNum(r.squaredDeviation)}</td>
                        <td className="p-2 border border-[var(--line)]/30 text-end">{fmtNum(r.zScore)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tool.slug === 'percentile-calculator' && (
            <>
              <div className="p-4 jk-surface grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="m61-pct-input" className="text-xs font-extrabold uppercase font-mono-jk">Target Percentile (0–100)</label>
                    <input
                      id="m61-pct-input"
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={targetPercentile}
                      onChange={(e) => setTargetPercentile(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                      className="jk-input py-1 px-2 text-xs w-24 font-mono-jk text-end"
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Percentile slider"
                    min={0}
                    max={100}
                    step={1}
                    value={targetPercentile}
                    onChange={(e) => setTargetPercentile(Number(e.target.value))}
                    className="w-full"
                  />
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span>Method:</span>
                    <select aria-label="Interpolation method" value={pctMethod} onChange={(e) => setPctMethod(e.target.value as PercentileMethod)} className="jk-select py-1 text-xs">
                      <option value="linear">Linear Interpolation (R-7 / Excel)</option>
                      <option value="nearest">Nearest Rank</option>
                      <option value="lower">Lower</option>
                      <option value="higher">Higher</option>
                      <option value="midpoint">Midpoint</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 font-mono-jk">
                  <div className="p-3 bg-[var(--accent-lime)] text-[#111111] border border-[var(--line-strong)] rounded">
                    <div className="text-[10px] font-bold uppercase">P{targetPercentile} Value</div>
                    <div className="text-2xl font-extrabold">{fmtNum(customPercentileVal)}</div>
                  </div>
                  <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded">
                    <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">IQR (Q3 - Q1)</div>
                    <div className="text-xl font-extrabold">{fmtNum(stats.iqr)}</div>
                  </div>
                  <div className="col-span-2 p-3 bg-[var(--surface)] border border-[var(--line-strong)] rounded flex items-center justify-between gap-2">
                    <label className="text-xs font-bold flex items-center gap-2">
                      <span>Rank of value:</span>
                      <input type="number" value={lookupValue} onChange={(e) => setLookupValue(e.target.value)} className="jk-input py-1 px-2 text-xs w-24" />
                    </label>
                    <span className="text-xs font-extrabold">
                      {rankLookup ? `${rankLookup.rankInclusive.toFixed(1)}th percentile` : '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="jk-surface p-4">
                <h3 className="text-xs font-extrabold uppercase font-mono-jk mb-2">Percentile Reference Table</h3>
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 font-mono-jk text-xs">
                  {[1, 5, 10, 25, 50, 75, 90, 95, 99].map((p) => (
                    <div key={p} className="p-2 bg-[var(--bg-subtle)] border border-[var(--line)] rounded text-center">
                      <div className="text-[10px] text-[var(--ink-muted)] font-bold">P{p}</div>
                      <div className="font-extrabold">{fmtNum(stats.percentiles[p])}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
