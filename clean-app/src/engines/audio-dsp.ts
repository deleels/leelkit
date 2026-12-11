export interface AudioBufferData {
  sampleRate: number;
  channels: Float32Array[];
}

export interface AudioMetrics {
  sampleRate: number;
  channelCount: number;
  frameCount: number;
  durationSec: number;
  peakLinear: number;
  peakDb: number;
  rmsLinear: number;
  rmsDb: number;
  crestFactorDb: number;
  dcOffset: number;
  clippedSamples: number;
  lufsApprox: number;
  zeroCrossingRate: number;
}

export interface AudioContainerInfo {
  format: string;
  container: string;
  codec: string;
  channels: number | null;
  sampleRate: number | null;
  bitDepth: number | null;
  bitrateKbps: number | null;
  durationSec: number | null;
  fileSize: number;
  tags: Record<string, string>;
  details: string[];
}

export type FadeCurve = 'linear' | 'exponential' | 'scurve';
export type MonoMixMode = 'mix' | 'left' | 'right' | 'diff';
export type NormalizeMode = 'peak' | 'rms';
export type WaveformType = 'sine' | 'square' | 'sawtooth' | 'triangle';
export type NoiseColor = 'white' | 'pink' | 'brown';
export type SweepMode = 'linear' | 'log';
export type SpectrogramColorMap = 'viridis' | 'magma' | 'inferno';

export function clampSample(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v > 1) return 1;
  if (v < -1) return -1;
  return v;
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function linearToDb(linear: number): number {
  if (linear <= 1e-12) return -120;
  return 20 * Math.log10(linear);
}

export function getFrameCount(buf: AudioBufferData): number {
  if (buf.channels.length === 0) return 0;
  return buf.channels[0].length;
}

export function getDurationSec(buf: AudioBufferData): number {
  if (buf.sampleRate <= 0) return 0;
  return getFrameCount(buf) / buf.sampleRate;
}

export function cloneAudioBuffer(buf: AudioBufferData): AudioBufferData {
  return {
    sampleRate: buf.sampleRate,
    channels: buf.channels.map((ch) => new Float32Array(ch))
  };
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, offset + length);
  for (let i = offset; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i) & 0xff);
  }
}

export function encodeWav(buf: AudioBufferData, bitDepth: 16 | 24 | 32 = 16): Uint8Array {
  const numChannels = Math.max(1, buf.channels.length);
  const sampleRate = Math.max(8000, Math.round(buf.sampleRate || 44100));
  const frameCount = getFrameCount(buf);
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const headerSize = 44;
  const out = new Uint8Array(headerSize + dataSize);
  const view = new DataView(out.buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, bitDepth === 32 ? 3 : 1, true); // 1 = PCM, 3 = IEEE Float
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let pos = headerSize;
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = clampSample(buf.channels[ch]?.[i] ?? 0);
      if (bitDepth === 16) {
        const s = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
        view.setInt16(pos, Math.max(-32768, Math.min(32767, s)), true);
        pos += 2;
      } else if (bitDepth === 24) {
        const s = sample < 0 ? Math.round(sample * 8388608) : Math.round(sample * 8388607);
        const clamped = Math.max(-8388608, Math.min(8388607, s));
        out[pos] = clamped & 0xff;
        out[pos + 1] = (clamped >> 8) & 0xff;
        out[pos + 2] = (clamped >> 16) & 0xff;
        pos += 3;
      } else {
        view.setFloat32(pos, sample, true);
        pos += 4;
      }
    }
  }

  return out;
}

export function decodeWav(bytes: Uint8Array): AudioBufferData {
  if (bytes.length < 44) {
    throw new Error('WAV file is too short.');
  }
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WAVE') {
    throw new Error('Not a valid RIFF/WAVE file.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let blockAlign = 2;
  let dataOffset = -1;
  let dataSize = 0;
  let foundFmt = false;

  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= bytes.length) {
      audioFormat = view.getUint16(bodyStart, true);
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      blockAlign = view.getUint16(bodyStart + 12, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);

      if (audioFormat === 0xfffe && chunkSize >= 40 && bodyStart + 26 <= bytes.length) {
        const subFormat = view.getUint16(bodyStart + 24, true);
        audioFormat = subFormat;
      }
      foundFmt = true;
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, bytes.length - bodyStart);
      break;
    }

    const paddedSize = chunkSize + (chunkSize & 1);
    offset = bodyStart + paddedSize;
  }

  if (!foundFmt || dataOffset < 0) {
    throw new Error('WAV file is missing required fmt or data chunks.');
  }
  if (numChannels < 1 || numChannels > 16 || sampleRate < 1000) {
    throw new Error('Unsupported WAV channel count or sample rate.');
  }
  if (audioFormat !== 1 && audioFormat !== 3) {
    throw new Error(`Unsupported WAV format code: ${audioFormat}.`);
  }

  const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
  const stride = blockAlign > 0 ? blockAlign : numChannels * bytesPerSample;
  const frameCount = Math.floor(dataSize / stride);
  const channels = Array.from({ length: numChannels }, () => new Float32Array(frameCount));

  for (let i = 0; i < frameCount; i++) {
    const frameStart = dataOffset + i * stride;
    for (let ch = 0; ch < numChannels; ch++) {
      const pos = frameStart + ch * bytesPerSample;
      if (pos + bytesPerSample > bytes.length) break;
      let val = 0;
      if (audioFormat === 3) {
        if (bitsPerSample === 32) {
          val = view.getFloat32(pos, true);
        } else if (bitsPerSample === 64) {
          val = view.getFloat64(pos, true);
        }
      } else {
        if (bitsPerSample === 8) {
          val = (bytes[pos] - 128) / 128;
        } else if (bitsPerSample === 16) {
          val = view.getInt16(pos, true) / 32768;
        } else if (bitsPerSample === 24) {
          let raw = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
          if (raw & 0x800000) raw |= ~0xffffff;
          val = raw / 8388608;
        } else if (bitsPerSample === 32) {
          val = view.getInt32(pos, true) / 2147483648;
        }
      }
      channels[ch][i] = clampSample(val);
    }
  }

  return { sampleRate, channels };
}

export function audioBufferToWavBlob(buf: AudioBufferData, bitDepth: 16 | 24 | 32 = 16): Blob {
  const wav = encodeWav(buf, bitDepth);
  return new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' });
}

