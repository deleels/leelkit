import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  analyzeAudioMetrics,
  audioBufferToWavBlob,
  changeSpeed,
  computeSpectrogram,
  computeWaveformPeaks,
  createSampleAudioFile,
  decodeAudioFile,
  encodeWebmOpusIfSupported,
  getDurationSec,
  inspectAudioContainer,
  pitchShiftSemitones,
  resampleAudio,
  sampleSpectrogramColor,
  stereoToMono,
  timeStretchWsola,
  type AudioBufferData,
  type SpectrogramColorMap
} from '../../engines/audio-dsp';
import {
  AudioInputPanel,
  AudioOutputPlayer,
  formatBytes,
  formatDuration,
  triggerBlobDownload,
  useAudioFileLoader
} from './m10-1-shared';

interface Props {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const RADIUS_SM = { borderRadius: 'var(--radius-sm)' } as const;

function ActionBtn({ onClick, disabled, tone = 'var(--accent-info)', children }: { onClick: () => void; disabled?: boolean; tone?: string; children: ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="px-4 py-2 text-xs font-extrabold text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50" style={{ ...RADIUS_SM, backgroundColor: tone }}>
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-bold">
      <span>{label}</span>
      {children}
    </label>
  );
}

function downloadCanvasPng(canvas: HTMLCanvasElement | null, filename: string): void {
  if (!canvas) return;
  canvas.toBlob((blob) => { if (blob) triggerBlobDownload(blob, filename); }, 'image/png');
}

export function AudioConverterTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [format, setFormat] = useState<'wav' | 'webm'>('wav');
  const [bitDepth, setBitDepth] = useState<16 | 24 | 32>(16);
  const [targetRate, setTargetRate] = useState<number>(0);
  const [forceMono, setForceMono] = useState(false);
  const [outBuffer, setOutBuffer] = useState<AudioBufferData | null>(null);
  const [webmResult, setWebmResult] = useState<{ blob: Blob; url: string; mimeType: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => () => { if (webmResult?.url) URL.revokeObjectURL(webmResult.url); }, [webmResult]);

  const handleConvert = async () => {
    if (!loader.buffer) return;
    setBusy(true);
    setNote(null);
    if (webmResult?.url) URL.revokeObjectURL(webmResult.url);
    setWebmResult(null);
    try {
      let work = loader.buffer;
      if (targetRate > 0 && targetRate !== work.sampleRate) work = resampleAudio(work, targetRate);
      if (forceMono && work.channels.length > 1) work = stereoToMono(work, 'mix');
      setOutBuffer(work);
      if (format === 'webm') {
        const encoded = await encodeWebmOpusIfSupported(work);
        if (encoded) setWebmResult({ blob: encoded.blob, url: URL.createObjectURL(encoded.blob), mimeType: encoded.mimeType });
        else setNote('WebM/Opus MediaRecorder encoding is unavailable in this browser; WAV output is ready below.');
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <Field label="Output Format">
              <select value={format} onChange={(e) => setFormat(e.target.value as 'wav' | 'webm')} className="jk-select w-full">
                <option value="wav">WAV (Lossless PCM)</option>
                <option value="webm">WebM / Opus (MediaRecorder)</option>
              </select>
            </Field>
            <Field label="WAV Bit Depth">
              <select value={bitDepth} onChange={(e) => setBitDepth(Number(e.target.value) as 16 | 24 | 32)} className="jk-select w-full" disabled={format === 'webm'}>
                <option value={16}>16-bit Signed PCM</option>
                <option value={24}>24-bit Signed PCM</option>
                <option value={32}>32-bit IEEE Float</option>
              </select>
            </Field>
            <Field label="Sample Rate">
              <select value={targetRate} onChange={(e) => setTargetRate(Number(e.target.value))} className="jk-select w-full">
                <option value={0}>Keep Original ({loader.buffer.sampleRate} Hz)</option>
                <option value={16000}>16,000 Hz (Voice)</option>
                <option value={22050}>22,050 Hz</option>
                <option value={44100}>44,100 Hz (CD)</option>
                <option value={48000}>48,000 Hz (Studio)</option>
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={forceMono} onChange={(e) => setForceMono(e.target.checked)} />
              <span>Downmix to Mono</span>
            </label>
            <ActionBtn disabled={busy} onClick={() => void handleConvert()}>{busy ? 'Converting...' : 'Convert Audio'}</ActionBtn>
          </div>
          {note && <div className="p-2.5 text-xs font-bold bg-[var(--accent-primary)] text-[#111111]" style={{ border: 'var(--border-on-accent)', ...RADIUS_SM }}>{note}</div>}
        </div>
      )}
      {webmResult && (
        <div className="jk-surface p-4 space-y-3" data-testid="webm-output-result">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider">WebM/Opus Output</span>
            <span className="jk-pill jk-pill-mint">{webmResult.mimeType}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <audio controls src={webmResult.url} className="flex-1 min-w-[220px]" />
            <ActionBtn tone="var(--accent-primary)" onClick={() => triggerBlobDownload(webmResult.blob, 'converted-audio.webm')}>
              Download WebM ({formatBytes(webmResult.blob.size)})
            </ActionBtn>
          </div>
        </div>
      )}
      <AudioOutputPlayer buffer={outBuffer} bitDepth={bitDepth} filename={`converted-${bitDepth}bit.wav`} title={`Converted WAV (${bitDepth}-bit)`} />
    </div>
  );
}

