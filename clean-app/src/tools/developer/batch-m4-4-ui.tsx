import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const HashGeneratorView = lazyComponent(() => import('./m4-4-crypto-ui').then((m) => m.HashGeneratorView));
const JwtDecoderView = lazyComponent(() => import('./m4-4-crypto-ui').then((m) => m.JwtDecoderView));
const JwtGeneratorView = lazyComponent(() => import('./m4-4-crypto-ui').then((m) => m.JwtGeneratorView));
const NanoidGeneratorView = lazyComponent(() => import('./m4-4-ids-ui').then((m) => m.NanoidGeneratorView));
const TimestampConverterView = lazyComponent(() => import('./m4-4-ids-ui').then((m) => m.TimestampConverterView));
const UuidGeneratorView = lazyComponent(() => import('./m4-4-ids-ui').then((m) => m.UuidGeneratorView));
const ConventionalCommitView = lazyComponent(() => import('./m4-4-git-ui').then((m) => m.ConventionalCommitView));
const DiffCheckerView = lazyComponent(() => import('./m4-4-git-ui').then((m) => m.DiffCheckerView));
const GitBranchNameView = lazyComponent(() => import('./m4-4-git-ui').then((m) => m.GitBranchNameView));
const GitCommandsView = lazyComponent(() => import('./m4-4-git-ui').then((m) => m.GitCommandsView));
const GitignoreGeneratorView = lazyComponent(() => import('./m4-4-git-ui').then((m) => m.GitignoreGeneratorView));
const RegexEscapeView = lazyComponent(() => import('./m4-4-regex-lib-ui').then((m) => m.RegexEscapeView));
const RegexLibraryView = lazyComponent(() => import('./m4-4-regex-lib-ui').then((m) => m.RegexLibraryView));
const RegexMatchExtractorView = lazyComponent(() => import('./m4-4-regex-ui').then((m) => m.RegexMatchExtractorView));
const RegexSplitterView = lazyComponent(() => import('./m4-4-regex-ui').then((m) => m.RegexSplitterView));
const RegexTesterView = lazyComponent(() => import('./m4-4-regex-ui').then((m) => m.RegexTesterView));
const ChmodCalculatorView = lazyComponent(() => import('./m4-4-sys-ui').then((m) => m.ChmodCalculatorView));
const CronHelperView = lazyComponent(() => import('./m4-4-sys-ui').then((m) => m.CronHelperView));
const SemverCalculatorView = lazyComponent(() => import('./m4-4-sys-ui').then((m) => m.SemverCalculatorView));
const SemverParserView = lazyComponent(() => import('./m4-4-sys-ui').then((m) => m.SemverParserView));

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