export function audioBufferToWavFile(
  buf: AudioBufferData,
  filename = 'output.wav',
  bitDepth: 16 | 24 | 32 = 16
): File {
  const wav = encodeWav(buf, bitDepth);
  return new File([wav.buffer as ArrayBuffer], filename, { type: 'audio/wav' });
}

export function isWavBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WAVE'
  );
}

export async function decodeAudioBytes(bytes: Uint8Array): Promise<AudioBufferData> {
  if (isWavBytes(bytes)) {
    return decodeWav(bytes);
  }
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) {
    throw new Error('Web Audio API AudioContext is unavailable in this environment.');
  }
  const ctx = new AudioCtx();
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const decoded = await ctx.decodeAudioData(copy.buffer);
    const channels: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      channels.push(new Float32Array(decoded.getChannelData(c)));
    }
    return {
      sampleRate: decoded.sampleRate,
      channels
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export async function decodeAudioFile(file: File | Blob): Promise<AudioBufferData> {
  const ab = await file.arrayBuffer();
  return decodeAudioBytes(new Uint8Array(ab));
}

export async function encodeWebmOpusIfSupported(
  buf: AudioBufferData
): Promise<{ blob: Blob; mimeType: string } | null> {
  if (
    typeof window === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof AudioContext === 'undefined'
  ) {
    return null;
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  const mimeType = candidates.find((c) => {
    try {
      return MediaRecorder.isTypeSupported(c);
    } catch {
      return false;
    }
  });
  if (!mimeType) return null;

  const ctx = new AudioContext({ sampleRate: buf.sampleRate });
  try {
    const frameCount = getFrameCount(buf);
    const audioBuf = ctx.createBuffer(buf.channels.length, frameCount, buf.sampleRate);
    for (let ch = 0; ch < buf.channels.length; ch++) {
      audioBuf.copyToChannel(new Float32Array(buf.channels[ch]), ch);
    }
    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    const dest = ctx.createMediaStreamDestination();
    src.connect(dest);

    const recorder = new MediaRecorder(dest.stream, { mimeType });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
    });

    recorder.start();
    src.start();
    src.onended = () => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
    return { blob: await finished, mimeType };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

// ============================================================================
// Container / Header Inspector & Audio Metrics
// ============================================================================

function parseSynchsafeInt(b0: number, b1: number, b2: number, b3: number): number {
  return ((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f);
}

export function inspectAudioContainer(
  bytes: Uint8Array,
  fileName = 'audio'
): AudioContainerInfo {
  const fileSize = bytes.length;
  const tags: Record<string, string> = {};
  const details: string[] = [];

  if (isWavBytes(bytes) && bytes.length >= 44) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    let audioFormat = 1;
    let channels = 0;
    let sampleRate = 0;
    let bitDepth = 0;
    let byteRate = 0;
    let dataSize = 0;

    while (offset + 8 <= bytes.length) {
      const id = readAscii(bytes, offset, 4);
      const size = view.getUint32(offset + 4, true);
      const body = offset + 8;
      if (id === 'fmt ' && body + 16 <= bytes.length) {
        audioFormat = view.getUint16(body, true);
        channels = view.getUint16(body + 2, true);
        sampleRate = view.getUint32(body + 4, true);
        byteRate = view.getUint32(body + 8, true);
        bitDepth = view.getUint16(body + 14, true);
      } else if (id === 'data') {
        dataSize = Math.min(size, bytes.length - body);
      }
      offset = body + size + (size & 1);
    }

    const codec =
      audioFormat === 3
        ? 'IEEE-754 Float PCM'
        : audioFormat === 1
          ? 'Linear PCM'
          : audioFormat === 0xfffe
            ? 'WAVE Extensible'
            : `Format #${audioFormat}`;
    const durationSec = byteRate > 0 ? dataSize / byteRate : null;
    const bitrateKbps = byteRate > 0 ? Math.round((byteRate * 8) / 1000) : null;
    details.push(`RIFF chunk size: ${view.getUint32(4, true)} bytes`);
    details.push(`Data payload: ${dataSize} bytes`);
    return {
      format: 'WAV',
      container: 'RIFF/WAVE',
      codec,
      channels: channels || null,
      sampleRate: sampleRate || null,
      bitDepth: bitDepth || null,
      bitrateKbps,
      durationSec,
      fileSize,
      tags,
      details
    };
  }

  // FLAC: 'fLaC'
  if (bytes.length >= 42 && readAscii(bytes, 0, 4) === 'fLaC') {
    const blockType = bytes[4] & 0x7f;
    if (blockType === 0) {
      const sr = (bytes[18] << 12) | (bytes[19] << 4) | ((bytes[20] & 0xf0) >> 4);
      const ch = ((bytes[20] & 0x0e) >> 1) + 1;
      const bps = (((bytes[20] & 0x01) << 4) | ((bytes[21] & 0xf0) >> 4)) + 1;
      const totalSamples =
        ((bytes[21] & 0x0f) * 2 ** 32) +
        (bytes[22] * 2 ** 24) +
        (bytes[23] << 16) +
        (bytes[24] << 8) +
        bytes[25];
      const durationSec = sr > 0 ? totalSamples / sr : null;
      const bitrateKbps =
        durationSec && durationSec > 0 ? Math.round((fileSize * 8) / durationSec / 1000) : null;
      details.push(`Total samples: ${totalSamples}`);
      return {
        format: 'FLAC',
        container: 'FLAC',
        codec: 'Free Lossless Audio Codec',
        channels: ch,
        sampleRate: sr || null,
        bitDepth: bps,
        bitrateKbps,
        durationSec,
        fileSize,
        tags,
        details
      };
    }
  }

  // OGG: 'OggS'
  if (bytes.length >= 36 && readAscii(bytes, 0, 4) === 'OggS') {
    const segCount = bytes[26] ?? 0;
    const payloadStart = 27 + segCount;
    let codec = 'Ogg Stream';
    let channels: number | null = null;
    let sampleRate: number | null = null;

    if (payloadStart + 8 <= bytes.length) {
      const head = readAscii(bytes, payloadStart, 8);
      if (head === 'OpusHead' && payloadStart + 16 <= bytes.length) {
        codec = 'Opus';
        channels = bytes[payloadStart + 9] || null;
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        sampleRate = view.getUint32(payloadStart + 12, true) || 48000;
      } else if (readAscii(bytes, payloadStart + 1, 6) === 'vorbis' && payloadStart + 16 <= bytes.length) {
        codec = 'Vorbis';
        channels = bytes[payloadStart + 11] || null;
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        sampleRate = view.getUint32(payloadStart + 12, true) || null;
      }
    }
    details.push(`Ogg page segments: ${segCount}`);
    return {
      format: 'OGG',
      container: 'Ogg',
      codec,
      channels,
      sampleRate,
      bitDepth: null,
      bitrateKbps: null,
      durationSec: null,
      fileSize,
      tags,
      details
    };
  }

  // MP3 (ID3v2 or MPEG frame sync)
  let mp3Start = 0;
  let hasId3 = false;
  if (bytes.length >= 10 && readAscii(bytes, 0, 3) === 'ID3') {
    hasId3 = true;
    const id3Ver = `2.${bytes[3]}.${bytes[4]}`;
    const tagSize = parseSynchsafeInt(bytes[6], bytes[7], bytes[8], bytes[9]);
    tags['ID3'] = `v${id3Ver} (${tagSize} B)`;
    mp3Start = Math.min(bytes.length, 10 + tagSize);
    details.push(`ID3v${id3Ver} header: ${tagSize} bytes`);
  }

  for (let i = mp3Start; i + 4 <= Math.min(bytes.length, mp3Start + 4096); i++) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      const b3 = bytes[i + 3];
      const verBits = (b1 >> 3) & 0x03;
      const layerBits = (b1 >> 1) & 0x03;
      const brIdx = (b2 >> 4) & 0x0f;
      const srIdx = (b2 >> 2) & 0x03;
      const chMode = (b3 >> 6) & 0x03;
      if (verBits !== 1 && layerBits !== 0 && brIdx !== 15 && srIdx !== 3) {
        const srTable =
          verBits === 3 ? [44100, 48000, 32000] : verBits === 2 ? [22050, 24000, 16000] : [11025, 12000, 8000];
        const brV1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
        const brV2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
        const sampleRate = srTable[srIdx] ?? null;
        const bitrateKbps = (verBits === 3 ? brV1L3[brIdx] : brV2L3[brIdx]) || null;
        const channels = chMode === 3 ? 1 : 2;
        const audioBytes = Math.max(0, fileSize - mp3Start);
        const durationSec =
          bitrateKbps && bitrateKbps > 0 ? (audioBytes * 8) / (bitrateKbps * 1000) : null;
        details.push(
          `Channel mode: ${['Stereo', 'Joint Stereo', 'Dual Channel', 'Mono'][chMode]}`
        );
        return {
          format: 'MP3',
          container: hasId3 ? 'MPEG Audio + ID3v2' : 'MPEG Audio',
          codec: `MPEG-${verBits === 3 ? '1' : '2'} Layer ${4 - layerBits}`,
          channels,
          sampleRate,
          bitDepth: null,
          bitrateKbps,
          durationSec,
          fileSize,
          tags,
          details
        };
      }
    }
  }

  // ISO BMFF (M4A / MP4 / MOV)
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
    const brand = readAscii(bytes, 8, 4).trim();
    details.push(`Major brand: ${brand}`);
    return {
      format: brand === 'M4A' || fileName.toLowerCase().endsWith('.m4a') ? 'M4A' : 'MP4',
      container: 'ISO Base Media (MP4/M4A)',
      codec: 'AAC / ALAC / MP4 Audio',
      channels: null,
      sampleRate: null,
      bitDepth: null,
      bitrateKbps: null,
      durationSec: null,
      fileSize,
      tags,
      details
    };
  }

  // WebM / Matroska (EBML)
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return {
      format: 'WEBM',
      container: 'WebM / Matroska',
      codec: 'Opus / Vorbis',
      channels: null,
      sampleRate: null,
      bitDepth: null,
      bitrateKbps: null,
      durationSec: null,
      fileSize,
      tags,
      details: ['EBML header detected']
    };
  }

  return {
    format: fileName.split('.').pop()?.toUpperCase() || 'UNKNOWN',
    container: 'Unknown / Raw',
    codec: 'Unknown',
    channels: null,
    sampleRate: null,
    bitDepth: null,
    bitrateKbps: null,
    durationSec: null,
    fileSize,
    tags,
    details: ['No recognized audio container signature found in header']
  };
}