export function AudioInspectorTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const info = useMemo(() => (loader.rawBytes && loader.file ? inspectAudioContainer(loader.rawBytes, loader.file.name) : null), [loader.rawBytes, loader.file]);

  const exportJson = () => {
    if (!info && !loader.metrics) return;
    const report = { file: loader.file?.name ?? null, container: info, metrics: loader.metrics };
    triggerBlobDownload(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), 'audio-inspection.json');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {info && loader.metrics && (
        <div className="jk-surface p-4 space-y-4" data-testid="audio-inspector-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="jk-pill jk-pill-yellow">{info.format}</span>
              <span className="jk-pill jk-pill-mint">{info.codec}</span>
              <span className="text-xs font-mono-jk text-[var(--ink-muted)]">{info.container}</span>
            </div>
            <ActionBtn onClick={exportJson}>Download JSON Report</ActionBtn>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono-jk">
            {[
              ['Sample Rate', `${loader.metrics.sampleRate} Hz`],
              ['Channels', `${loader.metrics.channelCount}`],
              ['Duration', formatDuration(loader.metrics.durationSec)],
              ['Frames', loader.metrics.frameCount.toLocaleString()],
              ['Peak Level', `${loader.metrics.peakDb.toFixed(2)} dBFS`],
              ['RMS Level', `${loader.metrics.rmsDb.toFixed(2)} dBFS`],
              ['Est. Loudness', `${loader.metrics.lufsApprox.toFixed(1)} LUFS`],
              ['Crest Factor', `${loader.metrics.crestFactorDb.toFixed(2)} dB`],
              ['DC Offset', loader.metrics.dcOffset.toFixed(5)],
              ['Clipped Samples', `${loader.metrics.clippedSamples}`],
              ['Zero-Crossing', `${(loader.metrics.zeroCrossingRate * 100).toFixed(2)}%`],
              ['Bitrate / Depth', info.bitrateKbps ? `${info.bitrateKbps} kbps` : info.bitDepth ? `${info.bitDepth}-bit` : '—']
            ].map(([label, val]) => (
              <div key={label} className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', ...RADIUS_SM }}>
                <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">{label}</div>
                <div className="font-extrabold mt-0.5">{val}</div>
              </div>
            ))}
          </div>
          {info.details.length > 0 && (
            <div className="text-xs font-mono-jk space-y-1 p-3 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', ...RADIUS_SM }}>
              <div className="font-extrabold uppercase text-[10px] text-[var(--ink-muted)]">Container Details</div>
              {info.details.map((d) => <div key={d}>• {d}</div>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AudioPitchTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [semitones, setSemitones] = useState(2);
  const [output, setOutput] = useState<AudioBufferData | null>(null);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold">
              Pitch Shift: <span className="font-mono-jk">{semitones > 0 ? `+${semitones}` : semitones} semitones</span>
              <span className="text-[var(--ink-muted)] ml-2">(×{Math.pow(2, semitones / 12).toFixed(3)} freq)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[-12, -5, -2, 2, 5, 12].map((p) => (
                <button key={p} type="button" onClick={() => setSemitones(p)} className={`px-2 py-1 text-xs font-mono-jk font-bold jk-tactile-sm cursor-pointer ${semitones === p ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`} style={RADIUS_SM}>
                  {p > 0 ? `+${p}` : p}
                </button>
              ))}
            </div>
          </div>
          <input type="range" min={-12} max={12} step={0.5} value={semitones} onChange={(e) => setSemitones(Number(e.target.value))} className="w-full" />
          <ActionBtn onClick={() => loader.buffer && setOutput(pitchShiftSemitones(loader.buffer, semitones))}>Apply Pitch Shift</ActionBtn>
        </div>
      )}
      <AudioOutputPlayer buffer={output} filename="pitch-shifted.wav" title="Pitch-Shifted Audio" />
    </div>
  );
}

export function AudioSpeedTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [speed, setSpeed] = useState(1.25);
  const [output, setOutput] = useState<AudioBufferData | null>(null);
  const dur = loader.buffer ? getDurationSec(loader.buffer) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold">
              Playback Speed: <span className="font-mono-jk">{speed.toFixed(2)}×</span>
              <span className="text-[var(--ink-muted)] ml-2">({formatDuration(dur)} → {formatDuration(dur / speed)})</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 0.75, 1.25, 1.5, 2.0].map((r) => (
                <button key={r} type="button" onClick={() => setSpeed(r)} className={`px-2 py-1 text-xs font-mono-jk font-bold jk-tactile-sm cursor-pointer ${speed === r ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`} style={RADIUS_SM}>
                  {r}×
                </button>
              ))}
            </div>
          </div>
          <input type="range" min={0.25} max={4} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full" />
          <ActionBtn onClick={() => loader.buffer && setOutput(changeSpeed(loader.buffer, speed))}>Change Speed</ActionBtn>
        </div>
      )}
      <AudioOutputPlayer buffer={output} filename="speed-adjusted.wav" title="Speed-Adjusted Audio" />
    </div>
  );
}

