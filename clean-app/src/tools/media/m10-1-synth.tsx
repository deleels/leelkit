import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DTMF_FREQUENCIES,
  generateBinauralBeats,
  generateDtmfSequence,
  generateFrequencySweep,
  generateMetronomeClick,
  generateNoise,
  generateTone,
  type AudioBufferData,
  type NoiseColor,
  type SweepMode,
  type WaveformType
} from '../../engines/audio-dsp';
import { AudioOutputPlayer } from './m10-1-shared';

const RADIUS_SM = { borderRadius: 'var(--radius-sm)' } as const;

function ActionBtn({ onClick, tone = 'var(--accent-info)', children }: { onClick: () => void; tone?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="px-4 py-2 text-xs font-extrabold text-[#111111] jk-tactile-sm cursor-pointer" style={{ ...RADIUS_SM, backgroundColor: tone }}>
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

function getAudioContextCtor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

function playBufferOnce(buf: AudioBufferData): () => void {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return () => undefined;
  const ctx = new Ctor({ sampleRate: buf.sampleRate });
  const frames = buf.channels[0]?.length ?? 0;
  const audioBuf = ctx.createBuffer(buf.channels.length, Math.max(1, frames), buf.sampleRate);
  for (let c = 0; c < buf.channels.length; c++) audioBuf.copyToChannel(new Float32Array(buf.channels[c]), c);
  const src = ctx.createBufferSource();
  src.buffer = audioBuf;
  src.connect(ctx.destination);
  src.start();
  return () => {
    try { src.stop(); } catch { /* ignore */ }
    void ctx.close().catch(() => undefined);
  };
}

export function ToneGeneratorTool() {
  const [waveform, setWaveform] = useState<WaveformType>('sine');
  const [freq, setFreq] = useState(440);
  const [duration, setDuration] = useState(2);
  const [amplitude, setAmplitude] = useState(0.5);
  const [playing, setPlaying] = useState(false);
  const [output, setOutput] = useState<AudioBufferData>(() => generateTone({ waveform: 'sine', frequencyHz: 440, durationSec: 2, amplitude: 0.5 }));
  const liveRef = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);

  const stopLive = useCallback(() => {
    if (liveRef.current) {
      try { liveRef.current.osc.stop(); } catch { /* ignore */ }
      void liveRef.current.ctx.close().catch(() => undefined);
      liveRef.current = null;
    }
    setPlaying(false);
  }, []);

  useEffect(() => () => stopLive(), [stopLive]);
  useEffect(() => {
    if (!liveRef.current) return;
    liveRef.current.osc.type = waveform;
    liveRef.current.osc.frequency.setValueAtTime(freq, liveRef.current.ctx.currentTime);
    liveRef.current.gain.gain.setValueAtTime(amplitude * 0.6, liveRef.current.ctx.currentTime);
  }, [waveform, freq, amplitude]);

  const toggleLive = () => {
    if (playing) { stopLive(); return; }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    const ctx = new Ctor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = waveform; osc.frequency.value = freq; gain.gain.value = amplitude * 0.6;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    liveRef.current = { ctx, osc, gain };
    setPlaying(true);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Field label="Waveform">
            <select value={waveform} onChange={(e) => setWaveform(e.target.value as WaveformType)} className="jk-select w-full">
              <option value="sine">Sine (Pure)</option>
              <option value="square">Square</option>
              <option value="sawtooth">Sawtooth</option>
              <option value="triangle">Triangle</option>
            </select>
          </Field>
          <Field label="Frequency (Hz)">
            <input type="number" min={20} max={20000} step={1} value={freq} onChange={(e) => setFreq(Math.max(20, Math.min(20000, Number(e.target.value) || 440)))} className="jk-input font-mono-jk" />
          </Field>
          <Field label="Duration (s)">
            <input type="number" min={0.1} max={30} step={0.5} value={duration} onChange={(e) => setDuration(Math.max(0.1, Math.min(30, Number(e.target.value) || 2)))} className="jk-input font-mono-jk" />
          </Field>
          <Field label={`Gain: ${Math.round(amplitude * 100)}%`}>
            <input type="range" min={0.05} max={1} step={0.05} value={amplitude} onChange={(e) => setAmplitude(Number(e.target.value))} className="w-full mt-2" />
          </Field>
        </div>
        <input type="range" aria-label="Frequency in hertz" min={20} max={2000} step={1} value={Math.min(2000, freq)} onChange={(e) => setFreq(Number(e.target.value))} className="w-full" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[['C4 261.6', 261.63], ['A4 440', 440], ['C5 523.3', 523.25], ['1 kHz', 1000]].map(([label, hz]) => (
              <button key={label} type="button" onClick={() => setFreq(Number(hz))} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={RADIUS_SM}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionBtn tone={playing ? 'var(--accent-danger)' : 'var(--accent-success)'} onClick={toggleLive}>{playing ? 'Stop Live Tone' : 'Play Live Tone'}</ActionBtn>
            <ActionBtn onClick={() => setOutput(generateTone({ waveform, frequencyHz: freq, durationSec: duration, amplitude }))}>Render WAV</ActionBtn>
          </div>
        </div>
      </div>
      <AudioOutputPlayer buffer={output} filename={`tone-${freq}hz-${waveform}.wav`} title="Generated Tone WAV" />
    </div>
  );
}

const BINAURAL_BANDS = [
  { label: 'Delta (2 Hz · Deep Sleep)', beat: 2, carrier: 140 },
  { label: 'Theta (6 Hz · Meditation)', beat: 6, carrier: 180 },
  { label: 'Alpha (10 Hz · Calm Focus)', beat: 10, carrier: 220 },
  { label: 'Beta (18 Hz · Alert)', beat: 18, carrier: 260 },
  { label: 'Gamma (40 Hz · Peak)', beat: 40, carrier: 320 }
] as const;

export function BinauralBeatsTool() {
  const [carrierHz, setCarrierHz] = useState(220);
  const [beatHz, setBeatHz] = useState(10);
  const [durationSec, setDurationSec] = useState(5);
  const [amplitude, setAmplitude] = useState(0.45);
  const [playing, setPlaying] = useState(false);
  const [output, setOutput] = useState<AudioBufferData>(() => generateBinauralBeats({ carrierHz: 220, beatHz: 10, durationSec: 5, amplitude: 0.45 }));
  const liveRef = useRef<{ ctx: AudioContext; oscL: OscillatorNode; oscR: OscillatorNode } | null>(null);

  const stopLive = useCallback(() => {
    if (liveRef.current) {
      try { liveRef.current.oscL.stop(); liveRef.current.oscR.stop(); } catch { /* ignore */ }
      void liveRef.current.ctx.close().catch(() => undefined);
      liveRef.current = null;
    }
    setPlaying(false);
  }, []);

  useEffect(() => () => stopLive(), [stopLive]);

  const toggleLive = () => {
    if (playing) { stopLive(); return; }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    const ctx = new Ctor();
    const oscL = ctx.createOscillator(); const oscR = ctx.createOscillator();
    const panL = ctx.createStereoPanner(); const panR = ctx.createStereoPanner();
    const gain = ctx.createGain();
    oscL.frequency.value = carrierHz - beatHz / 2; oscR.frequency.value = carrierHz + beatHz / 2;
    panL.pan.value = -1; panR.pan.value = 1; gain.gain.value = amplitude * 0.5;
    oscL.connect(panL).connect(gain); oscR.connect(panR).connect(gain); gain.connect(ctx.destination);
    oscL.start(); oscR.start();
    liveRef.current = { ctx, oscL, oscR };
    setPlaying(true);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {BINAURAL_BANDS.map((b) => (
            <button key={b.label} type="button" onClick={() => { setBeatHz(b.beat); setCarrierHz(b.carrier); }} className="px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={RADIUS_SM}>
              {b.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Field label="Carrier (Hz)">
            <input type="number" min={40} max={1200} value={carrierHz} onChange={(e) => setCarrierHz(Math.max(40, Math.min(1200, Number(e.target.value) || 220)))} className="jk-input font-mono-jk" />
          </Field>
          <Field label="Beat Offset (Hz)">
            <input type="number" min={0.5} max={50} step={0.5} value={beatHz} onChange={(e) => setBeatHz(Math.max(0.5, Math.min(50, Number(e.target.value) || 10)))} className="jk-input font-mono-jk" />
          </Field>
          <Field label="Duration (s)">
            <input type="number" min={0.5} max={60} step={0.5} value={durationSec} onChange={(e) => setDurationSec(Math.max(0.5, Math.min(60, Number(e.target.value) || 5)))} className="jk-input font-mono-jk" />
          </Field>
          <Field label={`Amplitude: ${Math.round(amplitude * 100)}%`}>
            <input type="range" min={0.05} max={1} step={0.05} value={amplitude} onChange={(e) => setAmplitude(Number(e.target.value))} className="w-full mt-2" />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 text-xs font-mono-jk">
            <span className="jk-pill bg-[var(--bg-subtle)]">Left Ear: {(carrierHz - beatHz / 2).toFixed(1)} Hz</span>
            <span className="jk-pill bg-[var(--bg-subtle)]">Right Ear: {(carrierHz + beatHz / 2).toFixed(1)} Hz</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionBtn tone={playing ? 'var(--accent-danger)' : 'var(--accent-success)'} onClick={toggleLive}>{playing ? 'Stop Live Stereo' : 'Play Live Stereo'}</ActionBtn>
            <ActionBtn onClick={() => setOutput(generateBinauralBeats({ carrierHz, beatHz, durationSec, amplitude }))}>Render Binaural WAV</ActionBtn>
          </div>
        </div>
      </div>
      <AudioOutputPlayer buffer={output} filename={`binaural-${beatHz}hz.wav`} title="Binaural Stereo Output" />
    </div>
  );
}

const KEYPAD_KEYS = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'] as const;

export function DtmfGeneratorTool() {
  const [sequence, setSequence] = useState('123456#');
  const [toneMs, setToneMs] = useState(140);
  const [gapMs, setGapMs] = useState(60);
  const [output, setOutput] = useState<AudioBufferData>(() => generateDtmfSequence('123456#', 140, 60));
  const stopPlayRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopPlayRef.current?.(), []);

  const triggerKey = (key: string) => {
    setSequence((prev) => prev + key);
    stopPlayRef.current?.();
    stopPlayRef.current = playBufferOnce(generateDtmfSequence(key, toneMs, 0));
  };

  const renderSequence = () => {
    const buf = generateDtmfSequence(sequence, toneMs, gapMs);
    setOutput(buf);
    return buf;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="grid grid-cols-4 gap-2">
          {KEYPAD_KEYS.map((key) => {
            const pair = DTMF_FREQUENCIES[key];
            return (
              <button key={key} type="button" onClick={() => triggerKey(key)} className="py-2.5 px-2 bg-[var(--bg-subtle)] hover:bg-[var(--accent-primary)] hover:text-[#111111] jk-tactile-sm cursor-pointer text-center" style={RADIUS_SM}>
                <div className="text-base font-extrabold font-mono-jk">{key}</div>
                <div className="text-[10px] font-mono-jk text-[var(--ink-muted)]">{pair[0]}+{pair[1]}</div>
              </button>
            );
          })}
        </div>
        <div className="space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <Field label="Dial Sequence (0-9, A-D, *, #)">
              <input type="text" value={sequence} onChange={(e) => setSequence(e.target.value.toUpperCase())} className="jk-input font-mono-jk" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tone (ms)"><input type="number" min={40} max={500} step={10} value={toneMs} onChange={(e) => setToneMs(Math.max(40, Number(e.target.value) || 140))} className="jk-input font-mono-jk" /></Field>
              <Field label="Gap (ms)"><input type="number" min={0} max={400} step={10} value={gapMs} onChange={(e) => setGapMs(Math.max(0, Number(e.target.value) || 60))} className="jk-input font-mono-jk" /></Field>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSequence('')} className="px-3 py-2 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={RADIUS_SM}>Clear</button>
            <ActionBtn tone="var(--accent-success)" onClick={() => { const buf = renderSequence(); stopPlayRef.current?.(); stopPlayRef.current = playBufferOnce(buf); }}>Play &amp; Render WAV</ActionBtn>
            <ActionBtn onClick={() => void renderSequence()}>Render WAV</ActionBtn>
          </div>
        </div>
      </div>
      <AudioOutputPlayer buffer={output} filename="dtmf-sequence.wav" title="DTMF Sequence WAV" />
    </div>
  );
}

export function FrequencySweepTool() {
  const [startHz, setStartHz] = useState(80);
  const [endHz, setEndHz] = useState(4000);
  const [durationSec, setDurationSec] = useState(3);
  const [mode, setMode] = useState<SweepMode>('log');
  const [amplitude, setAmplitude] = useState(0.5);
  const [output, setOutput] = useState<AudioBufferData>(() => generateFrequencySweep({ startHz: 80, endHz: 4000, durationSec: 3, mode: 'log', amplitude: 0.5 }));
  const stopPlayRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopPlayRef.current?.(), []);

  const renderSweep = () => {
    const buf = generateFrequencySweep({ startHz, endHz, durationSec, mode, amplitude });
    setOutput(buf);
    return buf;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <Field label="Start (Hz)"><input type="number" min={20} max={20000} value={startHz} onChange={(e) => setStartHz(Math.max(20, Math.min(20000, Number(e.target.value) || 20)))} className="jk-input font-mono-jk" /></Field>
          <Field label="End (Hz)"><input type="number" min={20} max={20000} value={endHz} onChange={(e) => setEndHz(Math.max(20, Math.min(20000, Number(e.target.value) || 4000)))} className="jk-input font-mono-jk" /></Field>
          <Field label="Curve">
            <select value={mode} onChange={(e) => setMode(e.target.value as SweepMode)} className="jk-select w-full">
              <option value="log">Logarithmic</option>
              <option value="linear">Linear</option>
            </select>
          </Field>
          <Field label="Duration (s)"><input type="number" min={0.2} max={30} step={0.2} value={durationSec} onChange={(e) => setDurationSec(Math.max(0.2, Math.min(30, Number(e.target.value) || 3)))} className="jk-input font-mono-jk" /></Field>
          <Field label={`Gain: ${Math.round(amplitude * 100)}%`}><input type="range" min={0.05} max={1} step={0.05} value={amplitude} onChange={(e) => setAmplitude(Number(e.target.value))} className="w-full mt-2" /></Field>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <ActionBtn tone="var(--accent-success)" onClick={() => { const buf = renderSweep(); stopPlayRef.current?.(); stopPlayRef.current = playBufferOnce(buf); }}>Play Live Sweep</ActionBtn>
          <ActionBtn onClick={() => void renderSweep()}>Render Sweep WAV</ActionBtn>
        </div>
      </div>
      <AudioOutputPlayer buffer={output} filename={`sweep-${startHz}-${endHz}hz.wav`} title="Frequency Sweep WAV" />
    </div>
  );
}

export function NoiseGeneratorTool() {
  const [color, setColor] = useState<NoiseColor>('pink');
  const [durationSec, setDurationSec] = useState(3);
  const [amplitude, setAmplitude] = useState(0.4);
  const [playing, setPlaying] = useState(false);
  const [output, setOutput] = useState<AudioBufferData>(() => generateNoise({ color: 'pink', durationSec: 3, amplitude: 0.4 }));
  const liveRef = useRef<{ ctx: AudioContext; src: AudioBufferSourceNode } | null>(null);

  const stopLive = useCallback(() => {
    if (liveRef.current) {
      try { liveRef.current.src.stop(); } catch { /* ignore */ }
      void liveRef.current.ctx.close().catch(() => undefined);
      liveRef.current = null;
    }
    setPlaying(false);
  }, []);

  useEffect(() => () => stopLive(), [stopLive]);

  const toggleLive = () => {
    if (playing) { stopLive(); return; }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    const buf = generateNoise({ color, durationSec: 2, amplitude });
    const ctx = new Ctor({ sampleRate: buf.sampleRate });
    const ab = ctx.createBuffer(1, buf.channels[0].length, buf.sampleRate);
    ab.copyToChannel(new Float32Array(buf.channels[0]), 0);
    const src = ctx.createBufferSource();
    src.buffer = ab; src.loop = true; src.connect(ctx.destination); src.start();
    liveRef.current = { ctx, src };
    setPlaying(true);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Noise Color">
            <select value={color} onChange={(e) => setColor(e.target.value as NoiseColor)} className="jk-select w-full">
              <option value="white">White Noise (Flat Spectrum)</option>
              <option value="pink">Pink Noise (-3 dB/octave)</option>
              <option value="brown">Brownian Noise (-6 dB/octave)</option>
            </select>
          </Field>
          <Field label="Duration (s)"><input type="number" min={0.2} max={30} step={0.5} value={durationSec} onChange={(e) => setDurationSec(Math.max(0.2, Math.min(30, Number(e.target.value) || 3)))} className="jk-input font-mono-jk" /></Field>
          <Field label={`Level: ${Math.round(amplitude * 100)}%`}><input type="range" min={0.05} max={1} step={0.05} value={amplitude} onChange={(e) => setAmplitude(Number(e.target.value))} className="w-full mt-2" /></Field>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <ActionBtn tone={playing ? 'var(--accent-danger)' : 'var(--accent-success)'} onClick={toggleLive}>{playing ? 'Stop Live Noise' : 'Play Live Loop'}</ActionBtn>
          <ActionBtn onClick={() => setOutput(generateNoise({ color, durationSec, amplitude }))}>Render Noise WAV</ActionBtn>
        </div>
      </div>
      <AudioOutputPlayer buffer={output} filename={`${color}-noise.wav`} title="Generated Noise WAV" />
    </div>
  );
}

export function MetronomeTool() {
  const [bpm, setBpm] = useState(120);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [barsExport, setBarsExport] = useState(2);
  const [running, setRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [output, setOutput] = useState<AudioBufferData | null>(null);
  const tapsRef = useRef<number[]>([]);
  const timerRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const beatRef = useRef(0);

  const stopMetronome = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    setRunning(false);
    setActiveBeat(-1);
  }, []);

  useEffect(() => () => stopMetronome(), [stopMetronome]);

  const playClick = useCallback((ctx: AudioContext, accent: boolean) => {
    const click = generateMetronomeClick(accent, ctx.sampleRate);
    const ab = ctx.createBuffer(1, click.channels[0].length, ctx.sampleRate);
    ab.copyToChannel(new Float32Array(click.channels[0]), 0);
    const src = ctx.createBufferSource();
    src.buffer = ab; src.connect(ctx.destination); src.start();
  }, []);

  useEffect(() => {
    if (!running) return;
    const Ctor = getAudioContextCtor();
    const ctx = ctxRef.current ?? (Ctor ? new Ctor() : null);
    ctxRef.current = ctx;
    const tick = () => {
      const b = beatRef.current % beatsPerBar;
      setActiveBeat(b);
      if (ctx) playClick(ctx, b === 0);
      beatRef.current = (b + 1) % beatsPerBar;
    };
    tick();
    timerRef.current = window.setInterval(tick, (60 / bpm) * 1000);
    return () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); timerRef.current = null; };
  }, [running, bpm, beatsPerBar, playClick]);

  const handleTap = () => {
    const now = performance.now();
    const taps = [...tapsRef.current.filter((t) => now - t < 2500), now].slice(-5);
    tapsRef.current = taps;
    if (taps.length >= 2) {
      const diffs = taps.slice(1).map((t, i) => t - taps[i]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      if (avgMs > 0) setBpm(Math.max(30, Math.min(240, Math.round(60000 / avgMs))));
    }
  };

  const exportLoop = () => {
    const sr = 44100;
    const totalBeats = beatsPerBar * barsExport;
    const beatFrames = Math.round((60 / bpm) * sr);
    const out = new Float32Array(totalBeats * beatFrames);
    const accentClick = generateMetronomeClick(true, sr).channels[0];
    const normalClick = generateMetronomeClick(false, sr).channels[0];
    for (let i = 0; i < totalBeats; i++) {
      const src = i % beatsPerBar === 0 ? accentClick : normalClick;
      out.set(src.subarray(0, Math.min(src.length, beatFrames)), i * beatFrames);
    }
    setOutput({ sampleRate: sr, channels: [out] });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="jk-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl font-extrabold font-mono-jk">{bpm} BPM</span>
            <div className="flex items-center gap-2" data-testid="metronome-beats">
              {Array.from({ length: beatsPerBar }, (_, idx) => (
                <span key={idx} className="w-5 h-5 inline-block" style={{ border: 'var(--border)', borderRadius: '999px', backgroundColor: activeBeat === idx ? (idx === 0 ? 'var(--accent-danger)' : 'var(--accent-primary)') : 'var(--bg-subtle)' }} />
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleTap} className="px-3 py-2 text-xs font-extrabold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={RADIUS_SM}>Tap Tempo</button>
            <ActionBtn tone={running ? 'var(--accent-danger)' : 'var(--accent-success)'} onClick={() => { if (running) stopMetronome(); else { beatRef.current = 0; setRunning(true); } }}>
              {running ? 'Stop' : 'Start Metronome'}
            </ActionBtn>
          </div>
        </div>
        <input type="range" aria-label="Tempo in beats per minute" min={30} max={240} step={1} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <Field label="Beats per Bar">
            <select value={beatsPerBar} onChange={(e) => setBeatsPerBar(Number(e.target.value))} className="jk-select w-full">
              <option value={2}>2/4</option><option value={3}>3/4</option><option value={4}>4/4</option><option value={5}>5/4</option><option value={6}>6/8</option>
            </select>
          </Field>
          <Field label="Export Loop Bars"><input type="number" min={1} max={16} value={barsExport} onChange={(e) => setBarsExport(Math.max(1, Math.min(16, Number(e.target.value) || 2)))} className="jk-input font-mono-jk" /></Field>
          <ActionBtn onClick={exportLoop}>Render Click Track WAV</ActionBtn>
        </div>
      </div>
      <AudioOutputPlayer buffer={output} filename={`metronome-${bpm}bpm.wav`} title="Metronome Click Loop" />
    </div>
  );
}
