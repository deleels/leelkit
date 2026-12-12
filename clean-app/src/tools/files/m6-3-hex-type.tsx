import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Binary,
  FileUp,
  Play,
  Search
} from 'lucide-react';
import {
  detectFileMagicFromBlob,
  formatBytes,
  formatHexRows,
  inspectDataValues,
  readBlobSlice,
  searchPatternInFile,
  type MagicSignatureResult
} from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

function createSampleBinaryFile(kind: string): File {
  switch (kind) {
    case 'pdf': {
      const bytes = new TextEncoder().encode('%PDF-1.7\n%âãÏÓ\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
      return new File([bytes], 'sample.pdf', { type: 'application/pdf' });
    }
    case 'png': {
      const bytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x10, 0x00, 0x00, 0x00, 0x10,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0xf3, 0xff, 0x61
      ]);
      return new File([bytes], 'sample.png', { type: 'image/png' });
    }
    case 'wasm': {
      const bytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60]);
      return new File([bytes], 'module.wasm', { type: 'application/wasm' });
    }
    case 'elf': {
      const bytes = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x3e, 0x00]);
      return new File([bytes], 'app.elf', { type: 'application/octet-stream' });
    }
    case 'sqlite': {
      const header = new TextEncoder().encode('SQLite format 3\0');
      const buf = new Uint8Array(64);
      buf.set(header, 0);
      buf[16] = 0x10;
      buf[17] = 0x00;
      return new File([buf], 'data.sqlite', { type: 'application/vnd.sqlite3' });
    }
    case 'mismatch': {
      const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      return new File([bytes], 'disguised.jpg', { type: 'image/jpeg' });
    }
    default: {
      const buf = new Uint8Array(512);
      const header = new TextEncoder().encode('LEELKIT-BIN\x00\x01\x02\x03');
      buf.set(header, 0);
      const view = new DataView(buf.buffer);
      view.setInt32(16, 424242, true);
      view.setFloat32(20, 3.14159, true);
      for (let i = 32; i < buf.length; i++) {
        buf[i] = (i * 13 + 7) & 0xff;
      }
      return new File([buf], 'sample.bin', { type: 'application/octet-stream' });
    }
  }
}