export function AudioTempoTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [tempo, setTempo] = useState(1.2);
  const [srcBpm, setSrcBpm] = useState(120);
  const [dstBpm, setDstBpm] = useState(144);
  const [output, setOutput] = useState<AudioBufferData | null>(null);
  const dur = loader.buffer ? getDurationSec(loader.buffer) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <Field label={`Tempo Ratio: ${tempo.toFixed(2)}× (${formatDuration(dur / tempo)})`}>
              <input type="range" min={0.4} max={2.5} step={0.05} value={tempo} onChange={(e) => setTempo(Number(e.target.value))} className="w-full" />
            </Field>
            <Field label="Original BPM">
              <input type="number" min={30} max={300} value={srcBpm} onChange={(e) => { const v = Math.max(30, Number(e.target.value) || 120); setSrcBpm(v); setTempo(Math.max(0.4, Math.min(2.5, Number((dstBpm / v).toFixed(2))))); }} className="jk-input font-mono-jk" />
            </Field>
            <Field label="Target BPM">
              <input type="number" min={30} max={300} value={dstBpm} onChange={(e) => { const v = Math.max(30, Number(e.target.value) || 120); setDstBpm(v); setTempo(Math.max(0.4, Math.min(2.5, Number((v / srcBpm).toFixed(2))))); }} className="jk-input font-mono-jk" />
            </Field>
          </div>
          <ActionBtn onClick={() => loader.buffer && setOutput(timeStretchWsola(loader.buffer, tempo))}>Stretch Tempo (Preserve Pitch)</ActionBtn>
        </div>
      )}
      <AudioOutputPlayer buffer={output} filename="tempo-stretched.wav" title="Time-Stretched Audio" />
    </div>
  );
}

