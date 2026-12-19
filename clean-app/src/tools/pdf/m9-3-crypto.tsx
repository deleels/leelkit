import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Check, Copy, Download, Eraser, Eye, EyeOff, FilePlus2, KeyRound, Lock,
  Minimize2, Paperclip, ShieldAlert, Unlock
} from 'lucide-react';
import {
  DEFAULT_PDF_PERMISSIONS, addPdfAttachment, changePdfPassword, compressPdf, COMPRESS_PRESET_DEFAULTS,
  downloadBytes, formatBytes, inspectPdfAttachments, inspectPdfMetadata,
  protectPdf, removePdfMetadata, restrictPdf, unlockPdf, warmCompression,
  type CompressPdfResult, type CompressPreset, type PdfAttachmentItem,
  type PdfMetadataSnapshot, type PdfPermissionsOptions
} from '../../engines/pdf-inspect-crypto';
import { useToolShell } from '../../components/shell/ToolShell';
import { EmptyPdfDropPrompt, PdfUploadBar, usePdfInput } from './m9-3-shared';

interface PdfToolProps {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}

const PERM_LABELS: Array<{ key: keyof PdfPermissionsOptions; label: string }> = [
  { key: 'allowPrinting', label: 'Allow Printing' },
  { key: 'allowHighQualityPrint', label: 'High-Res Print' },
  { key: 'allowModifying', label: 'Modify Document' },
  { key: 'allowCopying', label: 'Copy Content' },
  { key: 'allowAnnotating', label: 'Annotations' },
  { key: 'allowFillingForms', label: 'Fill Forms' },
  { key: 'allowExtraction', label: 'Accessibility Extract' },
  { key: 'allowAssembly', label: 'Page Assembly' }
];

const BTN_PRIMARY = 'inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50';
const SM = { borderRadius: 'var(--radius-sm)' } as const;
const deriveName = (fileName: string, suffix: string) => `${(fileName || 'document.pdf').replace(/\.pdf$/i, '')}-${suffix}.pdf`;

