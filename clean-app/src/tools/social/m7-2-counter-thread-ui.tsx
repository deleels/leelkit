import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  analyzeSocialCharacterCounts,
  splitIntoThread,
  type ThreadNumberingStyle,
  type ThreadNumberPosition
} from '../../engines/social-canvas';
import { copyToClipboard, readTextFile } from './m7-2-shared';

const SAMPLE_COUNTER_TEXT =
  'Launching Jellykit Site v1.0 today! Every tool runs 100% inside your browser with zero server uploads. Check https://jellykitsite.github.io/ and follow @arorabuilds #LocalFirst #WebDev';

const SAMPLE_THREAD_TEXT =
  'Building local-first browser tools changes how users trust software. When every image canvas, PDF transform, and data formatter runs directly on your own machine, latency drops to zero and privacy becomes automatic.\n\nInstead of uploading private documents to an API server, modern browsers give us WebAssembly, Canvas 2D, Web Crypto, and IndexedDB right out of the box.\n\nTry splitting long announcements into clean numbered posts so every paragraph stays readable across X, Threads, and Bluesky without cutting words in half.';

export function SocialCharacterCounterWorkspace({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [text, setText] = useState(SAMPLE_COUNTER_TEXT);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void readTextFile(initialFile).then((txt) => {
      if (!alive) return;
      setText(txt);
      onClearInitialFile?.();
    });
    return () => {
      alive = false;
    };
  }, [initialFile, onClearInitialFile]);

  const analysis = useMemo(() => analyzeSocialCharacterCounts(text), [text]);

  useEffect(() => {
    setStatusText(
      `${analysis.chars} chars · ${analysis.xWeightedChars} X-weighted · ${analysis.words} words`
    );
  }, [analysis, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono-jk text-xs">
          <span className="jk-pill jk-pill-yellow">{analysis.chars} chars</span>
          <span className="jk-pill">{analysis.words} words</span>
          <span className="jk-pill">{analysis.lines} lines</span>
          <span className="jk-pill">{analysis.hashtags} #tags</span>
          <span className="jk-pill">{analysis.mentions} @mentions</span>
          <span className="jk-pill">{analysis.urls} URLs (23 chars on X)</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setText(SAMPLE_COUNTER_TEXT)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sample</span>
          </button>
          <button
            type="button"
            onClick={() => setText('')}
            className="px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 jk-surface flex flex-col overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <label htmlFor="m72-counter-input" className="font-mono-jk text-xs font-extrabold uppercase">
              Social Post Draft
            </label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              {analysis.charsNoSpaces} chars (no spaces)
            </span>
          </div>
          <textarea
            id="m72-counter-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write or paste your social post..."
            className="w-full min-h-[340px] p-3 text-sm leading-relaxed bg-[var(--surface)] text-[var(--ink)] resize-y focus:outline-none"
          />
        </div>

        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="m72-platform-limits">
          {analysis.platforms.map((p) => {
            const barColor = p.overLimit
              ? 'var(--accent-coral)'
              : p.percent >= 85
                ? 'var(--accent-yellow)'
                : 'var(--accent-mint)';
            return (
              <div key={p.id} data-platform-id={p.id} className="jk-surface p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold">{p.platform}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{p.surface}</div>
                  </div>
                  <span
                    className={`font-mono-jk text-[11px] font-extrabold px-2 py-0.5 rounded border border-[#111111] ${
                      p.overLimit
                        ? 'bg-[var(--accent-coral)] text-[#111111]'
                        : 'bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {p.overLimit ? `Over by ${Math.abs(p.remaining)}` : `${p.remaining} left`}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[var(--bg-subtle)] rounded border border-[var(--ink)] overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{ width: `${p.percent}%`, backgroundColor: barColor }}
                  />
                </div>
                <div className="font-mono-jk text-[11px] text-[var(--ink-muted)] flex justify-between">
                  <span>
                    {p.used} / {p.limit}
                  </span>
                  <span>{p.percent}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ThreadSplitterWorkspace({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const [text, setText] = useState(SAMPLE_THREAD_TEXT);
  const [maxLength, setMaxLength] = useState(280);
  const [numberingStyle, setNumberingStyle] = useState<ThreadNumberingStyle>('1/N');
  const [numberPosition, setNumberPosition] = useState<ThreadNumberPosition>('end');
  const [respectManualBreaks, setRespectManualBreaks] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  useEffect(() => {
    if (!initialFile) return;
    let alive = true;
    void readTextFile(initialFile).then((txt) => {
      if (!alive) return;
      setText(txt);
      onClearInitialFile?.();
    });
    return () => {
      alive = false;
    };
  }, [initialFile, onClearInitialFile]);

  const posts = useMemo(
    () =>
      splitIntoThread(text, {
        maxLength,
        numberingStyle,
        numberPosition,
        respectManualBreaks
      }),
    [text, maxLength, numberingStyle, numberPosition, respectManualBreaks]
  );

  useEffect(() => {
    setStatusText(`${posts.length} posts · max ${maxLength} chars · style ${numberingStyle}`);
  }, [posts.length, maxLength, numberingStyle, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Platform Limit:</span>
          <select
            aria-label="Thread post limit"
            value={maxLength}
            onChange={(e) => setMaxLength(Number(e.target.value))}
            className="jk-select py-1 text-xs"
          >
            <option value={280}>X / Twitter (280)</option>
            <option value={300}>Bluesky (300)</option>
            <option value={500}>Threads / Mastodon (500)</option>
            <option value={140}>Short Card (140)</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Numbering:</span>
          <select
            aria-label="Numbering style"
            value={numberingStyle}
            onChange={(e) => setNumberingStyle(e.target.value as ThreadNumberingStyle)}
            className="jk-select py-1 text-xs"
          >
            <option value="1/N">1/N (e.g. 1/4)</option>
            <option value="(1)">(1) (e.g. (1))</option>
            <option value="1.">1. (e.g. 1.)</option>
            <option value="none">No numbering</option>
          </select>
        </label>

        {numberingStyle !== 'none' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Position:</span>
            <select
              aria-label="Numbering position"
              value={numberPosition}
              onChange={(e) => setNumberPosition(e.target.value as ThreadNumberPosition)}
              className="jk-select py-1 text-xs"
            >
              <option value="end">End of post</option>
              <option value="start">Start of post</option>
            </select>
          </label>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={respectManualBreaks}
            onChange={(e) => setRespectManualBreaks(e.target.checked)}
          />
          <span>Split on ---</span>
        </label>

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setText(SAMPLE_THREAD_TEXT)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sample</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const allText = posts.map((p) => p.text).join('\n\n---\n\n');
              void copyToClipboard(allText).then((ok) => {
                if (ok) {
                  setCopiedAll(true);
                  window.setTimeout(() => setCopiedAll(false), 1500);
                }
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-mint)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {copiedAll ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copiedAll ? 'Copied Thread' : `Copy All (${posts.length})`}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 jk-surface flex flex-col overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <label htmlFor="m72-thread-input" className="font-mono-jk text-xs font-extrabold uppercase">
              Long-Form Draft
            </label>
            <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">
              {Array.from(text).length} chars
            </span>
          </div>
          <textarea
            id="m72-thread-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a long thread draft..."
            className="w-full min-h-[340px] p-3 text-sm leading-relaxed bg-[var(--surface)] text-[var(--ink)] resize-y focus:outline-none"
          />
        </div>

        <div className="lg:col-span-7 space-y-3" data-testid="m72-thread-posts">
          {posts.length === 0 ? (
            <div className="p-6 jk-surface text-sm text-[var(--ink-muted)] font-bold">
              Enter text on the left to split it into numbered thread posts.
            </div>
          ) : (
            posts.map((post) => (
              <div key={post.index} data-testid={`m72-thread-post-${post.index}`} className="jk-surface p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="jk-pill jk-pill-yellow">Post #{post.index}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-jk text-xs text-[var(--ink-muted)]">
                      {post.charCount} / {maxLength}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void copyToClipboard(post.text).then((ok) => {
                          if (ok) {
                            setCopiedIdx(post.index);
                            window.setTimeout(() => setCopiedIdx(null), 1400);
                          }
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
                      style={{ borderRadius: 'var(--radius-sm)' }}
                    >
                      {copiedIdx === post.index ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedIdx === post.index ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{post.text}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
