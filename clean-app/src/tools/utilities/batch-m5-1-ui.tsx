import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Monitor,
  RotateCcw
} from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  M51_TOOL_SPECS,
  UNIT_FAMILIES,
  calculateDpiMetrics,
  calculateResolutionMetrics,
  convertNumberBase,
  convertToAllUnits,
  convertUnitValue,
  describeUnitFormula,
  formatPrecisionNumber,
  isBelowAbsoluteZero,
  type BytesStandard,
  type UnitFamilyId
} from '../../engines/unit-converters';

const FAMILY_ORDER: readonly UnitFamilyId[] = [
  'length',
  'weight',
  'temperature',
  'area',
  'volume',
  'speed',
  'bytes'
];

const QUICK_BASES = [
  { base: 2, label: 'BIN 2' },
  { base: 8, label: 'OCT 8' },
  { base: 10, label: 'DEC 10' },
  { base: 16, label: 'HEX 16' },
  { base: 36, label: 'B36' }
] as const;

const DPI_PRESETS = [
  { label: '24" 1080p', w: 1920, h: 1080, diag: 24 },
  { label: '27" QHD', w: 2560, h: 1440, diag: 27 },
  { label: '32" 4K', w: 3840, h: 2160, diag: 32 },
  { label: '14.2" Retina', w: 3024, h: 1964, diag: 14.2 },
  { label: '6.1" Phone', w: 2532, h: 1170, diag: 6.1 }
] as const;

const RES_PRESETS = [
  { label: 'HD 720p', w: 1280, h: 720, dpi: 96 },
  { label: 'FHD 1080p', w: 1920, h: 1080, dpi: 96 },
  { label: 'QHD 1440p', w: 2560, h: 1440, dpi: 96 },
  { label: '4K UHD', w: 3840, h: 2160, dpi: 300 },
  { label: '8K UHD', w: 7680, h: 4320, dpi: 300 },
  { label: 'A4 @ 300 DPI', w: 2480, h: 3508, dpi: 300 }
] as const;

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