function CopyTextButton({ text, label = 'Copy Summary' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
      style={SM}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function PasswordInput({ id, label, value, onChange, placeholder }: {
  id: string; label: string; value: string; onChange: (val: string) => void; placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-bold">{label}</label>
      <div className="flex gap-1.5">
        <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="jk-input text-xs flex-1" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? `Hide ${label}` : `Show ${label}`} className="px-2.5 bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={SM}>
          {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}

function PermissionGrid({ perms, onChange }: { perms: PdfPermissionsOptions; onChange: (next: PdfPermissionsOptions) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {PERM_LABELS.map(({ key, label }) => (
        <label key={key} className="flex items-center gap-2 p-2 bg-[var(--bg-subtle)] text-xs font-bold cursor-pointer select-none" style={{ border: 'var(--border)', ...SM }}>
          <input type="checkbox" checked={perms[key]} onChange={(e) => onChange({ ...perms, [key]: e.target.checked })} className="w-3.5 h-3.5 accent-[#111111]" />
          <span className="truncate">{label}</span>
        </label>
      ))}
    </div>
  );
}

function MetricRow({ items, cols = 'grid-cols-1 sm:grid-cols-3' }: {
  items: ReadonlyArray<{ label: string; value: string; accent?: string }>;
  cols?: string;
}) {
  return (
    <div className={`grid ${cols} gap-3`}>
      {items.map((m) => (
        <div key={m.label} className="p-3 jk-surface" style={m.accent ? { backgroundColor: m.accent, color: '#111111' } : undefined}>
          <div className="text-xs font-bold opacity-75">{m.label}</div>
          <div className="text-sm font-extrabold font-mono-jk truncate mt-0.5">{m.value}</div>
        </div>
      ))}
    </div>
  );
}

function ActionRow({ busy, disabled, busyLabel, label, icon, onRun, copyText }: {
  busy: boolean; disabled?: boolean; busyLabel: string; label: string; icon: ReactNode; onRun: () => void; copyText?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy || disabled} onClick={onRun} className={BTN_PRIMARY} style={SM}>
        {icon}
        <span>{busy ? busyLabel : label}</span>
      </button>
      {copyText && <CopyTextButton text={copyText} />}
    </div>
  );
}

function useAsyncOp(pdf: ReturnType<typeof usePdfInput>) {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(fn: () => Promise<T>, onSuccess: (res: T) => void, fallbackErr: string) => {
    setBusy(true);
    pdf.setError(null);
    try {
      onSuccess(await fn());
    } catch (err) {
      pdf.setError(err instanceof Error ? err.message : fallbackErr);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function CryptoShell({
  pdf, title, sampleVariant = 'report', withEncryptedSample, overrideBytes, onDownload, downloadLabel, children
}: {
  pdf: ReturnType<typeof usePdfInput>;
  title: string;
  sampleVariant?: 'report' | 'deck' | 'metadata' | 'modified';
  withEncryptedSample?: boolean;
  overrideBytes?: Uint8Array | null;
  onDownload?: () => void;
  downloadLabel?: string;
  children: ReactNode;
}) {
  const activeBytes = overrideBytes ?? pdf.bytes;
  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        onLoadSample={() => void pdf.loadSample(sampleVariant)}
        onLoadSampleEncrypted={withEncryptedSample ? () => void pdf.loadSampleEncrypted() : undefined}
        hasPdf={Boolean(activeBytes)}
        fileName={pdf.fileName}
        sizeBytes={activeBytes?.byteLength ?? pdf.sizeBytes}
        onDownload={onDownload}
        downloadLabel={downloadLabel}
      />
      {pdf.error && <div className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface text-xs font-bold">{pdf.error}</div>}
      {!activeBytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample(sampleVariant)}
          onLoadSampleEncrypted={withEncryptedSample ? () => void pdf.loadSampleEncrypted() : undefined}
          title={title}
        />
      ) : children}
    </div>
  );
}

export function PdfProtectTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [userPw, setUserPw] = useState('leelkit');
  const [ownerPw, setOwnerPw] = useState('');
  const [perms, setPerms] = useState<PdfPermissionsOptions>({ ...DEFAULT_PDF_PERMISSIONS });
  const [outBytes, setOutBytes] = useState<Uint8Array | null>(null);

  useEffect(() => { setOutBytes(null); }, [pdf.bytes]);
  const outName = deriveName(pdf.fileName, 'protected');

  return (
    <CryptoShell pdf={pdf} title="Encrypt any PDF locally with RC4 128-bit user & owner passwords" onDownload={outBytes ? () => downloadBytes(outBytes, outName) : undefined} downloadLabel="Download Protected PDF">
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PasswordInput id="protect-user-pw" label="User Open Password (Required)" value={userPw} onChange={setUserPw} placeholder="Password required to open PDF" />
            <PasswordInput id="protect-owner-pw" label="Owner Permissions Password (Optional)" value={ownerPw} onChange={setOwnerPw} placeholder="Optional owner password" />
          </div>
          <PermissionGrid perms={perms} onChange={setPerms} />
          <ActionRow
            busy={busy}
            disabled={!userPw}
            busyLabel="Encrypting..."
            label="Encrypt & Protect PDF"
            icon={<Lock className="w-3.5 h-3.5" />}
            onRun={() => void run(() => protectPdf(pdf.bytes!, userPw, { ownerPassword: ownerPw || undefined, permissions: perms }), (res) => { setOutBytes(res); setStatusText(`Protected ${pdf.fileName} (${formatBytes(res.byteLength)})`); }, 'Encryption failed.')}
            copyText={outBytes ? `File: ${outName}\nEncryption: RC4 128-bit\nInput: ${formatBytes(pdf.sizeBytes)}\nOutput: ${formatBytes(outBytes.byteLength)}` : undefined}
          />
        </div>
        {outBytes && (
          <MetricRow
            cols="grid-cols-2 sm:grid-cols-4"
            items={[
              { label: 'Status', value: 'Encrypted (RC4-128)', accent: 'var(--accent-success)' },
              { label: 'Original Size', value: formatBytes(pdf.sizeBytes) },
              { label: 'Protected Size', value: formatBytes(outBytes.byteLength) },
              { label: 'Permissions', value: `${PERM_LABELS.filter((p) => perms[p.key]).length} / 8 Allowed` }
            ]}
          />
        )}
      </div>
    </CryptoShell>
  );
}

export function PdfRestrictTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [ownerPw, setOwnerPw] = useState('leelkit-owner');
  const [perms, setPerms] = useState<PdfPermissionsOptions>({
    ...DEFAULT_PDF_PERMISSIONS, allowModifying: false, allowCopying: false, allowAnnotating: false, allowAssembly: false
  });
  const [outBytes, setOutBytes] = useState<Uint8Array | null>(null);

  useEffect(() => { setOutBytes(null); }, [pdf.bytes]);
  const applyPreset = (mode: 'readonly' | 'printonly' | 'formsonly') => {
    const base: PdfPermissionsOptions = { allowPrinting: false, allowHighQualityPrint: false, allowModifying: false, allowCopying: false, allowAnnotating: false, allowFillingForms: false, allowExtraction: false, allowAssembly: false };
    setPerms(mode === 'readonly' ? { ...base, allowExtraction: true } : mode === 'printonly' ? { ...base, allowPrinting: true, allowHighQualityPrint: true } : { ...base, allowFillingForms: true, allowPrinting: true });
  };
  const outName = deriveName(pdf.fileName, 'restricted');
  const allowedList = PERM_LABELS.filter((p) => perms[p.key]).map((p) => p.label);

  return (
    <CryptoShell pdf={pdf} title="Lock down printing, copying, or editing permissions with an owner password" onDownload={outBytes ? () => downloadBytes(outBytes, outName) : undefined} downloadLabel="Download Restricted PDF">
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <PasswordInput id="restrict-owner-pw" label="Owner Password (Required to Change Permissions)" value={ownerPw} onChange={setOwnerPw} placeholder="Enter owner password" />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold">Presets:</span>
            {([['readonly', 'Read-Only'], ['printonly', 'Print Only'], ['formsonly', 'Forms + Print']] as const).map(([id, text]) => (
              <button key={id} type="button" onClick={() => applyPreset(id)} className="px-2.5 py-1 text-xs font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer" style={SM}>{text}</button>
            ))}
          </div>
          <PermissionGrid perms={perms} onChange={setPerms} />
          <ActionRow
            busy={busy}
            disabled={!ownerPw}
            busyLabel="Applying..."
            label="Apply Restrictions"
            icon={<ShieldAlert className="w-3.5 h-3.5" />}
            onRun={() => void run(() => restrictPdf(pdf.bytes!, ownerPw, perms), (res) => { setOutBytes(res); setStatusText(`Restricted permissions on ${pdf.fileName}`); }, 'Failed to restrict PDF.')}
            copyText={outBytes ? `File: ${outName}\nOpen Password: None\nAllowed: ${allowedList.join(', ') || 'None'}` : undefined}
          />
        </div>
        {outBytes && (
          <MetricRow items={[
            { label: 'Open Access', value: 'No Open Password', accent: 'var(--accent-success)' },
            { label: 'Allowed Actions', value: `${allowedList.length} / 8` },
            { label: 'Output Size', value: formatBytes(outBytes.byteLength) }
          ]} />
        )}
      </div>
    </CryptoShell>
  );
}

export function PdfUnlockTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [password, setPassword] = useState('leelkit');
  const [scale, setScale] = useState(2);
  const [result, setResult] = useState<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number } | null>(null);

  useEffect(() => { setResult(null); }, [pdf.bytes]);
  const outName = deriveName(pdf.fileName, 'unlocked');

  return (
    <CryptoShell pdf={pdf} withEncryptedSample title="Unlock a password-protected PDF locally in browser memory" onDownload={result ? () => downloadBytes(result.bytes, outName) : undefined} downloadLabel="Download Unlocked PDF">
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3">
            <PasswordInput id="unlock-pw" label="PDF Password (Sample encrypted: leelkit)" value={password} onChange={setPassword} placeholder="User or owner password" />
            <div className="space-y-1">
              <label htmlFor="unlock-scale" className="block text-xs font-bold">Decrypt Render Scale</label>
              <select id="unlock-scale" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="jk-select w-full">
                <option value={1}>1x (Fast / 72 DPI)</option>
                <option value={1.5}>1.5x (Balanced)</option>
                <option value={2}>2x (Sharp / 144 DPI)</option>
              </select>
            </div>
          </div>
          <ActionRow
            busy={busy}
            busyLabel="Unlocking..."
            label="Unlock PDF"
            icon={<Unlock className="w-3.5 h-3.5" />}
            onRun={() => void run(() => unlockPdf(pdf.bytes!, password, { scale }), (res) => { setResult(res); setStatusText(`Unlocked ${pdf.fileName} (${res.pageCount} pages)`); }, 'Unable to unlock PDF.')}
            copyText={result ? `File: ${outName}\nWas Encrypted: ${result.wasEncrypted}\nPages: ${result.pageCount}\nOutput: ${formatBytes(result.bytes.byteLength)}` : undefined}
          />
        </div>
        {result && (
          <MetricRow items={[
            { label: 'Encryption State', value: result.wasEncrypted ? 'Decrypted & Unlocked' : 'Already Unencrypted', accent: 'var(--accent-success)' },
            { label: 'Pages', value: String(result.pageCount) },
            { label: 'Unlocked Size', value: formatBytes(result.bytes.byteLength) }
          ]} />
        )}
      </div>
    </CryptoShell>
  );
}

