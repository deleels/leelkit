import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';

interface JsonTreeViewProps {
  data: unknown;
  searchQuery?: string;
}

interface TreeNodeProps {
  name: string | number;
  value: unknown;
  path: string;
  depth: number;
  defaultOpenDepth: number;
  searchLower: string;
  onCopyPath: (path: string) => void;
  copiedPath: string | null;
}

function matchesSearch(name: string | number, value: unknown, searchLower: string): boolean {
  if (!searchLower) return true;
  if (String(name).toLowerCase().includes(searchLower)) return true;
  if (value === null) return 'null'.includes(searchLower);
  if (typeof value !== 'object') return String(value).toLowerCase().includes(searchLower);
  if (Array.isArray(value)) {
    return value.some((item, idx) => matchesSearch(idx, item, searchLower));
  }
  return Object.entries(value as Record<string, unknown>).some(([k, v]) => matchesSearch(k, v, searchLower));
}

function TreeNode({
  name,
  value,
  path,
  depth,
  defaultOpenDepth,
  searchLower,
  onCopyPath,
  copiedPath
}: TreeNodeProps) {
  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === 'object' && !isArray;
  const isBranch = isArray || isObject;

  const [expanded, setExpanded] = useState(depth < defaultOpenDepth);
  const effectiveExpanded = searchLower ? true : expanded;

  if (searchLower && !matchesSearch(name, value, searchLower)) {
    return null;
  }

  const entries: Array<[string | number, unknown]> = isArray
    ? (value as unknown[]).map((v, i) => [i, v])
    : isObject
      ? Object.entries(value as Record<string, unknown>)
      : [];

  const renderPrimitive = (val: unknown) => {
    if (val === null) return <span className="text-[#9ca3af] italic">null</span>;
    if (typeof val === 'boolean') return <span className="text-[#c2410c] dark:text-[#ffa94d] font-bold">{String(val)}</span>;
    if (typeof val === 'number') return <span className="text-[#b45309] dark:text-[#ffd84d] font-semibold">{String(val)}</span>;
    return <span className="text-[#047857] dark:text-[#6ee7b7] break-all">{JSON.stringify(String(val))}</span>;
  };

  return (
    <div className="font-mono-jk text-xs leading-6">
      <div className="group flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[var(--bg-subtle)]">
        {isBranch ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={effectiveExpanded ? `Collapse ${String(name)}` : `Expand ${String(name)}`}
            className="w-4 h-4 inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            {effectiveExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}

        <span className="text-[#1d4ed8] dark:text-[#7fd8ff] font-semibold shrink-0">
          {typeof name === 'number' ? `[${name}]` : JSON.stringify(name)}
        </span>
        <span className="text-[var(--ink-muted)]">:</span>

        {isBranch ? (
          <span className="text-[var(--ink-muted)]">
            {isArray ? `Array(${entries.length})` : `Object(${entries.length})`}
          </span>
        ) : (
          renderPrimitive(value)
        )}

        <button
          type="button"
          onClick={() => onCopyPath(path)}
          title={`Copy path ${path}`}
          className="ms-auto opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-[var(--surface)] border border-[var(--line)] rounded cursor-pointer"
        >
          {copiedPath === path ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copiedPath === path ? 'Copied' : path}</span>
        </button>
      </div>

      {isBranch && effectiveExpanded && entries.length > 0 && (
        <div className="ms-4 ps-2" style={{ borderInlineStart: '1.5px dashed var(--ink-muted)' }}>
          {entries.map(([k, v]) => {
            const childPath =
              typeof k === 'number'
                ? `${path}[${k}]`
                : /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k)
                  ? `${path}.${k}`
                  : `${path}[${JSON.stringify(k)}]`;
            return (
              <TreeNode
                key={String(k)}
                name={k}
                value={v}
                path={childPath}
                depth={depth + 1}
                defaultOpenDepth={defaultOpenDepth}
                searchLower={searchLower}
                onCopyPath={onCopyPath}
                copiedPath={copiedPath}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export function JsonTreeView({ data, searchQuery = '' }: JsonTreeViewProps) {
  const [defaultOpenDepth, setDefaultOpenDepth] = useState(3);
  const [treeResetKey, setTreeResetKey] = useState(0);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const handleCopyPath = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath(null), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 bg-[var(--bg-subtle)] flex flex-wrap items-center gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
        <button
          type="button"
          onClick={() => {
            setDefaultOpenDepth(10);
            setTreeResetKey((k) => k + 1);
          }}
          className="px-2 py-1 text-[11px] font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Expand All
        </button>
        <button
          type="button"
          onClick={() => {
            setDefaultOpenDepth(1);
            setTreeResetKey((k) => k + 1);
          }}
          className="px-2 py-1 text-[11px] font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Collapse All
        </button>
        <span className="font-mono-jk text-[11px] text-[var(--ink-muted)] ms-auto">
          Hover any node to copy JSONPath
        </span>
      </div>
      <div className="p-3 overflow-auto flex-1">
        <TreeNode
          key={treeResetKey}
          name="$"
          value={data}
          path="$"
          depth={0}
          defaultOpenDepth={defaultOpenDepth}
          searchLower={searchQuery.trim().toLowerCase()}
          onCopyPath={(p) => void handleCopyPath(p)}
          copiedPath={copiedPath}
        />
      </div>
    </div>
  );
}
