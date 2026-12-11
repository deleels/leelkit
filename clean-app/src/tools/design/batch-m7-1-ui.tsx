import type { ToolComponentProps } from '../../types/tool';
import { ColorScienceSuite } from './m7-1-color';
import { CssGeneratorsSuite } from './m7-1-css';
import { BackgroundsSuite } from './m7-1-backgrounds';
import { TypeLayoutSuite } from './m7-1-type-layout';
import { FontsSuite } from './m7-1-fonts';
import { SvgSuite } from './m7-1-svg';

export default function BatchM71Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const active = tool.slug;

  switch (active) {
    case 'color-tools':
    case 'contrast-checker':
    case 'color-blindness-simulator':
    case 'palette-generator':
      return <ColorScienceSuite currentTool={active} />;

    case 'border-radius':
    case 'css-shadow':
    case 'text-shadow-generator':
    case 'glassmorphism-generator':
    case 'neumorphism-generator':
    case 'neo-brutalism-generator':
    case 'css-button-generator':
    case 'css-blob-generator':
      return <CssGeneratorsSuite currentTool={active} />;

    case 'gradient-generator':
    case 'mesh-gradient-generator':
    case 'css-pattern-generator':
    case 'pattern-generator':
    case 'css-noise-generator':
    case 'noise-texture-generator':
    case 'background-generator':
      return <BackgroundsSuite currentTool={active} />;

    case 'clamp-generator':
    case 'px-to-rem':
    case 'responsive-font-calculator':
    case 'type-scale':
    case 'golden-ratio':
    case 'grid-calculator':
    case 'spacing-calculator':
    case 'viewport-calculator':
      return <TypeLayoutSuite currentTool={active} />;

    case 'font-pairing':
    case 'font-inspector':
      return (
        <FontsSuite
          currentTool={active}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );

    case 'svg-inspector':
    case 'svg-optimizer':
    case 'svg-tools':
    case 'svg-to-png':
      return (
        <SvgSuite
          currentTool={active}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );

    default:
      return <ColorScienceSuite currentTool="color-tools" />;
  }
}