export function analyzeAudioMetrics(buf: AudioBufferData): AudioMetrics {
  const channelCount = buf.channels.length;
  const frameCount = getFrameCount(buf);
  const durationSec = getDurationSec(buf);
  const totalSamples = channelCount * frameCount;

  if (totalSamples === 0) {
    return {
      sampleRate: buf.sampleRate,
      channelCount,
      frameCount: 0,
      durationSec: 0,
      peakLinear: 0,
      peakDb: -120,
      rmsLinear: 0,
      rmsDb: -120,
      crestFactorDb: 0,
      dcOffset: 0,
      clippedSamples: 0,
      lufsApprox: -120,
      zeroCrossingRate: 0
    };
  }

  let peak = 0;
  let sumSq = 0;
  let sum = 0;
  let clipped = 0;
  let zeroCrossings = 0;

  // Approximate K-weighting with a 1-pole high-pass (~60Hz) + high-shelf boost for LUFS-approx
  const dt = 1 / Math.max(8000, buf.sampleRate);
  const rc = 1 / (2 * Math.PI * 60);
  const alphaHp = rc / (rc + dt);
  let weightedSumSq = 0;

  for (let ch = 0; ch < channelCount; ch++) {
    const data = buf.channels[ch];
    let prev = data[0] ?? 0;
    let hpPrevIn = 0;
    let hpPrevOut = 0;
    for (let i = 0; i < frameCount; i++) {
      const s = data[i];
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      if (abs >= 0.9999) clipped++;
      sum += s;
      sumSq += s * s;

      if (i > 0 && ((prev >= 0 && s < 0) || (prev < 0 && s >= 0))) {
        zeroCrossings++;
      }
      prev = s;

      const hpOut = alphaHp * (hpPrevOut + s - hpPrevIn);
      hpPrevIn = s;
      hpPrevOut = hpOut;
      const shelf = hpOut + 0.35 * (hpOut - hpPrevIn);
      weightedSumSq += shelf * shelf;
    }
  }

  const rms = Math.sqrt(sumSq / totalSamples);
  const peakDb = linearToDb(peak);
  const rmsDb = linearToDb(rms);
  const meanWeightedSq = weightedSumSq / Math.max(1, frameCount);
  const lufsApprox = meanWeightedSq <= 1e-12 ? -120 : -0.691 + 10 * Math.log10(meanWeightedSq);

  return {
    sampleRate: buf.sampleRate,
    channelCount,
    frameCount,
    durationSec,
    peakLinear: peak,
    peakDb,
    rmsLinear: rms,
    rmsDb,
    crestFactorDb: Math.max(0, peakDb - rmsDb),
    dcOffset: sum / totalSamples,
    clippedSamples: clipped,
    lufsApprox,
    zeroCrossingRate: zeroCrossings / Math.max(1, totalSamples)
  };
}

