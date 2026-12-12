import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, Monitor, Package, Pause, Play, Square, Trash2, Video } from 'lucide-react';
import {
  checkCaptureCapabilities,
  createMediaZip,
  formatBytes,
  formatTimecode,
  readBlobBytes,
  selectSupportedRecorderMime,
  type CaptureCapabilities
} from '../../engines/video-gif';
import { useToolShell } from '../../components/shell/ToolShell';
import { triggerDownloadBlob, triggerDownloadBytes } from './m10-2-shared';

type RecorderFormat = 'auto' | 'webm' | 'webm-vp9' | 'webm-vp8' | 'mp4';
type PhotoFilter = 'none' | 'grayscale' | 'sepia' | 'contrast' | 'warm';

interface RecordedClip {
  blob: Blob;
  url: string;
  mime: string;
  extension: string;
  durationSec: number;
  sizeBytes: number;
}

interface CapturedPhoto {
  id: string;
  dataUrl: string;
  bytes: Uint8Array;
  mime: string;
  filename: string;
}

const PHOTO_FILTERS: Record<PhotoFilter, { label: string; css: string }> = {
  none: { label: 'Normal', css: 'none' },
  grayscale: { label: 'B&W', css: 'grayscale(100%)' },
  sepia: { label: 'Sepia', css: 'sepia(85%)' },
  contrast: { label: 'High Contrast', css: 'contrast(140%) saturate(115%)' },
  warm: { label: 'Warm', css: 'sepia(30%) saturate(135%) brightness(105%)' }
};

function describeMediaError(err: unknown, source: 'screen' | 'camera'): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return source === 'screen'
        ? 'Screen capture permission was denied or cancelled.'
        : 'Camera/microphone permission was denied. Allow access in your browser site settings.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No camera or microphone device was detected on this system.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'The selected media device is currently in use by another application.';
    }
    if (err.name === 'NotSupportedError' || err.name === 'SecurityError') {
      return 'Media capture requires a secure context (HTTPS or localhost) and browser MediaDevices support.';
    }
  }
  return err instanceof Error ? err.message : 'Unable to start media capture.';
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks
    }
  });
}

function CapabilityBadges({ caps, mode }: { caps: CaptureCapabilities; mode: 'screen' | 'webcam-photo' | 'webcam-video' }) {
  const apiReady =
    mode === 'screen'
      ? caps.hasGetDisplayMedia && caps.hasMediaRecorder
      : mode === 'webcam-photo'
      ? caps.hasGetUserMedia
      : caps.hasGetUserMedia && caps.hasMediaRecorder;
  return (
    <div className="p-3 jk-surface flex flex-wrap items-center gap-2 font-mono-jk text-[11px]">
      <span className={`px-2 py-0.5 rounded border border-[var(--line-strong)] font-bold text-[#111111] ${apiReady ? 'bg-[var(--accent-success)]' : 'bg-[var(--accent-danger)]'}`}>
        {apiReady ? 'Capture Ready' : 'Capture Unavailable'}
      </span>
      <span className="px-2 py-0.5 rounded border border-[var(--line)] bg-[var(--bg-subtle)]">MediaDevices: {caps.hasMediaDevices ? 'Yes' : 'No'}</span>
      <span className="px-2 py-0.5 rounded border border-[var(--line)] bg-[var(--bg-subtle)]">
        {mode === 'screen' ? `getDisplayMedia: ${caps.hasGetDisplayMedia ? 'Yes' : 'No'}` : `getUserMedia: ${caps.hasGetUserMedia ? 'Yes' : 'No'}`}
      </span>
      {mode !== 'webcam-photo' && (
        <>
          <span className="px-2 py-0.5 rounded border border-[var(--line)] bg-[var(--bg-subtle)]">MediaRecorder: {caps.hasMediaRecorder ? 'Yes' : 'No'}</span>
          <span className="text-[var(--ink-muted)] ms-auto">Preferred: {caps.preferredVideoMime}</span>
        </>
      )}
    </div>
  );
}

function useWebcamStream(caps: CaptureCapabilities) {
  const { setStatusText } = useToolShell();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  useEffect(() => {
    if (caps.hasMediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function') {
      void navigator.mediaDevices.enumerateDevices().then((l) => setDevices(l.filter((d) => d.kind === 'videoinput'))).catch(() => undefined);
    }
    return () => stop();
  }, [caps.hasMediaDevices, stop]);

  const start = useCallback(
    async (withAudio: boolean) => {
      setError(null);
      if (!caps.hasGetUserMedia) {
        setError('Webcam capture requires navigator.mediaDevices.getUserMedia in a secure context.');
        return;
      }
      stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: withAudio
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setActive(true);
        setStatusText('Webcam preview active');
      } catch (err) {
        setError(describeMediaError(err, 'camera'));
      }
    },
    [caps.hasGetUserMedia, deviceId, setStatusText, stop]
  );

  return { devices, deviceId, setDeviceId, active, error, setError, videoRef, streamRef, start, stop };
}

