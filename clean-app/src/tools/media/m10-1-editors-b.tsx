import { useState } from 'react';
import {
  getDurationSec,
  normalizeAudio,
  removeSilence,
  reverseAudio,
  stereoToMono,
  type AudioBufferData,
  type MonoMixMode,
  type NormalizeMode
} from '../../engines/audio-dsp';
import { AudioInputPanel, AudioOutputPlayer, useAudioFileLoader } from './m10-1-shared';

interface Props {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

export function NormalizeAudioTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [mode, setMode] = useState<NormalizeMode>('peak');
  const [targetDb, setTargetDb] = useState(-1);
  const [result, setResult] = useState<{
    buffer: AudioBufferData;
    appliedGainDb: number;
    peakLimited: boolean;
  } | null>(null);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-bold">
              <span>Normalization Mode</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as NormalizeMode)}
                className="jk-select w-full"
              >
                <option value="peak">Peak dBFS</option>
                <option value="rms">RMS Loudness dBFS</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Target Level (dBFS): {targetDb} dBFS</span>
              <input
                type="number"
                min={-30}
                max={0}
                step={0.5}
                value={targetDb}
                onChange={(e) => setTargetDb(Number(e.target.value) || -1)}
                className="jk-input font-mono-jk"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => loader.buffer && setResult(normalizeAudio(loader.buffer, mode, targetDb))}
              className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Normalize Audio
            </button>
            {result && (
              <span className="text-xs font-mono-jk">
                Applied Gain: {result.appliedGainDb >= 0 ? '+' : ''}
                {result.appliedGainDb.toFixed(2)} dB
                {result.peakLimited ? ' (peaks clamped to 0 dBFS)' : ''}
              </span>
            )}
          </div>
        </div>
      )}

      <AudioOutputPlayer
        buffer={result?.buffer ?? null}
        filename="normalized-audio.wav"
        title="Normalized Audio"
      />
    </div>
  );
}

export function RemoveSilenceTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [thresholdDb, setThresholdDb] = useState(-38);
  const [minSilenceSec, setMinSilenceSec] = useState(0.2);
  const [paddingSec, setPaddingSec] = useState(0.03);
  const [result, setResult] = useState<{
    buffer: AudioBufferData;
    removedSec: number;
    keptSegments: number;
  } | null>(null);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1 text-xs font-bold">
              <span>Silence Threshold (dBFS): {thresholdDb} dB</span>
              <input
                type="range"
                min={-65}
                max={-10}
                step={1}
                value={thresholdDb}
                onChange={(e) => setThresholdDb(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Min Silence Duration (s)</span>
              <input
                type="number"
                min={0.05}
                max={5}
                step={0.05}
                value={minSilenceSec}
                onChange={(e) => setMinSilenceSec(Math.max(0.02, Number(e.target.value) || 0.2))}
                className="jk-input font-mono-jk"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Edge Padding (s)</span>
              <input
                type="number"
                min={0}
                max={0.5}
                step={0.01}
                value={paddingSec}
                onChange={(e) => setPaddingSec(Math.max(0, Number(e.target.value) || 0))}
                className="jk-input font-mono-jk"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                loader.buffer &&
                setResult(removeSilence(loader.buffer, thresholdDb, minSilenceSec, paddingSec))
              }
              className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              Remove Silence
            </button>
            {result && (
              <span className="text-xs font-mono-jk" data-testid="silence-stats">
                Removed {result.removedSec.toFixed(2)}s · Kept {result.keptSegments} active segments (
                {getDurationSec(result.buffer).toFixed(2)}s total)
              </span>
            )}
          </div>
        </div>
      )}

      <AudioOutputPlayer
        buffer={result?.buffer ?? null}
        filename="silence-removed.wav"
        title="Silence-Trimmed Audio"
      />
    </div>
  );
}

export function ReverseAudioTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [output, setOutput] = useState<AudioBufferData | null>(null);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-muted)] m-0">
            Reverses sample order across all {loader.buffer.channels.length} channel(s) without re-encoding loss.
          </p>
          <button
            type="button"
            onClick={() => loader.buffer && setOutput(reverseAudio(loader.buffer))}
            className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Reverse Audio
          </button>
        </div>
      )}

      <AudioOutputPlayer buffer={output} filename="reversed-audio.wav" title="Reversed Audio" />
    </div>
  );
}

export function StereoToMonoTool({ initialFile, onClearInitialFile }: Props) {
  const loader = useAudioFileLoader(initialFile, onClearInitialFile);
  const [mode, setMode] = useState<MonoMixMode>('mix');
  const [output, setOutput] = useState<AudioBufferData | null>(null);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <AudioInputPanel state={loader} />

      {loader.buffer && (
        <div className="jk-surface p-4 space-y-4">
          <label className="block space-y-1 text-xs font-bold max-w-sm">
            <span>Downmix Channel Mode</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as MonoMixMode)}
              className="jk-select w-full"
            >
              <option value="mix">L + R Mix (Average)</option>
              <option value="left">Left Channel Only</option>
              <option value="right">Right Channel Only</option>
              <option value="diff">L - R Difference (Side)</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => loader.buffer && setOutput(stereoToMono(loader.buffer, mode))}
            className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Convert to Mono
          </button>
        </div>
      )}

      <AudioOutputPlayer buffer={output} filename="mono-audio.wav" title="Mono Audio Output" />
    </div>
  );
}