// ============================================================================
// Audio Editing & DSP Transformations
// ============================================================================

export function trimAudio(
  buf: AudioBufferData,
  startSec: number,
  endSec: number
): AudioBufferData {
  const frames = getFrameCount(buf);
  const s = Math.max(0, Math.min(frames, Math.round(startSec * buf.sampleRate)));
  const e = Math.max(s + 1, Math.min(frames, Math.round(endSec * buf.sampleRate)));
  if (frames === 0 || s >= frames) {
    return {
      sampleRate: buf.sampleRate,
      channels: buf.channels.map(() => new Float32Array(0))
    };
  }
  return {
    sampleRate: buf.sampleRate,
    channels: buf.channels.map((ch) => ch.slice(s, e))
  };
}

function resampleChannel(input: Float32Array, targetLen: number): Float32Array {
  const out = new Float32Array(targetLen);
  if (input.length === 0 || targetLen === 0) return out;
  if (input.length === 1) {
    out.fill(input[0]);
    return out;
  }
  const ratio = (input.length - 1) / Math.max(1, targetLen - 1);
  for (let i = 0; i < targetLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const t = pos - idx;
    const p0 = input[Math.max(0, idx - 1)];
    const p1 = input[idx];
    const p2 = input[Math.min(input.length - 1, idx + 1)];
    const p3 = input[Math.min(input.length - 1, idx + 2)];
    // Catmull-Rom cubic interpolation
    const a0 = -0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3;
    const a1 = p0 - 2.5 * p1 + 2 * p2 - 0.5 * p3;
    const a2 = -0.5 * p0 + 0.5 * p2;
    const a3 = p1;
    out[i] = clampSample(((a0 * t + a1) * t + a2) * t + a3);
  }
  return out;
}

export function resampleAudio(buf: AudioBufferData, targetSampleRate: number): AudioBufferData {
  if (buf.sampleRate === targetSampleRate) return cloneAudioBuffer(buf);
  const frames = getFrameCount(buf);
  const newFrames = Math.max(1, Math.round((frames * targetSampleRate) / buf.sampleRate));
  return {
    sampleRate: targetSampleRate,
    channels: buf.channels.map((ch) => resampleChannel(ch, newFrames))
  };
}

export function joinAudio(
  buffers: AudioBufferData[],
  crossfadeSec = 0
): AudioBufferData {
  if (buffers.length === 0) {
    return { sampleRate: 44100, channels: [new Float32Array(0)] };
  }
  const targetRate = buffers[0].sampleRate;
  const maxCh = Math.max(...buffers.map((b) => b.channels.length));
  const aligned = buffers.map((b) => {
    const resampled = b.sampleRate === targetRate ? b : resampleAudio(b, targetRate);
    const channels: Float32Array[] = [];
    for (let c = 0; c < maxCh; c++) {
      channels.push(new Float32Array(resampled.channels[c] ?? resampled.channels[0]));
    }
    return { sampleRate: targetRate, channels };
  });

  const fadeFramesRequested = Math.max(0, Math.round(crossfadeSec * targetRate));
  let result = cloneAudioBuffer(aligned[0]);

  for (let idx = 1; idx < aligned.length; idx++) {
    const next = aligned[idx];
    const lenA = getFrameCount(result);
    const lenB = getFrameCount(next);
    const overlap = Math.min(fadeFramesRequested, Math.floor(lenA / 2), Math.floor(lenB / 2));
    const totalLen = lenA + lenB - overlap;
    const mergedChannels: Float32Array[] = [];

    for (let c = 0; c < maxCh; c++) {
      const chA = result.channels[c];
      const chB = next.channels[c];
      const out = new Float32Array(totalLen);
      out.set(chA.subarray(0, lenA - overlap), 0);

      for (let k = 0; k < overlap; k++) {
        const t = overlap > 1 ? k / (overlap - 1) : 0.5;
        const gA = Math.cos(t * Math.PI * 0.5);
        const gB = Math.sin(t * Math.PI * 0.5);
        out[lenA - overlap + k] = clampSample(chA[lenA - overlap + k] * gA + chB[k] * gB);
      }

      out.set(chB.subarray(overlap), lenA);
      mergedChannels.push(out);
    }

    result = { sampleRate: targetRate, channels: mergedChannels };
  }

  return result;
}

function evalFadeCurve(t: number, curve: FadeCurve): number {
  const x = Math.max(0, Math.min(1, t));
  if (curve === 'exponential') {
    return (Math.exp(3 * x) - 1) / (Math.exp(3) - 1);
  }
  if (curve === 'scurve') {
    return 0.5 - 0.5 * Math.cos(Math.PI * x);
  }
  return x;
}

export function applyFade(
  buf: AudioBufferData,
  fadeInSec: number,
  fadeOutSec: number,
  curve: FadeCurve = 'linear'
): AudioBufferData {
  const out = cloneAudioBuffer(buf);
  const frames = getFrameCount(out);
  const inFrames = Math.min(frames, Math.max(0, Math.round(fadeInSec * out.sampleRate)));
  const outFrames = Math.min(frames, Math.max(0, Math.round(fadeOutSec * out.sampleRate)));

  for (const ch of out.channels) {
    for (let i = 0; i < inFrames; i++) {
      const t = inFrames > 1 ? i / (inFrames - 1) : 1;
      ch[i] *= evalFadeCurve(t, curve);
    }
    for (let i = 0; i < outFrames; i++) {
      const pos = frames - 1 - i;
      const t = outFrames > 1 ? i / (outFrames - 1) : 1;
      ch[pos] *= evalFadeCurve(t, curve);
    }
  }
  return out;
}

