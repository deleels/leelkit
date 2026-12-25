import { useEffect, useState, type ReactNode } from 'react';
import {
  Check,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Minimize2,
  ShieldAlert,
  Unlock
} from 'lucide-react';
import {
  DEFAULT_PDF_PERMISSIONS,
  changePdfPassword,
  compressPdf,
  COMPRESS_PRESET_DEFAULTS,
  formatBytes,
  protectPdf,
  restrictPdf,
  unlockPdf,
  warmCompression,
  type CompressPdfResult,
  type CompressPreset,
  type PdfPermissionsOptions
} from '../../engines/pdf-inspect-crypto';
import { inspectPdfMetadata, removePdfMetadata, type PdfMetadataSnapshot } from '../../engines/pdf-metadata';
import { useToolShell } from '../../components/shell/ToolShell';
import { SizeChart } from '../../components/shell/SizeChart';
import { EmptyPdfDropPrompt, PdfUploadBar, usePdfInput } from './compress-protect-shared';
import { useOfferResult } from '../../state/tool-result';
import { tx } from '../../i18n/ui';
import { saveFile } from '../../state/save-file';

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

const BTN_PRIMARY = 'inline-flex items-center gap-1.5 px-4 py-2 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50';
const SM = { borderRadius: 'var(--radius-sm)' } as const;
const deriveName = (fileName: string, suffix: string) => `${(fileName || 'document.pdf').replace(/\.pdf$/i, '')}-${suffix}.pdf`;

function CopyTextButton({ text, label = 'Copy Summary' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? tx('Copied') : tx(label)}
      title={copied ? tx('Copied') : tx(label)}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-medium bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
      style={SM}
    >
      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
    </button>
  );
}

function PasswordInput({ id, label, value, onChange, placeholder }: {
  id: string; label: string; value: string; onChange: (val: string) => void; placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-medium">{tx(label)}</label>
      <div className="flex gap-1.5">
        <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="jk-input text-xs flex-1" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? tx('Hide {label}', { label }) : tx('Show {label}', { label })} className="px-2.5 bg-white jk-tactile-sm cursor-pointer" style={SM}>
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
        <label key={key} className="flex items-center gap-2 p-2 bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer select-none" style={{ border: 'var(--border)', ...SM }}>
          <input type="checkbox" checked={perms[key]} onChange={(e) => onChange({ ...perms, [key]: e.target.checked })} className="w-3.5 h-3.5 accent-[var(--accent)]" />
          <span className="truncate">{tx(label)}</span>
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
          <div className="text-xs font-medium opacity-75">{tx(m.label)}</div>
          <div className="text-sm font-semibold truncate mt-0.5">{m.value}</div>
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
        <span>{busy ? tx(busyLabel) : tx(label)}</span>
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
  pdf, sampleVariant = 'report', onEncryptedSample, overrideBytes, onDownload, downloadLabel, children
}: {
  pdf: ReturnType<typeof usePdfInput>;
  sampleVariant?: 'report' | 'deck' | 'metadata' | 'modified';
  onEncryptedSample?: () => void;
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
        hasPdf={Boolean(activeBytes)}
        fileName={pdf.fileName}
        sizeBytes={activeBytes?.byteLength ?? pdf.sizeBytes}
        onDownload={onDownload}
        downloadLabel={tx(downloadLabel)}
      />
      {pdf.error && <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] jk-surface text-xs font-medium">{pdf.error}</div>}
      {!activeBytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={() => void pdf.loadSample(sampleVariant)}
          onLoadSampleEncrypted={onEncryptedSample ? () => { onEncryptedSample(); void pdf.loadSampleEncrypted(); } : undefined}
        />
      ) : children}
    </div>
  );
}

