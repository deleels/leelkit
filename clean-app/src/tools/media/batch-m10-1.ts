import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m10-1-ui');

const AUDIO_ACCEPT: FileAcceptSpec = {
  extensions: ['.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac', '.webm', '.opus'],
  kinds: ['wav', 'mp3', 'ogg', 'flac', 'webm'],
  mimes: ['audio/*']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'audio-converter',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'convert', 'wav', 'pcm', '16-bit', '24-bit', '32-bit', 'webm', 'opus'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'audio-fade',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'fade', 'fade in', 'fade out', 's-curve', 'exponential', 'envelope'],
    load: loadUi
  },
  {
    slug: 'audio-inspector',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'inspector', 'metadata', 'lufs', 'rms', 'peak', 'wav', 'mp3', 'flac', 'ogg'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'audio-joiner',
    category: 'media',
    milestone: 'M10.1',
    accepts: { ...AUDIO_ACCEPT, multiple: true },
    keywords: ['audio', 'join', 'merge', 'concatenate', 'crossfade', 'tracks'],
    load: loadUi
  },
  {
    slug: 'audio-pitch',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'pitch', 'semitones', 'transpose', 'wsola', 'shift'],
    load: loadUi
  },
  {
    slug: 'audio-spectrogram',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'spectrogram', 'fft', 'frequency', 'viridis', 'magma', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'audio-speed',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'speed', 'resample', 'playback', 'fast', 'slow'],
    load: loadUi
  },
  {
    slug: 'audio-tempo',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'tempo', 'time stretch', 'wsola', 'bpm', 'preserve pitch'],
    load: loadUi
  },
  {
    slug: 'audio-trimmer',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'trim', 'cut', 'crop', 'waveform', 'clip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'audio-volume',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'volume', 'gain', 'db', 'limiter', 'loudness', 'boost'],
    load: loadUi
  },
  {
    slug: 'audio-waveform',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['audio', 'waveform', 'png', 'visualizer', 'image', 'peaks'],
    load: loadUi
  },
  {
    slug: 'binaural-beats',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['binaural', 'beats', 'carrier', 'alpha', 'theta', 'gamma', 'stereo', 'focus'],
    load: loadUi
  },
  {
    slug: 'dtmf-generator',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['dtmf', 'dial', 'keypad', 'dual tone', 'telecom', 'synth'],
    load: loadUi
  },
  {
    slug: 'extract-audio',
    category: 'media',
    milestone: 'M10.1',
    accepts: {
      extensions: ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.wav', '.mp3', '.ogg', '.flac', '.m4a'],
      kinds: ['mp4', 'webm', 'wav', 'mp3', 'ogg', 'flac'],
      mimes: ['video/*', 'audio/*']
    },
    keywords: ['extract', 'audio', 'video', 'mp4', 'webm', 'wav', 'demux'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'frequency-sweep',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['frequency', 'sweep', 'chirp', 'linear', 'logarithmic', 'hz', 'speaker test'],
    load: loadUi
  },
  {
    slug: 'metronome',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['metronome', 'bpm', 'tempo', 'tap', 'time signature', 'rhythm', 'click'],
    load: loadUi
  },
  {
    slug: 'noise-generator',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['noise', 'white noise', 'pink noise', 'brown noise', 'masking', 'synth'],
    load: loadUi
  },
  {
    slug: 'normalize-audio',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['normalize', 'audio', 'peak', 'rms', 'dbfs', 'loudness'],
    load: loadUi
  },
  {
    slug: 'remove-silence',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['remove', 'silence', 'trim', 'threshold', 'db', 'gap'],
    load: loadUi
  },
  {
    slug: 'reverse-audio',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['reverse', 'audio', 'backward', 'invert', 'wav'],
    load: loadUi
  },
  {
    slug: 'stereo-to-mono',
    category: 'media',
    milestone: 'M10.1',
    accepts: AUDIO_ACCEPT,
    keywords: ['stereo', 'mono', 'downmix', 'left', 'right', 'diff', 'channel'],
    load: loadUi
  },
  {
    slug: 'tone-generator',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['tone', 'sine', 'square', 'sawtooth', 'triangle', 'oscillator', 'hz'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'voice-recorder',
    category: 'media',
    milestone: 'M10.1',
    keywords: ['voice', 'recorder', 'microphone', 'audio', 'wav', 'webm', 'waveform'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