export function AudioSpectrogramTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [fftSize, setFftSize] = useState(1024);
  const [colorMap, setColorMap] = useState<SpectrogramColorMap>('viridis');
  const [floorDb, setFloorDb] = useState(-80);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spec = useMemo(() => (loader.buffer ? computeSpectrogram(loader.buffer, fftSize, Math.max(128, fftSize / 4)) : null), [loader.buffer, fftSize]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !spec) return;
    const { width: w, height: h } = canvas;
    const img = ctx.createImageData(w, h);
    const span = Math.max(10, spec.maxDb - floorDb);
    for (let x = 0; x < w; x++) {
      const fIdx = Math.min(spec.frames - 1, Math.floor((x / w) * spec.frames));
      for (let y = 0; y < h; y++) {
        const binIdx = Math.min(spec.bins - 1, Math.floor(((h - 1 - y) / h) * spec.bins));
        const norm = Math.max(0, Math.min(1, (spec.dbData[fIdx * spec.bins + binIdx] - floorDb) / span));
        const [r, g, b] = sampleSpectrogramColor(norm, colorMap);
        const p = (y * w + x) * 4;
        img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [spec, colorMap, floorDb]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {spec && (
        <div className="jk-surface p-4 space-y-4" data-testid="spectrogram-panel">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="FFT Size">
              <select value={fftSize} onChange={(e) => setFftSize(Number(e.target.value))} className="jk-select w-full">
                <option value={512}>512 (Fast Time)</option>
                <option value={1024}>1024 (Balanced)</option>
                <option value={2048}>2048 (Sharp Freq)</option>
              </select>
            </Field>
            <Field label="Color Palette">
              <select value={colorMap} onChange={(e) => setColorMap(e.target.value as SpectrogramColorMap)} className="jk-select w-full">
                <option value="viridis">Viridis</option>
                <option value="magma">Magma</option>
                <option value="inferno">Inferno</option>
              </select>
            </Field>
            <Field label={`Noise Floor: ${floorDb} dB`}>
              <input type="range" min={-90} max={-30} step={5} value={floorDb} onChange={(e) => setFloorDb(Number(e.target.value))} className="w-full" />
            </Field>
          </div>
          <canvas ref={canvasRef} width={760} height={280} className="w-full block" style={{ border: 'var(--border)', ...RADIUS_SM }} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-jk">
            <span>0 – {Math.round(spec.sampleRate / 2).toLocaleString()} Hz · {spec.frames} FFT frames · {spec.freqStepHz.toFixed(1)} Hz/bin</span>
            <ActionBtn tone="var(--accent-primary)" onClick={() => downloadCanvasPng(canvasRef.current, 'spectrogram.png')}>Download Spectrogram PNG</ActionBtn>
          </div>
        </div>
      )}
    </div>
  );
}

const WAVE_THEMES = {
  'dark-sky': { bg: '#141413', fg: '#7fd8ff', rms: '#ffd84d', label: 'Ink + Sky' },
  'dark-mint': { bg: '#111111', fg: '#6ee7b7', rms: '#b8f34a', label: 'Ink + Mint' },
  'light-ink': { bg: '#f4f0e8', fg: '#111111', rms: '#5b7cfa', label: 'Cream + Ink' },
  'coral-ink': { bg: '#1a1615', fg: '#ff6b5e', rms: '#ffa94d', label: 'Ink + Coral' }
} as const;