export function applyGainAndLimiter(
  buf: AudioBufferData,
  gainDb: number,
  ceilingDb = -0.3,
  enableLimiter = true
): AudioBufferData {
  const out = cloneAudioBuffer(buf);
  const gain = dbToLinear(gainDb);
  const ceiling = dbToLinear(ceilingDb);
  const frames = getFrameCount(out);

  if (!enableLimiter) {
    for (const ch of out.channels) {
      for (let i = 0; i < frames; i++) {
        ch[i] = clampSample(ch[i] * gain);
      }
    }
    return out;
  }

  // Envelope-following peak limiter across linked channels
  let env = 1;
  const releaseCoeff = Math.exp(-1 / (0.05 * Math.max(8000, out.sampleRate)));
  for (let i = 0; i < frames; i++) {
    let framePeak = 0;
    for (let c = 0; c < out.channels.length; c++) {
      const v = Math.abs(out.channels[c][i] * gain);
      if (v > framePeak) framePeak = v;
    }
    const targetGain = framePeak > ceiling ? ceiling / framePeak : 1;
    env = targetGain < env ? targetGain : env * releaseCoeff + targetGain * (1 - releaseCoeff);
    const effective = Math.min(env, targetGain);
    for (let c = 0; c < out.channels.length; c++) {
      out.channels[c][i] = clampSample(out.channels[c][i] * gain * effective);
    }
  }
  return out;
}

export function normalizeAudio(
  buf: AudioBufferData,
  mode: NormalizeMode = 'peak',
  targetDb = -1
): { buffer: AudioBufferData; appliedGainDb: number; peakLimited: boolean } {
  const metrics = analyzeAudioMetrics(buf);
  const targetLinear = dbToLinear(targetDb);
  let gain = 1;

  if (mode === 'peak') {
    if (metrics.peakLinear > 1e-9) {
      gain = targetLinear / metrics.peakLinear;
    }
  } else {
    if (metrics.rmsLinear > 1e-9) {
      gain = targetLinear / metrics.rmsLinear;
    }
  }

  let peakLimited = false;
  if (metrics.peakLinear * gain > 0.999) {
    peakLimited = true;
  }

  const out = cloneAudioBuffer(buf);
  const frames = getFrameCount(out);
  for (const ch of out.channels) {
    for (let i = 0; i < frames; i++) {
      ch[i] = clampSample(ch[i] * gain);
    }
  }
  return {
    buffer: out,
    appliedGainDb: linearToDb(gain),
    peakLimited
  };
}

export function removeSilence(
  buf: AudioBufferData,
  thresholdDb = -40,
  minSilenceSec = 0.25,
  paddingSec = 0.04
): { buffer: AudioBufferData; removedSec: number; keptSegments: number } {
  const frames = getFrameCount(buf);
  if (frames === 0) {
    return { buffer: cloneAudioBuffer(buf), removedSec: 0, keptSegments: 0 };
  }

  const threshold = dbToLinear(thresholdDb);
  const winFrames = Math.max(64, Math.round(0.01 * buf.sampleRate));
  const minSilentFrames = Math.max(winFrames, Math.round(minSilenceSec * buf.sampleRate));
  const padFrames = Math.max(0, Math.round(paddingSec * buf.sampleRate));

  const isActive = new Uint8Array(frames);
  for (let start = 0; start < frames; start += winFrames) {
    const end = Math.min(frames, start + winFrames);
    let winPeak = 0;
    for (let c = 0; c < buf.channels.length; c++) {
      const ch = buf.channels[c];
      for (let i = start; i < end; i++) {
        const a = Math.abs(ch[i]);
        if (a > winPeak) winPeak = a;
      }
    }
    if (winPeak >= threshold) {
      isActive.fill(1, start, end);
    }
  }

  // Fill short silent gaps shorter than minSilentFrames
  let i = 0;
  while (i < frames) {
    if (isActive[i] === 0) {
      let j = i;
      while (j < frames && isActive[j] === 0) j++;
      if (j - i < minSilentFrames) {
        isActive.fill(1, i, j);
      }
      i = j;
    } else {
      i++;
    }
  }

  // Apply padding around active regions
  const padded = new Uint8Array(isActive);
  for (let idx = 0; idx < frames; idx++) {
    if (isActive[idx] === 1) {
      const pStart = Math.max(0, idx - padFrames);
      const pEnd = Math.min(frames, idx + padFrames + 1);
      padded.fill(1, pStart, pEnd);
    }
  }

  let keptCount = 0;
  let segments = 0;
  let inSeg = false;
  for (let idx = 0; idx < frames; idx++) {
    if (padded[idx] === 1) {
      keptCount++;
      if (!inSeg) {
        segments++;
        inSeg = true;
      }
    } else {
      inSeg = false;
    }
  }

  if (keptCount === 0) {
    // Fallback: return tiny silent frame if entire clip is below threshold
    return {
      buffer: {
        sampleRate: buf.sampleRate,
        channels: buf.channels.map(() => new Float32Array(Math.min(frames, winFrames)))
      },
      removedSec: (frames - Math.min(frames, winFrames)) / buf.sampleRate,
      keptSegments: 0
    };
  }

  const outChannels = buf.channels.map(() => new Float32Array(keptCount));
  let writeIdx = 0;
  for (let idx = 0; idx < frames; idx++) {
    if (padded[idx] === 1) {
      for (let c = 0; c < buf.channels.length; c++) {
        outChannels[c][writeIdx] = buf.channels[c][idx];
      }
      writeIdx++;
    }
  }

  return {
    buffer: { sampleRate: buf.sampleRate, channels: outChannels },
    removedSec: (frames - keptCount) / buf.sampleRate,
    keptSegments: segments
  };
}

export function reverseAudio(buf: AudioBufferData): AudioBufferData {
  const frames = getFrameCount(buf);
  return {
    sampleRate: buf.sampleRate,
    channels: buf.channels.map((ch) => {
      const out = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        out[i] = ch[frames - 1 - i];
      }
      return out;
    })
  };
}