export function PdfChangePasswordTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [oldPw, setOldPw] = useState('leelkit');
  const [newUserPw, setNewUserPw] = useState('new-secret-2026');
  const [newOwnerPw, setNewOwnerPw] = useState('');
  const [perms, setPerms] = useState<PdfPermissionsOptions>({ ...DEFAULT_PDF_PERMISSIONS });
  const [result, setResult] = useState<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number } | null>(null);

  useEffect(() => { setResult(null); }, [pdf.bytes]);
  const outName = deriveName(pdf.fileName, 'reprotected');

  return (
    <CryptoShell pdf={pdf} withEncryptedSample title="Replace or add user & owner passwords on any PDF locally" onDownload={result ? () => downloadBytes(result.bytes, outName) : undefined} downloadLabel="Download Re-encrypted PDF">
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <PasswordInput id="chg-old-pw" label="Current Password" value={oldPw} onChange={setOldPw} placeholder="leelkit" />
            <PasswordInput id="chg-new-user" label="New User Password" value={newUserPw} onChange={setNewUserPw} placeholder="New open password" />
            <PasswordInput id="chg-new-owner" label="New Owner Password" value={newOwnerPw} onChange={setNewOwnerPw} placeholder="Optional" />
          </div>
          <PermissionGrid perms={perms} onChange={setPerms} />
          <ActionRow
            busy={busy}
            disabled={!newUserPw && !newOwnerPw}
            busyLabel="Re-encrypting..."
            label="Change Password"
            icon={<KeyRound className="w-3.5 h-3.5" />}
            onRun={() => void run(() => changePdfPassword(pdf.bytes!, { oldPassword: oldPw, newUserPassword: newUserPw, newOwnerPassword: newOwnerPw || undefined, permissions: perms }), (res) => { setResult(res); setStatusText(`Updated password on ${pdf.fileName} (${res.pageCount} pages)`); }, 'Failed to change password.')}
            copyText={result ? `File: ${outName}\nPages: ${result.pageCount}\nWas Encrypted: ${result.wasEncrypted}\nOutput: ${formatBytes(result.bytes.byteLength)}` : undefined}
          />
        </div>
        {result && (
          <MetricRow items={[
            { label: 'Status', value: 'Password Updated', accent: 'var(--accent-success)' },
            { label: 'Pages', value: String(result.pageCount) },
            { label: 'Output Size', value: formatBytes(result.bytes.byteLength) }
          ]} />
        )}
      </div>
    </CryptoShell>
  );
}

