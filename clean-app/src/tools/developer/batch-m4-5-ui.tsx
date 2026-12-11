import type { ToolComponentProps } from '../../types/tool';
import { CodeToImageWorkspace } from './m4-5-code-image';
import {
  BrowserInfoWorkspace,
  KeyboardTesterWorkspace,
  UserAgentWorkspace
} from './m4-5-inspectors';
import { MockDataWorkspace } from './m4-5-mock-data';
import { PlaygroundWorkspace } from './m4-5-playground';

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