export function HexViewerTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [offset, setOffset] = useState(0);
  const [windowSize, setWindowSize] = useState(256);
  const [sliceBytes, setSliceBytes] = useState<Uint8Array>(new Uint8Array(0));
  const [selectedLocalIdx, setSelectedLocalIdx] = useState(0);
  const [littleEndian, setLittleEndian] = useState(true);
  const [jumpInput, setJumpInput] = useState('0x0');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHexMode, setSearchHexMode] = useState(false);
  const [searchNote, setSearchNote] = useState<string | null>(null);

  useEffect(() => {
    if (!initialFile) return;
    setFile(initialFile);
    setOffset(0);
    setSelectedLocalIdx(0);
    onClearInitialFile?.();
  }, [initialFile, onClearInitialFile]);

  useEffect(() => {
    if (!file) {
      setSliceBytes(new Uint8Array(0));
      setStatusText('Open a file or load a binary sample to inspect bytes via File.slice()');
      return;
    }
    let active = true;
    void readBlobSlice(file, offset, offset + windowSize).then((bytes) => {
      if (!active) return;
      setSliceBytes(bytes);
      setSelectedLocalIdx((prev) => (bytes.length === 0 ? 0 : Math.min(prev, bytes.length - 1)));
      setJumpInput(`0x${offset.toString(16).toUpperCase()}`);
      setStatusText(
        `${file.name} · ${formatBytes(file.size)} · Viewing ${offset}..${offset + bytes.length} (window ${windowSize} B)`
      );
    });
    return () => {
      active = false;
    };
  }, [file, offset, windowSize, setStatusText]);

  const rows = useMemo(() => formatHexRows(sliceBytes, offset, 16), [sliceBytes, offset]);
  const inspection = useMemo(
    () => inspectDataValues(sliceBytes, selectedLocalIdx, littleEndian),
    [sliceBytes, selectedLocalIdx, littleEndian]
  );

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) {
      setFile(picked);
      setOffset(0);
      setSelectedLocalIdx(0);
      setSearchNote(null);
    }
    e.target.value = '';
  };

  const handleJump = () => {
    if (!file) return;
    const raw = jumpInput.trim();
    const parsed = raw.toLowerCase().startsWith('0x') ? parseInt(raw.slice(2), 16) : parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const clamped = Math.min(Math.max(0, parsed), Math.max(0, file.size - 1));
    setOffset(clamped);
    setSelectedLocalIdx(0);
  };

  const handleSearch = useCallback(async () => {
    if (!file || !searchQuery.trim()) return;
    const start = offset + selectedLocalIdx + 1;
    const hit = await searchPatternInFile(file, searchQuery, searchHexMode, start);
    if (hit !== null) {
      const aligned = Math.floor(hit / 16) * 16;
      setOffset(aligned);
      setSelectedLocalIdx(hit - aligned);
      setSearchNote(`Found at 0x${hit.toString(16).toUpperCase()} (${hit})`);
    } else {
      setSearchNote('Pattern not found after current offset');
    }
  }, [file, searchQuery, searchHexMode, offset, selectedLocalIdx]);

  const totalPages = file ? Math.max(1, Math.ceil(file.size / windowSize)) : 1;
  const currentPage = Math.floor(offset / windowSize) + 1;

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input ref={fileRef} type="file" aria-label="Upload file for hex viewer" className="sr-only" onChange={handleFileChange} />

      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose File</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFile(createSampleBinaryFile('bin'));
            setOffset(0);
            setSelectedLocalIdx(16);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample</span>
        </button>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Window:</span>
          <select
            aria-label="Slice window size"
            value={windowSize}
            onChange={(e) => {
              setWindowSize(Number(e.target.value));
              setOffset(0);
            }}
            className="jk-select py-1 text-xs"
          >
            <option value={256}>256 B</option>
            <option value={512}>512 B</option>
            <option value={1024}>1 KB</option>
            <option value={4096}>4 KB</option>
          </select>
        </label>

        <div className="inline-flex items-center gap-1.5">
          <input
            type="text"
            aria-label="Jump to offset"
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleJump()}
            className="jk-input py-1 px-2 text-xs font-mono-jk w-28"
            placeholder="0x0 or 256"
          />
          <button
            type="button"
            onClick={handleJump}
            disabled={!file}
            className="px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-45"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Jump
          </button>
        </div>

        <div className="inline-flex items-center gap-1 ms-auto">
          <button
            type="button"
            aria-label="Previous slice page"
            disabled={!file || offset <= 0}
            onClick={() => setOffset((p) => Math.max(0, p - windowSize))}
            className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="font-mono-jk text-xs font-bold px-2">
            Page {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            aria-label="Next slice page"
            disabled={!file || offset + windowSize >= file.size}
            onClick={() => setOffset((p) => (file && p + windowSize < file.size ? p + windowSize : p))}
            className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-40"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="p-3 jk-surface flex flex-wrap items-center gap-2">
        <Search className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
        <input
          type="text"
          aria-label="Search bytes or ASCII"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={searchHexMode ? 'Hex pattern e.g. 50 4B 03 04' : 'ASCII text e.g. LEELKIT'}
          className="jk-input py-1 px-2 text-xs font-mono-jk flex-1 min-w-[180px]"
        />
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={searchHexMode} onChange={(e) => setSearchHexMode(e.target.checked)} />
          <span>Hex search</span>
        </label>
        <button
          type="button"
          onClick={() => void handleSearch()}
          disabled={!file || !searchQuery.trim()}
          className="px-3 py-1 text-xs font-bold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Find Next
        </button>
        {searchNote && <span className="font-mono-jk text-xs text-[var(--ink-muted)]">{searchNote}</span>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase flex items-center gap-1.5">
              <Binary className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hex + ASCII Window {file ? `(${file.name})` : ''}</span>
            </span>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              Cursor: 0x{(offset + selectedLocalIdx).toString(16).toUpperCase().padStart(8, '0')}
            </span>
          </div>

          {rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
              Choose any file (even multi-GB) or click Load Sample. Only the visible slice window is read via <code>File.slice()</code>.
            </div>
          ) : (
            <div data-testid="hex-grid" className="overflow-x-auto p-3 font-mono-jk text-xs space-y-1">
              {rows.map((row) => (
                <div key={row.offset} className="flex items-center gap-3 whitespace-nowrap hover:bg-[var(--bg-subtle)]/50 px-1 rounded">
                  <span className="text-[var(--ink-muted)] select-none">{row.offsetHex}</span>
                  <div className="flex items-center gap-1">
                    {row.hexCells.map((hex, i) => {
                      const localIdx = row.offset - offset + i;
                      const isSel = localIdx === selectedLocalIdx;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setSelectedLocalIdx(localIdx)}
                          className={`px-1 rounded cursor-pointer ${
                            isSel ? 'bg-[var(--accent-primary)] text-[#111111] font-extrabold' : 'hover:bg-[var(--bg-subtle)]'
                          } ${i === 7 ? 'me-1.5' : ''}`}
                        >
                          {hex}
                        </button>
                      );
                    })}
                  </div>
                  <span className="ms-auto ps-2 border-s border-[var(--bg-subtle)] text-[var(--ink-muted)] tracking-wider">
                    {row.ascii}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 jk-surface p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2 pb-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <h2 className="font-mono-jk text-xs font-extrabold uppercase">Byte & Endian Inspector</h2>
            <div className="inline-flex rounded overflow-hidden border border-[var(--line)]">
              <button
                type="button"
                onClick={() => setLittleEndian(true)}
                className={`px-2 py-0.5 text-[11px] font-bold cursor-pointer ${littleEndian ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}
              >
                LE
              </button>
              <button
                type="button"
                onClick={() => setLittleEndian(false)}
                className={`px-2 py-0.5 text-[11px] font-bold cursor-pointer ${!littleEndian ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}
              >
                BE
              </button>
            </div>
          </div>

          <dl data-testid="endian-inspector" className="grid grid-cols-2 gap-y-2 gap-x-3 font-mono-jk text-xs">
            <dt className="text-[var(--ink-muted)]">Offset</dt>
            <dd className="font-bold text-end">0x{(offset + inspection.offset).toString(16).toUpperCase()} ({offset + inspection.offset})</dd>
            <dt className="text-[var(--ink-muted)]">Int8 / UInt8</dt>
            <dd className="font-bold text-end">{inspection.int8 ?? '—'} / {inspection.uint8 ?? '—'}</dd>
            <dt className="text-[var(--ink-muted)]">Int16 / UInt16</dt>
            <dd className="font-bold text-end">{inspection.int16 ?? '—'} / {inspection.uint16 ?? '—'}</dd>
            <dt className="text-[var(--ink-muted)]">Int32 / UInt32</dt>
            <dd className="font-bold text-end">{inspection.int32 ?? '—'} / {inspection.uint32 ?? '—'}</dd>
            <dt className="text-[var(--ink-muted)]">Float32</dt>
            <dd className="font-bold text-end">{inspection.float32 ?? '—'}</dd>
            <dt className="text-[var(--ink-muted)]">Float64</dt>
            <dd className="font-bold text-end truncate">{inspection.float64 ?? '—'}</dd>
            <dt className="text-[var(--ink-muted)]">Binary (8-bit)</dt>
            <dd className="font-bold text-end">{inspection.binary8 ?? '—'}</dd>
            <dt className="text-[var(--ink-muted)]">UTF-8 Char</dt>
            <dd className="font-bold text-end">{inspection.utf8Char}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}

export function FileTypeDetectorTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [detection, setDetection] = useState<MagicSignatureResult | null>(null);
  const [headerRows, setHeaderRows] = useState<ReturnType<typeof formatHexRows>>([]);

  const analyze = useCallback(async (target: File) => {
    setFile(target);
    const { detection: res, headerSlice } = await detectFileMagicFromBlob(target, 4096);
    setDetection(res);
    setHeaderRows(formatHexRows(headerSlice.subarray(0, 64), 0, 16));
    setStatusText(`Detected ${res.formatName} (${res.mime}) from 4 KB header slice`);
  }, [setStatusText]);

  useEffect(() => {
    if (!initialFile) return;
    void analyze(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, analyze, onClearInitialFile]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Upload file to detect magic bytes"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void analyze(picked);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose Any File</span>
        </button>

        {(['pdf', 'png', 'wasm', 'elf', 'sqlite', 'mismatch'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => void analyze(createSampleBinaryFile(kind))}
            className="px-2.5 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer uppercase font-mono-jk"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Sample: {kind}
          </button>
        ))}
      </div>

      {detection && file ? (
        <div data-testid="magic-result" className="space-y-4">
          {detection.extensionMismatch && (
            <div role="status" className="p-3 jk-surface bg-[var(--accent-danger)] text-[#111111] flex items-center gap-2 text-xs font-extrabold">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Extension mismatch: file is named .{detection.declaredExtension} but header magic bytes match {detection.formatName} (.{detection.extension}).
              </span>
            </div>
          )}

          <div className="p-5 jk-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">Detected Format</div>
              <div className="text-lg font-extrabold mt-0.5">{detection.formatName}</div>
            </div>
            <div>
              <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">MIME Type</div>
              <div className="font-mono-jk text-xs font-bold mt-1 break-all">{detection.mime}</div>
            </div>
            <div>
              <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">True Extension</div>
              <div className="font-mono-jk text-sm font-extrabold mt-1">.{detection.extension}</div>
            </div>
            <div>
              <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">File Size / Confidence</div>
              <div className="font-mono-jk text-xs font-bold mt-1">{formatBytes(file.size)} · {detection.confidence.toUpperCase()}</div>
            </div>
          </div>

          <div className="p-4 jk-surface space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-jk text-xs font-extrabold uppercase">Signature Details</span>
              <span className="jk-pill jk-pill-yellow">Offset +{detection.matchedOffset} · {detection.matchedSignatureHex}</span>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">{detection.notes}</p>
            <div className="pt-2 font-mono-jk text-xs space-y-1 overflow-x-auto">
              {headerRows.map((row) => (
                <div key={row.offset} className="flex gap-3 whitespace-nowrap">
                  <span className="text-[var(--ink-muted)]">{row.offsetHex}</span>
                  <span>{row.hexCells.join(' ')}</span>
                  <span className="text-[var(--ink-muted)]">{row.ascii}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-8 jk-surface text-center text-sm text-[var(--ink-muted)]">
          Upload any file or pick a sample above. Reads only the first 4 KB via <code>File.slice()</code> to detect PDF, PNG, JPEG, GIF, WebP, ZIP/DOCX/XLSX/APK, MP4/MOV, MP3/ID3, WAV, OGG, FLAC, WASM, ELF, SQLite, GZIP, and more.
        </div>
      )}
    </div>
  );
}
