import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  LOCAL_FONT_PAIRINGS,
  createSampleSfntFont,
  parseFontBuffer,
  type FontInspectionReport
} from '../../engines/color-css-svg';
import { useToolShell } from '../../components/shell/ToolShell';
import { CodeOutputPanel } from './m7-1-shared';

function FontPairingPanel() {
  const { setStatusText } = useToolShell();
  const [mood, setMood] = useState<string>('all');
  const [selectedId, setSelectedId] = useState(LOCAL_FONT_PAIRINGS[0].id);

  const visible = useMemo(
    () => (mood === 'all' ? LOCAL_FONT_PAIRINGS : LOCAL_FONT_PAIRINGS.filter((p) => p.mood === mood)),
    [mood]
  );
  const active = useMemo(
    () => LOCAL_FONT_PAIRINGS.find((p) => p.id === selectedId) ?? LOCAL_FONT_PAIRINGS[0],
    [selectedId]
  );

  useEffect(() => {
    setStatusText(`Local font pairing: ${active.name} (zero external requests)`);
  }, [active.name, setStatusText]);

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['all', 'neo-brutalist', 'editorial', 'technical', 'minimal', 'classic'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMood(m)}
              className="px-3 py-1 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer"
              style={{
                backgroundColor: mood === m ? 'var(--accent-primary)' : 'var(--surface)',
                color: mood === m ? '#111111' : 'var(--ink)',
                borderRadius: 'var(--radius-sm)'
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">100% self-hosted & native stacks</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visible.map((pair) => (
          <button
            key={pair.id}
            type="button"
            onClick={() => setSelectedId(pair.id)}
            className="jk-surface p-4 text-start cursor-pointer space-y-2"
            style={{ outline: pair.id === active.id ? '3px solid var(--accent-blue)' : 'none' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono-jk uppercase font-bold text-[var(--ink-muted)]">{pair.mood}</span>
              <span className="text-xs font-extrabold">{pair.name}</span>
            </div>
            <div className="text-2xl leading-tight" style={{ fontFamily: pair.headingFont, fontWeight: pair.headingWeight }}>
              Design Systems Built Locally
            </div>
            <p className="text-sm m-0 leading-relaxed" style={{ fontFamily: pair.bodyFont }}>
              {pair.notes}
            </p>
          </button>
        ))}
      </div>

      <CodeOutputPanel title={`CSS Variables · ${active.name}`} code={active.css} />
    </div>
  );
}

function FontInspectorPanel({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<FontInspectionReport | null>(null);

  const inspectBytes = useCallback(
    (bytes: Uint8Array, name: string) => {
      const parsed = parseFontBuffer(bytes, name);
      setReport(parsed);
      setStatusText(parsed.error ?? `${parsed.container} · ${parsed.numTables} tables · ${parsed.numGlyphs ?? '?'} glyphs`);
    },
    [setStatusText]
  );

  useEffect(() => {
    if (!initialFile) return;
    void initialFile.arrayBuffer().then((buf) => {
      inspectBytes(new Uint8Array(buf), initialFile.name);
      onClearInitialFile?.();
    });
  }, [initialFile, inspectBytes, onClearInitialFile]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    void f.arrayBuffer().then((buf) => inspectBytes(new Uint8Array(buf), f.name));
  };

  return (
    <div className="space-y-4">
      <div className="jk-surface p-4 flex flex-wrap items-center gap-3">
        <input ref={fileRef} type="file" accept=".ttf,.otf,.woff,.ttc" onChange={handleUpload} className="hidden" />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Open Font (.ttf / .otf / .woff)
        </button>
        <button
          type="button"
          onClick={() => inspectBytes(createSampleSfntFont(), 'leelkit-specimen.ttf')}
          className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Load Sample Font
        </button>
      </div>

      {report && (
        <div className="space-y-4" data-testid="m71-output">
          {report.error && <div className="jk-surface p-3 text-xs font-bold text-[var(--danger-text)]">{report.error}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-jk text-xs">
            {[
              ['Format', `${report.container} (${report.sfntVersionHex})`],
              ['Tables / Glyphs', `${report.numTables} tables / ${report.numGlyphs ?? '—'} glyphs`],
              ['Units Per Em', String(report.unitsPerEm ?? '—')],
              ['Weight / Width', `${report.weightClass ?? '—'} / ${report.widthClass ?? '—'}`]
            ].map(([k, v]) => (
              <div key={k} className="jk-surface p-3">
                <div className="text-[var(--ink-muted)] font-bold">{k}</div>
                <div className="font-extrabold mt-0.5">{v}</div>
              </div>
            ))}
          </div>

          {Object.keys(report.names).length > 0 && (
            <div className="jk-surface p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">SFNT Name Records</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-jk text-xs">
                {Object.entries(report.names).map(([k, v]) => (
                  <div key={k} className="p-2 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                    <span className="text-[var(--ink-muted)] mr-2">{k}:</span>
                    <span className="font-bold">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report.tables.length > 0 && (
            <div className="jk-surface p-4 overflow-x-auto">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)] mb-2">Table Directory</div>
              <table className="w-full text-left font-mono-jk text-xs">
                <thead>
                  <tr className="border-b-2 border-[var(--line)]">
                    <th className="py-1.5 pr-3">Tag</th>
                    <th className="py-1.5 pr-3">Offset</th>
                    <th className="py-1.5 pr-3">Length</th>
                    <th className="py-1.5 pr-3">Checksum</th>
                  </tr>
                </thead>
                <tbody>
                  {report.tables.map((t) => (
                    <tr key={t.tag} className="border-b border-[var(--bg-subtle)]">
                      <td className="py-1.5 pr-3 font-extrabold">{t.tag}</td>
                      <td className="py-1.5 pr-3">0x{t.offset.toString(16)}</td>
                      <td className="py-1.5 pr-3">{t.length} B</td>
                      <td className="py-1.5 pr-3">0x{t.checksum.toString(16).padStart(8, '0')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function FontsSuite({
  currentTool,
  initialFile,
  onClearInitialFile
}: {
  currentTool: string;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  if (currentTool === 'font-pairing') return <FontPairingPanel />;
  return <FontInspectorPanel initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
}
