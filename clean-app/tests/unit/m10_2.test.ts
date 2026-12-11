import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import TOOLS from '../../src/tools/media/batch-m10-2';
import m102Locale from '../../src/i18n/tools/m10_2.json';
import {
  checkCaptureCapabilities,
  computeAspectRatioLabel,
  computeBitrateKbps,
  computeVideoCropRect,
  computeVideoOutputSize,
  createMediaZip,
  createMinimalMp4Sample,
  createMinimalWebmSample,
  createSampleAnimatedGifBytes,
  createSampleAnimatedGifFile,
  decodeGifToFrames,
  encodeFramesToGif,
  encodeRgbaToPng,
  formatBytes,
  formatTimecode,
  gcd,
  inspectMp4Buffer,
  inspectVideoBuffer,
  inspectWebmBuffer,
  parseMp4Boxes,
  selectSupportedRecorderMime
} from '../../src/engines/video-gif';

const EXPECTED_SLUGS = [
  'gif-frames',
  'gif-maker-media',
  'mute-video',
  'screen-recorder',
  'video-compress',
  'video-converter',
  'video-crop',
  'video-frames',
  'video-inspector',
  'video-resize',
  'video-rotate',
  'video-speed',
  'video-thumbnails',
  'video-to-gif',
  'video-trim',
  'webcam-photo',
  'webcam-recorder'
] as const;

function makeSolidFrame(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  delayMs: number
) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return { rgba, width, height, delayMs };
}

