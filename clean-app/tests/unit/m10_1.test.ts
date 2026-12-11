import { describe, expect, it } from 'vitest';
import TOOLS from '../../src/tools/media/batch-m10-1';
import m101Locale from '../../src/i18n/tools/m10_1.json';
import {
  analyzeAudioMetrics,
  applyFade,
  applyGainAndLimiter,
  audioBufferToWavBlob,
  audioBufferToWavFile,
  changeSpeed,
  clampSample,
  computeSpectrogram,
  computeWaveformPeaks,
  createSampleAudioBuffer,
  createSampleAudioFile,
  dbToLinear,
  decodeWav,
  DTMF_FREQUENCIES,
  encodeWav,
  fftRadix2,
  generateBinauralBeats,
  generateDtmfSequence,
  generateFrequencySweep,
  generateMetronomeClick,
  generateNoise,
  generateTone,
  getDurationSec,
  getFrameCount,
  inspectAudioContainer,
  isWavBytes,
  joinAudio,
  linearToDb,
  normalizeAudio,
  pitchShiftSemitones,
  removeSilence,
  resampleAudio,
  reverseAudio,
  sampleSpectrogramColor,
  stereoToMono,
  timeStretchWsola,
  trimAudio,
  type AudioBufferData
} from '../../src/engines/audio-dsp';

const EXPECTED_SLUGS = [
  'audio-converter',
  'audio-fade',
  'audio-inspector',
  'audio-joiner',
  'audio-pitch',
  'audio-spectrogram',
  'audio-speed',
  'audio-tempo',
  'audio-trimmer',
  'audio-volume',
  'audio-waveform',
  'binaural-beats',
  'dtmf-generator',
  'extract-audio',
  'frequency-sweep',
  'metronome',
  'noise-generator',
  'normalize-audio',
  'remove-silence',
  'reverse-audio',
  'stereo-to-mono',
  'tone-generator',
  'voice-recorder'
] as const;

function makeConstantBuffer(value: number, frames: number, sampleRate = 44100, channels = 1): AudioBufferData {
  return {
    sampleRate,
    channels: Array.from({ length: channels }, () => new Float32Array(frames).fill(value))
  };
}

function makeSineBuffer(freqHz: number, durationSec: number, sampleRate = 44100, amplitude = 0.5): AudioBufferData {
  const frames = Math.round(durationSec * sampleRate);
  const ch = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    ch[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * amplitude;
  }
  return { sampleRate, channels: [ch] };
}

