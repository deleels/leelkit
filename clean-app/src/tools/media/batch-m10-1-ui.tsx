import type { ToolComponentProps } from '../../types/tool';
import {
  AudioFadeTool,
  AudioJoinerTool,
  AudioTrimmerTool,
  AudioVolumeTool
} from './m10-1-editors-a';
import {
  NormalizeAudioTool,
  RemoveSilenceTool,
  ReverseAudioTool,
  StereoToMonoTool
} from './m10-1-editors-b';
import {
  AudioConverterTool,
  AudioInspectorTool,
  AudioPitchTool,
  AudioSpectrogramTool,
  AudioSpeedTool,
  AudioTempoTool,
  AudioWaveformTool,
  ExtractAudioTool,
  VoiceRecorderTool
} from './m10-1-convert-inspect';
import {
  BinauralBeatsTool,
  DtmfGeneratorTool,
  FrequencySweepTool,
  MetronomeTool,
  NoiseGeneratorTool,
  ToneGeneratorTool
} from './m10-1-synth';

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