const COMPRESS_PRESETS: ReadonlyArray<readonly [CompressPreset, string, string]> = [
  ['ebook', 'Recommended', 'Keeps images up to 300 DPI and picks each image\'s JPEG quality to meet a fixed quality target. Recodes black-and-white scans as JBIG2 and subsets fonts. Text stays selectable.'],
  ['screen', 'Strong', 'Shrinks images to 100 DPI with a lower quality target. Best for sharing on screen.'],
  ['lossless', 'Lossless', 'Every page looks exactly the same. Subsets fonts, recodes scans and PNG-style images without loss, and rewrites the file compactly.'],
  ['flatten', 'Flatten pages', 'Turns each page into one image. Smallest for scans, but text is no longer selectable.']
];

const STAGE_LABELS: Record<string, string> = {
  reading: 'Reading the PDF...',
  fonts: 'Subsetting fonts...',
  content: 'Optimizing page content...',
  writing: 'Writing the compressed file...'
};

function progressLabel(stage: string | undefined, unit: string, done: number, total: number): string {
  if (stage === 'writing' && total > 1) return `Writing the compressed file, stream ${done} of ${total}...`;
  if (stage === 'scans') return `Compressing black-and-white images, ${done} of ${total} done...`;
  if (stage && STAGE_LABELS[stage]) return STAGE_LABELS[stage];
  return `Compressing ${unit} ${done} of ${total}...`;
}