export function AudioWaveformTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [bins, setBins] = useState(240);
  const [theme, setTheme] = useState<keyof typeof WAVE_THEMES>('dark-sky');
  const [showRms, setShowRms] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !loader.buffer) return;
    const palette = WAVE_THEMES[theme];
    const { width: w, height: h } = canvas;
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, w, h);
    const peaks = computeWaveformPeaks(loader.buffer, bins);
    const mid = h / 2;
    const step = w / peaks.length;
    ctx.strokeStyle = 'rgba(128,128,128,0.28)';
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
    for (let i = 0; i < peaks.length; i++) {
      const x = i * step;
      const bw = Math.max(1.5, step - 1.5);
      ctx.fillStyle = palette.fg;
      const top = mid - peaks[i].max * (mid - 14);
      const bottom = mid - peaks[i].min * (mid - 14);
      ctx.fillRect(x, top, bw, Math.max(2, bottom - top));
      if (showRms) {
        ctx.fillStyle = palette.rms;
        const rH = peaks[i].rms * (mid - 14);
        ctx.fillRect(x, mid - rH, bw, Math.max(1.5, rH * 2));
      }
    }
  }, [loader.buffer, bins, theme, showRms]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />
      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4" data-testid="waveform-render-panel">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <Field label={`Resolution (Bars): ${bins}`}>
              <input type="range" min={64} max={480} step={16} value={bins} onChange={(e) => setBins(Number(e.target.value))} className="w-full" />
            </Field>
            <Field label="Color Theme">
              <select value={theme} onChange={(e) => setTheme(e.target.value as keyof typeof WAVE_THEMES)} className="jk-select w-full">
                {Object.entries(WAVE_THEMES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs font-bold pb-2 cursor-pointer">
              <input type="checkbox" checked={showRms} onChange={(e) => setShowRms(e.target.checked)} />
              <span>Overlay RMS Core</span>
            </label>
          </div>
          <canvas ref={canvasRef} width={960} height={240} className="w-full block" style={{ border: 'var(--border)', ...RADIUS_SM }} />
          <div className="flex justify-end">
            <ActionBtn tone="var(--accent-primary)" onClick={() => downloadCanvasPng(canvasRef.current, 'waveform.png')}>Download Waveform PNG</ActionBtn>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExtractAudioTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [bitDepth, setBitDepth] = useState<16 | 24 | 32>(16);
  const [mono, setMono] = useState(false);
  const output = useMemo(
    () => (loader.buffer ? (mono && loader.buffer.channels.length > 1 ? stereoToMono(loader.buffer, 'mix') : loader.buffer) : null),
    [loader.buffer, mono]
  );

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} accept="video/*,audio/*,.mp4,.webm,.mov,.mkv,.avi,.wav,.mp3,.ogg,.flac,.m4a" sampleLabel="Load Sample Media" helperText="Drop a video (MP4/WebM/MOV) or audio container to extract its audio track locally." />
      {loader.buffer && (
        <div className="jk-surface p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs font-bold">
              <span>Bit Depth</span>
              <select value={bitDepth} onChange={(e) => setBitDepth(Number(e.target.value) as 16 | 24 | 32)} className="jk-select">
                <option value={16}>16-bit WAV</option>
                <option value={24}>24-bit WAV</option>
                <option value={32}>32-bit Float WAV</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={mono} onChange={(e) => setMono(e.target.checked)} />
              <span>Downmix Mono</span>
            </label>
          </div>
          <span className="text-xs font-mono-jk text-[var(--ink-muted)]">Decoded {formatDuration(getDurationSec(loader.buffer))} · {loader.buffer.sampleRate} Hz</span>
        </div>
      )}
      <AudioOutputPlayer buffer={output} bitDepth={bitDepth} filename="extracted-audio.wav" title="Extracted Audio Track" />
    </div>
  );
}

