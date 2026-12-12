import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Globe, Play, Plus, RotateCcw, Send, ShieldAlert, Trash2 } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  calculateIpv4Subnet,
  calculateIpv6Subnet,
  convertCurlToTargets,
  convertIpFormats,
  generateAxiosSnippet,
  generateCurlSnippet,
  generateFetchSnippet,
  generateHttpieSnippet,
  ipRangeToCidr,
  splitCidr,
  type ParsedHttpRequest
} from '../../engines/network-http';

export function CopyDownloadBar({
  text,
  filename,
  mime = 'text/plain'
}: {
  text: string;
  filename: string;
  mime?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  }, [text]);

  const handleDownload = useCallback(() => {
    if (!text) return;
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, [text, mime, filename]);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" onClick={() => void handleCopy()} disabled={!text} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
        {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>
      <button type="button" onClick={handleDownload} disabled={!text} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Export</span>
      </button>
    </div>
  );
}

export function MetricCard({ label, value, mono = true }: { label: string; value: string | number; mono?: boolean }) {
  return (
    <div className="p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
      <div className="font-mono-jk text-[10px] font-bold uppercase text-[var(--ink-muted)]">{label}</div>
      <div className={`text-xs font-extrabold break-all mt-0.5 ${mono ? 'font-mono-jk' : ''}`}>{String(value) || '—'}</div>
    </div>
  );
}

export function ErrorCard({ message }: { message: string }) {
  return (
    <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span className="font-mono-jk text-xs font-bold">{message}</span>
    </div>
  );
}

export function SubnetCalculatorTool() {
  const { setStatusText } = useToolShell();
  const [cidrInput, setCidrInput] = useState('192.168.10.42/24');
  const [maskInput, setMaskInput] = useState('');

  const outcome = useMemo(() => {
    try {
      return { data: calculateIpv4Subnet(cidrInput, maskInput), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid subnet input' };
    }
  }, [cidrInput, maskInput]);

  useEffect(() => {
    setStatusText(outcome.data ? `${outcome.data.cidrNotation} · ${outcome.data.usableHosts.toLocaleString('en-US')} usable hosts` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="subnet-v4-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">IPv4 Address or CIDR</label>
            <input id="subnet-v4-input" type="text" value={cidrInput} onChange={(e) => setCidrInput(e.target.value)} placeholder="192.168.1.10/24" className="jk-input font-mono-jk text-sm" />
          </div>
          <div className="w-52">
            <label htmlFor="subnet-mask-override" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Mask / Prefix (Optional)</label>
            <input id="subnet-mask-override" type="text" value={maskInput} onChange={(e) => setMaskInput(e.target.value)} placeholder="255.255.255.0 or /26" className="jk-input font-mono-jk text-sm" />
          </div>
          <CopyDownloadBar text={outcome.data ? JSON.stringify(outcome.data, null, 2) : ''} filename="subnet-ipv4.json" mime="application/json" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['192.168.10.42/24', '10.20.0.15/16', '172.16.4.99/27', '100.64.1.1/31', '8.8.8.8/32'].map((preset) => (
            <button key={preset} type="button" onClick={() => { setCidrInput(preset); setMaskInput(''); }} className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{preset}</button>
          ))}
        </div>
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface space-y-3" data-testid="m43-output">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard label="Network / CIDR" value={outcome.data.cidrNotation} />
            <MetricCard label="Broadcast Address" value={outcome.data.broadcastAddress} />
            <MetricCard label="Subnet Mask" value={outcome.data.subnetMask} />
            <MetricCard label="Wildcard Mask" value={outcome.data.wildcardMask} />
            <MetricCard label="First Usable Host" value={outcome.data.firstUsable} />
            <MetricCard label="Last Usable Host" value={outcome.data.lastUsable} />
            <MetricCard label="Usable Hosts" value={outcome.data.usableHosts.toLocaleString('en-US')} />
            <MetricCard label="Total Addresses" value={outcome.data.totalAddresses.toLocaleString('en-US')} />
            <MetricCard label="Class & Scope" value={`Class ${outcome.data.ipClass} · ${outcome.data.scope}`} mono={false} />
            <MetricCard label="Hexadecimal IP" value={outcome.data.hexIp} />
            <MetricCard label="32-bit Integer" value={outcome.data.integerIp} />
            <MetricCard label="Binary IP" value={outcome.data.binaryIp} />
          </div>
          <MetricCard label="Binary Netmask" value={outcome.data.binaryMask} />
        </div>
      )}
    </div>
  );
}

