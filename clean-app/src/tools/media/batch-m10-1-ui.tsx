import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const AudioFadeTool = lazyComponent(() => import('./m10-1-editors-a').then((m) => m.AudioFadeTool));
const AudioJoinerTool = lazyComponent(() => import('./m10-1-editors-a').then((m) => m.AudioJoinerTool));
const AudioTrimmerTool = lazyComponent(() => import('./m10-1-editors-a').then((m) => m.AudioTrimmerTool));
const AudioVolumeTool = lazyComponent(() => import('./m10-1-editors-a').then((m) => m.AudioVolumeTool));
const NormalizeAudioTool = lazyComponent(() => import('./m10-1-editors-b').then((m) => m.NormalizeAudioTool));
const RemoveSilenceTool = lazyComponent(() => import('./m10-1-editors-b').then((m) => m.RemoveSilenceTool));
const ReverseAudioTool = lazyComponent(() => import('./m10-1-editors-b').then((m) => m.ReverseAudioTool));
const StereoToMonoTool = lazyComponent(() => import('./m10-1-editors-b').then((m) => m.StereoToMonoTool));
const AudioConverterTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioConverterTool));
const AudioInspectorTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioInspectorTool));
const AudioPitchTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioPitchTool));
const AudioSpectrogramTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioSpectrogramTool));
const AudioSpeedTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioSpeedTool));
const AudioTempoTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioTempoTool));
const AudioWaveformTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.AudioWaveformTool));
const ExtractAudioTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.ExtractAudioTool));
const VoiceRecorderTool = lazyComponent(() => import('./m10-1-convert-inspect').then((m) => m.VoiceRecorderTool));
const BinauralBeatsTool = lazyComponent(() => import('./m10-1-synth').then((m) => m.BinauralBeatsTool));
const DtmfGeneratorTool = lazyComponent(() => import('./m10-1-synth').then((m) => m.DtmfGeneratorTool));
const FrequencySweepTool = lazyComponent(() => import('./m10-1-synth').then((m) => m.FrequencySweepTool));
const MetronomeTool = lazyComponent(() => import('./m10-1-synth').then((m) => m.MetronomeTool));
const NoiseGeneratorTool = lazyComponent(() => import('./m10-1-synth').then((m) => m.NoiseGeneratorTool));
const ToneGeneratorTool = lazyComponent(() => import('./m10-1-synth').then((m) => m.ToneGeneratorTool));

export default function BatchM101Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  const fileProps = { initialFile, onClearInitialFile };

  switch (tool.slug) {
    case 'audio-trimmer':
      return <AudioTrimmerTool {...fileProps} />;
    case 'audio-joiner':
      return <AudioJoinerTool {...fileProps} />;
    case 'audio-fade':
      return <AudioFadeTool {...fileProps} />;
    case 'audio-volume':
      return <AudioVolumeTool {...fileProps} />;
    case 'normalize-audio':
      return <NormalizeAudioTool {...fileProps} />;
    case 'remove-silence':
      return <RemoveSilenceTool {...fileProps} />;
    case 'reverse-audio':
      return <ReverseAudioTool {...fileProps} />;
    case 'stereo-to-mono':
      return <StereoToMonoTool {...fileProps} />;
    case 'audio-converter':
      return <AudioConverterTool {...fileProps} />;
    case 'audio-inspector':
      return <AudioInspectorTool {...fileProps} />;
    case 'audio-pitch':
      return <AudioPitchTool {...fileProps} />;
    case 'audio-spectrogram':
      return <AudioSpectrogramTool {...fileProps} />;
    case 'audio-speed':
      return <AudioSpeedTool {...fileProps} />;
    case 'audio-tempo':
      return <AudioTempoTool {...fileProps} />;
    case 'audio-waveform':
      return <AudioWaveformTool {...fileProps} />;
    case 'extract-audio':
      return <ExtractAudioTool {...fileProps} />;
    case 'voice-recorder':
      return <VoiceRecorderTool {...fileProps} />;
    case 'binaural-beats':
      return <BinauralBeatsTool />;
    case 'dtmf-generator':
      return <DtmfGeneratorTool />;
    case 'frequency-sweep':
      return <FrequencySweepTool />;
    case 'metronome':
      return <MetronomeTool />;
    case 'noise-generator':
      return <NoiseGeneratorTool />;
    case 'tone-generator':
      return <ToneGeneratorTool />;
    default:
      return <ToneGeneratorTool />;
  }
}