export function VoiceRecorderTool({ initialFile, onClearInitialFile }: Props) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [recordedBuffer, setRecordedBuffer] = useState<AudioBufferData | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const sampleRateRef = useRef(44100);

  const stopCleanup = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    timerRef.current = null; rafRef.current = null;
    procRef.current?.disconnect(); procRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    void ctxRef.current?.close().catch(() => undefined); ctxRef.current = null;
  }, []);

  useEffect(() => {
    if (initialFile) {
      void decodeAudioFile(initialFile).then(setRecordedBuffer).catch(() => undefined);
      onClearInitialFile?.();
    }
    return () => stopCleanup();
  }, [initialFile, onClearInitialFile, stopCleanup]);

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone capture is unavailable in this browser context. Use "Load Sample Recording" below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      sampleRateRef.current = ctx.sampleRate;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser(); analyser.fftSize = 256;
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      chunksRef.current = [];
      proc.onaudioprocess = (ev) => chunksRef.current.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
      source.connect(analyser); analyser.connect(proc); proc.connect(ctx.destination);
      streamRef.current = stream; ctxRef.current = ctx; procRef.current = proc;
      setRecordedBuffer(null); setElapsedSec(0); setRecording(true);
      const started = Date.now();
      timerRef.current = window.setInterval(() => setElapsedSec((Date.now() - started) / 1000), 100);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        const canvas = canvasRef.current; const c2d = canvas?.getContext('2d');
        if (canvas && c2d) {
          analyser.getByteTimeDomainData(data);
          c2d.fillStyle = '#141413'; c2d.fillRect(0, 0, canvas.width, canvas.height);
          c2d.strokeStyle = '#6ee7b7'; c2d.lineWidth = 2; c2d.beginPath();
          for (let i = 0; i < data.length; i++) {
            const x = (i / (data.length - 1)) * canvas.width;
            const y = ((data[i] - 128) / 128) * (canvas.height * 0.42) + canvas.height / 2;
            if (i === 0) c2d.moveTo(x, y); else c2d.lineTo(x, y);
          }
          c2d.stroke();
        }
        rafRef.current = requestAnimationFrame(draw);
      };
      draw();
    } catch (err) {
      stopCleanup();
      setError(err instanceof Error ? err.message : 'Microphone permission denied.');
    }
  };

  const stopRecording = () => {
    const total = chunksRef.current.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(total);
    let offset = 0;
    for (const chunk of chunksRef.current) { merged.set(chunk, offset); offset += chunk.length; }
    stopCleanup();
    setRecording(false);
    if (total > 0) setRecordedBuffer({ sampleRate: sampleRateRef.current, channels: [merged] });
  };

  const loadSample = async () => {
    setError(null);
    const buf = await decodeAudioFile(createSampleAudioFile('voice-sample.wav'));
    setRecordedBuffer(buf);
    setElapsedSec(getDurationSec(buf));
  };

  const metrics = recordedBuffer ? analyzeAudioMetrics(recordedBuffer) : null;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">Local Microphone Studio</div>
            <div className="text-lg font-mono-jk font-extrabold mt-0.5">
              {recording ? `● REC ${elapsedSec.toFixed(1)}s` : recordedBuffer ? `Captured ${formatDuration(getDurationSec(recordedBuffer))}` : 'Ready to Record'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!recording ? <ActionBtn tone="var(--accent-danger)" onClick={() => void startRecording()}>Start Recording</ActionBtn> : <ActionBtn tone="var(--accent-primary)" onClick={stopRecording}>Stop Recording</ActionBtn>}
            <ActionBtn disabled={recording} onClick={() => void loadSample()}>Load Sample Recording</ActionBtn>
            {recordedBuffer && <ActionBtn tone="var(--surface)" onClick={() => triggerBlobDownload(audioBufferToWavBlob(recordedBuffer, 16), 'voice-recording.wav')}>Quick Export WAV</ActionBtn>}
          </div>
        </div>
        <canvas ref={canvasRef} width={720} height={76} className="w-full block" style={{ border: 'var(--border)', ...RADIUS_SM, height: '76px' }} />
        {error && <div className="p-2.5 text-xs font-bold bg-[var(--accent-danger)] text-[#111111]" style={{ border: 'var(--border-on-accent)', ...RADIUS_SM }}>{error}</div>}
        {metrics && <div className="text-xs font-mono-jk text-[var(--ink-muted)]">Peak {metrics.peakDb.toFixed(1)} dBFS · RMS {metrics.rmsDb.toFixed(1)} dBFS · {metrics.sampleRate} Hz</div>}
      </div>
      <AudioOutputPlayer buffer={recordedBuffer} filename="voice-recording.wav" title="Recorded Audio" />
    </div>
  );
}