function useMediaRecorderSession(label: string) {
  const { setStatusText } = useToolShell();
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [clip, setClip] = useState<RecordedClip | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const prevUrlRef = useRef<string | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    clearTimer();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore teardown errors
      }
    }
    if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
  }, [clearTimer]);

  const start = useCallback(
    (stream: MediaStream, format: RecorderFormat, kbps: number, onStopped?: () => void) => {
      const sel = selectSupportedRecorderMime(format);
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, { mimeType: sel.mime, videoBitsPerSecond: kbps * 1000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        clearTimer();
        const blob = new Blob(chunks, { type: recorder.mimeType || sel.mime });
        const url = URL.createObjectURL(blob);
        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = url;
        const next: RecordedClip = { blob, url, mime: blob.type || sel.mime, extension: sel.extension, durationSec: elapsedRef.current, sizeBytes: blob.size };
        setClip(next);
        setRecState('idle');
        onStopped?.();
        setStatusText(`Recorded ${label} (${formatTimecode(next.durationSec)}) · ${formatBytes(next.sizeBytes)}`);
      };
      elapsedRef.current = 0;
      setElapsedSec(0);
      recorder.start(250);
      setRecState('recording');
      setStatusText(`${label} recording in progress...`);
      timerRef.current = window.setInterval(() => {
        if (recorderRef.current?.state === 'recording') {
          elapsedRef.current += 1;
          setElapsedSec(elapsedRef.current);
        }
      }, 1000);
    },
    [clearTimer, label, setStatusText]
  );

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
    else {
      clearTimer();
      setRecState('idle');
    }
  }, [clearTimer]);

  const togglePause = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setRecState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setRecState('recording');
    }
  }, []);

  return { recState, elapsedSec, clip, start, stop, togglePause };
}

function FormatBitrateSelects({ disabled, format, onFormat, kbps, onKbps }: { disabled: boolean; format: RecorderFormat; onFormat: (f: RecorderFormat) => void; kbps: number; onKbps: (k: number) => void }) {
  const mimeInfo = selectSupportedRecorderMime(format);
  return (
    <>
      <label className="inline-flex items-center gap-1.5 text-xs font-bold">
        <span>Format:</span>
        <select disabled={disabled} value={format} onChange={(e) => onFormat(e.target.value as RecorderFormat)} className="jk-select py-1 text-xs">
          <option value="auto">Auto ({mimeInfo.label})</option>
          <option value="webm-vp9">WebM (VP9)</option>
          <option value="webm-vp8">WebM (VP8)</option>
          <option value="mp4">MP4 (if supported)</option>
        </select>
      </label>
      <label className="inline-flex items-center gap-1.5 text-xs font-bold">
        <span>Bitrate:</span>
        <select disabled={disabled} value={kbps} onChange={(e) => onKbps(Number(e.target.value))} className="jk-select py-1 text-xs">
          <option value={1000}>1.0 Mbps</option>
          <option value={2500}>2.5 Mbps</option>
          <option value={5000}>5.0 Mbps</option>
        </select>
      </label>
    </>
  );
}

