import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const ColorScienceSuite = lazyComponent(() => import('./m7-1-color').then((m) => m.ColorScienceSuite));
const CssGeneratorsSuite = lazyComponent(() => import('./m7-1-css').then((m) => m.CssGeneratorsSuite));
const BackgroundsSuite = lazyComponent(() => import('./m7-1-backgrounds').then((m) => m.BackgroundsSuite));
const TypeLayoutSuite = lazyComponent(() => import('./m7-1-type-layout').then((m) => m.TypeLayoutSuite));
const FontsSuite = lazyComponent(() => import('./m7-1-fonts').then((m) => m.FontsSuite));
const SvgSuite = lazyComponent(() => import('./m7-1-svg').then((m) => m.SvgSuite));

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
