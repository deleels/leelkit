import type { ToolComponentProps } from '../../types/tool';
import { HashGeneratorView, JwtDecoderView, JwtGeneratorView } from './m4-4-crypto-ui';
import { NanoidGeneratorView, TimestampConverterView, UuidGeneratorView } from './m4-4-ids-ui';
import {
  ConventionalCommitView,
  DiffCheckerView,
  GitBranchNameView,
  GitCommandsView,
  GitignoreGeneratorView
} from './m4-4-git-ui';
import { RegexEscapeView, RegexLibraryView } from './m4-4-regex-lib-ui';
import {
  RegexMatchExtractorView,
  RegexSplitterView,
  RegexTesterView
} from './m4-4-regex-ui';
import {
  ChmodCalculatorView,
  CronHelperView,
  SemverCalculatorView,
  SemverParserView
} from './m4-4-sys-ui';

export default function BatchM44Ui(props: ToolComponentProps) {
  switch (props.tool.slug) {
    case 'chmod-calculator':
      return <ChmodCalculatorView />;
    case 'conventional-commit':
      return <ConventionalCommitView />;
    case 'cron-helper':
      return <CronHelperView />;
    case 'diff-checker':
      return <DiffCheckerView {...props} />;
    case 'git-branch-name':
      return <GitBranchNameView />;
    case 'git-commands':
      return <GitCommandsView />;
    case 'gitignore-generator':
      return <GitignoreGeneratorView />;
    case 'hash-generator':
      return <HashGeneratorView {...props} />;
    case 'jwt-decoder':
      return <JwtDecoderView />;
    case 'jwt-generator':
      return <JwtGeneratorView />;
    case 'nanoid-generator':
      return <NanoidGeneratorView />;
    case 'regex-escape':
      return <RegexEscapeView />;
    case 'regex-library':
      return <RegexLibraryView />;
    case 'regex-match-extractor':
      return <RegexMatchExtractorView {...props} />;
    case 'regex-splitter':
      return <RegexSplitterView {...props} />;
    case 'regex-tester':
      return <RegexTesterView {...props} />;
    case 'semver-calculator':
      return <SemverCalculatorView />;
    case 'semver-parser':
      return <SemverParserView />;
    case 'timestamp-converter':
      return <TimestampConverterView />;
    case 'uuid-generator':
      return <UuidGeneratorView />;
    default:
      return <RegexTesterView {...props} />;
  }
}