function ActiveRecordingButtons({ recState, elapsedSec, onTogglePause, onStop }: { recState: 'recording' | 'paused'; elapsedSec: number; onTogglePause: () => void; onStop: () => void }) {
  return (
    <>
      <span className="px-2.5 py-1 font-mono-jk text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] rounded border border-[var(--line-strong)]">
        {recState === 'paused' ? 'PAUSED' : 'REC'} {formatTimecode(elapsedSec)}
      </span>
      <button type="button" onClick={onTogglePause} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold bg-[var(--surface)] jk-tactile-sm rounded cursor-pointer">
        {recState === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        <span>{recState === 'paused' ? 'Resume' : 'Pause'}</span>
      </button>
      <button type="button" onClick={onStop} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-extrabold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
        <Square className="w-3.5 h-3.5" />
        <span>Stop</span>
      </button>
    </>
  );
}

function RecordedClipPanel({ clip, filenameStem, emptyText }: { clip: RecordedClip | null; filenameStem: string; emptyText: string }) {
  return (
    <div className="jk-surface p-4 space-y-3 flex flex-col justify-center">
      <div className="flex items-center justify-between">
        <span className="font-mono-jk text-xs font-bold uppercase">Recorded Output</span>
        {clip && (
          <button type="button" onClick={() => triggerDownloadBlob(clip.blob, `${filenameStem}.${clip.extension}`)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download ({formatBytes(clip.sizeBytes)})</span>
          </button>
        )}
      </div>
      {clip ? (
        <>
          <video src={clip.url} controls className="w-full aspect-video rounded border border-[var(--line-strong)] bg-black" />
          <div className="font-mono-jk text-xs text-[var(--ink-muted)]">{clip.mime} · {formatTimecode(clip.durationSec)} · {formatBytes(clip.sizeBytes)}</div>
        </>
      ) : (
        <div className="p-8 text-center font-mono-jk text-xs text-[var(--ink-muted)]">{emptyText}</div>
      )}
    </div>
  );
}

export function ScreenRecorderTool() {
  const caps = useMemo(() => checkCaptureCapabilities(), []);
  const session = useMediaRecorderSession('screen clip');
  const [includeSystemAudio, setIncludeSystemAudio] = useState(true);
  const [includeMic, setIncludeMic] = useState(false);
  const [format, setFormat] = useState<RecorderFormat>('auto');
  const [kbps, setKbps] = useState(2500);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const liveRef = useRef<HTMLVideoElement>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const cleanupStreams = useCallback(() => {
    streamsRef.current.forEach(stopStream);
    streamsRef.current = [];
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (liveRef.current) liveRef.current.srcObject = null;
  }, []);

  useEffect(() => () => cleanupStreams(), [cleanupStreams]);

  const startRecording = async () => {
    setError(null);
    setNotice(null);
    if (!caps.hasGetDisplayMedia || !caps.hasMediaRecorder) {
      setError('Screen recording requires navigator.mediaDevices.getDisplayMedia and MediaRecorder.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: includeSystemAudio });
      streamsRef.current = [displayStream];
      const outStream = new MediaStream();
      displayStream.getVideoTracks().forEach((t) => outStream.addTrack(t));
      const audioTracks: MediaStreamTrack[] = [...displayStream.getAudioTracks()];
      if (includeMic && caps.hasGetUserMedia) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamsRef.current.push(micStream);
          audioTracks.push(...micStream.getAudioTracks());
        } catch {
          setNotice('Microphone permission was denied; continuing with screen capture only.');
        }
      }
      if (audioTracks.length === 1) outStream.addTrack(audioTracks[0]);
      else if (audioTracks.length > 1 && caps.hasAudioContext) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const dest = ctx.createMediaStreamDestination();
        audioTracks.forEach((t) => ctx.createMediaStreamSource(new MediaStream([t])).connect(dest));
        dest.stream.getAudioTracks().forEach((t) => outStream.addTrack(t));
      }
      if (liveRef.current) {
        liveRef.current.srcObject = displayStream;
        await liveRef.current.play().catch(() => undefined);
      }
      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => session.stop(), { once: true });
      session.start(outStream, format, kbps, cleanupStreams);
    } catch (err) {
      cleanupStreams();
      setError(describeMediaError(err, 'screen'));
    }
  };

  return (
    <div data-testid="screen-recorder-result" className="max-w-6xl mx-auto space-y-4">
      <CapabilityBadges caps={caps} mode="screen" />
      <div className="p-4 jk-surface flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" disabled={session.recState !== 'idle'} checked={includeSystemAudio} onChange={(e) => setIncludeSystemAudio(e.target.checked)} />
          <span>System / Tab Audio</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" disabled={session.recState !== 'idle'} checked={includeMic} onChange={(e) => setIncludeMic(e.target.checked)} />
          <span>Microphone</span>
        </label>
        <FormatBitrateSelects disabled={session.recState !== 'idle'} format={format} onFormat={setFormat} kbps={kbps} onKbps={setKbps} />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {session.recState === 'idle' ? (
            <button type="button" disabled={!caps.hasGetDisplayMedia || !caps.hasMediaRecorder} onClick={() => void startRecording()} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer disabled:opacity-50">
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Screen Recording</span>
            </button>
          ) : (
            <ActiveRecordingButtons recState={session.recState} elapsedSec={session.elapsedSec} onTogglePause={session.togglePause} onStop={session.stop} />
          )}
        </div>
      </div>
      {error && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">{error}</div>}
      {notice && <div className="p-3 bg-[var(--accent-primary)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">{notice}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="font-mono-jk text-xs font-bold uppercase">Live Screen Preview</div>
          <video ref={liveRef} muted autoPlay playsInline className="w-full aspect-video rounded border border-[var(--line)] bg-black object-contain" />
        </div>
        <RecordedClipPanel clip={session.clip} filenameStem="screen-recording" emptyText="Start a screen capture session to preview and download the recording locally." />
      </div>
    </div>
  );
}

export function WebcamPhotoTool() {
  const { setStatusText } = useToolShell();
  const caps = useMemo(() => checkCaptureCapabilities(), []);
  const cam = useWebcamStream(caps);
  const [mirror, setMirror] = useState(true);
  const [filter, setFilter] = useState<PhotoFilter>('none');
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [countdownSec, setCountdownSec] = useState(0);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopAll = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdownLeft(null);
    cam.stop();
  }, [cam]);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
  }, []);

  const snapNow = useCallback(async () => {
    const video = cam.videoRef.current;
    if (!video || !cam.active) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.filter = PHOTO_FILTERS[filter].css;
    if (mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92));
    const bytes = blob ? await readBlobBytes(blob) : new Uint8Array(0);
    setPhotos((prev) => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, dataUrl: canvas.toDataURL(mime, 0.92), bytes, mime, filename: `webcam-${prev.length + 1}.${format}` }, ...prev]);
    setStatusText(`Captured ${w}×${h} ${format.toUpperCase()} snapshot (${formatBytes(bytes.length)})`);
  }, [cam.active, cam.videoRef, filter, format, mirror, setStatusText]);

  const handleCaptureClick = () => {
    if (!cam.active || countdownLeft !== null) return;
    if (countdownSec <= 0) {
      void snapNow();
      return;
    }
    let left = countdownSec;
    setCountdownLeft(left);
    timerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setCountdownLeft(null);
        void snapNow();
      } else setCountdownLeft(left);
    }, 1000);
  };

  return (
    <div data-testid="webcam-photo-result" className="max-w-6xl mx-auto space-y-4">
      <CapabilityBadges caps={caps} mode="webcam-photo" />
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        {cam.devices.length > 0 && (
          <select value={cam.deviceId} onChange={(e) => cam.setDeviceId(e.target.value)} className="jk-select py-1 text-xs max-w-44">
            <option value="">Default Camera</option>
            {cam.devices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
          </select>
        )}
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /><span>Mirror</span></label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold"><span>Filter:</span><select value={filter} onChange={(e) => setFilter(e.target.value as PhotoFilter)} className="jk-select py-1 text-xs">{(Object.keys(PHOTO_FILTERS) as PhotoFilter[]).map((k) => <option key={k} value={k}>{PHOTO_FILTERS[k].label}</option>)}</select></label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold"><span>Timer:</span><select value={countdownSec} onChange={(e) => setCountdownSec(Number(e.target.value))} className="jk-select py-1 text-xs"><option value={0}>Off</option><option value={3}>3s</option><option value={5}>5s</option></select></label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold"><span>Format:</span><select value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg')} className="jk-select py-1 text-xs"><option value="png">PNG</option><option value="jpg">JPEG</option></select></label>
        <div className="ms-auto flex flex-wrap gap-2">
          {!cam.active ? (
            <button type="button" disabled={!caps.hasGetUserMedia} onClick={() => void cam.start(false)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm rounded cursor-pointer disabled:opacity-50">
              <Camera className="w-3.5 h-3.5" aria-hidden="true" /><span>Start Camera</span>
            </button>
          ) : (
            <>
              <button type="button" onClick={handleCaptureClick} disabled={countdownLeft !== null} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer disabled:opacity-50">
                <Camera className="w-3.5 h-3.5" aria-hidden="true" /><span>{countdownLeft !== null ? `Capturing in ${countdownLeft}...` : 'Take Photo'}</span>
              </button>
              <button type="button" onClick={stopAll} className="px-3 py-2 text-xs font-bold bg-[var(--surface)] jk-tactile-sm rounded cursor-pointer">Stop Camera</button>
            </>
          )}
        </div>
      </div>
      {cam.error && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">{cam.error}</div>}
      <div className="jk-surface p-4 flex flex-col items-center justify-center">
        <video ref={cam.videoRef} muted autoPlay playsInline className="w-full max-w-2xl aspect-video rounded border border-[var(--line-strong)] bg-black object-cover" style={{ transform: mirror ? 'scaleX(-1)' : undefined, filter: PHOTO_FILTERS[filter].css }} />
        {countdownLeft !== null && <div className="mt-2 px-4 py-1 font-mono-jk text-lg font-extrabold bg-[var(--accent-primary)] text-[#111111] rounded border border-[var(--line-strong)]">{countdownLeft}</div>}
      </div>
      {photos.length > 0 && (
        <div className="p-4 jk-surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-jk text-xs font-bold uppercase">Captured Snapshots ({photos.length})</span>
            <button type="button" onClick={() => triggerDownloadBytes(createMediaZip(photos.map((p) => ({ path: p.filename, data: p.bytes }))), 'webcam-photos.zip', 'application/zip')} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
              <Package className="w-3.5 h-3.5" aria-hidden="true" /><span>Download All (ZIP)</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {photos.map((p) => (
              <div key={p.id} className="p-2.5 bg-[var(--bg-subtle)] rounded border border-[var(--line)] space-y-2">
                <img src={p.dataUrl} alt={p.filename} className="w-full aspect-video object-cover rounded border border-[var(--line)]" />
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => triggerDownloadBytes(p.bytes, p.filename, p.mime)} className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
                    <Download className="w-3 h-3" /><span>{formatBytes(p.bytes.length)}</span>
                  </button>
                  <button type="button" aria-label="Delete photo" onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))} className="p-1 bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function WebcamRecorderTool() {
  const caps = useMemo(() => checkCaptureCapabilities(), []);
  const cam = useWebcamStream(caps);
  const session = useMediaRecorderSession('webcam clip');
  const [includeMic, setIncludeMic] = useState(true);
  const [mirror, setMirror] = useState(true);
  const [format, setFormat] = useState<RecorderFormat>('auto');
  const [kbps, setKbps] = useState(2500);

  const stopCamera = useCallback(() => {
    if (session.recState !== 'idle') session.stop();
    cam.stop();
  }, [cam, session]);

  return (
    <div data-testid="webcam-recorder-result" className="max-w-6xl mx-auto space-y-4">
      <CapabilityBadges caps={caps} mode="webcam-video" />
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        {cam.devices.length > 0 && (
          <select disabled={session.recState !== 'idle'} value={cam.deviceId} onChange={(e) => cam.setDeviceId(e.target.value)} className="jk-select py-1 text-xs max-w-44">
            <option value="">Default Camera</option>
            {cam.devices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
          </select>
        )}
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" disabled={cam.active} checked={includeMic} onChange={(e) => setIncludeMic(e.target.checked)} /><span>Microphone</span></label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /><span>Mirror Preview</span></label>
        <FormatBitrateSelects disabled={session.recState !== 'idle'} format={format} onFormat={setFormat} kbps={kbps} onKbps={setKbps} />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {!cam.active ? (
            <button type="button" disabled={!caps.hasGetUserMedia || !caps.hasMediaRecorder} onClick={() => void cam.start(includeMic)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm rounded cursor-pointer disabled:opacity-50">
              <Video className="w-3.5 h-3.5" aria-hidden="true" /><span>Enable Camera</span>
            </button>
          ) : session.recState === 'idle' ? (
            <>
              <button type="button" onClick={() => cam.streamRef.current && session.start(cam.streamRef.current, format, kbps)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded cursor-pointer">
                <Video className="w-3.5 h-3.5" aria-hidden="true" /><span>Start Recording</span>
              </button>
              <button type="button" onClick={stopCamera} className="px-3 py-2 text-xs font-bold bg-[var(--surface)] jk-tactile-sm rounded cursor-pointer">Stop Camera</button>
            </>
          ) : (
            <ActiveRecordingButtons recState={session.recState} elapsedSec={session.elapsedSec} onTogglePause={session.togglePause} onStop={session.stop} />
          )}
        </div>
      </div>
      {cam.error && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] font-bold text-xs rounded border border-[var(--line-strong)]">{cam.error}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface p-4 space-y-2">
          <div className="font-mono-jk text-xs font-bold uppercase">Live Webcam</div>
          <video ref={cam.videoRef} muted autoPlay playsInline className="w-full aspect-video rounded border border-[var(--line)] bg-black object-cover" style={{ transform: mirror ? 'scaleX(-1)' : undefined }} />
        </div>
        <RecordedClipPanel clip={session.clip} filenameStem="webcam-recording" emptyText="Enable your camera and record a clip to review and download locally." />
      </div>
    </div>
  );
}
