import { useEffect, useRef, useState } from 'react';
import { Download, FileUp, Lock, RotateCcw, ShieldCheck, Unlock } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  DEFAULT_PBKDF2_ITERATIONS,
  decryptFileBytes,
  decryptText,
  encryptFileBytes,
  encryptText,
  inspectJkencEnvelope,
  type FileDecryptResult,
  type FileEncryptResult,
  type JkencEnvelopeInfo,
  type TextDecryptResult,
  type TextEncryptResult
} from '../../engines/security-crypto';
import {
  ActionBtn,
  CopyButton,
  DownloadTextBtn,
  ErrorBanner,
  PasswordInput,
  downloadBinaryFile,
  formatBytes,
  readFileBytes,
  readFileText
} from './m6-2-shared';

function EnvelopeBadges({ envelope }: { envelope: JkencEnvelopeInfo }) {
  return (
    <div className="flex flex-wrap items-center gap-2 font-mono-jk text-[11px]">
      <span className="jk-pill jk-pill-mint">
        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{envelope.algorithm}</span>
      </span>
      <span className="jk-pill bg-[var(--bg-subtle)]">
        {envelope.iterations.toLocaleString()} PBKDF2 rounds
      </span>
      <span className="jk-pill bg-[var(--bg-subtle)]">Salt: {envelope.saltHex.slice(0, 12)}…</span>
      <span className="jk-pill bg-[var(--bg-subtle)]">IV: {envelope.ivHex.slice(0, 12)}…</span>
    </div>
  );
}