export function PdfCompressTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [preset, setPreset] = useState<CompressPreset>('ebook');
  const [dpi, setDpi] = useState(COMPRESS_PRESET_DEFAULTS.ebook.dpi);
  // null = Auto: the engine picks each image's JPEG quality from a target PSNR.
  const [quality, setQuality] = useState<number | null>(null);
  const [pruneMetadata, setPruneMetadata] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<CompressPdfResult | null>(null);

  useEffect(warmCompression, []);
  useEffect(() => { setResult(null); }, [pdf.bytes]);
  const selectPreset = (next: CompressPreset) => {
    setPreset(next);
    if (next !== 'lossless') {
      setDpi(COMPRESS_PRESET_DEFAULTS[next].dpi);
      setQuality(next === 'flatten' ? COMPRESS_PRESET_DEFAULTS.flatten.jpegQuality : null);
    }
  };
  const outName = deriveName(pdf.fileName, 'compressed');
  const unit = preset === 'flatten' ? 'page' : 'image';
  const presetHint = COMPRESS_PRESETS.find(([id]) => id === preset)?.[2];

  const summary = (res: CompressPdfResult) => {
    const lowDpi = res.imagesFound && res.imagesAtTarget && res.imagesAtTarget / res.imagesFound >= 0.5 && res.savingsPct < 25;
    const hint = !lowDpi
      ? ''
      : res.mode === 'ebook'
        ? ` Most images are already at ${dpi} DPI or lower, so they can only be re-encoded. Try Strong for a much smaller file.`
        : ` Most images are already at ${dpi} DPI or lower. Lower the Target DPI or JPEG Quality for a smaller file.`;
    if (res.keptOriginal) return `${pdf.fileName} is already as small as this preset can make it. The original file is kept.${hint}`;
    const images = res.imagesFound !== undefined ? ` Shrank ${res.imagesRecompressed} of ${res.imagesFound} images.` : '';
    const s = res.skipped ?? {};
    const labels: Array<[number | undefined, string]> = [
      [s.bilevel, 'black-and-white (already compact)'],
      [s.small, 'small'],
      [s.notSmaller, 'already well compressed'],
      [s.colorKey, 'with special transparency'],
      [s.unsupported, 'in a format this tool cannot shrink'],
      [s.failed, 'could not be read']
    ];
    const left = labels.filter(([n]) => n).map(([n, label]) => `${n} ${label}`);
    const leftText = left.length ? ` Left as is: ${left.join(', ')}.` : '';
    return `Compressed ${pdf.fileName}: ${res.savingsPct}% smaller.${images}${leftText}${hint}`;
  };

  return (
    <CryptoShell pdf={pdf} title="Compress PDFs by shrinking embedded images while keeping text and vectors" onDownload={result ? () => downloadBytes(result.bytes, outName) : undefined} downloadLabel="Download Compressed PDF">
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="flex flex-wrap gap-2">
            {COMPRESS_PRESETS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => selectPreset(id)} aria-pressed={preset === id} className={`px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer ${preset === id ? 'bg-[var(--ink)] text-white' : 'bg-[var(--bg-subtle)]'}`} style={SM}>
                {label}
              </button>
            ))}
          </div>
          {presetHint && <p className="text-xs text-[var(--ink-muted)]">{presetHint}</p>}
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={pruneMetadata} onChange={(e) => setPruneMetadata(e.target.checked)} className="w-4 h-4 accent-[#111111]" />
            <span>Remove XMP metadata</span>
          </label>
          {preset === 'lossless' ? null : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-bold">
                <div className="flex justify-between font-mono-jk"><span>Target DPI</span><span>{dpi} DPI</span></div>
                <input type="range" min={48} max={300} step={6} value={dpi} onChange={(e) => setDpi(Number(e.target.value))} className="w-full accent-[#111111]" />
              </label>
              <label className="space-y-1 text-xs font-bold">
                <div className="flex justify-between font-mono-jk">
                  <span>JPEG Quality</span>
                  <span>
                    {quality === null ? 'Auto' : `${Math.round(quality * 100)}%`}
                    {quality !== null && preset !== 'flatten' && (
                      <button type="button" onClick={() => setQuality(null)} className="ml-2 underline cursor-pointer">Auto</button>
                    )}
                  </span>
                </div>
                <input type="range" min={0.1} max={0.95} step={0.05} value={quality ?? COMPRESS_PRESET_DEFAULTS[preset].jpegQuality} onChange={(e) => setQuality(Number(e.target.value))} aria-label="JPEG quality" className="w-full accent-[#111111]" />
              </label>
            </div>
          )}
          <ActionRow
            busy={busy}
            busyLabel={progress || 'Compressing...'}
            label="Compress PDF"
            icon={<Minimize2 className="w-3.5 h-3.5" />}
            onRun={() => {
              setProgress('');
              setResult(null);
              void run(
                () => compressPdf(pdf.bytes!, preset, {
                  dpi,
                  jpegQuality: quality ?? undefined,
                  cleanup: { metadata: pruneMetadata },
                  onProgress: (done, total, stage) => setProgress(progressLabel(stage, unit, done, total))
                }),
                (res) => { setResult(res); setProgress(''); setStatusText(summary(res)); },
                'Compression failed.'
              );
            }}
            copyText={result ? `Mode: ${result.mode}\nOriginal: ${formatBytes(result.originalBytes)}\nCompressed: ${formatBytes(result.compressedBytes)}\nSavings: ${result.savingsPct}%` : undefined}
          />
        </div>
        {result && (
          <>
            <MetricRow
              cols="grid-cols-2 sm:grid-cols-4"
              items={[
                { label: 'Original', value: formatBytes(result.originalBytes) },
                { label: 'Compressed', value: formatBytes(result.compressedBytes) },
                { label: 'Size Delta', value: `${result.savingsPct > 0 ? '-' : ''}${Math.abs(result.savingsPct)}%`, accent: result.savingsPct > 0 ? 'var(--accent-success)' : 'var(--accent-info)' },
                { label: result.imagesFound !== undefined ? 'Images Shrunk' : 'Pages', value: result.imagesFound !== undefined ? `${result.imagesRecompressed} / ${result.imagesFound}` : String(result.pageCount) }
              ]}
            />
            <p className="text-xs font-bold" data-testid="pdf-compress-summary">{summary(result)}</p>
          </>
        )}
      </div>
    </CryptoShell>
  );
}

