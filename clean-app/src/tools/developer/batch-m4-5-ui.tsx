import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const CodeToImageWorkspace = lazyComponent(() => import('./m4-5-code-image').then((m) => m.CodeToImageWorkspace));
const BrowserInfoWorkspace = lazyComponent(() => import('./m4-5-inspectors').then((m) => m.BrowserInfoWorkspace));
const KeyboardTesterWorkspace = lazyComponent(() => import('./m4-5-inspectors').then((m) => m.KeyboardTesterWorkspace));
const UserAgentWorkspace = lazyComponent(() => import('./m4-5-inspectors').then((m) => m.UserAgentWorkspace));
const MockDataWorkspace = lazyComponent(() => import('./m4-5-mock-data').then((m) => m.MockDataWorkspace));
const PlaygroundWorkspace = lazyComponent(() => import('./m4-5-playground').then((m) => m.PlaygroundWorkspace));

export default function BatchM45Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  switch (tool.slug) {
    case 'html-playground':
    case 'css-playground':
    case 'javascript-playground':
      return (
        <PlaygroundWorkspace
          kind={tool.slug}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'code-to-image':
      return <CodeToImageWorkspace initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    case 'mock-data-generator':
    case 'mock-json':
    case 'mock-csv':
      return <MockDataWorkspace toolId={tool.slug} />;
    case 'keyboard-tester':
      return <KeyboardTesterWorkspace />;
    case 'browser-info':
      return <BrowserInfoWorkspace />;
    case 'user-agent':
      return <UserAgentWorkspace initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
    default:
      return <BrowserInfoWorkspace />;
  }
}
