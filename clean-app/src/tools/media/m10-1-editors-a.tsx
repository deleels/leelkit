import { useEffect, useRef, useState } from 'react';
import {
  analyzeAudioMetrics,
  applyFade,
  applyGainAndLimiter,
  createSampleAudioFile,
  decodeAudioFile,
  generateTone,
  getDurationSec,
  joinAudio,
  trimAudio,
  type AudioBufferData,
  type FadeCurve
} from '../../engines/audio-dsp';
import {
  AudioInputPanel,
  AudioOutputPlayer,
  MiniWaveformCanvas,
  formatDuration,
  useAudioFileLoader
} from './m10-1-shared';

interface Props {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

export function AudioTrimmerTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(1);
  const [output, setOutput] = useState<AudioBufferData | null>(null);

  const totalDur = loader.buffer ? getDurationSec(loader.buffer) : 0;

  useEffect(() => {
    if (loader.buffer) {
      const dur = getDurationSec(loader.buffer);
      setStartSec(0);
      setEndSec(Number(Math.min(dur, Math.max(0.2, dur * 0.75)).toFixed(2)));
      setOutput(null);
    }
  }, [loader.buffer]);

  const handleTrim = () => {
    if (!loader.buffer) return;
    setOutput(trimAudio(loader.buffer, startSec, endSec));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <MiniWaveformCanvas
            buffer={loader.buffer}
            highlightStartRatio={totalDur > 0 ? startSec / totalDur : 0}
            highlightEndRatio={totalDur > 0 ? endSec / totalDur : 1}
            height={96}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-bold">
              <span>Start Time (s): {startSec.toFixed(2)}s</span>
              <input
                type="number"
                step="0.05"
                min={0}
                max={Math.max(0, endSec - 0.05)}
                value={startSec}
                onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
                className="jk-input font-mono-jk"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>End Time (s): {endSec.toFixed(2)}s</span>
              <input
                type="number"
                step="0.05"
                min={Math.min(totalDur, startSec + 0.05)}
                max={totalDur}
                value={endSec}
                onChange={(e) => setEndSec(Math.min(totalDur, Number(e.target.value) || totalDur))}
                className="jk-input font-mono-jk"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleTrim}
            className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Trim Audio
          </button>
        </div>
      )}

      <AudioOutputPlayer buffer={output} filename="trimmed-audio.wav" title="Trimmed Audio" />
    </div>
  );
}

interface TrackItem {
  id: string;
  name: string;
  buffer: AudioBufferData;
}