describe('M10.1 catalog and i18n registration', () => {
  it('registers all 23 exact M10.1 media slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(23);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('media');
      expect(tool.milestone).toBe('M10.1');
      expect(typeof tool.load).toBe('function');
      const entry = (m101Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('audio-dsp WAV codec and container inspection', () => {
  it('round-trips 16-bit, 24-bit, and 32-bit float WAV files cleanly', () => {
    const src = createSampleAudioBuffer(22050);
    for (const bitDepth of [16, 24, 32] as const) {
      const wav = encodeWav(src, bitDepth);
      expect(isWavBytes(wav)).toBe(true);

      const decoded = decodeWav(wav);
      expect(decoded.sampleRate).toBe(22050);
      expect(decoded.channels).toHaveLength(2);
      expect(getFrameCount(decoded)).toBe(getFrameCount(src));

      const tolerance = bitDepth === 16 ? 1e-4 : 1e-6;
      for (let i = 0; i < 200; i++) {
        const idx = i * 100;
        if (idx < getFrameCount(src)) {
          expect(Math.abs(decoded.channels[0][idx] - src.channels[0][idx])).toBeLessThan(tolerance);
          expect(Math.abs(decoded.channels[1][idx] - src.channels[1][idx])).toBeLessThan(tolerance);
        }
      }

      const info = inspectAudioContainer(wav, `test-${bitDepth}.wav`);
      expect(info.format).toBe('WAV');
      expect(info.container).toBe('RIFF/WAVE');
      expect(info.sampleRate).toBe(22050);
      expect(info.channels).toBe(2);
      expect(info.bitDepth).toBe(bitDepth);
    }

    const blob = audioBufferToWavBlob(src, 16);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBeGreaterThan(44);

    const file = audioBufferToWavFile(src, 'demo.wav', 16);
    expect(file.name).toBe('demo.wav');
    expect(file.type).toBe('audio/wav');
  });

  it('inspects FLAC, OGG Opus, MP3 ID3v2, M4A, and WebM headers', () => {
    // Minimal FLAC STREAMINFO block
    const flac = new Uint8Array(42);
    flac.set([0x66, 0x4c, 0x61, 0x43, 0x00, 0x00, 0x00, 0x22], 0); // fLaC + STREAMINFO
    // 44100 Hz (20 bits), 2 ch (bits 20..22 = 1), 16 bps (bits 23..27 = 15)
    flac[18] = (44100 >> 12) & 0xff;
    flac[19] = (44100 >> 4) & 0xff;
    flac[20] = ((44100 & 0x0f) << 4) | (1 << 1) | 0;
    flac[21] = (15 << 4) & 0xf0;
    flac[25] = 100;
    const flacInfo = inspectAudioContainer(flac, 'track.flac');
    expect(flacInfo.format).toBe('FLAC');
    expect(flacInfo.sampleRate).toBe(44100);
    expect(flacInfo.channels).toBe(2);
    expect(flacInfo.bitDepth).toBe(16);

    // Minimal Ogg Opus header
    const ogg = new Uint8Array(48);
    ogg.set([0x4f, 0x67, 0x67, 0x53], 0); // OggS
    ogg[26] = 1; // 1 segment
    ogg.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 28); // OpusHead
    ogg[37] = 2; // channels
    new DataView(ogg.buffer).setUint32(40, 48000, true);
    const oggInfo = inspectAudioContainer(ogg, 'voice.ogg');
    expect(oggInfo.format).toBe('OGG');
    expect(oggInfo.codec).toBe('Opus');
    expect(oggInfo.channels).toBe(2);
    expect(oggInfo.sampleRate).toBe(48000);

    // Minimal ID3v2 + MPEG1 Layer3 frame sync (44100 Hz, 128 kbps, Joint Stereo)
    const mp3 = new Uint8Array(64);
    mp3.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], 0); // ID3v2.3.0, size 0
    mp3[10] = 0xff;
    mp3[11] = 0xfb; // MPEG1 Layer3
    mp3[12] = 0x90; // 128kbps (9), 44100Hz (0)
    mp3[13] = 0x40; // Joint Stereo
    const mp3Info = inspectAudioContainer(mp3, 'song.mp3');
    expect(mp3Info.format).toBe('MP3');
    expect(mp3Info.sampleRate).toBe(44100);
    expect(mp3Info.bitrateKbps).toBe(128);
    expect(mp3Info.channels).toBe(2);

    // M4A ftyp
    const m4a = new Uint8Array(16);
    m4a.set([0x00, 0x00, 0x00, 0x10], 0);
    m4a.set([0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20], 4); // ftypM4A
    expect(inspectAudioContainer(m4a, 'clip.m4a').format).toBe('M4A');

    // WebM EBML
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f]);
    expect(inspectAudioContainer(webm, 'rec.webm').format).toBe('WEBM');
  });
});

