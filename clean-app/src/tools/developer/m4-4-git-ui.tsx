import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, GitBranch, Search } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  CONVENTIONAL_COMMIT_TYPES,
  GITIGNORE_TEMPLATES,
  GIT_BRANCH_TYPES,
  GIT_COMMAND_REFERENCE,
  buildConventionalCommit,
  computeTextDiff,
  generateGitBranchName,
  generateGitignore,
  parseConventionalCommit,
  renderGitCommand,
  type DiffMode
} from '../../engines/dev-utilities';
import { CopyButton, DownloadButton, ErrorBanner, SM_RADIUS, readFileText } from './m4-4-shared';

export function ConventionalCommitView() {
  const { setStatusText } = useToolShell();
  const [mode, setMode] = useState<'build' | 'parse'>('build');
  const [type, setType] = useState('feat');
  const [scope, setScope] = useState('auth');
  const [breaking, setBreaking] = useState(false);
  const [description, setDescription] = useState('add offline JWT verification');
  const [body, setBody] = useState('');
  const [breakingDesc, setBreakingDesc] = useState('');
  const [footers, setFooters] = useState('Refs: #42');
  const [rawInput, setRawInput] = useState('feat(api)!: switch token expiry to seconds\n\nBREAKING CHANGE: exp claim now expects seconds.');

  const built = useMemo(() => {
    try {
      return {
        data: buildConventionalCommit({ type, scope, breaking, description, body, breakingDescription: breakingDesc, footers }),
        error: null as string | null
      };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Invalid input' };
    }
  }, [type, scope, breaking, description, body, breakingDesc, footers]);

  const parsed = useMemo(() => parseConventionalCommit(rawInput), [rawInput]);

  useEffect(() => {
    if (mode === 'build') {
      setStatusText(built.data ? `SemVer impact: ${built.data.semverBump}` : 'Enter commit description');
    } else {
      setStatusText(parsed.valid ? `Valid (${parsed.type}) · Bump: ${parsed.semverBump}` : 'Invalid conventional commit');
    }
  }, [mode, built.data, parsed, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 jk-surface flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMode('build')}
          className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${mode === 'build' ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}
          style={SM_RADIUS}
        >
          Commit Builder
        </button>
        <button
          type="button"
          onClick={() => setMode('parse')}
          className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${mode === 'parse' ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}
          style={SM_RADIUS}
        >
          Validate / Parse Existing
        </button>
      </div>

      {mode === 'build' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 jk-surface space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-bold">
                <span>Type</span>
                <select aria-label="Commit type" value={type} onChange={(e) => setType(e.target.value)} className="jk-select w-full text-xs">
                  {CONVENTIONAL_COMMIT_TYPES.map((t) => (
                    <option key={t.type} value={t.type}>{t.type} — {t.label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-bold">
                <span>Scope (optional)</span>
                <input type="text" aria-label="Commit scope" value={scope} onChange={(e) => setScope(e.target.value)} placeholder="api, ui, core..." className="jk-input py-1.5 font-mono-jk text-xs" />
              </label>
            </div>

            <label className="block space-y-1 text-xs font-bold">
              <span>Subject Description</span>
              <input type="text" aria-label="Commit description" value={description} onChange={(e) => setDescription(e.target.value)} className="jk-input py-1.5 font-mono-jk text-xs" />
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={breaking} onChange={(e) => setBreaking(e.target.checked)} />
              <span>Breaking Change (!) → MAJOR bump</span>
            </label>

            {breaking && (
              <label className="block space-y-1 text-xs font-bold">
                <span>BREAKING CHANGE Explanation</span>
                <input type="text" aria-label="Breaking change explanation" value={breakingDesc} onChange={(e) => setBreakingDesc(e.target.value)} className="jk-input py-1.5 font-mono-jk text-xs" />
              </label>
            )}

            <label className="block space-y-1 text-xs font-bold">
              <span>Body (optional)</span>
              <textarea aria-label="Commit body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} className="jk-input font-mono-jk text-xs" />
            </label>

            <label className="block space-y-1 text-xs font-bold">
              <span>Footers (optional)</span>
              <input type="text" aria-label="Commit footers" value={footers} onChange={(e) => setFooters(e.target.value)} className="jk-input py-1.5 font-mono-jk text-xs" />
            </label>
          </div>

          <div className="p-4 jk-surface space-y-3">
            {built.error ? (
              <ErrorBanner message={built.error} />
            ) : built.data ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="jk-pill jk-pill-mint">SemVer Bump: {built.data.semverBump}</span>
                  <CopyButton text={built.data.message} label="Copy Message" />
                </div>
                <pre data-testid="commit-output" className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs whitespace-pre-wrap break-words" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  {built.data.message}
                </pre>
                <div className="flex items-center justify-between gap-2 pt-2">
                  <span className="text-xs font-extrabold uppercase">CLI Command</span>
                  <CopyButton text={built.data.gitCommand} label="Copy Command" />
                </div>
                <pre className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs whitespace-pre-wrap break-all" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  {built.data.gitCommand}
                </pre>
                {built.data.warnings.map((w) => (
                  <div key={w} className="text-xs font-bold text-[#b45309] dark:text-[#ffd84d]">Note: {w}</div>
                ))}
              </>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="jk-surface overflow-hidden">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
              Commit Message to Validate
            </div>
            <textarea aria-label="Raw commit message" value={rawInput} onChange={(e) => setRawInput(e.target.value)} rows={8} className="w-full p-3 font-mono-jk text-xs bg-[var(--surface)] focus:outline-none" />
          </div>
          <div className="p-4 jk-surface space-y-2.5" data-testid="commit-parse-output">
            <div className="flex items-center gap-2">
              <span className={`jk-pill ${parsed.valid ? 'jk-pill-mint' : 'bg-[var(--accent-danger)] text-[#111111]'}`}>
                {parsed.valid ? 'Valid Conventional Commit' : 'Invalid Format'}
              </span>
              <span className="jk-pill jk-pill-yellow">Bump: {parsed.semverBump}</span>
            </div>
            {parsed.errors.map((e) => <ErrorBanner key={e} message={e} />)}
            {parsed.valid && (
              <div className="font-mono-jk text-xs space-y-1">
                <div><strong>Type:</strong> {parsed.type}</div>
                <div><strong>Scope:</strong> {parsed.scope ?? 'none'}</div>
                <div><strong>Breaking:</strong> {parsed.breaking ? 'Yes' : 'No'}</div>
                <div><strong>Description:</strong> {parsed.description}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function GitBranchNameView() {
  const { setStatusText } = useToolShell();
  const [type, setType] = useState('feature');
  const [ticket, setTicket] = useState('PROJ-142');
  const [description, setDescription] = useState('Add offline JWT decoder & verifier');
  const [separator, setSeparator] = useState<'-' | '_'>('-');
  const [lowercase, setLowercase] = useState(true);
  const [maxLength, setMaxLength] = useState(64);

  const res = useMemo(
    () => generateGitBranchName({ type, ticket, description, separator, lowercase, maxLength }),
    [type, ticket, description, separator, lowercase, maxLength]
  );

  useEffect(() => {
    setStatusText(`Branch: ${res.branchName} (${res.branchName.length} chars)`);
  }, [res.branchName, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-xs font-bold">
            <span>Prefix / Type</span>
            <select aria-label="Branch type" value={type} onChange={(e) => setType(e.target.value)} className="jk-select w-full text-xs">
              <option value="">(no prefix)</option>
              {GIT_BRANCH_TYPES.map((t) => <option key={t} value={t}>{t}/</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-xs font-bold">
            <span>Ticket / Issue ID</span>
            <input type="text" aria-label="Ticket ID" value={ticket} onChange={(e) => setTicket(e.target.value)} className="jk-input py-1.5 font-mono-jk text-xs" />
          </label>
          <label className="block space-y-1 text-xs font-bold">
            <span>Separator &amp; Max Length</span>
            <div className="flex items-center gap-2">
              <select aria-label="Separator" value={separator} onChange={(e) => setSeparator(e.target.value as '-' | '_')} className="jk-select text-xs">
                <option value="-">Hyphen (-)</option>
                <option value="_">Underscore (_)</option>
              </select>
              <input type="number" min={16} max={120} aria-label="Max length" value={maxLength} onChange={(e) => setMaxLength(Number(e.target.value) || 64)} className="jk-input py-1.5 w-20 font-mono-jk text-xs" />
            </div>
          </label>
        </div>

        <label className="block space-y-1 text-xs font-bold">
          <span>Task Description</span>
          <input type="text" aria-label="Branch description" value={description} onChange={(e) => setDescription(e.target.value)} className="jk-input font-mono-jk text-xs" />
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={lowercase} onChange={(e) => setLowercase(e.target.checked)} />
          <span>Force lowercase</span>
        </label>
      </div>

      <div className="p-4 jk-surface space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono-jk text-sm font-extrabold">
            <GitBranch className="w-4 h-4" aria-hidden="true" />
            <span data-testid="branch-name-output">{res.branchName}</span>
          </div>
          <CopyButton text={res.branchName} label="Copy Name" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            ['git switch', res.switchCmd],
            ['git checkout', res.checkoutCmd]
          ].map(([lbl, cmd]) => (
            <div key={lbl} className="p-2.5 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <code className="font-mono-jk text-xs break-all">{cmd}</code>
              <CopyButton text={cmd} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GitCommandsView() {
  const { setStatusText } = useToolShell();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [vars, setVars] = useState<Record<string, string>>({
    branch: 'feature/auth',
    remote: 'https://github.com/org/repo.git',
    commit: 'HEAD~1',
    file: 'src/index.ts',
    message: 'feat: initial commit',
    name: 'Ada Lovelace',
    email: 'ada@example.com'
  });

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(GIT_COMMAND_REFERENCE.map((c) => c.category)))],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GIT_COMMAND_REFERENCE.filter((c) => {
      if (category !== 'All' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.template.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  useEffect(() => {
    setStatusText(`Showing ${filtered.length} of ${GIT_COMMAND_REFERENCE.length} Git commands`);
  }, [filtered.length, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--ink-muted)]" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search git commands"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rebase, stash, reset, switch, reflog..."
              className="jk-input ps-9 py-1.5 text-xs"
            />
          </div>
          <select aria-label="Git command category" value={category} onChange={(e) => setCategory(e.target.value)} className="jk-select text-xs">
            {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(['branch', 'file', 'commit', 'message'] as const).map((k) => (
            <label key={k} className="block text-[11px] font-bold">
              <span className="uppercase text-[var(--ink-muted)]">{`{${k}}`}</span>
              <input
                type="text"
                aria-label={`Placeholder ${k}`}
                value={vars[k]}
                onChange={(e) => setVars((prev) => ({ ...prev, [k]: e.target.value }))}
                className="jk-input py-1 px-2 text-xs font-mono-jk mt-0.5"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="git-commands-list">
        {filtered.map((entry) => {
          const rendered = renderGitCommand(entry.template, vars);
          return (
            <div key={entry.id} className="p-3.5 jk-surface flex flex-col justify-between gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm">{entry.title}</span>
                  <div className="flex items-center gap-1">
                    {entry.caution && (
                      <span className="jk-pill bg-[var(--accent-danger)] text-[#111111] py-0.5 text-[10px]">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        <span>Caution</span>
                      </span>
                    )}
                    <span className="jk-pill jk-pill-yellow py-0.5 text-[10px]">{entry.category}</span>
                  </div>
                </div>
                <p className="text-xs text-[var(--ink-muted)]">{entry.description}</p>
              </div>
              <div className="p-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <code className="font-mono-jk text-xs break-all">{rendered}</code>
                <CopyButton text={rendered} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GitignoreGeneratorView() {
  const { setStatusText } = useToolShell();
  const [selected, setSelected] = useState<string[]>(['node', 'react-vite', 'macos', 'vscode', 'env']);
  const [custom, setCustom] = useState('*.log\n.cache/');

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const output = useMemo(() => generateGitignore(selected, custom), [selected, custom]);

  useEffect(() => {
    setStatusText(`${selected.length} template${selected.length === 1 ? '' : 's'} active`);
  }, [selected.length, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="text-xs font-extrabold uppercase">Select Languages, Frameworks, OS &amp; IDEs</div>
        <div className="flex flex-wrap gap-2">
          {GITIGNORE_TEMPLATES.map((tpl) => {
            const active = selected.includes(tpl.id);
            return (
              <button
                key={tpl.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(tpl.id)}
                className={`px-2.5 py-1.5 text-xs font-bold jk-tactile-sm cursor-pointer ${
                  active ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--surface)]'
                }`}
                style={SM_RADIUS}
              >
                {tpl.label}
              </button>
            );
          })}
        </div>
        <label className="block space-y-1 text-xs font-bold">
          <span>Custom Ignore Rules (one per line)</span>
          <textarea aria-label="Custom gitignore rules" value={custom} onChange={(e) => setCustom(e.target.value)} rows={2} className="jk-input font-mono-jk text-xs" />
        </label>
      </div>

      <div className="jk-surface overflow-hidden">
        <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
          <span className="font-mono-jk text-xs font-extrabold uppercase">.gitignore Preview</span>
          <div className="flex items-center gap-1.5">
            <CopyButton text={output} />
            <DownloadButton filename=".gitignore" content={output} />
          </div>
        </div>
        <textarea
          aria-label="Generated gitignore content"
          data-testid="gitignore-output"
          readOnly
          value={output}
          rows={14}
          className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] focus:outline-none"
        />
      </div>
    </div>
  );
}

export function DiffCheckerView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const [left, setLeft] = useState('name: LeelKit\nversion: 1.0.0\nmode: online\nfeature: basic');
  const [right, setRight] = useState('name: LeelKit\nversion: 1.1.0\nmode: offline\nfeature: local-first\nprivacy: zero-upload');
  const [mode, setMode] = useState<DiffMode>('lines');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [view, setView] = useState<'split' | 'unified' | 'inline'>('split');

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setLeft(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const diff = useMemo(
    () => computeTextDiff(left, right, { mode, ignoreWhitespace, ignoreCase }),
    [left, right, mode, ignoreWhitespace, ignoreCase]
  );

  useEffect(() => {
    setStatusText(`+${diff.stats.added} added · -${diff.stats.removed} removed · ${diff.stats.unchanged} unchanged`);
  }, [diff.stats, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Granularity:</span>
          <select aria-label="Diff granularity" value={mode} onChange={(e) => setMode(e.target.value as DiffMode)} className="jk-select py-1 text-xs">
            <option value="lines">Lines</option>
            <option value="words">Words</option>
            <option value="chars">Characters</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>View:</span>
          <select aria-label="Diff view" value={view} onChange={(e) => setView(e.target.value as 'split' | 'unified' | 'inline')} className="jk-select py-1 text-xs">
            <option value="split">Side-by-Side</option>
            <option value="inline">Inline Highlight</option>
            <option value="unified">Unified Patch</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={ignoreWhitespace} onChange={(e) => setIgnoreWhitespace(e.target.checked)} />
          <span>Ignore whitespace</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
          <span>Ignore case</span>
        </label>
        <div className="ms-auto flex items-center gap-2">
          <span className="jk-pill jk-pill-mint">+{diff.stats.added}</span>
          <span className="jk-pill bg-[var(--accent-danger)] text-[#111111]">-{diff.stats.removed}</span>
          <CopyButton text={diff.unifiedPatch} label="Copy Patch" />
          <DownloadButton filename="changes.patch" content={diff.unifiedPatch} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Original Text
          </div>
          <textarea aria-label="Original text" value={left} onChange={(e) => setLeft(e.target.value)} rows={8} className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none" />
        </div>
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            Modified Text
          </div>
          <textarea aria-label="Modified text" value={right} onChange={(e) => setRight(e.target.value)} rows={8} className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none" />
        </div>
      </div>

      <div className="jk-surface overflow-hidden" data-testid="diff-output">
        <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center gap-2 font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          <span>Comparison Result</span>
        </div>

        {view === 'unified' ? (
          <pre className="p-3 font-mono-jk text-xs leading-6 overflow-auto whitespace-pre-wrap">{diff.unifiedPatch}</pre>
        ) : view === 'inline' ? (
          <div className="p-3 font-mono-jk text-xs leading-6 whitespace-pre-wrap break-words">
            {diff.changes.map((part, i) => (
              <span
                key={i}
                className={
                  part.added
                    ? 'bg-[var(--accent-success)] text-[#111111] font-bold'
                    : part.removed
                      ? 'bg-[var(--accent-danger)] text-[#111111] line-through'
                      : ''
                }
              >
                {part.value}
              </span>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono-jk text-xs">
              <tbody>
                {diff.sideBySide.map((row, idx) => (
                  <tr key={idx} style={{ borderBlockStart: '1px solid var(--bg-subtle)' }}>
                    <td className="w-10 px-2 py-1 text-end text-[var(--ink-muted)] select-none">{row.leftLine ?? ''}</td>
                    <td className={`w-1/2 px-2 py-1 whitespace-pre-wrap break-all ${row.kind === 'removed' || row.kind === 'modified' ? 'bg-[var(--accent-danger)]/35' : ''}`}>
                      {row.leftText}
                    </td>
                    <td className="w-10 px-2 py-1 text-end text-[var(--ink-muted)] select-none">{row.rightLine ?? ''}</td>
                    <td className={`w-1/2 px-2 py-1 whitespace-pre-wrap break-all ${row.kind === 'added' || row.kind === 'modified' ? 'bg-[var(--accent-success)]/35' : ''}`}>
                      {row.rightText}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