export function stereoToMono(
  buf: AudioBufferData,
  mode: MonoMixMode = 'mix'
): AudioBufferData {
  const frames = getFrameCount(buf);
  const left = buf.channels[0] ?? new Float32Array(frames);
  const right = buf.channels[1] ?? left;
  const out = new Float32Array(frames);

  for (let i = 0; i < frames; i++) {
    if (mode === 'left') {
      out[i] = left[i];
    } else if (mode === 'right') {
      out[i] = right[i];
    } else if (mode === 'diff') {
      out[i] = clampSample((left[i] - right[i]) * 0.5);
    } else {
      out[i] = clampSample((left[i] + right[i]) * 0.5);
    }
  }

  return {
    sampleRate: buf.sampleRate,
    channels: [out]
  };
}

export function changeSpeed(buf: AudioBufferData, speedRatio: number): AudioBufferData {
  const clamped = Math.max(0.25, Math.min(4.0, speedRatio));
  const frames = getFrameCount(buf);
  const targetFrames = Math.max(1, Math.round(frames / clamped));
  return {
    sampleRate: buf.sampleRate,
    channels: buf.channels.map((ch) => resampleChannel(ch, targetFrames))
  };
}

function wsolaChannel(input: Float32Array, tempoRatio: number, sampleRate: number): Float32Array {
  const inLen = input.length;
  if (inLen < 512 || Math.abs(tempoRatio - 1) < 0.001) {
    return new Float32Array(input);
  }

  const winSize = Math.min(2048, Math.max(512, Math.pow(2, Math.round(Math.log2(sampleRate * 0.04)))));
  const synHop = Math.floor(winSize / 4);
  const anaHop = synHop * tempoRatio;
  const searchRadius = Math.floor(winSize / 8);

  const outLen = Math.max(1, Math.round(inLen / tempoRatio));
  const out = new Float32Array(outLen + winSize);
  const norm = new Float32Array(outLen + winSize);

  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  // First frame at 0
  for (let i = 0; i < winSize && i < inLen; i++) {
    out[i] += input[i] * hann[i];
    norm[i] += hann[i];
  }

  let synPos = synHop;
  let anaNominal = anaHop;
  let lastAnaPos = 0;

  while (synPos < outLen && anaNominal < inLen - winSize / 2) {
    const naturalPos = Math.round(lastAnaPos + synHop);
    const center = Math.round(anaNominal);
    const minSearch = Math.max(0, center - searchRadius);
    const maxSearch = Math.min(inLen - winSize, center + searchRadius);

    let bestPos = Math.max(0, Math.min(inLen - winSize, center));
    if (naturalPos >= 0 && naturalPos + synHop < inLen && maxSearch > minSearch) {
      let bestCorr = -Infinity;
      const cmpLen = Math.min(synHop, winSize / 2);
      for (let cand = minSearch; cand <= maxSearch; cand += 4) {
        let corr = 0;
        for (let k = 0; k < cmpLen; k += 2) {
          corr += input[naturalPos + k] * input[cand + k];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestPos = cand;
        }
      }
    }

    for (let i = 0; i < winSize; i++) {
      const s = bestPos + i < inLen ? input[bestPos + i] : 0;
      out[synPos + i] += s * hann[i];
      norm[synPos + i] += hann[i];
    }

    lastAnaPos = bestPos;
    synPos += synHop;
    anaNominal += anaHop;
  }

  const finalOut = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    finalOut[i] = norm[i] > 1e-5 ? clampSample(out[i] / norm[i]) : 0;
  }
  return finalOut;
}

export function timeStretchWsola(
  buf: AudioBufferData,
  tempoRatio: number
): AudioBufferData {
  const clamped = Math.max(0.4, Math.min(2.5, tempoRatio));
  return {
    sampleRate: buf.sampleRate,
    channels: buf.channels.map((ch) => wsolaChannel(ch, clamped, buf.sampleRate))
  };
}

export function pitchShiftSemitones(
  buf: AudioBufferData,
  semitones: number
): AudioBufferData {
  const clamped = Math.max(-12, Math.min(12, semitones));
  if (Math.abs(clamped) < 0.01) return cloneAudioBuffer(buf);
  const pitchRatio = Math.pow(2, clamped / 12);
  const originalFrames = getFrameCount(buf);

  // Resample by pitchRatio (changes pitch by pitchRatio, duration by 1/pitchRatio),
  // then WSOLA time-stretch with tempoRatio = 1/pitchRatio to restore original duration!
  const resampled = changeSpeed(buf, pitchRatio);
  const stretched = timeStretchWsola(resampled, 1 / pitchRatio);

  return {
    sampleRate: buf.sampleRate,
    channels: stretched.channels.map((ch) => {
      const out = new Float32Array(originalFrames);
      out.set(ch.subarray(0, Math.min(ch.length, originalFrames)));
      return out;
    })
  };
}

// ============================================================================
// Waveform & Cooley-Tukey Radix-2 FFT Spectrogram
// ============================================================================

export interface WaveformBin {
  min: number;
  max: number;
  rms: number;
}

export function computeWaveformPeaks(
  buf: AudioBufferData,
  bins = 240
): WaveformBin[] {
  const frames = getFrameCount(buf);
  const count = Math.max(16, Math.min(2048, bins));
  if (frames === 0 || buf.channels.length === 0) {
    return Array.from({ length: count }, () => ({ min: 0, max: 0, rms: 0 }));
  }

  const out: WaveformBin[] = [];
  const step = frames / count;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.min(frames, Math.floor((b + 1) * step)));
    let min = 1;
    let max = -1;
    let sumSq = 0;
    let samples = 0;
    for (let i = start; i < end; i++) {
      let s = 0;
      for (let c = 0; c < buf.channels.length; c++) {
        s += buf.channels[c][i];
      }
      s /= buf.channels.length;
      if (s < min) min = s;
      if (s > max) max = s;
      sumSq += s * s;
      samples++;
    }
    out.push({
      min: Math.min(0, min),
      max: Math.max(0, max),
      rms: Math.sqrt(sumSq / Math.max(1, samples))
    });
  }
  return out;
}