function formatByteEstimate(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${formatPrecisionNumber(bytes / 1024 ** 3, 2)} GiB`;
  if (bytes >= 1024 ** 2) return `${formatPrecisionNumber(bytes / 1024 ** 2, 2)} MiB`;
  if (bytes >= 1024) return `${formatPrecisionNumber(bytes / 1024, 2)} KiB`;
  return `${bytes} B`;
}

export default function BatchM51Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const spec = M51_TOOL_SPECS[tool.slug] ?? M51_TOOL_SPECS['unit-converter'];
  const { setStatusText, setHeaderActions } = useToolShell();

  const initialFamily: UnitFamilyId = spec.family ?? 'length';
  const [family, setFamily] = useState<UnitFamilyId>(initialFamily);
  const [unitInput, setUnitInput] = useState<string>(UNIT_FAMILIES[initialFamily].defaultInput);
  const [fromUnit, setFromUnit] = useState<string>(UNIT_FAMILIES[initialFamily].defaultFrom);
  const [toUnit, setToUnit] = useState<string>(UNIT_FAMILIES[initialFamily].defaultTo);
  const [decimals, setDecimals] = useState<number | 'auto'>('auto');
  const [bytesFilter, setBytesFilter] = useState<BytesStandard>('all');

  // Number base converter state
  const [baseInput, setBaseInput] = useState<string>('255');
  const [fromBase, setFromBase] = useState<number>(10);
  const [toBase, setToBase] = useState<number>(16);
  const [baseUppercase, setBaseUppercase] = useState<boolean>(true);
  const [baseGroup, setBaseGroup] = useState<boolean>(false);

  // DPI & Resolution state
  const [widthPx, setWidthPx] = useState<string>('3840');
  const [heightPx, setHeightPx] = useState<string>('2160');
  const [diagonalIn, setDiagonalIn] = useState<string>('27');
  const [targetDpi, setTargetDpi] = useState<string>('300');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Reset tool state when switching slugs
  useEffect(() => {
    const nextSpec = M51_TOOL_SPECS[tool.slug] ?? M51_TOOL_SPECS['unit-converter'];
    const fam = nextSpec.family ?? 'length';
    setFamily(fam);
    setUnitInput(UNIT_FAMILIES[fam].defaultInput);
    setFromUnit(UNIT_FAMILIES[fam].defaultFrom);
    setToUnit(UNIT_FAMILIES[fam].defaultTo);
    setDecimals('auto');
    setBytesFilter('all');
    setBaseInput('255');
    setFromBase(10);
    setToBase(16);
    setWidthPx('3840');
    setHeightPx('2160');
    setDiagonalIn('27');
    setTargetDpi('300');
    setCopiedKey(null);
  }, [tool.slug]);

  // Consume Universal Drop / Paste initialFile if provided
  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      const firstToken = txt.trim().split(/\s+/)[0] ?? '';
      if (spec.mode === 'unit' && firstToken) {
        setUnitInput(firstToken);
      } else if (spec.mode === 'base' && firstToken) {
        setBaseInput(firstToken);
      } else if ((spec.mode === 'dpi' || spec.mode === 'resolution') && txt.trim()) {
        const match = txt.match(/(\d+)\s*[x×,\s]\s*(\d+)/i);
        if (match) {
          setWidthPx(match[1]);
          setHeightPx(match[2]);
        }
      }
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile, spec.mode]);

  const handleSelectFamily = useCallback((nextFamily: UnitFamilyId) => {
    const fSpec = UNIT_FAMILIES[nextFamily];
    setFamily(nextFamily);
    setFromUnit(fSpec.defaultFrom);
    setToUnit(fSpec.defaultTo);
    setUnitInput(fSpec.defaultInput);
    setBytesFilter('all');
  }, []);

  const unitState = useMemo(() => {
    if (spec.mode !== 'unit') return null;
    const fSpec = UNIT_FAMILIES[family];
    const trimmed = unitInput.trim();
    if (!trimmed) {
      return { error: 'Enter a numeric value to convert.', primaryValue: '', rows: [], formula: '', belowAbsZero: false };
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      return { error: 'Input must be a valid finite number.', primaryValue: '', rows: [], formula: '', belowAbsZero: false };
    }
    const converted = convertUnitValue(num, family, fromUnit, toUnit);
    const primaryValue = formatPrecisionNumber(converted, decimals);
    const allRows = convertToAllUnits(num, family, fromUnit, decimals);
    const filteredRows =
      family === 'bytes' && bytesFilter !== 'all'
        ? allRows.filter((row) => row.unit.standard === bytesFilter)
        : allRows;
    const formula = describeUnitFormula(family, fromUnit, toUnit);
    const belowAbsZero = family === 'temperature' && isBelowAbsoluteZero(num, fromUnit);
    return {
      error: null,
      num,
      fSpec,
      primaryValue,
      rows: filteredRows,
      allRows,
      formula,
      belowAbsZero
    };
  }, [spec.mode, family, unitInput, fromUnit, toUnit, decimals, bytesFilter]);

  const baseState = useMemo(() => {
    if (spec.mode !== 'base') return null;
    try {
      const result = convertNumberBase(baseInput, fromBase, toBase, {
        uppercase: baseUppercase,
        group: baseGroup
      });
      return { error: null, result };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid base input.', result: null };
    }
  }, [spec.mode, baseInput, fromBase, toBase, baseUppercase, baseGroup]);

  const dpiState = useMemo(() => {
    if (spec.mode !== 'dpi') return null;
    try {
      const metrics = calculateDpiMetrics(Number(widthPx), Number(heightPx), Number(diagonalIn));
      return { error: null, metrics };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid display parameters.', metrics: null };
    }
  }, [spec.mode, widthPx, heightPx, diagonalIn]);

  const resState = useMemo(() => {
    if (spec.mode !== 'resolution') return null;
    try {
      const metrics = calculateResolutionMetrics(Number(widthPx), Number(heightPx), Number(targetDpi));
      return { error: null, metrics };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid resolution parameters.', metrics: null };
    }
  }, [spec.mode, widthPx, heightPx, targetDpi]);

  const copyPayload = useMemo(() => {
    if (spec.mode === 'unit' && unitState && !unitState.error) {
      return unitState.primaryValue;
    }
    if (spec.mode === 'base' && baseState?.result) {
      return baseState.result.targetValue;
    }
    if (spec.mode === 'dpi' && dpiState?.metrics) {
      const m = dpiState.metrics;
      return `${formatPrecisionNumber(m.ppi, 2)} PPI (${m.widthPx}×${m.heightPx} @ ${m.diagonalInches}", ${m.aspectRatio}, ${formatPrecisionNumber(m.megapixels, 2)} MP)`;
    }
    if (spec.mode === 'resolution' && resState?.metrics) {
      const m = resState.metrics;
      return `${m.widthPx}×${m.heightPx} (${formatPrecisionNumber(m.megapixels, 2)} MP, ${m.aspectRatio}, ${formatPrecisionNumber(m.printWidthIn, 2)}×${formatPrecisionNumber(m.printHeightIn, 2)} in @ ${m.targetDpi} DPI)`;
    }
    return '';
  }, [spec.mode, unitState, baseState, dpiState, resState]);

  const exportText = useMemo(() => {
    if (spec.mode === 'unit' && unitState && !unitState.error) {
      const header = 'Unit,Symbol,Standard,Value';
      const lines = (unitState.allRows ?? unitState.rows).map(
        (r) => `"${r.unit.label}","${r.unit.symbol}","${r.unit.standard ?? ''}",${r.formatted}`
      );
      return { content: [header, ...lines].join('\n'), ext: 'csv', mime: 'text/csv;charset=utf-8' };
    }
    if (spec.mode === 'base' && baseState?.result) {
      return {
        content: JSON.stringify(
          {
            input: baseInput,
            fromBase,
            toBase,
            output: baseState.result.targetValue,
            bitLength: baseState.result.bitLength,
            byteLength: baseState.result.byteLength,
            commonBases: baseState.result.commonBases
          },
          null,
          2
        ),
        ext: 'json',
        mime: 'application/json;charset=utf-8'
      };
    }
    if (spec.mode === 'dpi' && dpiState?.metrics) {
      return {
        content: JSON.stringify(dpiState.metrics, null, 2),
        ext: 'json',
        mime: 'application/json;charset=utf-8'
      };
    }
    if (spec.mode === 'resolution' && resState?.metrics) {
      return {
        content: JSON.stringify(resState.metrics, null, 2),
        ext: 'json',
        mime: 'application/json;charset=utf-8'
      };
    }
    return null;
  }, [spec.mode, unitState, baseState, baseInput, fromBase, toBase, dpiState, resState]);

  const copyText = useCallback(async (text: string, key = 'main') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API may be unavailable in non-secure test contexts
    }
  }, []);

  const handleExport = useCallback(() => {
    if (!exportText) return;
    const blob = new Blob([exportText.content], { type: exportText.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tool.slug}.${exportText.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportText, tool.slug]);

  useEffect(() => {
    if (spec.mode === 'unit') {
      if (unitState?.error) {
        setStatusText(unitState.error);
      } else if (unitState) {
        const fromSym = UNIT_FAMILIES[family].units.find((u) => u.id === fromUnit)?.symbol ?? fromUnit;
        const toSym = UNIT_FAMILIES[family].units.find((u) => u.id === toUnit)?.symbol ?? toUnit;
        setStatusText(`${unitInput} ${fromSym} = ${unitState.primaryValue} ${toSym}`);
      }
    } else if (spec.mode === 'base') {
      if (baseState?.error) setStatusText(baseState.error);
      else if (baseState?.result) setStatusText(`Base ${fromBase} → Base ${toBase}: ${baseState.result.targetValue}`);
    } else if (spec.mode === 'dpi') {
      if (dpiState?.error) setStatusText(dpiState.error);
      else if (dpiState?.metrics) {
        setStatusText(
          `${formatPrecisionNumber(dpiState.metrics.ppi, 2)} PPI · ${dpiState.metrics.aspectRatio} · ${formatPrecisionNumber(dpiState.metrics.megapixels, 2)} MP`
        );
      }
    } else if (spec.mode === 'resolution') {
      if (resState?.error) setStatusText(resState.error);
      else if (resState?.metrics) {
        setStatusText(
          `${resState.metrics.widthPx}×${resState.metrics.heightPx} · ${formatPrecisionNumber(resState.metrics.megapixels, 2)} MP · ${resState.metrics.aspectRatio}`
        );
      }
    }
  }, [spec.mode, unitState, baseState, dpiState, resState, family, fromUnit, toUnit, unitInput, fromBase, toBase, setStatusText]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void copyText(copyPayload, 'header')}
          disabled={!copyPayload}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {copiedKey === 'header' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{copiedKey === 'header' ? 'Copied' : 'Copy'}</span>
        </button>
        <button
          type="button"
          onClick={handleExport}
          disabled={!exportText}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, copyText, copyPayload, copiedKey, handleExport, exportText]);

  const swapUnits = useCallback(() => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
  }, [fromUnit, toUnit]);

  const swapBases = useCallback(() => {
    const prevTo = toBase;
    setToBase(fromBase);
    setFromBase(prevTo);
  }, [fromBase, toBase]);

  const swapDimensions = useCallback(() => {
    setWidthPx(heightPx);
    setHeightPx(widthPx);
  }, [widthPx, heightPx]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {/* =================================================================== */}
      {/* MODE 1: PRECISION UNIT CONVERTER (8 TOOLS)                         */}
      {/* =================================================================== */}
      {spec.mode === 'unit' && (
        <>
          {spec.allowFamilySwitch && (
            <div className="p-3 jk-surface flex flex-wrap items-center gap-2" role="tablist" aria-label="Unit categories">
              {FAMILY_ORDER.map((famId) => {
                const active = famId === family;
                return (
                  <button
                    key={famId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectFamily(famId)}
                    className={`px-3 py-1.5 text-xs font-extrabold uppercase tracking-tight jk-tactile-sm cursor-pointer ${
                      active
                        ? 'bg-[var(--ink)] text-[var(--surface)]'
                        : 'bg-[var(--surface)] text-[var(--ink)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {UNIT_FAMILIES[famId].label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">
                  Quick:
                </span>
                {UNIT_FAMILIES[family].presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUnitInput(String(preset))}
                    className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {family === 'bytes' && (
                  <div className="inline-flex items-center gap-1" role="group" aria-label="Byte standard filter">
                    {(['all', 'si', 'iec'] as const).map((std) => (
                      <button
                        key={std}
                        type="button"
                        onClick={() => setBytesFilter(std)}
                        className={`px-2 py-1 text-[11px] font-mono-jk font-bold uppercase jk-tactile-sm cursor-pointer ${
                          bytesFilter === std
                            ? 'bg-[var(--accent-orange)] text-[#111111]'
                            : 'bg-[var(--surface)] text-[var(--ink)]'
                        }`}
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        {std === 'all' ? 'All' : std === 'si' ? 'SI (10³)' : 'IEC (2¹⁰)'}
                      </button>
                    ))}
                  </div>
                )}

                <label className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <span>Precision:</span>
                  <select
                    aria-label="Decimal precision"
                    value={String(decimals)}
                    onChange={(e) => setDecimals(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                    className="jk-select py-1 text-xs"
                  >
                    <option value="auto">Auto</option>
                    <option value="2">2 decimals</option>
                    <option value="4">4 decimals</option>
                    <option value="6">6 decimals</option>
                    <option value="8">8 decimals</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setUnitInput(UNIT_FAMILIES[family].defaultInput)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
              <div className="space-y-2">
                <label htmlFor="m51-unit-input" className="block font-mono-jk text-xs font-extrabold uppercase">
                  From Value
                </label>
                <div className="flex gap-2">
                  <input
                    id="m51-unit-input"
                    type="text"
                    inputMode="decimal"
                    aria-label="Input value"
                    value={unitInput}
                    onChange={(e) => setUnitInput(e.target.value)}
                    placeholder="Enter number..."
                    className="jk-input font-mono-jk font-bold text-base"
                  />
                  <select
                    id="m51-from-unit"
                    aria-label="From unit"
                    value={fromUnit}
                    onChange={(e) => setFromUnit(e.target.value)}
                    className="jk-select min-w-[140px]"
                  >
                    {UNIT_FAMILIES[family].units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.symbol} — {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={swapUnits}
                  aria-label="Swap units"
                  title="Swap units"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[var(--accent-primary)] text-[#111111] font-extrabold text-xs jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                  <span className="md:sr-only">Swap Units</span>
                </button>
              </div>

              <div className="space-y-2">
                <label htmlFor="m51-to-unit" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Converted Result
                </label>
                <div className="flex gap-2">
                  <div
                    data-testid="m51-primary-output"
                    className="jk-input font-mono-jk font-extrabold text-base bg-[var(--bg-subtle)] flex items-center justify-between gap-2 min-h-[42px]"
                  >
                    <span className="truncate">
                      {unitState?.error ? '—' : unitState?.primaryValue}
                    </span>
                    <span className="text-xs font-bold text-[var(--ink-muted)] shrink-0">
                      {UNIT_FAMILIES[family].units.find((u) => u.id === toUnit)?.symbol}
                    </span>
                  </div>
                  <select
                    id="m51-to-unit"
                    aria-label="To unit"
                    value={toUnit}
                    onChange={(e) => setToUnit(e.target.value)}
                    className="jk-select min-w-[140px]"
                  >
                    {UNIT_FAMILIES[family].units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.symbol} — {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {unitState?.error && (
              <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{unitState.error}</span>
              </div>
            )}

            {unitState?.belowAbsZero && (
              <div role="status" className="p-3 bg-[var(--accent-primary)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Note: Value is below physical absolute zero (−273.15 °C / 0 K). Mathematical conversion shown.</span>
              </div>
            )}

            {unitState && !unitState.error && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="jk-pill bg-[var(--bg-subtle)]">
                  <span>{unitState.formula}</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(copyPayload, 'inline')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === 'inline' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{copiedKey === 'inline' ? 'Copied' : 'Copy Result'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {unitState && !unitState.error && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-mono-jk text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
                  All {UNIT_FAMILIES[family].label} Equivalents ({unitState.rows.length} units)
                </h2>
              </div>
              <div data-testid="m51-comparison-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {unitState.rows.map((row) => {
                  const isTarget = row.unit.id === toUnit;
                  const isSource = row.unit.id === fromUnit;
                  return (
                    <div
                      key={row.unit.id}
                      className={`p-3 jk-surface flex items-center justify-between gap-2 ${
                        isTarget
                          ? 'bg-[var(--accent-primary)] text-[#111111]'
                          : isSource
                            ? 'bg-[var(--accent-success)] text-[#111111]'
                            : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setToUnit(row.unit.id)}
                        className="text-start min-w-0 flex-1 cursor-pointer"
                        title={`Set ${row.unit.label} as target unit`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm">{row.unit.label}</span>
                          {row.unit.standard && (
                            <span className="font-mono-jk text-[10px] font-extrabold uppercase px-1.5 py-0.5 bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded">
                              {row.unit.standard}
                            </span>
                          )}
                        </div>
                        <div className="font-mono-jk text-base font-extrabold truncate mt-0.5">
                          {row.formatted} <span className="text-xs font-bold opacity-80">{row.unit.symbol}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyText(`${row.formatted} ${row.unit.symbol}`, row.unit.id)}
                        aria-label={`Copy ${row.unit.label}`}
                        className="p-1.5 bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer shrink-0"
                        style={{ borderRadius: 'var(--radius-sm)' }}
                      >
                        {copiedKey === row.unit.id ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* MODE 2: NUMBER BASE CONVERTER (BASE 2..36 + BIGINT)                 */}
      {/* =================================================================== */}
      {spec.mode === 'base' && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">
                  Presets:
                </span>
                {[
                  { label: '255 (Dec)', val: '255', from: 10, to: 16 },
                  { label: '11111111 (Bin)', val: '11111111', from: 2, to: 10 },
                  { label: 'DEADBEEF (Hex)', val: 'DEADBEEF', from: 16, to: 2 },
                  { label: '2^64 - 1', val: '18446744073709551615', from: 10, to: 16 },
                  { label: 'LEELKIT (B36)', val: 'LEELKIT', from: 36, to: 10 }
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setBaseInput(p.val);
                      setFromBase(p.from);
                      setToBase(p.to);
                    }}
                    className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={baseUppercase}
                    onChange={(e) => setBaseUppercase(e.target.checked)}
                  />
                  <span>Uppercase A–Z</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={baseGroup}
                    onChange={(e) => setBaseGroup(e.target.checked)}
                  />
                  <span>Group digits</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="m51-base-input" className="font-mono-jk text-xs font-extrabold uppercase">
                    Input Value (Base {fromBase})
                  </label>
                  <div className="flex items-center gap-1">
                    {QUICK_BASES.map((qb) => (
                      <button
                        key={qb.base}
                        type="button"
                        onClick={() => setFromBase(qb.base)}
                        className={`px-1.5 py-0.5 text-[10px] font-mono-jk font-extrabold border border-[var(--line)] rounded cursor-pointer ${
                          fromBase === qb.base ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {qb.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    id="m51-base-input"
                    type="text"
                    aria-label="Number input"
                    value={baseInput}
                    onChange={(e) => setBaseInput(e.target.value)}
                    placeholder="Enter digits (0-9, A-Z)..."
                    className="jk-input font-mono-jk font-bold text-base"
                    spellCheck={false}
                  />
                  <select
                    id="m51-from-base"
                    aria-label="Source base"
                    value={fromBase}
                    onChange={(e) => setFromBase(Number(e.target.value))}
                    className="jk-select min-w-[110px]"
                  >
                    {Array.from({ length: 35 }, (_, i) => i + 2).map((b) => (
                      <option key={b} value={b}>
                        Base {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={swapBases}
                  aria-label="Swap bases"
                  title="Swap bases"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[var(--accent-primary)] text-[#111111] font-extrabold text-xs jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                  <span className="md:sr-only">Swap Bases</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-jk text-xs font-extrabold uppercase">
                    Converted (Base {toBase})
                  </span>
                  <div className="flex items-center gap-1">
                    {QUICK_BASES.map((qb) => (
                      <button
                        key={qb.base}
                        type="button"
                        onClick={() => setToBase(qb.base)}
                        className={`px-1.5 py-0.5 text-[10px] font-mono-jk font-extrabold border border-[var(--line)] rounded cursor-pointer ${
                          toBase === qb.base ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {qb.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <div
                    data-testid="m51-primary-output"
                    className="jk-input font-mono-jk font-extrabold text-base bg-[var(--bg-subtle)] flex items-center justify-between gap-2 min-h-[42px] overflow-x-auto"
                  >
                    <span className="break-all">
                      {baseState?.result ? baseState.result.targetValue : '—'}
                    </span>
                  </div>
                  <select
                    id="m51-to-base"
                    aria-label="Target base"
                    value={toBase}
                    onChange={(e) => setToBase(Number(e.target.value))}
                    className="jk-select min-w-[110px]"
                  >
                    {Array.from({ length: 35 }, (_, i) => i + 2).map((b) => (
                      <option key={b} value={b}>
                        Base {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {baseState?.error && (
              <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{baseState.error}</span>
              </div>
            )}

            {baseState?.result && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {baseState.result.bitLength !== null && (
                    <span className="jk-pill bg-[var(--bg-subtle)]">
                      {baseState.result.bitLength} bits · {baseState.result.byteLength} bytes
                    </span>
                  )}
                  <span className="jk-pill jk-pill-mint">BigInt Exact Integer Engine</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(baseState.result?.targetValue ?? '', 'inline')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === 'inline' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{copiedKey === 'inline' ? 'Copied' : 'Copy Output'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {baseState?.result && (
            <div data-testid="m51-comparison-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {baseState.result.commonBases.map((item) => (
                <div key={item.base} className="p-3 jk-surface flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">
                      {item.label}
                    </div>
                    <div className="font-mono-jk text-sm font-extrabold break-all mt-1">
                      {item.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(item.value, `base-${item.base}`)}
                    aria-label={`Copy ${item.label}`}
                    className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer shrink-0"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    {copiedKey === `base-${item.base}` ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* MODE 3 & 4: DPI CALCULATOR & RESOLUTION CALCULATOR                  */}
      {/* =================================================================== */}
      {(spec.mode === 'dpi' || spec.mode === 'resolution') && (
        <>
          <div className="p-4 sm:p-5 jk-surface space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">
                Presets:
              </span>
              {spec.mode === 'dpi'
                ? DPI_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setWidthPx(String(p.w));
                        setHeightPx(String(p.h));
                        setDiagonalIn(String(p.diag));
                      }}
                      className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      {p.label}
                    </button>
                  ))
                : RES_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setWidthPx(String(p.w));
                        setHeightPx(String(p.h));
                        setTargetDpi(String(p.dpi));
                      }}
                      className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      {p.label}
                    </button>
                  ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_1fr] gap-3 items-end">
              <div className="space-y-1.5">
                <label htmlFor="m51-width-px" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Width (px)
                </label>
                <input
                  id="m51-width-px"
                  type="number"
                  min={1}
                  aria-label="Width (px)"
                  value={widthPx}
                  onChange={(e) => setWidthPx(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={swapDimensions}
                  aria-label="Swap dimensions"
                  title="Swap width and height"
                  className="inline-flex items-center justify-center px-3 py-2.5 bg-[var(--accent-primary)] text-[#111111] font-extrabold text-xs jk-tactile-sm cursor-pointer"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="m51-height-px" className="block font-mono-jk text-xs font-extrabold uppercase">
                  Height (px)
                </label>
                <input
                  id="m51-height-px"
                  type="number"
                  min={1}
                  aria-label="Height (px)"
                  value={heightPx}
                  onChange={(e) => setHeightPx(e.target.value)}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>

              {spec.mode === 'dpi' ? (
                <div className="space-y-1.5">
                  <label htmlFor="m51-diagonal-in" className="block font-mono-jk text-xs font-extrabold uppercase">
                    Diagonal (inches)
                  </label>
                  <input
                    id="m51-diagonal-in"
                    type="number"
                    min={0.1}
                    step="0.1"
                    aria-label="Diagonal (inches)"
                    value={diagonalIn}
                    onChange={(e) => setDiagonalIn(e.target.value)}
                    className="jk-input font-mono-jk font-bold"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor="m51-target-dpi" className="block font-mono-jk text-xs font-extrabold uppercase">
                    Target Print DPI
                  </label>
                  <input
                    id="m51-target-dpi"
                    type="number"
                    min={1}
                    aria-label="Target print DPI"
                    value={targetDpi}
                    onChange={(e) => setTargetDpi(e.target.value)}
                    className="jk-input font-mono-jk font-bold"
                  />
                </div>
              )}
            </div>

            {(dpiState?.error || resState?.error) && (
              <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{dpiState?.error ?? resState?.error}</span>
              </div>
            )}
          </div>

          {spec.mode === 'dpi' && dpiState?.metrics && (
            <>
              <div data-testid="m51-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase">Pixel Density</div>
                  <div className="text-2xl font-extrabold font-mono-jk mt-1">
                    {formatPrecisionNumber(dpiState.metrics.ppi, 2)} PPI
                  </div>
                  <div className="font-mono-jk text-xs mt-1">
                    Dot pitch: {formatPrecisionNumber(dpiState.metrics.dotPitchMm, 4)} mm
                  </div>
                </div>
                <div className="p-4 jk-surface">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Megapixels</div>
                  <div className="text-2xl font-extrabold font-mono-jk mt-1">
                    {formatPrecisionNumber(dpiState.metrics.megapixels, 2)} MP
                  </div>
                  <div className="font-mono-jk text-xs text-[var(--ink-muted)] mt-1">
                    {dpiState.metrics.totalPixels.toLocaleString()} px
                  </div>
                </div>
                <div className="p-4 jk-surface">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Aspect & Diagonal</div>
                  <div className="text-2xl font-extrabold font-mono-jk mt-1">
                    {dpiState.metrics.aspectRatio}
                  </div>
                  <div className="font-mono-jk text-xs text-[var(--ink-muted)] mt-1">
                    Diag: {formatPrecisionNumber(dpiState.metrics.diagonalPx, 1)} px
                  </div>
                </div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase">Physical Size</div>
                  <div className="text-lg font-extrabold font-mono-jk mt-1">
                    {formatPrecisionNumber(dpiState.metrics.physicalWidthIn, 2)} × {formatPrecisionNumber(dpiState.metrics.physicalHeightIn, 2)} in
                  </div>
                  <div className="font-mono-jk text-xs mt-1">
                    {formatPrecisionNumber(dpiState.metrics.physicalWidthCm, 2)} × {formatPrecisionNumber(dpiState.metrics.physicalHeightCm, 2)} cm
                  </div>
                </div>
              </div>

              <div className="p-4 jk-surface space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono-jk text-xs font-extrabold uppercase flex items-center gap-1.5">
                    <Monitor className="w-4 h-4" aria-hidden="true" />
                    <span>Print Size Equivalency Table</span>
                  </h2>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
                    style={{ borderRadius: 'var(--radius-sm)' }}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export JSON</span>
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse font-mono-jk text-xs">
                    <thead>
                      <tr className="bg-[var(--bg-subtle)]" style={{ borderBlockEnd: 'var(--border)' }}>
                        <th className="p-2 text-start font-extrabold">Target DPI</th>
                        <th className="p-2 text-start font-extrabold">Print Size (Inches)</th>
                        <th className="p-2 text-start font-extrabold">Print Size (cm)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dpiState.metrics.printSizes.map((row) => (
                        <tr key={row.dpi} style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                          <td className="p-2 font-bold">{row.label}</td>
                          <td className="p-2">{row.formattedInches}</td>
                          <td className="p-2">{row.formattedCm}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {spec.mode === 'resolution' && resState?.metrics && (
            <>
              <div data-testid="m51-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111]">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase">Megapixels</div>
                  <div className="text-2xl font-extrabold font-mono-jk mt-1">
                    {formatPrecisionNumber(resState.metrics.megapixels, 2)} MP
                  </div>
                  <div className="font-mono-jk text-xs mt-1">
                    {resState.metrics.totalPixels.toLocaleString()} total px
                  </div>
                </div>
                <div className="p-4 jk-surface">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Aspect Ratio</div>
                  <div className="text-2xl font-extrabold font-mono-jk mt-1">
                    {resState.metrics.aspectRatio}
                  </div>
                  <div className="font-mono-jk text-xs text-[var(--ink-muted)] mt-1">
                    {formatPrecisionNumber(resState.metrics.aspectDecimal, 3)}:1 · {resState.metrics.orientation}
                  </div>
                </div>
                <div className="p-4 jk-surface">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase text-[var(--ink-muted)]">Diagonal & Tier</div>
                  <div className="text-xl font-extrabold font-mono-jk mt-1">
                    {formatPrecisionNumber(resState.metrics.diagonalPx, 1)} px
                  </div>
                  <div className="font-mono-jk text-xs text-[var(--ink-muted)] mt-1">
                    {resState.metrics.tierLabel}
                  </div>
                </div>
                <div className="p-4 jk-surface bg-[var(--accent-success)] text-[#111111]">
                  <div className="font-mono-jk text-[11px] font-extrabold uppercase">
                    Print @ {resState.metrics.targetDpi} DPI
                  </div>
                  <div className="text-lg font-extrabold font-mono-jk mt-1">
                    {formatPrecisionNumber(resState.metrics.printWidthIn, 2)} × {formatPrecisionNumber(resState.metrics.printHeightIn, 2)} in
                  </div>
                  <div className="font-mono-jk text-xs mt-1">
                    {formatPrecisionNumber(resState.metrics.printWidthCm, 2)} × {formatPrecisionNumber(resState.metrics.printHeightCm, 2)} cm
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 jk-surface space-y-3">
                  <h2 className="font-mono-jk text-xs font-extrabold uppercase">
                    Print Size at Standard DPIs
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse font-mono-jk text-xs">
                      <thead>
                        <tr className="bg-[var(--bg-subtle)]" style={{ borderBlockEnd: 'var(--border)' }}>
                          <th className="p-2 text-start font-extrabold">DPI</th>
                          <th className="p-2 text-start font-extrabold">Inches</th>
                          <th className="p-2 text-start font-extrabold">Centimeters</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resState.metrics.printSizes.map((row) => (
                          <tr key={row.dpi} style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                            <td className="p-2 font-bold">{row.dpi} DPI</td>
                            <td className="p-2">{row.formattedInches}</td>
                            <td className="p-2">{row.formattedCm}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="p-4 jk-surface space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-mono-jk text-xs font-extrabold uppercase">
                      Resolution Scaling & Buffer Size
                    </h2>
                    <span className="font-mono-jk text-[11px] font-bold text-[var(--ink-muted)]">
                      RGBA: {formatByteEstimate(resState.metrics.rawRgbaBytes)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse font-mono-jk text-xs">
                      <thead>
                        <tr className="bg-[var(--bg-subtle)]" style={{ borderBlockEnd: 'var(--border)' }}>
                          <th className="p-2 text-start font-extrabold">Scale</th>
                          <th className="p-2 text-start font-extrabold">Dimensions</th>
                          <th className="p-2 text-start font-extrabold">Megapixels</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resState.metrics.scaledSizes.map((s) => (
                          <tr key={s.scale} style={{ borderBlockEnd: '1px solid var(--bg-subtle)' }}>
                            <td className="p-2 font-bold">{s.label}</td>
                            <td className="p-2">{s.widthPx} × {s.heightPx} px</td>
                            <td className="p-2">{formatPrecisionNumber(s.megapixels, 2)} MP</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