export function PdfProtectTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [userPw, setUserPw] = useState('');
  const [ownerPw, setOwnerPw] = useState('');
  const [perms, setPerms] = useState<PdfPermissionsOptions>({ ...DEFAULT_PDF_PERMISSIONS });
  const [outBytes, setOutBytes] = useState<Uint8Array | null>(null);

  useEffect(() => { setOutBytes(null); }, [pdf.bytes]);
  const outName = deriveName(pdf.fileName, 'protected');

  return (
    <CryptoShell pdf={pdf} onDownload={outBytes ? () => saveFile(outBytes, outName) : undefined} downloadLabel={tx('Download Protected PDF')}>
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PasswordInput id="protect-user-pw" label={tx('User Open Password (Required)')} value={userPw} onChange={setUserPw} placeholder={tx('Password required to open PDF')} />
            <PasswordInput id="protect-owner-pw" label={tx('Owner Permissions Password (Optional)')} value={ownerPw} onChange={setOwnerPw} placeholder={tx('Optional owner password')} />
          </div>
          <PermissionGrid perms={perms} onChange={setPerms} />
          <ActionRow
            busy={busy}
            disabled={!userPw}
            busyLabel={tx('Encrypting...')}
            label={tx('Encrypt & Protect PDF')}
            icon={<Lock className="w-3.5 h-3.5" />}
            onRun={() => void run(() => protectPdf(pdf.bytes!, userPw, { ownerPassword: ownerPw || undefined, permissions: perms }), (res) => { setOutBytes(res); setStatusText(tx('Protected {fileName} ({v2})', { fileName: pdf.fileName, v2: formatBytes(res.byteLength) })); }, tx('Encryption failed.'))}
            copyText={outBytes ? `File: ${outName}\nEncryption: RC4 128-bit\nInput: ${formatBytes(pdf.sizeBytes)}\nOutput: ${formatBytes(outBytes.byteLength)}` : undefined}
          />
        </div>
        {outBytes && (
          <MetricRow
            cols="grid-cols-2 sm:grid-cols-4"
            items={[
              { label: tx('Status'), value: tx('Encrypted (RC4-128)'), accent: 'var(--accent-success)' },
              { label: tx('Original Size'), value: formatBytes(pdf.sizeBytes) },
              { label: tx('Protected Size'), value: formatBytes(outBytes.byteLength) },
              { label: tx('Permissions'), value: tx('{length} / 8 Allowed', { length: PERM_LABELS.filter((p) => perms[p.key]).length }) }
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
  const [ownerPw, setOwnerPw] = useState('');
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
    <CryptoShell pdf={pdf} onDownload={outBytes ? () => saveFile(outBytes, outName) : undefined} downloadLabel={tx('Download Restricted PDF')}>
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <PasswordInput id="restrict-owner-pw" label={tx('Owner Password (Required to Change Permissions)')} value={ownerPw} onChange={setOwnerPw} placeholder={tx('Enter owner password')} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium">{tx('Presets:')}</span>
            {([['readonly', tx('Read-Only')], ['printonly', tx('Print Only')], ['formsonly', tx('Forms + Print')]] as const).map(([id, text]) => (
              <button key={id} type="button" onClick={() => applyPreset(id)} className="px-2.5 py-1 text-[0.8125rem] font-medium bg-white jk-tactile-sm cursor-pointer" style={SM}>{text}</button>
            ))}
          </div>
          <PermissionGrid perms={perms} onChange={setPerms} />
          <ActionRow
            busy={busy}
            disabled={!ownerPw}
            busyLabel={tx('Applying...')}
            label={tx('Apply Restrictions')}
            icon={<ShieldAlert className="w-3.5 h-3.5" />}
            onRun={() => void run(() => restrictPdf(pdf.bytes!, ownerPw, perms), (res) => { setOutBytes(res); setStatusText(tx('Restricted permissions on {fileName}', { fileName: pdf.fileName })); }, tx('Failed to restrict PDF.'))}
            copyText={outBytes ? `File: ${outName}\nOpen Password: None\nAllowed: ${allowedList.join(', ') || 'None'}` : undefined}
          />
        </div>
        {outBytes && (
          <MetricRow items={[
            { label: tx('Open Access'), value: tx('No Open Password'), accent: 'var(--accent-success)' },
            { label: tx('Allowed Actions'), value: `${allowedList.length} / 8` },
            { label: tx('Output Size'), value: formatBytes(outBytes.byteLength) }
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
  const [password, setPassword] = useState('');
  const [scale, setScale] = useState(2);
  const [result, setResult] = useState<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number } | null>(null);

  useEffect(() => { setResult(null); }, [pdf.bytes]);
  const outName = deriveName(pdf.fileName, 'unlocked');
  useOfferResult(result?.bytes, outName, 'application/pdf');

  return (
    <CryptoShell pdf={pdf} onEncryptedSample={() => setPassword('leelkit')} onDownload={result ? () => saveFile(result.bytes, outName) : undefined} downloadLabel={tx('Download Unlocked PDF')}>
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3">
            <PasswordInput id="unlock-pw" label={tx('PDF Password (Sample encrypted: leelkit)')} value={password} onChange={setPassword} placeholder={tx('User or owner password')} />
            <div className="space-y-1">
              <label htmlFor="unlock-scale" className="block text-xs font-medium">{tx('Decrypt Render Scale')}</label>
              <select id="unlock-scale" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="jk-select w-full">
                <option value={1}>{tx('1x (Fast / 72 DPI)')}</option>
                <option value={1.5}>{tx('1.5x (Balanced)')}</option>
                <option value={2}>{tx('2x (Sharp / 144 DPI)')}</option>
              </select>
            </div>
          </div>
          <ActionRow
            busy={busy}
            busyLabel={tx('Unlocking...')}
            label={tx('Unlock PDF')}
            icon={<Unlock className="w-3.5 h-3.5" />}
            onRun={() => void run(() => unlockPdf(pdf.bytes!, password, { scale }), (res) => { setResult(res); setStatusText(tx('Unlocked {fileName} ({pageCount} pages)', { fileName: pdf.fileName, pageCount: res.pageCount })); }, tx('Unable to unlock PDF.'))}
            copyText={result ? `File: ${outName}\nWas Encrypted: ${result.wasEncrypted}\nPages: ${result.pageCount}\nOutput: ${formatBytes(result.bytes.byteLength)}` : undefined}
          />
        </div>
        {result && (
          <MetricRow items={[
            { label: tx('Encryption State'), value: result.wasEncrypted ? tx('Decrypted & Unlocked') : tx('Already Unencrypted'), accent: 'var(--accent-success)' },
            { label: tx('Pages'), value: String(result.pageCount) },
            { label: tx('Unlocked Size'), value: formatBytes(result.bytes.byteLength) }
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
  const [oldPw, setOldPw] = useState('');
  const [newUserPw, setNewUserPw] = useState('');
  const [newOwnerPw, setNewOwnerPw] = useState('');
  const [perms, setPerms] = useState<PdfPermissionsOptions>({ ...DEFAULT_PDF_PERMISSIONS });
  const [result, setResult] = useState<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number } | null>(null);

  useEffect(() => { setResult(null); }, [pdf.bytes]);
  const outName = deriveName(pdf.fileName, 'reprotected');

  return (
    <CryptoShell pdf={pdf} onEncryptedSample={() => setOldPw('leelkit')} onDownload={result ? () => saveFile(result.bytes, outName) : undefined} downloadLabel={tx('Download Re-encrypted PDF')}>
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <PasswordInput id="chg-old-pw" label={tx('Current Password')} value={oldPw} onChange={setOldPw} placeholder={tx('User or owner password')} />
            <PasswordInput id="chg-new-user" label={tx('New User Password')} value={newUserPw} onChange={setNewUserPw} placeholder={tx('New open password')} />
            <PasswordInput id="chg-new-owner" label={tx('New Owner Password')} value={newOwnerPw} onChange={setNewOwnerPw} placeholder={tx('Optional')} />
          </div>
          <PermissionGrid perms={perms} onChange={setPerms} />
          <ActionRow
            busy={busy}
            disabled={!newUserPw}
            busyLabel={tx('Re-encrypting...')}
            label={tx('Change Password')}
            icon={<KeyRound className="w-3.5 h-3.5" />}
            onRun={() => void run(() => changePdfPassword(pdf.bytes!, { oldPassword: oldPw, newUserPassword: newUserPw, newOwnerPassword: newOwnerPw || undefined, permissions: perms }), (res) => { setResult(res); setStatusText(tx('Updated password on {fileName} ({pageCount} pages)', { fileName: pdf.fileName, pageCount: res.pageCount })); }, tx('Failed to change password.'))}
            copyText={result ? `File: ${outName}\nPages: ${result.pageCount}\nWas Encrypted: ${result.wasEncrypted}\nOutput: ${formatBytes(result.bytes.byteLength)}` : undefined}
          />
        </div>
        {result && (
          <MetricRow items={[
            { label: tx('Status'), value: tx('Password Updated'), accent: 'var(--accent-success)' },
            { label: tx('Pages'), value: String(result.pageCount) },
            { label: tx('Output Size'), value: formatBytes(result.bytes.byteLength) }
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
  if (stage === 'writing' && total > 1) return tx('Writing the compressed file, stream {done} of {total}...', { done, total });
  if (stage === 'scans') return tx('Compressing black-and-white images, {done} of {total} done...', { done, total });
  if (stage && STAGE_LABELS[stage]) return tx(STAGE_LABELS[stage]);
  return tx('Compressing {unit} {done} of {total}...', { unit, done, total });
}

export function PdfCompressTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { busy, run } = useAsyncOp(pdf);
  const [preset, setPreset] = useState<CompressPreset>('ebook');
  const [dpi, setDpi] = useState(COMPRESS_PRESET_DEFAULTS.ebook.dpi);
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
  useOfferResult(result?.bytes, outName, 'application/pdf');
  const unit = preset === 'flatten' ? tx('page') : tx('image');
  const presetHint = COMPRESS_PRESETS.find(([id]) => id === preset)?.[2];

  const summary = (res: CompressPdfResult) => {
    const lowDpi = res.imagesFound && res.imagesAtTarget && res.imagesAtTarget / res.imagesFound >= 0.5 && res.savingsPct < 25;
    const hint = !lowDpi
      ? ''
      : res.mode === 'ebook'
        ? tx(' Most images are already at {dpi} DPI or lower, so they can only be re-encoded. Try Strong for a much smaller file.', { dpi })
        : tx(' Most images are already at {dpi} DPI or lower. Lower the Target DPI or JPEG Quality for a smaller file.', { dpi });
    if (res.keptOriginal) return tx('{fileName} is already as small as this preset can make it. The original file is kept.{hint}', { fileName: pdf.fileName, hint });
    const images = res.imagesFound !== undefined ? tx(' Shrank {imagesRecompressed} of {imagesFound} images.', { imagesRecompressed: res.imagesRecompressed, imagesFound: res.imagesFound }) : '';
    const s = res.skipped ?? {};
    const labels: Array<[number | undefined, string]> = [
      [s.bilevel, tx('black-and-white (already compact)')],
      [s.small, tx('small')],
      [s.notSmaller, tx('already well compressed')],
      [s.colorKey, tx('with special transparency')],
      [s.unsupported, tx('in a format this tool cannot shrink')],
      [s.failed, tx('could not be read')]
    ];
    const left = labels.filter(([n]) => n).map(([n, label]) => `${n} ${label}`);
    const leftText = left.length ? tx(' Left as is: {v1}.', { v1: left.join(', ') }) : '';
    return tx('Compressed {fileName}: {savingsPct}% smaller.{images}{leftText}{hint}', { fileName: pdf.fileName, savingsPct: res.savingsPct, images, leftText, hint });
  };

  return (
    <CryptoShell pdf={pdf} onDownload={result ? () => saveFile(result.bytes, outName) : undefined} downloadLabel={tx('Download Compressed PDF')}>
      <div className="space-y-4">
        <div className="p-4 bg-[var(--surface)] jk-surface space-y-4">
          <div className="flex flex-wrap gap-2">
            {COMPRESS_PRESETS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => selectPreset(id)} aria-pressed={preset === id} className={`px-3 py-1.5 text-[0.8125rem] font-semibold jk-tactile-sm cursor-pointer ${preset === id ? 'bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]' : 'bg-white'}`} style={SM}>
                {tx(label)}
              </button>
            ))}
          </div>
          {presetHint && <p className="text-xs text-[var(--ink-muted)]">{tx(presetHint)}</p>}
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input type="checkbox" checked={pruneMetadata} onChange={(e) => setPruneMetadata(e.target.checked)} className="w-4 h-4 accent-[var(--accent)]" />
            <span>{tx('Remove XMP metadata')}</span>
          </label>
          {preset === 'lossless' ? null : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-medium">
                <div className="flex justify-between"><span>{tx('Target DPI')}</span><span>{dpi} {tx('DPI')}</span></div>
                <input type="range" min={48} max={300} step={6} value={dpi} onChange={(e) => setDpi(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <div className="flex justify-between">
                  <span>{tx('JPEG Quality')}</span>
                  <span>
                    {quality === null ? tx('Auto') : `${Math.round(quality * 100)}%`}
                    {quality !== null && preset !== 'flatten' && (
                      <button type="button" onClick={() => setQuality(null)} className="ml-2 underline cursor-pointer">{tx('Auto')}</button>
                    )}
                  </span>
                </div>
                <input type="range" min={0.1} max={0.95} step={0.05} value={quality ?? COMPRESS_PRESET_DEFAULTS[preset].jpegQuality} onChange={(e) => setQuality(Number(e.target.value))} aria-label={tx('JPEG quality')} className="w-full accent-[var(--accent)]" />
              </label>
            </div>
          )}
          <ActionRow
            busy={busy}
            busyLabel={progress || tx('Compressing...')}
            label={tx('Compress PDF')}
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
                tx('Compression failed.')
              );
            }}
            copyText={result ? `Mode: ${result.mode}\nOriginal: ${formatBytes(result.originalBytes)}\nCompressed: ${formatBytes(result.compressedBytes)}\nSavings: ${result.savingsPct}%` : undefined}
          />
        </div>
        {result && (
          <>
            <SizeChart before={result.originalBytes} after={result.compressedBytes} />
            <MetricRow
              cols="grid-cols-1 sm:grid-cols-2"
              items={[
                { label: result.imagesFound !== undefined ? tx('Images Shrunk') : tx('Pages'), value: result.imagesFound !== undefined ? `${result.imagesRecompressed} / ${result.imagesFound}` : String(result.pageCount) }
              ]}
            />
            <p className="text-xs font-medium" data-testid="pdf-compress-summary">{summary(result)}</p>
          </>
        )}
      </div>
    </CryptoShell>
  );
}

export function PdfRemoveMetadataTool({ initialFile, onClearInitialFile }: PdfToolProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const { bytes: inputBytes, setError } = pdf;
  const { busy, run } = useAsyncOp(pdf);
  const [currentMeta, setCurrentMeta] = useState<PdfMetadataSnapshot | null>(null);
  const [cleanResult, setCleanResult] = useState<{ bytes: Uint8Array; before: PdfMetadataSnapshot; after: PdfMetadataSnapshot; removedFields: string[] } | null>(null);

  useEffect(() => {
    setCleanResult(null);
    if (!inputBytes) { setCurrentMeta(null); return; }
    let replaced = false;
    void inspectPdfMetadata(inputBytes)
      .then((snap) => { if (replaced) return; setCurrentMeta(snap); setStatusText(tx('Inspected metadata ({infoEntryCount} Info fields)', { infoEntryCount: snap.infoEntryCount })); })
      .catch((err) => { if (!replaced) setError(err instanceof Error ? err.message : tx('Failed to inspect metadata.')); });
    return () => { replaced = true; };
  }, [inputBytes, setError, setStatusText]);

  const outName = deriveName(pdf.fileName, 'clean');
  useOfferResult(cleanResult?.bytes, outName, 'application/pdf');
  const displayMeta = cleanResult ? cleanResult.after : currentMeta;

  return (
    <CryptoShell pdf={pdf} sampleVariant="metadata" onDownload={cleanResult ? () => saveFile(cleanResult.bytes, outName) : undefined} downloadLabel={tx('Download Cleaned PDF')}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-[var(--surface)] jk-surface">
          <ActionRow
            busy={busy}
            busyLabel={tx('Stripping...')}
            label={tx('Remove All Metadata')}
            icon={<Eraser className="w-3.5 h-3.5" />}
            onRun={() => void run(() => removePdfMetadata(pdf.bytes!), (res) => { setCleanResult(res); setCurrentMeta(res.after); setStatusText(tx('Removed {length} metadata field(s)', { length: res.removedFields.length })); }, tx('Failed to strip metadata.'))}
            copyText={cleanResult ? JSON.stringify({ removedFields: cleanResult.removedFields, before: cleanResult.before, after: cleanResult.after }, null, 2) : undefined}
          />
          {cleanResult && <span className="jk-pill jk-pill-mint">{tx('Stripped')} {cleanResult.removedFields.length} {tx('field(s) ·')} {formatBytes(cleanResult.bytes.byteLength)}</span>}
        </div>
        {displayMeta && (
          <MetricRow
            cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            items={[
              { label: tx('Title'), value: displayMeta.title || tx('(Empty)') },
              { label: tx('Author'), value: displayMeta.author || tx('(Empty)') },
              { label: tx('Subject'), value: displayMeta.subject || tx('(Empty)') },
              { label: tx('Keywords'), value: displayMeta.keywords || tx('(Empty)') },
              { label: tx('Creator'), value: displayMeta.creator || tx('(Empty)') },
              { label: tx('Producer'), value: displayMeta.producer || tx('(Empty)') },
              { label: tx('Created'), value: displayMeta.creationDate || tx('(Empty)') },
              { label: tx('Modified'), value: displayMeta.modificationDate || tx('(Empty)') },
              { label: tx('XMP Stream'), value: displayMeta.hasXmpMetadata ? `${displayMeta.xmpBytes} B` : tx('None') }
            ]}
          />
        )}
      </div>
    </CryptoShell>
  );
}
