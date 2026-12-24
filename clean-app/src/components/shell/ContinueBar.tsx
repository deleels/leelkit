import { ArrowRight } from 'lucide-react';
import { useT } from '../../i18n';
import { modeOf } from '../../tools/groups';
import { useToolResult, type ToolResult } from '../../state/tool-result';

/** Where a result can go next, most useful first. */
const NEXT: Record<string, readonly string[]> = {
  'application/pdf': ['pdf-compress', 'pdf-merge', 'pdf-page-numbers', 'pdf-sign', 'pdf-protect'],
  image: ['image-compress', 'image-transform', 'image-watermark', 'images-to-pdf']
};

export function nextModes(mime: string, activeMode: string): string[] {
  const list = NEXT[mime] ?? (mime.startsWith('image/') ? NEXT.image : []);
  return list.filter((slug) => slug !== modeOf(activeMode));
}

export function ContinueBar({ activeMode, onContinue }: {
  activeMode: string;
  onContinue: (result: ToolResult, slug: string) => void;
}) {
  const { t, modeMeta } = useT();
  const result = useToolResult();
  const modes = result ? nextModes(result.mime, activeMode) : [];
  if (!result || modes.length === 0) return null;
  return (
    <section data-testid="continue-bar" aria-label={t('toolShell.continueTitle')} className="mt-5 p-4 rounded-xl bg-[var(--accent-soft)] flex flex-wrap items-center gap-x-5 gap-y-3">
      <p className="text-sm min-w-0">
        <span className="font-semibold">{t('toolShell.continueTitle')}</span>{' '}
        <span className="text-[var(--ink-muted)] break-all">{result.name}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {modes.map((slug) => (
          <button key={slug} type="button" onClick={() => onContinue(result, slug)} className="jk-choice bg-white cursor-pointer">
            {modeMeta(slug).name}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