export function AudioJoinerTool({ initialFile, onClearInitialFile }: Props) {
  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [crossfadeSec, setCrossfadeSec] = useState(0.15);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<AudioBufferData | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: FileList | File[]) => {
    setError(null);
    const added: TrackItem[] = [];
    for (const f of Array.from(files)) {
      try {
        const buf = await decodeAudioFile(f);
        added.push({ id: `${f.name}-${Math.random().toString(36).slice(2)}`, name: f.name, buffer: buf });
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed to decode ${f.name}`);
      }
    }
    if (added.length > 0) {
      setTracks((prev) => [...prev, ...added]);
    }
  };

  useEffect(() => {
    if (initialFile) {
      void addFiles([initialFile]);
      onClearInitialFile?.();
    }
  }, [initialFile, onClearInitialFile]);

  const loadSamplePair = async () => {
    const first = createSampleAudioFile('sample-part-1.wav');
    const firstBuf = await decodeAudioFile(first);
    const secondBuf = generateTone({
      waveform: 'triangle',
      frequencyHz: 440,
      durationSec: 0.8,
      sampleRate: 44100,
      amplitude: 0.45
    });
    setTracks([
      { id: 's1', name: 'sample-part-1.wav', buffer: firstBuf },
      { id: 's2', name: 'sample-part-2-tone.wav', buffer: secondBuf }
    ]);
    setError(null);
    setOutput(null);
  };

  const moveTrack = (idx: number, dir: -1 | 1) => {
    setTracks((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleJoin = () => {
    if (tracks.length === 0) return;
    setOutput(joinAudio(tracks.map((t) => t.buffer), crossfadeSec));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
              Audio Tracks Queue
            </div>
            <p className="text-xs text-[var(--ink-muted)] m-0">
              Add multiple audio files and merge them with optional equal-power crossfade.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a,.webm"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Add Audio Files
            </button>
            <button
              type="button"
              onClick={() => void loadSamplePair()}
              className="px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Load Sample Audio
            </button>
          </div>
        </div>

        {error && (
          <div className="p-2 text-xs font-bold bg-[var(--accent-danger)] text-[#111111]">{error}</div>
        )}

        {tracks.length > 0 && (
          <div className="space-y-2" data-testid="joiner-track-list">
            {tracks.map((t, idx) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--bg-subtle)] text-xs font-mono-jk"
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
              >
                <span className="font-bold">
                  {idx + 1}. {t.name} ({formatDuration(getDurationSec(t.buffer))})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveTrack(idx, -1)}
                    className="px-2 py-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                    aria-label="Move track up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTrack(idx, 1)}
                    className="px-2 py-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                    aria-label="Move track down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => setTracks((prev) => prev.filter((item) => item.id !== t.id))}
                    className="px-2 py-1 bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tracks.length > 0 && (
          <div className="flex flex-wrap items-end gap-4 pt-1">
            <label className="block space-y-1 text-xs font-bold w-48">
              <span>Crossfade (sec): {crossfadeSec.toFixed(2)}s</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={crossfadeSec}
                onChange={(e) => setCrossfadeSec(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <button
              type="button"
              onClick={handleJoin}
              className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Join Tracks ({tracks.length})
            </button>
          </div>
        )}
      </div>

      <AudioOutputPlayer buffer={output} filename="joined-audio.wav" title="Joined Audio" />
    </div>
  );
}

export function AudioFadeTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [fadeInSec, setFadeInSec] = useState(0.5);
  const [fadeOutSec, setFadeOutSec] = useState(0.5);
  const [curve, setCurve] = useState<FadeCurve>('scurve');
  const [output, setOutput] = useState<AudioBufferData | null>(null);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1 text-xs font-bold">
              <span>Fade In (s)</span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.1}
                value={fadeInSec}
                onChange={(e) => setFadeInSec(Math.max(0, Number(e.target.value) || 0))}
                className="jk-input font-mono-jk"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Fade Out (s)</span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.1}
                value={fadeOutSec}
                onChange={(e) => setFadeOutSec(Math.max(0, Number(e.target.value) || 0))}
                className="jk-input font-mono-jk"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Fade Curve</span>
              <select
                value={curve}
                onChange={(e) => setCurve(e.target.value as FadeCurve)}
                className="jk-select w-full"
              >
                <option value="linear">Linear</option>
                <option value="exponential">Exponential</option>
                <option value="scurve">S-Curve (Cosine)</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => loader.buffer && setOutput(applyFade(loader.buffer, fadeInSec, fadeOutSec, curve))}
            className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Apply Fade
          </button>
        </div>
      )}

      <AudioOutputPlayer buffer={output} filename="faded-audio.wav" title="Faded Audio" />
    </div>
  );
}

export function AudioVolumeTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [gainDb, setGainDb] = useState(3);
  const [enableLimiter, setEnableLimiter] = useState(true);
  const [ceilingDb, setCeilingDb] = useState(-0.3);
  const [output, setOutput] = useState<AudioBufferData | null>(null);

  const outMetrics = output ? analyzeAudioMetrics(output) : null;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <label className="block space-y-1 text-xs font-bold">
              <span>Gain (dB): {gainDb > 0 ? `+${gainDb}` : gainDb} dB</span>
              <input
                type="range"
                min={-24}
                max={24}
                step={0.5}
                value={gainDb}
                onChange={(e) => setGainDb(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Limiter Ceiling (dBFS)</span>
              <input
                type="number"
                min={-12}
                max={0}
                step={0.1}
                value={ceilingDb}
                onChange={(e) => setCeilingDb(Number(e.target.value))}
                className="jk-input font-mono-jk"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enableLimiter}
                onChange={(e) => setEnableLimiter(e.target.checked)}
              />
              <span>Enable Peak Limiter</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                loader.buffer &&
                setOutput(applyGainAndLimiter(loader.buffer, gainDb, ceilingDb, enableLimiter))
              }
              className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Apply Volume
            </button>
            {outMetrics && (
              <span className="text-xs font-mono-jk">
                Output Peak: {outMetrics.peakDb.toFixed(2)} dBFS · Clipped: {outMetrics.clippedSamples}
              </span>
            )}
          </div>
        </div>
      )}

      <AudioOutputPlayer buffer={output} filename="volume-adjusted.wav" title="Volume-Adjusted Audio" />
    </div>
  );
}