export function PdfRemoveMetadataTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [currentMeta, setCurrentMeta] = useState<PdfMetadataSnapshot | null>(null);
  const [cleanResult, setCleanResult] = useState<{ bytes: Uint8Array; before: PdfMetadataSnapshot; after: PdfMetadataSnapshot; removedFields: string[] } | null>(null);

  useEffect(() => {
    setCleanResult(null);
    if (!pdf.bytes) { setCurrentMeta(null); return; }
    void inspectPdfMetadata(pdf.bytes)
      .then((snap) => { setCurrentMeta(snap); setStatusText(`Inspected metadata (${snap.infoEntryCount} Info fields)`); })
      .catch((err) => pdf.setError(err instanceof Error ? err.message : 'Failed to inspect metadata.'));
  }, [pdf.bytes, pdf.setError, setStatusText]);

  const outName = deriveName(pdf.fileName, 'clean');
  const displayMeta = cleanResult ? cleanResult.after : currentMeta;

  return (
    <CryptoShell pdf={pdf} sampleVariant="metadata" title="Strip Info dictionary & XMP XML metadata streams from any PDF" onDownload={cleanResult ? () => downloadBytes(cleanResult.bytes, outName) : undefined} downloadLabel="Download Cleaned PDF">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-[var(--surface)] jk-surface">
          <ActionRow
            busy={busy}
            busyLabel="Stripping..."
            label="Remove All Metadata"
            icon={<Eraser className="w-3.5 h-3.5" />}
            onRun={() => void run(() => removePdfMetadata(pdf.bytes!), (res) => { setCleanResult(res); setCurrentMeta(res.after); setStatusText(`Removed ${res.removedFields.length} metadata field(s)`); }, 'Failed to strip metadata.')}
            copyText={cleanResult ? JSON.stringify({ removedFields: cleanResult.removedFields, before: cleanResult.before, after: cleanResult.after }, null, 2) : undefined}
          />
          {cleanResult && <span className="jk-pill jk-pill-mint">Stripped {cleanResult.removedFields.length} field(s) · {formatBytes(cleanResult.bytes.byteLength)}</span>}
        </div>
        {displayMeta && (
          <MetricRow
            cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            items={[
              { label: 'Title', value: displayMeta.title || '— (Empty)' },
              { label: 'Author', value: displayMeta.author || '— (Empty)' },
              { label: 'Subject', value: displayMeta.subject || '— (Empty)' },
              { label: 'Keywords', value: displayMeta.keywords || '— (Empty)' },
              { label: 'Creator', value: displayMeta.creator || '— (Empty)' },
              { label: 'Producer', value: displayMeta.producer || '— (Empty)' },
              { label: 'Created', value: displayMeta.creationDate || '— (Empty)' },
              { label: 'Modified', value: displayMeta.modificationDate || '— (Empty)' },
              { label: 'XMP Stream', value: displayMeta.hasXmpMetadata ? `${displayMeta.xmpBytes} B` : 'None' }
            ]}
          />
        )}
      </div>
    </CryptoShell>
  );
}

