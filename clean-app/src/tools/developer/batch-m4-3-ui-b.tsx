import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  buildQueryString,
  buildUtmUrl,
  cleanUrlBatch,
  parseGitHubUrl,
  parseQueryString,
  parseUrlDetails,
  searchHttpHeaders,
  searchHttpStatuses,
  searchMimeTypes
} from '../../engines/network-http';
import { CopyDownloadBar, ErrorCard, MetricCard } from './batch-m4-3-ui-a';

export function UrlParserTool() {
  const { setStatusText } = useToolShell();
  const [raw, setRaw] = useState('https://user:pass@api.example.com:8443/v2/users/42?role=admin&active=true#profile');

  const outcome = useMemo(() => {
    try {
      return { data: parseUrlDetails(raw), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid URL' };
    }
  }, [raw]);

  useEffect(() => {
    setStatusText(outcome.data ? `${outcome.data.protocol.toUpperCase()} · ${outcome.data.host} · ${outcome.data.queryParams.length} query param(s)` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[260px]">
          <label htmlFor="url-parser-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">URL to Parse</label>
          <input id="url-parser-input" type="text" value={raw} onChange={(e) => setRaw(e.target.value)} className="jk-input font-mono-jk text-xs" />
        </div>
        <CopyDownloadBar text={outcome.data ? JSON.stringify(outcome.data, null, 2) : ''} filename="parsed-url.json" mime="application/json" />
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface space-y-4" data-testid="m43-output">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard label="Protocol / Scheme" value={outcome.data.protocol} />
            <MetricCard label="Origin" value={outcome.data.origin} />
            <MetricCard label="Hostname" value={outcome.data.hostname} />
            <MetricCard label="Port" value={outcome.data.port || '(default)'} />
            <MetricCard label="Pathname" value={outcome.data.pathname} />
            <MetricCard label="Hash / Fragment" value={outcome.data.hash} />
            <MetricCard label="Username" value={outcome.data.username} />
            <MetricCard label="TLD" value={outcome.data.tld} />
          </div>
          <div className="space-y-2">
            <h2 className="font-mono-jk text-xs font-extrabold uppercase">Path Segments ({outcome.data.segments.length})</h2>
            <div className="flex flex-wrap gap-1.5">
              {outcome.data.segments.length === 0 ? <span className="text-xs text-[var(--ink-muted)] font-mono-jk">/ (root)</span> : outcome.data.segments.map((seg, i) => <span key={i} className="jk-pill bg-[var(--bg-subtle)]">[{i}] {seg}</span>)}
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="font-mono-jk text-xs font-extrabold uppercase">Query Parameters ({outcome.data.queryParams.length})</h2>
            {outcome.data.queryParams.length === 0 ? <p className="text-xs text-[var(--ink-muted)] font-mono-jk">No query parameters.</p> : (
              <table className="w-full text-xs font-mono-jk border-collapse">
                <thead><tr className="bg-[var(--bg-subtle)]"><th className="p-2 border border-[var(--ink)] text-start">Key</th><th className="p-2 border border-[var(--ink)] text-start">Value</th></tr></thead>
                <tbody>
                  {outcome.data.queryParams.map((p, idx) => <tr key={idx}><td className="p-2 border border-[var(--ink)] font-bold">{p.key}</td><td className="p-2 border border-[var(--ink)] break-all">{p.value}</td></tr>)}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function UrlOrUtmCleanerTool({ mode, initialText }: { mode: 'all-tracking' | 'utm-only'; initialText?: string }) {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('https://shop.example.com/product/42?color=blue&utm_source=newsletter&utm_medium=email&fbclid=IwAR3x9&gclid=Cj0KCQ');
  const [customParams, setCustomParams] = useState('');
  const [stripSlash, setStripSlash] = useState(false);
  const [sortParams, setSortParams] = useState(false);

  useEffect(() => {
    if (initialText) setInput(initialText);
  }, [initialText]);

  const results = useMemo(
    () => cleanUrlBatch(input, { mode, customParams: customParams.split(',').map((s) => s.trim()).filter(Boolean), stripTrailingSlash: stripSlash, sortParams }),
    [input, mode, customParams, stripSlash, sortParams]
  );

  const cleanedText = results.map((r) => r.cleaned).join('\n');
  const totalRemoved = results.reduce((sum, r) => sum + r.removedParams.length, 0);

  useEffect(() => {
    setStatusText(`Cleaned ${results.length} URL(s) · stripped ${totalRemoved} parameter(s)`);
  }, [results.length, totalRemoved, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold flex-1 min-w-[220px]">
          <span className="shrink-0">Custom keys:</span>
          <input type="text" aria-label="Custom query parameter keys to remove" value={customParams} onChange={(e) => setCustomParams(e.target.value)} placeholder="ref, source, affiliate_id" className="jk-input py-1 px-2 font-mono-jk text-xs" />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={stripSlash} onChange={(e) => setStripSlash(e.target.checked)} /><span>Trim trailing /</span></label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={sortParams} onChange={(e) => setSortParams(e.target.checked)} /><span>Sort params</span></label>
        <CopyDownloadBar text={cleanedText} filename="cleaned-urls.txt" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="url-cleaner-input">Dirty URLs (one per line)</label>
          </div>
          <textarea id="url-cleaner-input" value={input} onChange={(e) => setInput(e.target.value)} rows={10} className="w-full p-3 font-mono-jk text-xs bg-[var(--surface)] focus:outline-none" />
        </div>
        <div className="jk-surface overflow-hidden" data-testid="m43-output">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>Cleaned URLs ({totalRemoved} stripped)</div>
          <div className="p-3 space-y-2.5 max-h-[360px] overflow-auto">
            {results.map((item, i) => (
              <div key={i} className="p-2.5 bg-[var(--bg-subtle)] space-y-1" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <div className="font-mono-jk text-xs font-bold break-all">{item.cleaned}</div>
                <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{item.error ? item.error : item.removedParams.length > 0 ? `Removed: ${item.removedParams.map((p) => p.key).join(', ')}` : 'No matching tracking params found'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UtmBuilderTool() {
  const { setStatusText } = useToolShell();
  const [baseUrl, setBaseUrl] = useState('https://jellykitsite.github.io/tools/json-formatter/');
  const [source, setSource] = useState('newsletter');
  const [medium, setMedium] = useState('email');
  const [campaign, setCampaign] = useState('spring_launch');
  const [term, setTerm] = useState('');
  const [content, setContent] = useState('hero_cta');
  const [id, setId] = useState('');
  const [fragment, setFragment] = useState('');
  const [lowercaseValues, setLowercaseValues] = useState(true);

  const outcome = useMemo(() => {
    try {
      return { data: buildUtmUrl({ baseUrl, source, medium, campaign, term, content, id, fragment, lowercaseValues }), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid UTM input' };
    }
  }, [baseUrl, source, medium, campaign, term, content, id, fragment, lowercaseValues]);

  useEffect(() => {
    setStatusText(outcome.data ? `Built UTM URL (${outcome.data.url.length} chars)` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  const utmFields = [
    { id: 'utm_source', label: 'utm_source *', val: source, set: setSource, ph: 'google, newsletter' },
    { id: 'utm_medium', label: 'utm_medium *', val: medium, set: setMedium, ph: 'cpc, email, social' },
    { id: 'utm_campaign', label: 'utm_campaign *', val: campaign, set: setCampaign, ph: 'spring_sale' },
    { id: 'utm_term', label: 'utm_term', val: term, set: setTerm, ph: 'paid keyword' },
    { id: 'utm_content', label: 'utm_content', val: content, set: setContent, ph: 'banner_a' },
    { id: 'utm_id', label: 'utm_id', val: id, set: setId, ph: 'camp_01' }
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div>
          <label htmlFor="utm-base-url" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Destination URL</label>
          <input id="utm-base-url" type="text" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="jk-input font-mono-jk text-xs" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {utmFields.map((f) => (
            <div key={f.id}>
              <label htmlFor={f.id} className="block font-mono-jk text-xs font-extrabold mb-1">{f.label}</label>
              <input id={f.id} type="text" value={f.val} onChange={(e) => f.set(e.target.value)} placeholder={f.ph} className="jk-input font-mono-jk text-xs" />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <input aria-label="URL fragment" type="text" value={fragment} onChange={(e) => setFragment(e.target.value)} placeholder="#section (optional)" className="jk-input py-1 px-2 w-44 font-mono-jk text-xs" />
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={lowercaseValues} onChange={(e) => setLowercaseValues(e.target.checked)} /><span>Lowercase UTM values</span></label>
          </div>
          <CopyDownloadBar text={outcome.data?.url ?? ''} filename="utm-url.txt" />
        </div>
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface space-y-2" data-testid="m43-output">
          <div className="font-mono-jk text-xs font-extrabold uppercase">Generated Campaign URL</div>
          <pre className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs break-all whitespace-pre-wrap" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>{outcome.data.url}</pre>
          {outcome.data.warnings.map((w, idx) => <div key={idx} className="text-xs font-bold text-[var(--ink-muted)]">Note: {w}</div>)}
        </div>
      )}
    </div>
  );
}

export function QueryStringParserTool({ initialText }: { initialText?: string }) {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('https://example.com/search?q=hello+world&tag=js&tag=ts&filter[status]=open&filter[limit]=25');

  useEffect(() => {
    if (initialText) setInput(initialText);
  }, [initialText]);

  const parsed = useMemo(() => parseQueryString(input), [input]);
  const jsonOut = useMemo(() => JSON.stringify(parsed.nested, null, 2), [parsed.nested]);

  useEffect(() => {
    setStatusText(`Parsed ${parsed.entries.length} query parameter(s)`);
  }, [parsed.entries.length, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[260px]">
          <label htmlFor="qs-parser-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">URL or Raw Query String</label>
          <input id="qs-parser-input" type="text" value={input} onChange={(e) => setInput(e.target.value)} className="jk-input font-mono-jk text-xs" />
        </div>
        <CopyDownloadBar text={jsonOut} filename="query-params.json" mime="application/json" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="m43-output">
        <div className="p-4 jk-surface space-y-2">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase">Decoded Pairs ({parsed.entries.length})</h2>
          <table className="w-full text-xs font-mono-jk border-collapse">
            <thead><tr className="bg-[var(--bg-subtle)]"><th className="p-2 border border-[var(--ink)] text-start">Key</th><th className="p-2 border border-[var(--ink)] text-start">Value</th></tr></thead>
            <tbody>
              {parsed.entries.map((entry, idx) => <tr key={idx}><td className="p-2 border border-[var(--ink)] font-bold">{entry.key}</td><td className="p-2 border border-[var(--ink)] break-all">{entry.value}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="p-4 jk-surface space-y-2">
          <h2 className="font-mono-jk text-xs font-extrabold uppercase">Nested JSON Object</h2>
          <pre className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs overflow-auto max-h-[360px]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>{jsonOut}</pre>
        </div>
      </div>
    </div>
  );
}

export function QueryStringBuilderTool() {
  const { setStatusText } = useToolShell();
  const [baseUrl, setBaseUrl] = useState('https://api.example.com/search');
  const [rows, setRows] = useState<Array<{ key: string; value: string }>>([
    { key: 'q', value: 'clean room tools' },
    { key: 'page', value: '1' },
    { key: 'sort', value: 'desc' }
  ]);
  const [sortKeys, setSortKeys] = useState(false);
  const [skipEmpty, setSkipEmpty] = useState(true);
  const [plusForSpaces, setPlusForSpaces] = useState(false);

  const built = useMemo(() => buildQueryString(rows, { baseUrl, sortKeys, skipEmpty, plusForSpaces, includeLeadingQuestion: true }), [rows, baseUrl, sortKeys, skipEmpty, plusForSpaces]);

  useEffect(() => {
    setStatusText(`Built query URL (${rows.filter((r) => r.key.trim()).length} parameter(s))`);
  }, [rows, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div>
          <label htmlFor="qs-builder-base" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Base URL (Optional)</label>
          <input id="qs-builder-base" type="text" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="jk-input font-mono-jk text-xs" />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono-jk text-xs font-extrabold uppercase">Parameters</span>
            <button type="button" onClick={() => setRows((p) => [...p, { key: '', value: '' }])} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Param
            </button>
          </div>
          {rows.map((r, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input aria-label={`Query key ${idx + 1}`} value={r.key} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)))} placeholder="Key" className="jk-input py-1.5 px-2.5 font-mono-jk text-xs" />
              <input aria-label={`Query value ${idx + 1}`} value={r.value} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))} placeholder="Value" className="jk-input py-1.5 px-2.5 font-mono-jk text-xs" />
              <button type="button" aria-label={`Delete param ${idx + 1}`} onClick={() => setRows((p) => p.filter((_, i) => i !== idx))} className="p-2 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-3 text-xs font-bold">
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={sortKeys} onChange={(e) => setSortKeys(e.target.checked)} /><span>Sort keys</span></label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={skipEmpty} onChange={(e) => setSkipEmpty(e.target.checked)} /><span>Skip empty</span></label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={plusForSpaces} onChange={(e) => setPlusForSpaces(e.target.checked)} /><span>Use + for spaces</span></label>
          </div>
          <CopyDownloadBar text={built} filename="query-url.txt" />
        </div>
      </div>

      <div className="p-4 jk-surface" data-testid="m43-output">
        <div className="font-mono-jk text-xs font-extrabold uppercase mb-1.5">Built Query String / URL</div>
        <pre className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs break-all whitespace-pre-wrap" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>{built || '(empty)'}</pre>
      </div>
    </div>
  );
}

export function GitHubUrlParserTool() {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('https://github.com/jellykitsite/jellykitsite.github.io/blob/main/src/App.tsx#L10-L42');

  const outcome = useMemo(() => {
    try {
      return { data: parseGitHubUrl(input), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid GitHub URL' };
    }
  }, [input]);

  useEffect(() => {
    setStatusText(outcome.data ? `GitHub ${outcome.data.kind}: ${outcome.data.owner}${outcome.data.repo ? '/' + outcome.data.repo : ''}` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px]">
            <label htmlFor="gh-url-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">GitHub URL (Web, Raw, Gist, or SSH)</label>
            <input id="gh-url-input" type="text" value={input} onChange={(e) => setInput(e.target.value)} className="jk-input font-mono-jk text-xs" />
          </div>
          <CopyDownloadBar text={outcome.data ? JSON.stringify(outcome.data, null, 2) : ''} filename="github-url.json" mime="application/json" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['https://github.com/facebook/react/blob/main/package.json#L1-L20', 'https://github.com/vitejs/vite/pull/18000', 'git@github.com:nodejs/node.git', 'https://raw.githubusercontent.com/tc39/ecma262/main/README.md'].map((ex) => (
            <button key={ex} type="button" onClick={() => setInput(ex)} className="px-2 py-1 text-[11px] font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{ex.replace(/^https:\/\//, '').slice(0, 34)}...</button>
          ))}
        </div>
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="m43-output">
          <MetricCard label="Resource Kind" value={outcome.data.kind} />
          <MetricCard label="Owner" value={outcome.data.owner} />
          <MetricCard label="Repository" value={outcome.data.repo} />
          <MetricCard label="Ref / Branch / Tag" value={outcome.data.ref ?? outcome.data.sha ?? outcome.data.number ?? ''} />
          <MetricCard label="Path" value={outcome.data.path ?? ''} />
          <MetricCard label="Line Range" value={outcome.data.lineRange ?? ''} />
          <MetricCard label="Raw File URL" value={outcome.data.rawFileUrl ?? ''} />
          <MetricCard label="REST API Endpoint" value={outcome.data.apiUrl ?? ''} />
          <MetricCard label="HTTPS Clone URL" value={outcome.data.httpsCloneUrl ?? ''} />
          <MetricCard label="SSH Clone URL" value={outcome.data.sshCloneUrl ?? ''} />
          <MetricCard label="GitHub CLI Command" value={outcome.data.ghCliCommand ?? ''} />
          <MetricCard label="Canonical Web URL" value={outcome.data.canonicalWebUrl} />
        </div>
      )}
    </div>
  );
}

export function HttpStatusReferenceTool() {
  const { setStatusText } = useToolShell();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const items = useMemo(() => searchHttpStatuses(query, cat), [query, cat]);

  useEffect(() => {
    setStatusText(`Showing ${items.length} HTTP status code(s)`);
  }, [items.length, setStatusText]);

  const csvExport = useMemo(() => ['Code,Phrase,Category,Cacheable,Retryable,Spec,Summary', ...items.map((s) => `${s.code},"${s.phrase}",${s.category},${s.cacheable},${s.retryable},"${s.spec}","${s.summary.replace(/"/g, '""')}"`)].join('\n'), [items]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute inset-inline-start-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
          <input aria-label="Search HTTP status codes" type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search 404, 429, rate limit, redirect..." className="jk-input ps-9 text-xs" />
        </div>
        <div className="flex flex-wrap gap-1">
          {['all', '1xx', '2xx', '3xx', '4xx', '5xx'].map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} className={`px-2.5 py-1.5 text-xs font-mono-jk font-extrabold uppercase jk-tactile-sm cursor-pointer ${cat === c ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>{c}</button>
          ))}
        </div>
        <CopyDownloadBar text={csvExport} filename="http-status-codes.csv" mime="text/csv" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="m43-output">
        {items.map((item) => (
          <div key={item.code} className="p-3.5 jk-surface space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2"><span className="jk-pill bg-[var(--accent-yellow)] text-[#111111]">{item.code}</span><span className="font-extrabold text-sm">{item.phrase}</span></div>
              <span className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{item.spec}</span>
            </div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{item.summary}</p>
            <div className="flex flex-wrap gap-1.5 pt-1 font-mono-jk text-[10px] font-bold">
              <span className="px-1.5 py-0.5 bg-[var(--bg-subtle)] rounded">{item.categoryName}</span>
              {item.cacheable && <span className="px-1.5 py-0.5 bg-[var(--accent-mint)] text-[#111111] rounded">Cacheable</span>}
              {item.retryable && <span className="px-1.5 py-0.5 bg-[var(--accent-sky)] text-[#111111] rounded">Retryable</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HttpHeadersReferenceTool() {
  const { setStatusText } = useToolShell();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [direction, setDirection] = useState('all');
  const items = useMemo(() => searchHttpHeaders(query, category, direction), [query, category, direction]);

  useEffect(() => {
    setStatusText(`Showing ${items.length} HTTP header(s)`);
  }, [items.length, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute inset-inline-start-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
          <input aria-label="Search HTTP headers" type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Cache-Control, CORS, Authorization, CSP..." className="jk-input ps-9 text-xs" />
        </div>
        <select aria-label="Header category" value={category} onChange={(e) => setCategory(e.target.value)} className="jk-select text-xs">
          {['all', 'Auth', 'Caching', 'CORS', 'Content', 'Security', 'Routing', 'Conditional', 'Transport'].map((c) => <option key={c} value={c}>{c === 'all' ? 'All Categories' : c}</option>)}
        </select>
        <select aria-label="Header direction" value={direction} onChange={(e) => setDirection(e.target.value)} className="jk-select text-xs">
          {['all', 'Request', 'Response', 'Both'].map((d) => <option key={d} value={d}>{d === 'all' ? 'All Directions' : d}</option>)}
        </select>
        <CopyDownloadBar text={JSON.stringify(items, null, 2)} filename="http-headers.json" mime="application/json" />
      </div>

      <div className="space-y-2.5" data-testid="m43-output">
        {items.map((h) => (
          <div key={h.name} className="p-3.5 jk-surface space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono-jk text-sm font-extrabold">{h.name}</span>
              <span className="jk-pill bg-[var(--bg-subtle)] text-[10px]">{h.direction}</span>
              <span className="jk-pill bg-[var(--accent-lavender)] text-[#111111] text-[10px]">{h.category}</span>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">{h.description}</p>
            <code className="block p-2 bg-[var(--bg-subtle)] font-mono-jk text-xs break-all" style={{ borderRadius: 'var(--radius-sm)' }}>{h.example}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MimeLookupTool() {
  const { setStatusText } = useToolShell();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const items = useMemo(() => searchMimeTypes(query, category), [query, category]);

  useEffect(() => {
    setStatusText(`Showing ${items.length} MIME type(s)`);
  }, [items.length, setStatusText]);

  const csvExport = useMemo(() => ['MIME,Extensions,Category,Text,Compressible,Description', ...items.map((m) => `${m.mime},"${m.extensions.join(' ')}",${m.category},${m.isText},${m.compressible},"${m.description}"`)].join('\n'), [items]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute inset-inline-start-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
          <input aria-label="Search MIME types or file extensions" type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search .webp, json, pdf, font/woff2..." className="jk-input ps-9 text-xs" />
        </div>
        <select aria-label="MIME category" value={category} onChange={(e) => setCategory(e.target.value)} className="jk-select text-xs">
          {['all', 'Web', 'Data', 'Document', 'Image', 'Audio', 'Video', 'Font', 'Archive', 'Binary'].map((c) => <option key={c} value={c}>{c === 'all' ? 'All Categories' : c}</option>)}
        </select>
        <CopyDownloadBar text={csvExport} filename="mime-types.csv" mime="text/csv" />
      </div>

      <div className="p-4 jk-surface overflow-x-auto" data-testid="m43-output">
        <table className="w-full text-xs font-mono-jk border-collapse">
          <thead>
            <tr className="bg-[var(--bg-subtle)]">
              <th className="p-2 border border-[var(--ink)] text-start">MIME Type</th>
              <th className="p-2 border border-[var(--ink)] text-start">Extensions</th>
              <th className="p-2 border border-[var(--ink)] text-start">Category</th>
              <th className="p-2 border border-[var(--ink)] text-start">Flags</th>
              <th className="p-2 border border-[var(--ink)] text-start">Description</th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={m.mime} className="hover:bg-[var(--bg-subtle)]/50">
                <td className="p-2 border border-[var(--ink)] font-bold">{m.mime}</td>
                <td className="p-2 border border-[var(--ink)]">{m.extensions.join(', ') || '—'}</td>
                <td className="p-2 border border-[var(--ink)]">{m.category}</td>
                <td className="p-2 border border-[var(--ink)]">{m.isText ? 'Text' : 'Binary'} · {m.compressible ? 'Gzip/Br' : 'Pre-compressed'}</td>
                <td className="p-2 border border-[var(--ink)] font-sans">{m.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