export function CidrSplitterTool() {
  const { setStatusText } = useToolShell();
  const [cidr, setCidr] = useState('10.10.0.0/22');
  const [newPrefix, setNewPrefix] = useState('24');

  const outcome = useMemo(() => {
    try {
      return { data: splitCidr(cidr, Number(newPrefix.replace(/^\//, '').trim()), 256), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid CIDR split parameters' };
    }
  }, [cidr, newPrefix]);

  useEffect(() => {
    setStatusText(outcome.data ? `Split ${outcome.data.parentCidr} into ${outcome.data.totalSubnets} /${outcome.data.targetPrefix} subnets` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  const csvExport = useMemo(() => {
    if (!outcome.data) return '';
    return ['Index,CIDR,Network,Broadcast,FirstUsable,LastUsable,UsableHosts', ...outcome.data.subnets.map((s) => [s.index, s.cidr, s.network, s.broadcast ?? '', s.firstUsable, s.lastUsable, `"${s.usableHosts}"`].join(','))].join('\n');
  }, [outcome.data]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="cidr-split-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Parent CIDR (IPv4 or IPv6)</label>
          <input id="cidr-split-input" type="text" value={cidr} onChange={(e) => setCidr(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
        <div className="w-36">
          <label htmlFor="cidr-split-prefix" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Target Prefix (/)</label>
          <input id="cidr-split-prefix" type="number" min={1} max={128} value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
        <button type="button" onClick={() => { setCidr('10.10.0.0/22'); setNewPrefix('24'); }} className="px-2.5 py-2 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>IPv4 /22→/24</button>
        <button type="button" onClick={() => { setCidr('2001:db8:1200::/48'); setNewPrefix('52'); }} className="px-2.5 py-2 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>IPv6 /48→/52</button>
        <CopyDownloadBar text={csvExport} filename="cidr-subnets.csv" mime="text/csv" />
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface space-y-3" data-testid="m43-output">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-jk font-bold">
            <span>Parent: {outcome.data.parentCidr} → {outcome.data.totalSubnets} subnets (/{outcome.data.targetPrefix})</span>
            {outcome.data.truncated && <span className="jk-pill jk-pill-yellow">Showing first {outcome.data.displayedCount} subnets</span>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono-jk border-collapse">
              <thead>
                <tr className="bg-[var(--bg-subtle)]">
                  <th className="p-2 border border-[var(--line)] text-start">#</th>
                  <th className="p-2 border border-[var(--line)] text-start">CIDR</th>
                  <th className="p-2 border border-[var(--line)] text-start">Usable Range</th>
                  {outcome.data.version === 4 && <th className="p-2 border border-[var(--line)] text-start">Broadcast</th>}
                  <th className="p-2 border border-[var(--line)] text-end">Hosts</th>
                </tr>
              </thead>
              <tbody>
                {outcome.data.subnets.map((sub) => (
                  <tr key={sub.index} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="p-2 border border-[var(--line)]">{sub.index}</td>
                    <td className="p-2 border border-[var(--line)] font-bold">{sub.cidr}</td>
                    <td className="p-2 border border-[var(--line)]">{sub.firstUsable} – {sub.lastUsable}</td>
                    {outcome.data?.version === 4 && <td className="p-2 border border-[var(--line)]">{sub.broadcast}</td>}
                    <td className="p-2 border border-[var(--line)] text-end">{sub.usableHosts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function IpRangeToCidrTool() {
  const { setStatusText } = useToolShell();
  const [startIp, setStartIp] = useState('192.168.1.0');
  const [endIp, setEndIp] = useState('192.168.3.255');

  const outcome = useMemo(() => {
    try {
      return { data: ipRangeToCidr(startIp, endIp), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid IP range' };
    }
  }, [startIp, endIp]);

  useEffect(() => {
    setStatusText(outcome.data ? `${outcome.data.cidrs.length} CIDR block(s) covering ${outcome.data.totalAddresses} addresses` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  const outputText = outcome.data ? outcome.data.cidrs.join('\n') : '';

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label htmlFor="range-start-ip" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Start IP (IPv4 or IPv6)</label>
          <input id="range-start-ip" type="text" value={startIp} onChange={(e) => setStartIp(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label htmlFor="range-end-ip" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">End IP</label>
          <input id="range-end-ip" type="text" value={endIp} onChange={(e) => setEndIp(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
        <button type="button" onClick={() => { setStartIp('2001:db8::'); setEndIp('2001:db8:0:3::ffff'); }} className="px-2.5 py-2 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>IPv6 Sample</button>
        <CopyDownloadBar text={outputText} filename="cidr-blocks.txt" />
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface space-y-3" data-testid="m43-output">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <MetricCard label="IP Version" value={`IPv${outcome.data.version}`} />
            <MetricCard label="CIDR Count" value={outcome.data.cidrs.length} />
            <MetricCard label="Total Addresses" value={outcome.data.totalAddresses} />
          </div>
          <pre className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs overflow-x-auto" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>{outputText}</pre>
        </div>
      )}
    </div>
  );
}

export function Ipv6CalculatorTool() {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('2001:0db8:85a3:0000:0000:8a2e:0370:7334/64');

  const outcome = useMemo(() => {
    try {
      return { data: calculateIpv6Subnet(input), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid IPv6 input' };
    }
  }, [input]);

  useEffect(() => {
    setStatusText(outcome.data ? `${outcome.data.cidrNotation} · ${outcome.data.scope}` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[260px]">
          <label htmlFor="ipv6-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">IPv6 Address or CIDR</label>
          <input id="ipv6-input" type="text" value={input} onChange={(e) => setInput(e.target.value)} className="jk-input font-mono-jk text-sm" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['2001:db8::1/48', 'fe80::1ff:fe23:4567:890a/64', '::ffff:192.0.2.128/96', '::1/128'].map((preset) => (
            <button key={preset} type="button" onClick={() => setInput(preset)} className="px-2 py-1.5 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{preset}</button>
          ))}
        </div>
        <CopyDownloadBar text={outcome.data ? JSON.stringify(outcome.data, null, 2) : ''} filename="ipv6-subnet.json" mime="application/json" />
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface space-y-3" data-testid="m43-output">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <MetricCard label="RFC 5952 Compressed" value={outcome.data.compressed} />
            <MetricCard label="Full Expanded" value={outcome.data.expanded} />
            <MetricCard label="Network CIDR" value={outcome.data.cidrNotation} />
            <MetricCard label="Range Start" value={outcome.data.networkAddress} />
            <MetricCard label="Range End" value={outcome.data.lastAddress} />
            <MetricCard label="Address Count (2^n)" value={outcome.data.totalAddresses} />
            <MetricCard label="Address Scope" value={outcome.data.scope} mono={false} />
            <MetricCard label="Solicited-Node Multicast" value={outcome.data.solicitedNodeMulticast} />
            <MetricCard label="Hex 128-bit Integer" value={outcome.data.hexInteger} />
          </div>
          <MetricCard label="128-bit Decimal (BigInt)" value={outcome.data.decimalInteger} />
          <MetricCard label="Reverse DNS (ip6.arpa)" value={outcome.data.reversePtr} />
        </div>
      )}
    </div>
  );
}

export function IpConverterTool() {
  const { setStatusText } = useToolShell();
  const [input, setInput] = useState('192.168.1.1');

  const outcome = useMemo(() => {
    try {
      return { data: convertIpFormats(input), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid IP format' };
    }
  }, [input]);

  useEffect(() => {
    setStatusText(outcome.data ? `Detected ${outcome.data.detectedFormat} · IPv${outcome.data.version}` : outcome.error ?? 'Ready');
  }, [outcome, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px]">
            <label htmlFor="ip-conv-input" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">IPv4 / IPv6 / Integer / Hex / Binary</label>
            <input id="ip-conv-input" type="text" value={input} onChange={(e) => setInput(e.target.value)} className="jk-input font-mono-jk text-sm" />
          </div>
          <CopyDownloadBar text={outcome.data ? JSON.stringify(outcome.data, null, 2) : ''} filename="ip-formats.json" mime="application/json" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['192.168.1.1', '3232235777', '0xC0A80101', '11000000.10101000.00000001.00000001', '2001:db8::1'].map((ex) => (
            <button key={ex} type="button" onClick={() => setInput(ex)} className="px-2 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>{ex}</button>
          ))}
        </div>
      </div>

      {outcome.error && <ErrorCard message={outcome.error} />}
      {outcome.data && (
        <div className="p-4 jk-surface grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="m43-output">
          <MetricCard label="Detected Input Format" value={outcome.data.detectedFormat} mono={false} />
          <MetricCard label="Canonical Address" value={outcome.data.canonical} />
          <MetricCard label="Integer (BigInt / 32-bit)" value={outcome.data.decimal} />
          <MetricCard label="Hexadecimal" value={outcome.data.hex} />
          <MetricCard label="Binary" value={outcome.data.binary} />
          {outcome.data.octal && <MetricCard label="Octal" value={outcome.data.octal} />}
          {outcome.data.expanded && <MetricCard label="Expanded IPv6" value={outcome.data.expanded} />}
          {outcome.data.ipv4Mapped && <MetricCard label="IPv4-Mapped IPv6" value={outcome.data.ipv4Mapped} />}
          <MetricCard label="Reverse DNS PTR" value={outcome.data.reversePtr} />
          <MetricCard label="Scope" value={outcome.data.scope} mono={false} />
        </div>
      )}
    </div>
  );
}

const SAMPLE_CURL = `curl -X POST 'https://api.example.com/v1/projects?env=prod' \\\n  -H 'Authorization: Bearer token_123' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"name":"LeelKit","offline":true}'`;

export function CurlConverterTool({ initialText }: { initialText?: string }) {
  const { setStatusText } = useToolShell();
  const [curlInput, setCurlInput] = useState(SAMPLE_CURL);
  const [target, setTarget] = useState<'fetch' | 'axios' | 'httpie'>('fetch');

  useEffect(() => {
    if (initialText) setCurlInput(initialText);
  }, [initialText]);

  const outcome = useMemo(() => {
    try {
      return { data: convertCurlToTargets(curlInput), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Unable to parse cURL' };
    }
  }, [curlInput]);

  const activeCode = outcome.data ? outcome.data[target] : '';

  useEffect(() => {
    setStatusText(outcome.data ? `Parsed ${outcome.data.parsed.method} ${outcome.data.parsed.url} → ${target.toUpperCase()}` : outcome.error ?? 'Ready');
  }, [outcome, target, setStatusText]);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="p-3 jk-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setCurlInput(SAMPLE_CURL)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-lavender)] text-[#111111] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
            <Play className="w-3.5 h-3.5" aria-hidden="true" /><span>Load Sample</span>
          </button>
          <button type="button" onClick={() => setCurlInput('')} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /><span>Clear</span>
          </button>
        </div>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Target output format">
          {(['fetch', 'axios', 'httpie'] as const).map((tab) => (
            <button key={tab} type="button" role="tab" aria-selected={target === tab} onClick={() => setTarget(tab)} className={`px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${target === tab ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'}`} style={{ borderRadius: 'var(--radius-sm)' }}>
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase" style={{ borderBlockEnd: 'var(--border)' }}>
            <label htmlFor="curl-converter-input">cURL Command</label>
          </div>
          <textarea id="curl-converter-input" value={curlInput} onChange={(e) => setCurlInput(e.target.value)} spellCheck={false} placeholder="Paste a curl command..." className="w-full min-h-[300px] p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] text-[var(--ink)] resize-y focus:outline-none" />
        </div>
        <div className="jk-surface flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
            <span className="font-mono-jk text-xs font-extrabold uppercase">{target} Output</span>
            <CopyDownloadBar text={activeCode} filename={`request-${target}.${target === 'httpie' ? 'sh' : 'js'}`} />
          </div>
          {outcome.error ? <div className="p-3"><ErrorCard message={outcome.error} /></div> : <pre data-testid="m43-output" className="flex-1 min-h-[300px] p-3 font-mono-jk text-xs leading-6 overflow-auto whitespace-pre-wrap break-words">{activeCode}</pre>}
        </div>
      </div>
    </div>
  );
}

const DEFAULT_REQ: ParsedHttpRequest = {
  method: 'POST',
  url: 'https://api.example.com/v1/items',
  headers: [{ key: 'Content-Type', value: 'application/json' }, { key: 'Authorization', value: 'Bearer demo_token' }],
  queryParams: [{ key: 'limit', value: '20' }],
  body: '{\n  "title": "New Task",\n  "priority": "high"\n}',
  bodyType: 'json',
  formFields: [],
  followRedirects: true,
  insecure: false,
  compressed: true,
  warnings: []
};

export function RequestGeneratorOrClientTool({ mode }: { mode: 'curl' | 'fetch' | 'axios' | 'httpie' | 'client' }) {
  const { setStatusText } = useToolShell();
  const [req, setReq] = useState<ParsedHttpRequest>(DEFAULT_REQ);
  const [tsMode, setTsMode] = useState(false);
  const [multiline, setMultiline] = useState(true);
  const [sending, setSending] = useState(false);
  const [responseState, setResponseState] = useState<{ status?: number; statusText?: string; durationMs?: number; body?: string; error?: string } | null>(null);

  const generated = useMemo(() => {
    if (mode === 'curl') return generateCurlSnippet(req, { multiline });
    if (mode === 'fetch') return generateFetchSnippet(req, { typescript: tsMode });
    if (mode === 'axios') return generateAxiosSnippet(req, { typescript: tsMode });
    if (mode === 'httpie') return generateHttpieSnippet(req);
    return generateCurlSnippet(req, { multiline: true });
  }, [mode, req, tsMode, multiline]);

  useEffect(() => {
    setStatusText(
      mode === 'client'
        ? responseState?.status
          ? `HTTP ${responseState.status} ${responseState.statusText ?? ''} (${responseState.durationMs ?? 0} ms)`
          : 'Idle · Zero requests sent until you click Send'
        : `Generated ${mode.toUpperCase()} snippet (${req.method} ${req.url})`
    );
  }, [mode, req.method, req.url, responseState, setStatusText]);

  const handleSend = useCallback(async () => {
    setSending(true);
    setResponseState(null);
    const t0 = performance.now();
    try {
      const targetUrl = new URL(req.url);
      for (const q of req.queryParams) if (q.key.trim()) targetUrl.searchParams.append(q.key, q.value);
      const hdrs = new Headers();
      for (const h of req.headers) if (h.key.trim()) hdrs.set(h.key.trim(), h.value);
      const init: RequestInit = { method: req.method, headers: hdrs, redirect: req.followRedirects ? 'follow' : 'manual' };
      if (!['GET', 'HEAD'].includes(req.method) && req.body) init.body = req.body;
      const res = await fetch(targetUrl.toString(), init);
      const rawText = await res.text();
      let formattedBody = rawText;
      try {
        formattedBody = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // Keep plain text
      }
      setResponseState({ status: res.status, statusText: res.statusText, durationMs: Math.round(performance.now() - t0), body: formattedBody });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setResponseState({ durationMs: Math.round(performance.now() - t0), error: `${msg}. If the target server lacks Access-Control-Allow-Origin headers or your browser is offline, CORS/network policy blocks reading the response.` });
    } finally {
      setSending(false);
    }
  }, [req]);

  const updateList = (field: 'headers' | 'queryParams', idx: number, prop: 'key' | 'value', val: string) => {
    setReq((prev) => ({ ...prev, [field]: prev[field].map((item, i) => (i === idx ? { ...item, [prop]: val } : item)) }));
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {mode === 'client' && (
        <div role="note" data-testid="http-client-cors-notice" className="p-3 bg-[var(--accent-primary)] text-[#111111] jk-surface flex items-start gap-2.5 text-xs font-bold">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Offline &amp; CORS Notice: No network calls run on page load. Clicking <strong>Send</strong> calls browser <code>fetch()</code> directly—target APIs must allow CORS and require connectivity.</span>
        </div>
      )}

      <div className="p-4 jk-surface space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="HTTP method" value={req.method} onChange={(e) => setReq((p) => ({ ...p, method: e.target.value }))} className="jk-select font-mono-jk text-xs">
            {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <input aria-label="Request URL" type="url" value={req.url} onChange={(e) => setReq((p) => ({ ...p, url: e.target.value }))} className="jk-input flex-1 min-w-[240px] font-mono-jk text-xs" placeholder="https://api.example.com/v1/resource" />
          {mode === 'client' && (
            <button type="button" onClick={() => void handleSend()} disabled={sending || !req.url.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50" style={{ borderRadius: 'var(--radius-sm)' }}>
              <Send className="w-3.5 h-3.5" aria-hidden="true" /><span>{sending ? 'Sending...' : 'Send'}</span>
            </button>
          )}
          {(mode === 'fetch' || mode === 'axios') && <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={tsMode} onChange={(e) => setTsMode(e.target.checked)} /><span>TypeScript</span></label>}
          {mode === 'curl' && <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" checked={multiline} onChange={(e) => setMultiline(e.target.checked)} /><span>Multiline</span></label>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['queryParams', 'headers'] as const).map((field) => (
            <div key={field} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-jk text-xs font-extrabold uppercase">{field === 'queryParams' ? 'Query Parameters' : 'Headers'}</span>
                <button type="button" onClick={() => setReq((p) => ({ ...p, [field]: [...p[field], { key: '', value: '' }] }))} className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><Plus className="w-3 h-3" aria-hidden="true" /> Add</button>
              </div>
              {req[field].map((row, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input aria-label={`${field} key ${idx + 1}`} value={row.key} onChange={(e) => updateList(field, idx, 'key', e.target.value)} placeholder="Key" className="jk-input py-1 px-2 font-mono-jk text-xs" />
                  <input aria-label={`${field} value ${idx + 1}`} value={row.value} onChange={(e) => updateList(field, idx, 'value', e.target.value)} placeholder="Value" className="jk-input py-1 px-2 font-mono-jk text-xs" />
                  <button type="button" aria-label={`Remove row ${idx + 1}`} onClick={() => setReq((p) => ({ ...p, [field]: p[field].filter((_, i) => i !== idx) }))} className="p-1.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /></button>
                </div>
              ))}
            </div>
          ))}
        </div>

        {!['GET', 'HEAD'].includes(req.method) && (
          <div>
            <label htmlFor="req-body-editor" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">Request Body</label>
            <textarea id="req-body-editor" value={req.body} onChange={(e) => setReq((p) => ({ ...p, body: e.target.value }))} rows={4} className="jk-input font-mono-jk text-xs" />
          </div>
        )}
      </div>

      <div className="jk-surface overflow-hidden">
        <div className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2" style={{ borderBlockEnd: 'var(--border)' }}>
          <span className="font-mono-jk text-xs font-extrabold uppercase flex items-center gap-1.5"><Globe className="w-3.5 h-3.5" aria-hidden="true" />{mode === 'client' ? 'Response & Exportable cURL' : `${mode.toUpperCase()} Snippet`}</span>
          <CopyDownloadBar text={mode === 'client' && responseState?.body ? responseState.body : generated} filename={mode === 'client' ? 'response.txt' : `${mode}-request.${mode === 'fetch' || mode === 'axios' ? (tsMode ? 'ts' : 'js') : 'sh'}`} />
        </div>
        {mode === 'client' && responseState ? (
          <div className="p-4 space-y-3" data-testid="m43-output">
            {responseState.error ? <ErrorCard message={responseState.error} /> : (
              <>
                <div className="flex flex-wrap items-center gap-2 font-mono-jk text-xs font-bold">
                  <span className="jk-pill jk-pill-mint">{responseState.status} {responseState.statusText}</span>
                  <span>{responseState.durationMs} ms</span>
                </div>
                <pre className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs overflow-auto max-h-[340px]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>{responseState.body || '(Empty body)'}</pre>
              </>
            )}
          </div>
        ) : (
          <pre data-testid="m43-output" className="p-4 font-mono-jk text-xs leading-6 overflow-auto whitespace-pre-wrap">{generated}</pre>
        )}
      </div>
    </div>
  );
}