export function fftRadix2(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n <= 1 || (n & (n - 1)) !== 0) {
    throw new Error('FFT size must be a power of 2.');
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Cooley-Tukey butterfly stages
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angle = (-2 * Math.PI) / size;
    const wStepRe = Math.cos(angle);
    const wStepIm = Math.sin(angle);

    for (let start = 0; start < n; start += size) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k;
        const oddIdx = evenIdx + half;
        const oddRe = re[oddIdx] * wRe - im[oddIdx] * wIm;
        const oddIm = re[oddIdx] * wIm + im[oddIdx] * wRe;

        re[oddIdx] = re[evenIdx] - oddRe;
        im[oddIdx] = im[evenIdx] - oddIm;
        re[evenIdx] += oddRe;
        im[evenIdx] += oddIm;

        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }
}

export interface SpectrogramData {
  fftSize: number;
  hopSize: number;
  bins: number;
  frames: number;
  sampleRate: number;
  freqStepHz: number;
  timeStepSec: number;
  dbData: Float32Array;
  minDb: number;
  maxDb: number;
}

export function computeSpectrogram(
  buf: AudioBufferData,
  fftSize = 1024,
  hopSize = 256
): SpectrogramData {
  const mono = stereoToMono(buf, 'mix').channels[0];
  const n = Math.pow(2, Math.max(7, Math.min(12, Math.round(Math.log2(fftSize)))));
  const hop = Math.max(64, Math.min(n, hopSize));
  const bins = n >> 1;

  const hann = new Float32Array(n);
  let hannSum = 0;
  for (let i = 0; i < n; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    hannSum += hann[i];
  }

  const frameCount = Math.max(1, Math.floor(Math.max(0, mono.length - n) / hop) + 1);
  const dbData = new Float32Array(frameCount * bins);
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  const minDb = -90;
  let maxDb = -90;

  for (let f = 0; f < frameCount; f++) {
    const offset = f * hop;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < n; i++) {
      const s = offset + i < mono.length ? mono[offset + i] : 0;
      re[i] = s * hann[i];
    }
    fftRadix2(re, im);

    for (let b = 0; b < bins; b++) {
      const mag = (2 * Math.hypot(re[b], im[b])) / Math.max(1, hannSum);
      const db = Math.max(minDb, Math.min(0, linearToDb(mag)));
      dbData[f * bins + b] = db;
      if (db > maxDb) maxDb = db;
    }
  }

  return {
    fftSize: n,
    hopSize: hop,
    bins,
    frames: frameCount,
    sampleRate: buf.sampleRate,
    freqStepHz: buf.sampleRate / n,
    timeStepSec: hop / buf.sampleRate,
    dbData,
    minDb,
    maxDb
  };
}

function interpolateStops(
  t: number,
  stops: readonly [number, number, number][]
): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  const scaled = x * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = stops[idx];
  const b = stops[idx + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac)
  ];
}

const VIRIDIS_STOPS: readonly [number, number, number][] = [
  [68, 1, 84],
  [59, 82, 139],
  [33, 145, 140],
  [94, 201, 98],
  [253, 231, 37]
];

const MAGMA_STOPS: readonly [number, number, number][] = [
  [0, 0, 4],
  [81, 18, 124],
  [183, 55, 121],
  [252, 137, 97],
  [252, 253, 191]
];

const INFERNO_STOPS: readonly [number, number, number][] = [
  [0, 0, 4],
  [87, 16, 110],
  [188, 55, 84],
  [249, 142, 9],
  [252, 255, 164]
];

export function sampleSpectrogramColor(
  t: number,
  map: SpectrogramColorMap = 'viridis'
): [number, number, number] {
  if (map === 'magma') return interpolateStops(t, MAGMA_STOPS);
  if (map === 'inferno') return interpolateStops(t, INFERNO_STOPS);
  return interpolateStops(t, VIRIDIS_STOPS);
}

// ============================================================================
// Signal Generators & Sample Audio Synthesis
// ============================================================================

function evalOscillator(phase: number, waveform: WaveformType): number {
  const frac = ((phase / (2 * Math.PI)) % 1 + 1) % 1;
  if (waveform === 'square') {
    return frac < 0.5 ? 1 : -1;
  }
  if (waveform === 'sawtooth') {
    return 2 * frac - 1;
  }
  if (waveform === 'triangle') {
    return 1 - 4 * Math.abs(frac - 0.5);
  }
  return Math.sin(phase);
}

export function generateTone(options: {
  waveform: WaveformType;
  frequencyHz: number;
  durationSec: number;
  sampleRate?: number;
  amplitude?: number;
  fadeMs?: number;
}): AudioBufferData {
  const sampleRate = options.sampleRate ?? 44100;
  const freq = Math.max(20, Math.min(20000, options.frequencyHz));
  const duration = Math.max(0.05, Math.min(30, options.durationSec));
  const amp = Math.max(0, Math.min(1, options.amplitude ?? 0.6));
  const frames = Math.round(duration * sampleRate);
  const out = new Float32Array(frames);

  for (let i = 0; i < frames; i++) {
    const phase = (2 * Math.PI * freq * i) / sampleRate;
    out[i] = evalOscillator(phase, options.waveform) * amp;
  }

  const fadeSec = (options.fadeMs ?? 10) / 1000;
  return applyFade({ sampleRate, channels: [out] }, fadeSec, fadeSec, 'linear');
}

export function generateBinauralBeats(options: {
  carrierHz: number;
  beatHz: number;
  durationSec: number;
  sampleRate?: number;
  amplitude?: number;
}): AudioBufferData {
  const sampleRate = options.sampleRate ?? 44100;
  const carrier = Math.max(40, Math.min(1200, options.carrierHz));
  const beat = Math.max(0.5, Math.min(50, options.beatHz));
  const duration = Math.max(0.1, Math.min(60, options.durationSec));
  const amp = Math.max(0, Math.min(1, options.amplitude ?? 0.45));
  const frames = Math.round(duration * sampleRate);

  const leftFreq = carrier - beat / 2;
  const rightFreq = carrier + beat / 2;
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);

  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    left[i] = Math.sin(2 * Math.PI * leftFreq * t) * amp;
    right[i] = Math.sin(2 * Math.PI * rightFreq * t) * amp;
  }

  return applyFade({ sampleRate, channels: [left, right] }, 0.02, 0.02, 'scurve');
}

export const DTMF_FREQUENCIES: Record<string, readonly [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  A: [697, 1633],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  B: [770, 1633],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  C: [852, 1633],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
  D: [941, 1633]
};