export function PdfAttachmentsTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [workingBytes, setWorkingBytes] = useState<Uint8Array | null>(null);
  const [items, setItems] = useState<PdfAttachmentItem[]>([]);
  const [attachDesc, setAttachDesc] = useState('');

  const refreshAttachments = useCallback(async (bytes: Uint8Array) => {
    try {
      const found = await inspectPdfAttachments(bytes);
      setItems(found);
      setStatusText(`Found ${found.length} embedded attachment(s)`);
    } catch (err) {
      pdf.setError(err instanceof Error ? err.message : 'Unable to inspect attachments.');
    }
  }, [pdf, setStatusText]);

  useEffect(() => {
    setWorkingBytes(pdf.bytes);
    if (pdf.bytes) void refreshAttachments(pdf.bytes);
    else setItems([]);
  }, [pdf.bytes, refreshAttachments]);

  const outName = deriveName(pdf.fileName, 'attachments');
  return (
    <CryptoShell pdf={pdf} overrideBytes={workingBytes} title="Inspect, extract, or embed files inside a PDF's /EmbeddedFiles tree" onDownload={workingBytes ? () => downloadBytes(workingBytes, outName) : undefined} downloadLabel="Download PDF">
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface flex flex-wrap items-end justify-between gap-3">
          <div className="flex-1 min-w-[220px] space-y-1">
            <label htmlFor="attach-desc" className="block text-xs font-bold">Embed New Attachment (Optional Description)</label>
            <input id="attach-desc" type="text" value={attachDesc} onChange={(e) => setAttachDesc(e.target.value)} placeholder="e.g. Supporting CSV dataset" className="jk-input text-xs" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className={BTN_PRIMARY} style={SM}>
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{busy ? 'Embedding...' : 'Attach File to PDF'}</span>
              <input type="file" className="hidden" disabled={busy} onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && workingBytes) void run(async () => addPdfAttachment(workingBytes, f.name, new Uint8Array(await f.arrayBuffer()), { mimeType: f.type || 'application/octet-stream', description: attachDesc.trim() }), async (updated) => { setWorkingBytes(updated); setAttachDesc(''); await refreshAttachments(updated); }, 'Failed to embed attachment.');
                e.target.value = '';
              }} />
            </label>
            <CopyTextButton label="Copy Manifest" text={JSON.stringify(items.map(({ name, mimeType, sizeBytes, description }) => ({ name, mimeType, sizeBytes, description })), null, 2)} />
          </div>
        </div>
        {items.length === 0 ? (
          <div className="p-6 text-center bg-[var(--bg-subtle)] jk-surface text-xs font-bold">No embedded files found in this PDF. Use "Attach File to PDF" above to embed one.</div>
        ) : (
          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={`${item.name}-${idx}`} className="p-3 bg-[var(--surface)] jk-surface flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Paperclip className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate">{item.name}</div>
                    <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{item.mimeType} · {formatBytes(item.sizeBytes)}{item.description ? ` · ${item.description}` : ''}</div>
                  </div>
                </div>
                <button type="button" onClick={() => downloadBytes(item.bytes, item.name, item.mimeType)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--ink)] text-white jk-tactile-sm cursor-pointer" style={SM}>
                  <Download className="w-3.5 h-3.5" /><span>Extract</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </CryptoShell>
  );
}
