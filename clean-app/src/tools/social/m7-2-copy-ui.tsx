import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  formatHashtags,
  formatLineBreaks,
  formatSocialCaption,
  type CaptionFormatOptions,
  type HashtagCaseStyle,
  type LineBreakOptions
} from '../../engines/social-canvas';
import { copyToClipboard, readTextFile } from './m7-2-shared';

const SAMPLE_CAPTION =
  '**5 Browser APIs You Should Know**\n\n- Canvas 2D for instant image exports\n- Web Crypto for zero-server encryption\n- IndexedDB for offline project saves\n\nSave this post for your next weekend build.';

const SAMPLE_HASHTAGS =
  'webdev, JavaScript, #react_js, frontend-tips, webdev, #OpenSource, ChromeExtension, #LocalFirst';

const SAMPLE_LINEBREAK =
  'Today we shipped a 100% offline image maker.\n\nNo backend servers.\n\nNo file uploads.\n\nJust open the browser and create.';

export type SocialCopyFormatterKind =
  | 'caption-formatter'
  | 'hashtag-formatter'
  | 'line-break-formatter';

export function SocialCopyFormatterWorkspace({
  kind,
  initialFile,
  onClearInitialFile
}: {
  kind: SocialCopyFormatterKind;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [copied, setCopied] = useState(false);

  const [captionInput, setCaptionInput] = useState(SAMPLE_CAPTION);
  const [bulletStyle, setBulletStyle] = useState<CaptionFormatOptions['bulletStyle']>('dot');
  const [preserveSpacing, setPreserveSpacing] = useState(true);
  const [boldFirstLine, setBoldFirstLine] = useState(false);
  const [convertMarkdownInline, setConvertMarkdownInline] = useState(true);
  const [ctaLine, setCtaLine] = useState('');
  const [hashtagsLine, setHashtagsLine] = useState('');

  const [tagInput, setTagInput] = useState(SAMPLE_HASHTAGS);
  const [tagCase, setTagCase] = useState<HashtagCaseStyle>('camel');
  const [includeHash, setIncludeHash] = useState(true);
  const [deduplicate, setDeduplicate] = useState(true);
  const [sortAlpha, setSortAlpha] = useState(false);
  const [tagSep, setTagSep] = useState<'space' | 'newline'>('space');
  const [maxTagCount, setMaxTagCount] = useState(0);

  const [breakInput, setBreakInput] = useState(SAMPLE_LINEBREAK);
  const [spacerMode, setSpacerMode] = useState<LineBreakOptions['spacerMode']>('invisible');
  const [trimTrailing, setTrimTrailing] = useState(true);
  const [collapseBlanks, setCollapseBlanks] = useState(true);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void readTextFile(initialFile).then((txt) => {
      if (!alive) return;
      if (kind === 'caption-formatter') setCaptionInput(txt);
      else if (kind === 'hashtag-formatter') setTagInput(txt);
      else setBreakInput(txt);
      onClearInitialFile?.();
    });
    return () => {
      alive = false;
    };
  }, [initialFile, kind, onClearInitialFile]);

  const captionResult = useMemo(
    () =>
      formatSocialCaption(captionInput, {
        bulletStyle,
        preserveSpacing,
        boldFirstLine,
        convertMarkdownInline,
        ctaLine,
        hashtagsLine
      }),
    [captionInput, bulletStyle, preserveSpacing, boldFirstLine, convertMarkdownInline, ctaLine, hashtagsLine]
  );

  const hashtagResult = useMemo(
    () =>
      formatHashtags(tagInput, {
        caseStyle: tagCase,
        includeHash,
        deduplicate,
        sortAlphabetical: sortAlpha,
        separator: tagSep,
        maxCount: maxTagCount > 0 ? maxTagCount : undefined
      }),
    [tagInput, tagCase, includeHash, deduplicate, sortAlpha, tagSep, maxTagCount]
  );

  const breakResult = useMemo(
    () =>
      formatLineBreaks(breakInput, {
        spacerMode,
        trimTrailingSpaces: trimTrailing,
        collapseExcessiveBlanks: collapseBlanks
      }),
    [breakInput, spacerMode, trimTrailing, collapseBlanks]
  );

  const outputText =
    kind === 'caption-formatter'
      ? captionResult.formatted
      : kind === 'hashtag-formatter'
        ? hashtagResult.formatted
        : breakResult.formatted;

  useEffect(() => {
    if (kind === 'caption-formatter') {
      setStatusText(`${captionResult.charCount} chars · ${captionResult.lineCount} lines`);
    } else if (kind === 'hashtag-formatter') {
      setStatusText(
        `${hashtagResult.tags.length} tags · ${hashtagResult.duplicatesRemoved} duplicates removed`
      );
    } else {
      setStatusText(
        `${breakResult.blankLinesPreserved} blank lines preserved · ${breakResult.lineCount} lines`
      );
    }
  }, [kind, captionResult, hashtagResult, breakResult, setStatusText]);

  const handleCopy = () => {
    void copyToClipboard(outputText).then((ok) => {
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }
    });
  };

  const handleReset = () => {
    if (kind === 'caption-formatter') setCaptionInput(SAMPLE_CAPTION);
    else if (kind === 'hashtag-formatter') setTagInput(SAMPLE_HASHTAGS);
    else setBreakInput(SAMPLE_LINEBREAK);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* Options Toolbar */}
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        {kind === 'caption-formatter' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Bullets:</span>
              <select
                aria-label="Bullet style"
                value={bulletStyle}
                onChange={(e) => setBulletStyle(e.target.value as CaptionFormatOptions['bulletStyle'])}
                className="jk-select py-1 text-xs"
              >
                <option value="dot">• Dot</option>
                <option value="arrow">→ Arrow</option>
                <option value="check">✓ Check</option>
                <option value="none">Keep Raw</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={convertMarkdownInline}
                onChange={(e) => setConvertMarkdownInline(e.target.checked)}
              />
              <span>**Bold** / *Italic*</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={boldFirstLine}
                onChange={(e) => setBoldFirstLine(e.target.checked)}
              />
              <span>Bold Hook Line</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={preserveSpacing}
                onChange={(e) => setPreserveSpacing(e.target.checked)}
              />
              <span>Invisible Blank Lines</span>
            </label>
          </>
        )}

        {kind === 'hashtag-formatter' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Case:</span>
              <select
                aria-label="Hashtag case style"
                value={tagCase}
                onChange={(e) => setTagCase(e.target.value as HashtagCaseStyle)}
                className="jk-select py-1 text-xs"
              >
                <option value="camel">#camelCase</option>
                <option value="pascal">#PascalCase</option>
                <option value="lower">#lowercase</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Separator:</span>
              <select
                aria-label="Hashtag separator"
                value={tagSep}
                onChange={(e) => setTagSep(e.target.value as 'space' | 'newline')}
                className="jk-select py-1 text-xs"
              >
                <option value="space">Spaces</option>
                <option value="newline">One per line</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Limit:</span>
              <select
                aria-label="Max hashtag limit"
                value={maxTagCount}
                onChange={(e) => setMaxTagCount(Number(e.target.value))}
                className="jk-select py-1 text-xs"
              >
                <option value={0}>No limit</option>
                <option value={3}>3 (X / LinkedIn)</option>
                <option value={5}>5 (LinkedIn max)</option>
                <option value={15}>15 (Recommended)</option>
                <option value={30}>30 (Instagram max)</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={includeHash}
                onChange={(e) => setIncludeHash(e.target.checked)}
              />
              <span>Include #</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={deduplicate}
                onChange={(e) => setDeduplicate(e.target.checked)}
              />
              <span>Deduplicate</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={sortAlpha}
                onChange={(e) => setSortAlpha(e.target.checked)}
              />
              <span>Sort A–Z</span>
            </label>
          </>
        )}

        {kind === 'line-break-formatter' && (
          <>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold">
              <span>Spacer Mode:</span>
              <select
                aria-label="Blank line spacer mode"
                value={spacerMode}
                onChange={(e) => setSpacerMode(e.target.value as LineBreakOptions['spacerMode'])}
                className="jk-select py-1 text-xs"
              >
                <option value="invisible">Invisible Braille/Separator (U+2063)</option>
                <option value="dot">Dot Spacer (.)</option>
                <option value="dash">Em-Dash Spacer (—)</option>
                <option value="clean-only">Clean Whitespace Only</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={trimTrailing}
                onChange={(e) => setTrimTrailing(e.target.checked)}
              />
              <span>Trim Trailing Spaces</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={collapseBlanks}
                onChange={(e) => setCollapseBlanks(e.target.checked)}
              />
              <span>Collapse 3+ Blank Lines</span>
            </label>
          </>
        )}

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sample</span>
          </button>
          <button
            type="button"
            data-testid="m72-copy-output-btn"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-mint)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy Output'}</span>
          </button>
        </div>
      </div>

      {kind === 'caption-formatter' && (
        <div className="p-3 jk-surface grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold">Optional CTA Line (Appended)</span>
            <input
              type="text"
              value={ctaLine}
              onChange={(e) => setCtaLine(e.target.value)}
              placeholder="Follow @arorabuilds for more local tools"
              className="jk-input py-1.5 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold">Optional Hashtags Line (Appended)</span>
            <input
              type="text"
              value={hashtagsLine}
              onChange={(e) => setHashtagsLine(e.target.value)}
              placeholder="#webdev #localfirst #javascript"
              className="jk-input py-1.5 text-xs"
            />
          </label>
        </div>
      )}

      {/* Dual Pane Input / Formatted Output */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <label htmlFor="m72-copy-input" className="font-mono-jk text-xs font-extrabold uppercase">
              Input Text
            </label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              Edit or paste draft
            </span>
          </div>
          <textarea
            id="m72-copy-input"
            value={
              kind === 'caption-formatter'
                ? captionInput
                : kind === 'hashtag-formatter'
                  ? tagInput
                  : breakInput
            }
            onChange={(e) => {
              const v = e.target.value;
              if (kind === 'caption-formatter') setCaptionInput(v);
              else if (kind === 'hashtag-formatter') setTagInput(v);
              else setBreakInput(v);
            }}
            className="w-full min-h-[280px] p-3 text-sm leading-relaxed bg-[var(--surface)] text-[var(--ink)] resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface flex flex-col overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">Formatted Output</span>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              {kind === 'hashtag-formatter'
                ? `${hashtagResult.tags.length} tags`
                : `${Array.from(outputText).length} chars`}
            </span>
          </div>
          <pre
            data-testid="m72-copy-output"
            className="p-3 min-h-[280px] text-sm leading-relaxed whitespace-pre-wrap break-words bg-[var(--surface)] text-[var(--ink)] font-sans flex-1 select-all"
          >
            {outputText || 'Formatted output will appear here...'}
          </pre>
        </div>
      </div>
    </div>
  );
}