export function generateDtmfSequence(
  sequence: string,
  toneMs = 150,
  gapMs = 60,
  sampleRate = 44100
): AudioBufferData {
  const validChars = sequence
    .toUpperCase()
    .split('')
    .filter((ch) => Boolean(DTMF_FREQUENCIES[ch]));

  if (validChars.length === 0) {
    return { sampleRate, channels: [new Float32Array(Math.round(0.1 * sampleRate))] };
  }

  const toneFrames = Math.max(64, Math.round((toneMs / 1000) * sampleRate));
  const gapFrames = Math.max(0, Math.round((gapMs / 1000) * sampleRate));
  const totalFrames = validChars.length * toneFrames + Math.max(0, validChars.length - 1) * gapFrames;
  const out = new Float32Array(totalFrames);
  const edgeFrames = Math.min(Math.floor(toneFrames / 6), Math.round(0.006 * sampleRate));

  let cursor = 0;
  for (let idx = 0; idx < validChars.length; idx++) {
    const [fLow, fHigh] = DTMF_FREQUENCIES[validChars[idx]];
    for (let i = 0; i < toneFrames; i++) {
      const t = i / sampleRate;
      let env = 1;
      if (i < edgeFrames) env = i / Math.max(1, edgeFrames);
      else if (i >= toneFrames - edgeFrames) env = (toneFrames - 1 - i) / Math.max(1, edgeFrames);
      out[cursor + i] =
        0.35 * env * (Math.sin(2 * Math.PI * fLow * t) + Math.sin(2 * Math.PI * fHigh * t));
    }
    cursor += toneFrames + gapFrames;
  }

  return { sampleRate, channels: [out] };
}

export function generateFrequencySweep(options: {
  startHz: number;
  endHz: number;
  durationSec: number;
  mode: SweepMode;
  sampleRate?: number;
  amplitude?: number;
}): AudioBufferData {
  const sampleRate = options.sampleRate ?? 44100;
  const f0 = Math.max(20, Math.min(20000, options.startHz));
  const f1 = Math.max(20, Math.min(20000, options.endHz));
  const duration = Math.max(0.1, Math.min(30, options.durationSec));
  const amp = Math.max(0, Math.min(1, options.amplitude ?? 0.55));
  const frames = Math.round(duration * sampleRate);
  const out = new Float32Array(frames);

  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    let phase: number;
    if (options.mode === 'log' && Math.abs(f1 - f0) > 1e-3) {
      const k = Math.log(f1 / f0);
      phase = (2 * Math.PI * f0 * duration * (Math.exp((k * t) / duration) - 1)) / k;
    } else {
      phase = 2 * Math.PI * (f0 * t + ((f1 - f0) / (2 * duration)) * t * t);
    }
    out[i] = Math.sin(phase) * amp;
  }

  return applyFade({ sampleRate, channels: [out] }, 0.015, 0.015, 'linear');
}

export function generateNoise(options: {
  color: NoiseColor;
  durationSec: number;
  sampleRate?: number;
  amplitude?: number;
  seed?: number;
}): AudioBufferData {
  const sampleRate = options.sampleRate ?? 44100;
  const duration = Math.max(0.1, Math.min(30, options.durationSec));
  const amp = Math.max(0, Math.min(1, options.amplitude ?? 0.45));
  const frames = Math.round(duration * sampleRate);
  const out = new Float32Array(frames);

  let state = (options.seed ?? 0x9e3779b9) >>> 0;
  const nextRand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state / 4294967296) * 2 - 1;
  };

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let brown = 0;

  for (let i = 0; i < frames; i++) {
    const white = nextRand();
    if (options.color === 'white') {
      out[i] = white * amp;
    } else if (options.color === 'pink') {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      out[i] = clampSample(pink * amp);
    } else {
      brown = (brown + 0.02 * white) / 1.02;
      out[i] = clampSample(brown * 3.5 * amp);
    }
  }

  return applyFade({ sampleRate, channels: [out] }, 0.01, 0.01, 'linear');
}

export function generateMetronomeClick(accent = false, sampleRate = 44100): AudioBufferData {
  const frames = Math.round(0.06 * sampleRate);
  const freq = accent ? 1200 : 840;
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 65);
    out[i] = Math.sin(2 * Math.PI * freq * t) * env * (accent ? 0.85 : 0.6);
  }
  return { sampleRate, channels: [out] };
}

export function createSampleAudioBuffer(sampleRate = 44100): AudioBufferData {
  // 2.2s stereo musical phrase with a 0.35s quiet gap in the middle for remove-silence,
  // distinct harmonic notes for spectrogram/pitch/tempo, and subtle L/R stereo spread.
  const totalSec = 2.2;
  const frames = Math.round(totalSec * sampleRate);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);

  const notes = [
    { freq: 261.63, start: 0.05, dur: 0.38, pan: -0.3 }, // C4
    { freq: 329.63, start: 0.45, dur: 0.38, pan: 0.3 },  // E4
    // intentional quiet gap 0.85s .. 1.25s for remove-silence testing
    { freq: 392.0, start: 1.25, dur: 0.42, pan: -0.25 }, // G4
    { freq: 523.25, start: 1.7, dur: 0.45, pan: 0.25 }   // C5
  ];

  for (const n of notes) {
    const s0 = Math.round(n.start * sampleRate);
    const len = Math.round(n.dur * sampleRate);
    const gL = 0.5 - n.pan * 0.3;
    const gR = 0.5 + n.pan * 0.3;
    for (let i = 0; i < len && s0 + i < frames; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, i / (0.012 * sampleRate)) * Math.exp(-t * 3.2);
      const sig =
        0.65 * Math.sin(2 * Math.PI * n.freq * t) +
        0.25 * Math.sin(2 * Math.PI * n.freq * 2 * t) +
        0.1 * Math.sin(2 * Math.PI * n.freq * 3 * t);
      left[s0 + i] = clampSample(left[s0 + i] + sig * env * gL);
      right[s0 + i] = clampSample(right[s0 + i] + sig * env * gR);
    }
  }

  return { sampleRate, channels: [left, right] };
}

export function createSampleAudioFile(filename = 'jellykit-sample.wav'): File {
  const buf = createSampleAudioBuffer(44100);
  return audioBufferToWavFile(buf, filename, 16);
}