describe('M10.2 catalog and i18n registration', () => {
  it('registers all 17 exact M10.2 media slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(17);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('media');
      expect(tool.milestone).toBe('M10.2');
      expect(typeof tool.load).toBe('function');
      const entry = (m102Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('video-gif engine', () => {
  it('formats sizes, timecodes, aspect ratios, bitrates, PNGs, and ZIP archives', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');

    expect(formatTimecode(65.4)).toBe('01:05.4');
    expect(formatTimecode(-1)).toBe('00:00.0');

    expect(gcd(1920, 1080)).toBe(120);
    expect(computeAspectRatioLabel(1920, 1080)).toBe('16:9 (1.78:1)');
    expect(computeBitrateKbps(125_000, 1)).toBe(1000);

    const frame = makeSolidFrame(8, 8, 255, 216, 77, 100);
    const png = encodeRgbaToPng(frame.rgba, 8, 8);
    expect(Array.from(png.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const zipBytes = createMediaZip([
      { path: '/frame.png', data: png },
      { path: 'frame.png', data: new Uint8Array([1, 2, 3]) }
    ]);
    const unzipped = unzipSync(zipBytes);
    expect(Object.keys(unzipped).sort()).toEqual(['frame.png', 'frame_2.png']);
    expect(unzipped['frame.png']).toEqual(png);
    expect(unzipped['frame_2.png']).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('encodes and decodes animated GIF frames with delays and timestamps', () => {
    const frames = [
      makeSolidFrame(24, 16, 255, 0, 0, 100),
      makeSolidFrame(24, 16, 0, 255, 0, 200),
      makeSolidFrame(24, 16, 0, 0, 255, 150)
    ];
    const gifBytes = encodeFramesToGif(frames, { repeat: 0, maxColors: 16 });
    expect(new TextDecoder().decode(gifBytes.slice(0, 6))).toMatch(/^GIF8[79]a$/);

    const decoded = decodeGifToFrames(gifBytes);
    expect(decoded.width).toBe(24);
    expect(decoded.height).toBe(16);
    expect(decoded.frames).toHaveLength(3);
    expect(decoded.frames[0].delayMs).toBe(100);
    expect(decoded.frames[1].delayMs).toBe(200);
    expect(decoded.frames[2].delayMs).toBe(150);
    expect(decoded.frames[0].startMs).toBe(0);
    expect(decoded.frames[1].startMs).toBe(100);
    expect(decoded.frames[2].startMs).toBe(300);
    expect(decoded.totalDurationMs).toBe(450);

    // Dominant channel matches encoded solid frames
    expect(decoded.frames[0].rgba[0]).toBeGreaterThan(200);
    expect(decoded.frames[1].rgba[1]).toBeGreaterThan(200);
    expect(decoded.frames[2].rgba[2]).toBeGreaterThan(200);

    const sampleBytes = createSampleAnimatedGifBytes(80, 50, 4, 120);
    const decodedSample = decodeGifToFrames(sampleBytes);
    expect(decodedSample.width).toBe(80);
    expect(decodedSample.height).toBe(50);
    expect(decodedSample.frames).toHaveLength(4);

    const sampleFile = createSampleAnimatedGifFile('demo.gif');
    expect(sampleFile.name).toBe('demo.gif');
    expect(sampleFile.type).toBe('image/gif');
    expect(sampleFile.size).toBeGreaterThan(200);
  });

  it('parses MP4/ISOBMFF boxes, WebM/EBML headers, and fallback video containers', () => {
    const mp4Bytes = createMinimalMp4Sample(1280, 720, 5);
    const boxes = parseMp4Boxes(mp4Bytes);
    expect(boxes.map((b) => b.type)).toEqual(['ftyp', 'moov']);

    const mp4Info = inspectMp4Buffer(mp4Bytes);
    expect(mp4Info.container).toBe('MP4 / ISOBMFF');
    expect(mp4Info.majorBrand).toBe('isom');
    expect(mp4Info.width).toBe(1280);
    expect(mp4Info.height).toBe(720);
    expect(mp4Info.durationSeconds).toBe(5);
    expect(mp4Info.codecs).toContain('avc1');
    expect(mp4Info.tracks).toHaveLength(1);
    expect(mp4Info.tracks[0].kind).toBe('video');

    const viaDispatcherMp4 = inspectVideoBuffer(mp4Bytes, 'clip.mp4');
    expect(viaDispatcherMp4.container).toBe('MP4 / ISOBMFF');

    const webmBytes = createMinimalWebmSample(640, 360, 3);
    const webmInfo = inspectWebmBuffer(webmBytes);
    expect(webmInfo.container).toBe('WebM / EBML');
    expect(webmInfo.width).toBe(640);
    expect(webmInfo.height).toBe(360);
    expect(webmInfo.durationSeconds).toBe(3);
    expect(webmInfo.codecs).toContain('V_VP9');
    expect(webmInfo.tracks).toHaveLength(1);

    expect(inspectVideoBuffer(webmBytes, 'clip.webm').container).toBe('WebM / EBML');

    const avi = new TextEncoder().encode('RIFF\0\0\0\0AVI ');
    expect(inspectVideoBuffer(avi, 'old.avi').container).toBe('AVI (RIFF)');

    const ogg = new TextEncoder().encode('OggS\0\0\0\0');
    expect(inspectVideoBuffer(ogg, 'clip.ogv').container).toBe('OGG');

    const unknown = new Uint8Array([1, 2, 3, 4]);
    expect(inspectVideoBuffer(unknown, 'raw.bin', 'application/octet-stream').container).toBe('Unknown');
  });

  it('computes crop bounds, aspect-locked output sizing, rotation swaps, and capture capabilities', () => {
    expect(computeVideoCropRect(1280, 720, null)).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
    expect(computeVideoCropRect(1280, 720, { x: -20, y: 100, width: 2000, height: 500 })).toEqual({
      x: 0,
      y: 100,
      width: 1280,
      height: 500
    });

    // Aspect-preserving width resize -> even dimensions
    const scaled = computeVideoOutputSize(1280, 720, { targetWidth: 641 });
    expect(scaled.width).toBe(642);
    expect(scaled.height % 2).toBe(0);

    // Explicit non-aspect resize
    const stretched = computeVideoOutputSize(1280, 720, {
      targetWidth: 500,
      targetHeight: 500,
      keepAspect: false
    });
    expect(stretched.width).toBe(500);
    expect(stretched.height).toBe(500);

    // 90° rotation swaps width and height
    const rotated = computeVideoOutputSize(1280, 720, { rotateDeg: 90 });
    expect(rotated.width).toBe(720);
    expect(rotated.height).toBe(1280);

    const mimeAuto = selectSupportedRecorderMime('auto');
    expect(mimeAuto.extension).toBe('webm');
    expect(mimeAuto.mime).toContain('video/');

    const mimeMp4Fallback = selectSupportedRecorderMime('mp4');
    expect(mimeMp4Fallback.mime.length).toBeGreaterThan(0);

    const caps = checkCaptureCapabilities();
    expect(typeof caps.hasMediaDevices).toBe('boolean');
    expect(typeof caps.hasGetUserMedia).toBe('boolean');
    expect(typeof caps.hasGetDisplayMedia).toBe('boolean');
    expect(typeof caps.hasMediaRecorder).toBe('boolean');
    expect(typeof caps.hasAudioContext).toBe('boolean');
    expect(Array.isArray(caps.supportedVideoMimes)).toBe(true);
  });
});