export function EncryptTextView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const [plaintext, setPlaintext] = useState('Confidential API token: tb_demo_local_secret');
  const [password, setPassword] = useState('');
  const [armor, setArmor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TextEncryptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setPlaintext(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const handleEncrypt = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await encryptText(plaintext, password, {
        armor,
        iterations: DEFAULT_PBKDF2_ITERATIONS
      });
      setResult(res);
      setStatusText(
        `Encrypted ${plaintext.length} chars with AES-256-GCM (${DEFAULT_PBKDF2_ITERATIONS.toLocaleString()} PBKDF2 rounds)`
      );
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <span className="text-xs font-extrabold uppercase whitespace-nowrap">Passphrase:</span>
          <PasswordInput
            id="encrypt-text-password"
            ariaLabel="Encryption password"
            value={password}
            onChange={setPassword}
            placeholder="Enter encryption password..."
          />
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={armor}
            onChange={(e) => setArmor(e.target.checked)}
          />
          <span>PEM Armor</span>
        </label>
        <ActionBtn
          onClick={() => void handleEncrypt()}
          disabled={busy || !password}
          bg="bg-[var(--accent-success)]"
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Deriving Key…' : 'Encrypt Text'}</span>
        </ActionBtn>
        <ActionBtn
          onClick={() => {
            setPlaintext('');
            setResult(null);
            setError(null);
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </ActionBtn>
      </div>

      {error && <ErrorBanner title="Encryption Error" message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            Plaintext Input
          </div>
          <textarea
            aria-label="Plaintext to encrypt"
            value={plaintext}
            onChange={(e) => setPlaintext(e.target.value)}
            rows={9}
            placeholder="Enter sensitive text to encrypt locally..."
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface overflow-hidden flex flex-col">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">
              Encrypted JKENC Envelope (Base64)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result?.ciphertext ?? ''} label="Copy" />
              <DownloadTextBtn
                filename="encrypted.txt"
                content={result?.ciphertext ?? ''}
                label="Save"
              />
            </div>
          </div>
          <textarea
            aria-label="Encrypted ciphertext output"
            data-testid="encrypt-text-output"
            readOnly
            value={result?.ciphertext ?? ''}
            rows={9}
            placeholder="Click Encrypt Text to generate an AES-256-GCM envelope..."
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] break-all resize-y focus:outline-none"
          />
        </div>
      </div>

      {result && <EnvelopeBadges envelope={result.envelope} />}
    </div>
  );
}

export function DecryptTextView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const [ciphertext, setCiphertext] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TextDecryptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setCiphertext(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  const handleDecrypt = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await decryptText(ciphertext, password);
      setResult(res);
      setStatusText(`Decrypted ${res.plaintext.length} chars successfully`);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Decryption failed.');
      setStatusText('Decryption failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <span className="text-xs font-extrabold uppercase whitespace-nowrap">Passphrase:</span>
          <PasswordInput
            id="decrypt-text-password"
            ariaLabel="Decryption password"
            value={password}
            onChange={setPassword}
            placeholder="Enter decryption password..."
          />
        </div>
        <ActionBtn
          onClick={() => void handleDecrypt()}
          disabled={busy || !password || !ciphertext.trim()}
          bg="bg-[var(--accent-primary)]"
        >
          <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'Decrypting…' : 'Decrypt Text'}</span>
        </ActionBtn>
        <ActionBtn
          onClick={() => {
            setCiphertext('');
            setResult(null);
            setError(null);
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear</span>
        </ActionBtn>
      </div>

      {error && <ErrorBanner title="Decryption Failed" message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jk-surface overflow-hidden">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] font-mono-jk text-xs font-extrabold uppercase"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            Encrypted Input (Base64 or Armored JKENC)
          </div>
          <textarea
            aria-label="Encrypted ciphertext to decrypt"
            value={ciphertext}
            onChange={(e) => setCiphertext(e.target.value)}
            rows={9}
            placeholder="Paste Base64 JKENC envelope or -----BEGIN LEELKIT ENCRYPTED MESSAGE----- block..."
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] break-all resize-y focus:outline-none"
          />
        </div>

        <div className="jk-surface overflow-hidden flex flex-col">
          <div
            className="px-3 py-2 bg-[var(--bg-subtle)] flex items-center justify-between gap-2"
            style={{ borderBlockEnd: 'var(--border)' }}
          >
            <span className="font-mono-jk text-xs font-extrabold uppercase">Decrypted Plaintext</span>
            <div className="flex items-center gap-1.5">
              <CopyButton text={result?.plaintext ?? ''} label="Copy" />
              <DownloadTextBtn
                filename={result?.embeddedFileName ?? 'decrypted.txt'}
                content={result?.plaintext ?? ''}
                label="Save"
              />
            </div>
          </div>
          <textarea
            aria-label="Decrypted plaintext output"
            data-testid="decrypt-text-output"
            readOnly
            value={result?.plaintext ?? ''}
            rows={9}
            placeholder="Decrypted message appears here after verification..."
            className="w-full p-3 font-mono-jk text-xs leading-6 bg-[var(--surface)] resize-y focus:outline-none"
          />
        </div>
      </div>

      {result && <EnvelopeBadges envelope={result.envelope} />}
    </div>
  );
}

export function EncryptFileView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    type: string;
    bytes: Uint8Array;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<FileEncryptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (file: File) => {
    setError(null);
    setResult(null);
    const bytes = await readFileBytes(file);
    setSelectedFile({
      name: file.name,
      type: file.type || 'application/octet-stream',
      bytes
    });
    setStatusText(`Loaded ${file.name} (${formatBytes(bytes.length)})`);
  };

  useEffect(() => {
    if (!initialFile) return;
    void loadFile(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, onClearInitialFile]);

  const handleEncrypt = async () => {
    if (!selectedFile) return;
    setError(null);
    setBusy(true);
    try {
      const res = await encryptFileBytes(selectedFile.bytes, password, {
        fileName: selectedFile.name,
        mimeType: selectedFile.type,
        iterations: DEFAULT_PBKDF2_ITERATIONS
      });
      setResult(res);
      setStatusText(`Encrypted ${selectedFile.name} → ${res.suggestedName} (${formatBytes(res.encryptedBytes.length)})`);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'File encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Choose file to encrypt"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <ActionBtn onClick={() => fileRef.current?.click()} bg="bg-[var(--accent-primary)]">
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Choose File</span>
          </ActionBtn>
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <span className="text-xs font-extrabold uppercase whitespace-nowrap">Password:</span>
            <PasswordInput
              ariaLabel="File encryption password"
              value={password}
              onChange={setPassword}
            />
          </div>
          <ActionBtn
            onClick={() => void handleEncrypt()}
            disabled={busy || !selectedFile || !password}
            bg="bg-[var(--accent-success)]"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{busy ? 'Encrypting…' : 'Encrypt to .jkenc'}</span>
          </ActionBtn>
        </div>

        {selectedFile && (
          <div className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs flex flex-wrap items-center justify-between gap-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
            <span>
              Selected: <strong>{selectedFile.name}</strong> ({formatBytes(selectedFile.bytes.length)})
            </span>
            <span className="text-[var(--ink-muted)]">{selectedFile.type}</span>
          </div>
        )}
      </div>

      {error && <ErrorBanner title="File Encryption Error" message={error} />}

      {result && (
        <div data-testid="encrypt-file-result" className="p-4 jk-surface space-y-3 bg-[var(--surface-raised)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold uppercase">Encrypted Archive Ready</div>
              <div className="font-mono-jk text-xs text-[var(--ink-muted)]">
                {result.suggestedName} · {formatBytes(result.encryptedBytes.length)}
              </div>
            </div>
            <ActionBtn
              onClick={() => downloadBinaryFile(result.suggestedName, result.encryptedBytes)}
              bg="bg-[var(--accent-success)]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download {result.suggestedName}</span>
            </ActionBtn>
          </div>
          <EnvelopeBadges envelope={result.envelope} />
        </div>
      )}
    </div>
  );
}

export function DecryptFileView({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    bytes: Uint8Array;
    headerInfo: JkencEnvelopeInfo | null;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<FileDecryptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (file: File) => {
    setError(null);
    setResult(null);
    const bytes = await readFileBytes(file);
    let headerInfo: JkencEnvelopeInfo | null = null;
    try {
      headerInfo = inspectJkencEnvelope(bytes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not a valid .jkenc file.');
    }
    setSelectedFile({ name: file.name, bytes, headerInfo });
    setStatusText(`Loaded ${file.name} (${formatBytes(bytes.length)})`);
  };

  useEffect(() => {
    if (!initialFile) return;
    void loadFile(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, onClearInitialFile]);

  const handleDecrypt = async () => {
    if (!selectedFile) return;
    setError(null);
    setBusy(true);
    try {
      const res = await decryptFileBytes(selectedFile.bytes, password);
      setResult(res);
      setStatusText(`Decrypted ${res.fileName} (${formatBytes(res.bytes.length)})`);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'File decryption failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept=".jkenc,.enc,.bin"
        aria-label="Choose .jkenc file to decrypt"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <ActionBtn onClick={() => fileRef.current?.click()} bg="bg-[var(--accent-primary)]">
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open .jkenc File</span>
          </ActionBtn>
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <span className="text-xs font-extrabold uppercase whitespace-nowrap">Password:</span>
            <PasswordInput
              ariaLabel="File decryption password"
              value={password}
              onChange={setPassword}
            />
          </div>
          <ActionBtn
            onClick={() => void handleDecrypt()}
            disabled={busy || !selectedFile || !password}
            bg="bg-[var(--accent-success)]"
          >
            <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{busy ? 'Decrypting…' : 'Decrypt File'}</span>
          </ActionBtn>
        </div>

        {selectedFile && (
          <div className="space-y-2">
            <div className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              Loaded: <strong>{selectedFile.name}</strong> ({formatBytes(selectedFile.bytes.length)})
            </div>
            {selectedFile.headerInfo && <EnvelopeBadges envelope={selectedFile.headerInfo} />}
          </div>
        )}
      </div>

      {error && <ErrorBanner title="File Decryption Error" message={error} />}

      {result && (
        <div data-testid="decrypt-file-result" className="p-4 jk-surface space-y-3 bg-[var(--surface-raised)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold uppercase">File Decrypted & Verified</div>
              <div className="font-mono-jk text-xs text-[var(--ink-muted)]">
                Restored: {result.fileName} · {formatBytes(result.bytes.length)} · {result.mimeType}
              </div>
            </div>
            <ActionBtn
              onClick={() => downloadBinaryFile(result.fileName, result.bytes, result.mimeType)}
              bg="bg-[var(--accent-success)]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download {result.fileName}</span>
            </ActionBtn>
          </div>
        </div>
      )}
    </div>
  );
}