describe('audio-dsp metrics and DSP transforms', () => {
  it('computes accurate metrics, dB conversions, trimming, resampling, and crossfaded joining', () => {
    expect(clampSample(2)).toBe(1);
    expect(clampSample(-2)).toBe(-1);
    expect(clampSample(Number.NaN)).toBe(0);
    expect(Math.abs(dbToLinear(-6) - 0.501187)).toBeLessThan(1e-4);
    expect(Math.abs(linearToDb(0.5) - -6.0206)).toBeLessThan(1e-3);

    const sine = makeSineBuffer(440, 1.0, 44100, 0.5);
    const metrics = analyzeAudioMetrics(sine);
    expect(metrics.sampleRate).toBe(44100);
    expect(metrics.channelCount).toBe(1);
    expect(metrics.frameCount).toBe(44100);
    expect(metrics.durationSec).toBeCloseTo(1.0, 3);
    expect(metrics.peakLinear).toBeCloseTo(0.5, 2);
    expect(metrics.rmsLinear).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(metrics.clippedSamples).toBe(0);

    const trimmed = trimAudio(sine, 0.25, 0.75);
    expect(getFrameCount(trimmed)).toBe(22050);
    expect(getDurationSec(trimmed)).toBeCloseTo(0.5, 3);

    const resampled = resampleAudio(sine, 22050);
    expect(resampled.sampleRate).toBe(22050);
    expect(getFrameCount(resampled)).toBe(22050);

    const joinedGapless = joinAudio([trimmed, trimmed], 0);
    expect(getFrameCount(joinedGapless)).toBe(44100);

    const joinedCrossfade = joinAudio([trimmed, trimmed], 0.1);
    expect(getFrameCount(joinedCrossfade)).toBe(44100 - 4410);
  });

  it('applies fade curves, gain + peak limiter, and peak/RMS normalization', () => {
    const flat = makeConstantBuffer(1.0, 1000, 1000);
    for (const curve of ['linear', 'exponential', 'scurve'] as const) {
      const faded = applyFade(flat, 0.2, 0.2, curve);
      expect(faded.channels[0][0]).toBeCloseTo(0, 4);
      expect(faded.channels[0][500]).toBeCloseTo(1, 4);
      expect(faded.channels[0][999]).toBeCloseTo(0, 4);
    }

    const sine = makeSineBuffer(220, 0.5, 44100, 0.5);
    const unlim = applyGainAndLimiter(sine, 12, -0.3, false);
    expect(analyzeAudioMetrics(unlim).clippedSamples).toBeGreaterThan(0);

    const limited = applyGainAndLimiter(sine, 12, -1.0, true);
    expect(analyzeAudioMetrics(limited).peakLinear).toBeLessThanOrEqual(dbToLinear(-1.0) + 0.01);

    const normPeak = normalizeAudio(sine, 'peak', -3);
    expect(analyzeAudioMetrics(normPeak.buffer).peakDb).toBeCloseTo(-3, 1);

    const normRms = normalizeAudio(sine, 'rms', -12);
    expect(analyzeAudioMetrics(normRms.buffer).rmsDb).toBeCloseTo(-12, 1);
  });

  it('removes silence, reverses samples, downmixes stereo to mono, and changes speed/tempo/pitch', () => {
    const sample = createSampleAudioBuffer(44100);
    const silenceRes = removeSilence(sample, -40, 0.2, 0.02);
    expect(silenceRes.removedSec).toBeGreaterThan(0.1);
    expect(silenceRes.keptSegments).toBeGreaterThanOrEqual(2);
    expect(getFrameCount(silenceRes.buffer)).toBeLessThan(getFrameCount(sample));

    const silentOnly = makeConstantBuffer(0, 4410, 44100);
    const allSilentRes = removeSilence(silentOnly, -40, 0.05, 0.01);
    expect(allSilentRes.keptSegments).toBe(0);

    const ramp: AudioBufferData = {
      sampleRate: 44100,
      channels: [new Float32Array([0.1, 0.2, 0.3, 0.4])]
    };
    const rev = reverseAudio(ramp);
    expect(Array.from(rev.channels[0]).map((n) => Number(n.toFixed(1)))).toEqual([0.4, 0.3, 0.2, 0.1]);

    const stereo: AudioBufferData = {
      sampleRate: 44100,
      channels: [new Float32Array([0.8, 0.4]), new Float32Array([-0.2, 0.4])]
    };
    expect(stereoToMono(stereo, 'mix').channels[0][0]).toBeCloseTo(0.3, 4);
    expect(stereoToMono(stereo, 'left').channels[0][0]).toBeCloseTo(0.8, 4);
    expect(stereoToMono(stereo, 'right').channels[0][0]).toBeCloseTo(-0.2, 4);
    expect(stereoToMono(stereo, 'diff').channels[0][0]).toBeCloseTo(0.5, 4);

    const sine = makeSineBuffer(440, 1.0, 44100, 0.5);
    const fast = changeSpeed(sine, 2.0);
    expect(getFrameCount(fast)).toBe(22050);

    const stretched = timeStretchWsola(sine, 1.5);
    expect(getFrameCount(stretched)).toBe(Math.round(44100 / 1.5));

    const shifted = pitchShiftSemitones(sine, 5);
    expect(getFrameCount(shifted)).toBe(getFrameCount(sine));
  });

  it('computes waveform peaks, radix-2 FFT, spectrogram, and colormaps', () => {
    const sine = makeSineBuffer(1000, 0.5, 44100, 0.6);
    const peaks = computeWaveformPeaks(sine, 100);
    expect(peaks).toHaveLength(100);
    expect(peaks[10].max).toBeGreaterThan(0.4);
    expect(peaks[10].min).toBeLessThan(-0.4);

    // Pure cosine at bin 4 of 64-point FFT
    const n = 64;
    const re = new Float32Array(n);
    const im = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      re[i] = Math.cos((2 * Math.PI * 4 * i) / n);
    }
    fftRadix2(re, im);
    const mags = Array.from({ length: n / 2 }, (_, k) => Math.hypot(re[k], im[k]));
    const maxBin = mags.indexOf(Math.max(...mags));
    expect(maxBin).toBe(4);
    expect(mags[4]).toBeCloseTo(32, 3);

    const spec = computeSpectrogram(sine, 1024, 256);
    expect(spec.fftSize).toBe(1024);
    expect(spec.bins).toBe(512);
    expect(spec.frames).toBeGreaterThan(10);
    // Find peak frequency bin in middle frame
    const midFrame = Math.floor(spec.frames / 2);
    let peakBin = 0;
    let peakVal = -Infinity;
    for (let b = 0; b < spec.bins; b++) {
      const val = spec.dbData[midFrame * spec.bins + b];
      if (val > peakVal) {
        peakVal = val;
        peakBin = b;
      }
    }
    const peakFreq = peakBin * spec.freqStepHz;
    expect(Math.abs(peakFreq - 1000)).toBeLessThan(60);

    for (const map of ['viridis', 'magma', 'inferno'] as const) {
      const rgb = sampleSpectrogramColor(0.5, map);
      expect(rgb).toHaveLength(3);
      for (const ch of rgb) {
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(255);
      }
    }
  });

  it('synthesizes tones, binaural beats, DTMF, frequency sweeps, noise, and metronome clicks', () => {
    for (const waveform of ['sine', 'square', 'sawtooth', 'triangle'] as const) {
      const tone = generateTone({ waveform, frequencyHz: 440, durationSec: 0.25, amplitude: 0.5 });
      expect(getFrameCount(tone)).toBe(Math.round(0.25 * 44100));
      expect(analyzeAudioMetrics(tone).rmsLinear).toBeGreaterThan(0.1);
    }

    const binaural = generateBinauralBeats({ carrierHz: 220, beatHz: 10, durationSec: 0.5 });
    expect(binaural.channels).toHaveLength(2);
    expect(binaural.channels[0][5000]).not.toBeCloseTo(binaural.channels[1][5000], 3);

    expect(Object.keys(DTMF_FREQUENCIES)).toHaveLength(16);
    const dtmf = generateDtmfSequence('12*#A', 100, 50, 44100);
    expect(getFrameCount(dtmf)).toBe(5 * 4410 + 4 * 2205);
    expect(analyzeAudioMetrics(dtmf).peakLinear).toBeGreaterThan(0.2);

    const dtmfEmpty = generateDtmfSequence('xyz', 100, 50, 44100);
    expect(analyzeAudioMetrics(dtmfEmpty).peakLinear).toBe(0);

    for (const mode of ['linear', 'log'] as const) {
      const sweep = generateFrequencySweep({ startHz: 100, endHz: 2000, durationSec: 0.5, mode });
      expect(getFrameCount(sweep)).toBe(22050);
      expect(analyzeAudioMetrics(sweep).rmsLinear).toBeGreaterThan(0.1);
    }

    for (const color of ['white', 'pink', 'brown'] as const) {
      const n1 = generateNoise({ color, durationSec: 0.3, seed: 42 });
      const n2 = generateNoise({ color, durationSec: 0.3, seed: 42 });
      expect(n1.channels[0]).toEqual(n2.channels[0]);
      expect(analyzeAudioMetrics(n1).rmsLinear).toBeGreaterThan(0.01);
    }

    const accent = generateMetronomeClick(true, 44100);
    const normal = generateMetronomeClick(false, 44100);
    expect(analyzeAudioMetrics(accent).peakLinear).toBeGreaterThan(analyzeAudioMetrics(normal).peakLinear);

    const sampleFile = createSampleAudioFile('unit-sample.wav');
    expect(sampleFile.name).toBe('unit-sample.wav');
    expect(sampleFile.size).toBeGreaterThan(1000);
  });
});
