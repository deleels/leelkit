import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Download, FileUp, Play, RotateCcw } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  buildChartDataFromCsv,
  parseCsvData,
  readFileAsText,
  type ChartAggregation,
  type ChartKind
} from '../../engines/csv-json-engine';

const SAMPLE_CHART_CSV = `month,revenue,expenses,profit
Jan,42000,28000,14000
Feb,48500,29500,19000
Mar,53000,31000,22000
Apr,51000,30500,20500
May,61000,34000,27000
Jun,67500,36000,31500`;

const PALETTE = ['#5b7cfa', '#ff6b5e', '#6ee7b7', '#ffd84d', '#c4b5fd', '#ffa94d', '#7fd8ff', '#ff5c8a'];

export function CsvChartTool({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [input, setInput] = useState(SAMPLE_CHART_CSV);
  const [chartType, setChartType] = useState<ChartKind>('bar');
  const [aggregation, setAggregation] = useState<ChartAggregation>('none');
  const [xColumn, setXColumn] = useState('');
  const [yColumns, setYColumns] = useState<string[]>([]);
  const [chartTitle, setChartTitle] = useState('Monthly Financial Overview');
  const [hoverText, setHoverText] = useState<string | null>(null);

  const parsed = useMemo(() => parseCsvData(input, { hasHeader: true, skipEmptyLines: true }), [input]);
  const headers = parsed.headers;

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

  useEffect(() => {
    if (headers.length === 0) return;
    if (!xColumn || !headers.includes(xColumn)) setXColumn(headers[0]);
    const validYs = yColumns.filter((c) => headers.includes(c));
    if (validYs.length === 0) {
      const numericGuess = headers.filter((_h, idx) => {
        if (idx === 0) return false;
        return parsed.rows.some((r) => r[idx] !== '' && Number.isFinite(Number(r[idx])));
      });
      setYColumns(numericGuess.length > 0 ? numericGuess.slice(0, 3) : headers.slice(1, 2));
    }
  }, [headers, xColumn, yColumns, parsed.rows]);

  const dataset = useMemo(
    () =>
      buildChartDataFromCsv(input, {
        xColumn: xColumn || headers[0] || '',
        yColumns: yColumns.length > 0 ? yColumns : headers.slice(1, 2),
        chartType,
        aggregation
      }),
    [input, xColumn, headers, yColumns, chartType, aggregation]
  );

  useEffect(() => {
    setStatusText(
      dataset.labels.length > 0
        ? `${chartType.toUpperCase()} chart · ${dataset.labels.length} point(s) × ${dataset.series.length} series`
        : 'Paste CSV data to build a chart'
    );
  }, [dataset.labels.length, dataset.series.length, chartType, setStatusText]);

  const toggleYCol = (col: string) => {
    setYColumns((prev) => {
      if (prev.includes(col)) return prev.length > 1 ? prev.filter((c) => c !== col) : prev;
      return [...prev, col];
    });
  };

  const handleFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void readFileAsText(file).then((txt) => setInput(txt));
    e.target.value = '';
  }, []);

  const exportSvg = useCallback(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'csv-chart.svg';
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const exportPng = useCallback(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1440;
      canvas.height = 840;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = 'csv-chart.png';
          a.click();
          URL.revokeObjectURL(pngUrl);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, []);

  const W = 720;
  const H = 420;
  const PAD = { top: 48, right: 28, bottom: 56, left: 66 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const yMin = Math.min(0, dataset.minValue);
  const yMax = dataset.maxValue === yMin ? yMin + 10 : dataset.maxValue * 1.1;
  const yScale = (val: number) => PAD.top + plotH - ((val - yMin) / (yMax - yMin)) * plotH;

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input ref={fileRef} type="file" aria-label="Upload CSV file" accept=".csv,.tsv,.txt" className="sr-only" onChange={handleFile} />

      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setInput(SAMPLE_CHART_CSV)}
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
            <span>Upload CSV</span>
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

          <div className="flex items-center gap-1 ms-auto">
            {(['bar', 'line', 'pie', 'scatter'] as ChartKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setChartType(kind)}
                className={`px-2.5 py-1 text-xs font-extrabold uppercase cursor-pointer ${
                  chartType === kind ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--bg-subtle)]'
                }`}
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
              >
                {kind}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
          <label className="inline-flex items-center gap-1.5">
            <span>X-Axis:</span>
            <select aria-label="X-Axis column" value={xColumn} onChange={(e) => setXColumn(e.target.value)} className="jk-select py-1 text-xs">
              {headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>Aggregate:</span>
            <select aria-label="Aggregation" value={aggregation} onChange={(e) => setAggregation(e.target.value as ChartAggregation)} className="jk-select py-1 text-xs">
              <option value="none">None (Raw rows)</option>
              <option value="sum">Sum by X</option>
              <option value="avg">Average by X</option>
              <option value="count">Count by X</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>Title:</span>
            <input type="text" aria-label="Chart title" value={chartTitle} onChange={(e) => setChartTitle(e.target.value)} className="jk-input py-1 px-2 text-xs w-48" />
          </label>
        </div>

        {headers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono-jk font-bold text-[var(--ink-muted)] me-1">Y Series:</span>
            {headers.map((h) => {
              const active = yColumns.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => toggleYCol(h)}
                  className={`px-2 py-0.5 text-[11px] font-mono-jk font-bold cursor-pointer ${
                    active ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                  }`}
                  style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)' }}
                >
                  {h}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="m61-input">CSV Source</label>
          </div>
          <textarea
            id="m61-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full min-h-[380px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-none focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">Chart Preview</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={exportSvg}
                disabled={dataset.labels.length === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>SVG</span>
              </button>
              <button
                type="button"
                onClick={exportPng}
                disabled={dataset.labels.length === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>PNG</span>
              </button>
            </div>
          </div>

          <div data-testid="m61-output" className="p-3 bg-[#ffffff] text-[#111111] flex flex-col items-center justify-center flex-1">
            {dataset.labels.length === 0 ? (
              <div className="text-xs text-[#4a4740] py-20">Provide CSV data with numeric columns to render a chart.</div>
            ) : (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto max-h-[420px]"
                role="img"
                aria-label={chartTitle || 'CSV Chart'}
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect x="0" y="0" width={W} height={H} fill="#ffffff" />
                <text x={W / 2} y="24" textAnchor="middle" fontSize="15" fontWeight="800" fill="#111111" fontFamily="sans-serif">
                  {chartTitle}
                </text>

                {chartType === 'pie' ? (
                  (() => {
                    const vals = dataset.series[0]?.values.map((v) => Math.max(0, v)) ?? [];
                    const total = vals.reduce((a, b) => a + b, 0) || 1;
                    const cx = W * 0.36;
                    const cy = H * 0.54;
                    const r = 135;
                    let angle = -Math.PI / 2;
                    return (
                      <g>
                        {vals.map((v, i) => {
                          const slice = (v / total) * Math.PI * 2;
                          const x1 = cx + r * Math.cos(angle);
                          const y1 = cy + r * Math.sin(angle);
                          angle += slice;
                          const x2 = cx + r * Math.cos(angle);
                          const y2 = cy + r * Math.sin(angle);
                          const largeArc = slice > Math.PI ? 1 : 0;
                          const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                          const pct = ((v / total) * 100).toFixed(1);
                          return (
                            <path
                              key={i}
                              d={d}
                              fill={PALETTE[i % PALETTE.length]}
                              stroke="#111111"
                              strokeWidth="2"
                              onMouseEnter={() => setHoverText(`${dataset.labels[i]}: ${v} (${pct}%)`)}
                              onMouseLeave={() => setHoverText(null)}
                            />
                          );
                        })}
                        {dataset.labels.slice(0, 12).map((lbl, i) => {
                          const v = vals[i] ?? 0;
                          const pct = ((v / total) * 100).toFixed(1);
                          return (
                            <g key={i} transform={`translate(${W * 0.64}, ${76 + i * 24})`}>
                              <rect width="14" height="14" fill={PALETTE[i % PALETTE.length]} stroke="#111111" strokeWidth="1.5" />
                              <text x="22" y="12" fontSize="11" fontWeight="700" fill="#111111" fontFamily="monospace">
                                {lbl.slice(0, 16)} ({pct}%)
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()
                ) : (
                  <g>
                    {/* Y Gridlines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const val = yMin + (yMax - yMin) * frac;
                      const py = yScale(val);
                      return (
                        <g key={frac}>
                          <line x1={PAD.left} y1={py} x2={W - PAD.right} y2={py} stroke="#e5e7eb" strokeWidth="1" />
                          <text x={PAD.left - 8} y={py + 4} textAnchor="end" fontSize="10" fill="#4a4740" fontFamily="monospace">
                            {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Number(val.toFixed(1))}
                          </text>
                        </g>
                      );
                    })}

                    {/* Axes */}
                    <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + plotH} stroke="#111111" strokeWidth="2" />
                    <line x1={PAD.left} y1={yScale(0)} x2={W - PAD.right} y2={yScale(0)} stroke="#111111" strokeWidth="2" />

                    {/* X Labels */}
                    {dataset.labels.map((lbl, i) => {
                      const step = Math.max(1, Math.ceil(dataset.labels.length / 12));
                      if (i % step !== 0) return null;
                      const x = PAD.left + ((i + 0.5) / dataset.labels.length) * plotW;
                      return (
                        <text key={i} x={x} y={H - 28} textAnchor="middle" fontSize="10" fontWeight="700" fill="#111111" fontFamily="monospace">
                          {lbl.slice(0, 10)}
                        </text>
                      );
                    })}

                    {/* BAR */}
                    {chartType === 'bar' &&
                      dataset.labels.map((lbl, i) => {
                        const groupW = plotW / dataset.labels.length;
                        const barW = Math.max(4, (groupW * 0.74) / dataset.series.length);
                        const startX = PAD.left + i * groupW + groupW * 0.13;
                        const baseZero = yScale(0);
                        return dataset.series.map((ser, sIdx) => {
                          const v = ser.values[i] ?? 0;
                          const yVal = yScale(v);
                          const rectY = Math.min(baseZero, yVal);
                          const rectH = Math.max(2, Math.abs(baseZero - yVal));
                          return (
                            <rect
                              key={`${i}-${sIdx}`}
                              x={startX + sIdx * barW}
                              y={rectY}
                              width={Math.max(2, barW - 2)}
                              height={rectH}
                              fill={PALETTE[sIdx % PALETTE.length]}
                              stroke="#111111"
                              strokeWidth="1.5"
                              onMouseEnter={() => setHoverText(`${lbl} · ${ser.name}: ${v}`)}
                              onMouseLeave={() => setHoverText(null)}
                            />
                          );
                        });
                      })}

                    {/* LINE */}
                    {chartType === 'line' &&
                      dataset.series.map((ser, sIdx) => {
                        const pts = ser.values.map((v, i) => {
                          const x = PAD.left + ((i + 0.5) / dataset.labels.length) * plotW;
                          const y = yScale(v);
                          return { x, y, v, lbl: dataset.labels[i] };
                        });
                        const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
                        const color = PALETTE[sIdx % PALETTE.length];
                        return (
                          <g key={ser.name}>
                            <polyline fill="none" stroke={color} strokeWidth="3" points={poly} />
                            {pts.map((p, i) => (
                              <circle
                                key={i}
                                cx={p.x}
                                cy={p.y}
                                r="4.5"
                                fill={color}
                                stroke="#111111"
                                strokeWidth="1.5"
                                onMouseEnter={() => setHoverText(`${p.lbl} · ${ser.name}: ${p.v}`)}
                                onMouseLeave={() => setHoverText(null)}
                              />
                            ))}
                          </g>
                        );
                      })}

                    {/* SCATTER */}
                    {chartType === 'scatter' &&
                      (() => {
                        const xs = dataset.xNumeric ?? dataset.labels.map((_, i) => i + 1);
                        const xMin = Math.min(...xs);
                        const xMax = Math.max(...xs) === xMin ? xMin + 1 : Math.max(...xs);
                        return dataset.series.map((ser, sIdx) => {
                          const color = PALETTE[sIdx % PALETTE.length];
                          return ser.values.map((v, i) => {
                            const cx = PAD.left + ((xs[i] - xMin) / (xMax - xMin)) * plotW;
                            const cy = yScale(v);
                            return (
                              <circle
                                key={`${sIdx}-${i}`}
                                cx={cx}
                                cy={cy}
                                r="5.5"
                                fill={color}
                                stroke="#111111"
                                strokeWidth="1.5"
                                onMouseEnter={() => setHoverText(`(${xs[i]}, ${v}) · ${ser.name}`)}
                                onMouseLeave={() => setHoverText(null)}
                              />
                            );
                          });
                        });
                      })()}

                    {/* Legend */}
                    <g transform={`translate(${PAD.left}, ${H - 14})`}>
                      {dataset.series.map((ser, sIdx) => (
                        <g key={ser.name} transform={`translate(${sIdx * 130}, 0)`}>
                          <rect width="10" height="10" y="-9" fill={PALETTE[sIdx % PALETTE.length]} stroke="#111111" strokeWidth="1" />
                          <text x="15" y="0" fontSize="10" fontWeight="700" fill="#111111" fontFamily="monospace">
                            {ser.name.slice(0, 14)}
                          </text>
                        </g>
                      ))}
                    </g>
                  </g>
                )}
              </svg>
            )}
            <div className="h-5 font-mono-jk text-xs font-bold text-[#4a4740]">
              {hoverText ?? 'Hover bars, points, or slices to inspect values'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
