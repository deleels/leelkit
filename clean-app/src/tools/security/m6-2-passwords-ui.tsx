import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  generatePassphrases,
  generatePasswords,
  generatePins,
  type EntropyReport,
  type PassphraseCase
} from '../../engines/security-crypto';
import {
  ActionBtn,
  CopyButton,
  DownloadTextBtn,
  EntropyMeter,
  ErrorBanner
} from './m6-2-shared';

export function GeneratedListPanel({
  items,
  entropy,
  filename,
  testId = 'random-output'
}: {
  items: string[];
  entropy: EntropyReport;
  filename: string;
  testId?: string;
}) {
  const joined = items.join('\n');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EntropyMeter report={entropy} />
        <div className="flex items-center gap-1.5">
          <CopyButton text={joined} label="Copy All" />
          <DownloadTextBtn filename={filename} content={joined} />
        </div>
      </div>

      <div data-testid={testId} className="space-y-2">
        {items.map((item, idx) => (
          <div
            key={`${idx}-${item.slice(0, 12)}`}
            className="p-3 jk-surface flex items-center justify-between gap-3"
          >
            <code className="font-mono-jk text-xs sm:text-sm break-all select-all whitespace-pre-wrap">
              {item}
            </code>
            <CopyButton text={item} label="Copy" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PasswordGeneratorView() {
  const { setStatusText } = useToolShell();
  const [length, setLength] = useState(18);
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const [nonce, setNonce] = useState(0);

  let result: ReturnType<typeof generatePasswords> | null = null;
  let error: string | null = null;
  try {
    result = generatePasswords({
      length,
      count,
      uppercase,
      lowercase,
      digits,
      symbols,
      excludeAmbiguous
    });
  } catch (err) {
    error = err instanceof Error ? err.message : 'Generation failed.';
  }

  useEffect(() => {
    if (result) {
      setStatusText(`Generated ${result.items.length} passwords (${result.entropy.bits} bits entropy)`);
    }
  }, [length, count, uppercase, lowercase, digits, symbols, excludeAmbiguous, nonce, result, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Length:</span>
            <input
              type="number"
              min={4}
              max={128}
              aria-label="Password length"
              value={length}
              onChange={(e) => setLength(Math.max(4, Math.min(128, Number(e.target.value) || 16)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Count:</span>
            <input
              type="number"
              min={1}
              max={50}
              aria-label="Password count"
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
          <ActionBtn onClick={() => setNonce((n) => n + 1)} bg="bg-[var(--accent-primary)]">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Regenerate</span>
          </ActionBtn>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
            <span>A-Z</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={lowercase} onChange={(e) => setLowercase(e.target.checked)} />
            <span>a-z</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} />
            <span>0-9</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />
            <span>Symbols</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeAmbiguous}
              onChange={(e) => setExcludeAmbiguous(e.target.checked)}
            />
            <span>Exclude Ambiguous (0/O/1/l/I)</span>
          </label>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {result && (
        <GeneratedListPanel
          items={result.items}
          entropy={result.entropy}
          filename="passwords.txt"
          testId="password-output"
        />
      )}
    </div>
  );
}

export function PassphraseGeneratorView() {
  const { setStatusText } = useToolShell();
  const [wordCount, setWordCount] = useState(5);
  const [count, setCount] = useState(4);
  const [separator, setSeparator] = useState('-');
  const [casing, setCasing] = useState<PassphraseCase>('lower');
  const [includeNumber, setIncludeNumber] = useState(false);
  const [nonce, setNonce] = useState(0);

  const result = generatePassphrases({ wordCount, count, separator, casing, includeNumber });

  useEffect(() => {
    setStatusText(`Generated ${result.items.length} passphrases (${result.entropy.bits} bits entropy)`);
  }, [wordCount, count, separator, casing, includeNumber, nonce, result.items.length, result.entropy.bits, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Words:</span>
          <input
            type="number"
            min={3}
            max={16}
            aria-label="Word count"
            value={wordCount}
            onChange={(e) => setWordCount(Math.max(3, Math.min(16, Number(e.target.value) || 5)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Count:</span>
          <input
            type="number"
            min={1}
            max={50}
            aria-label="Passphrase count"
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 4)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Separator:</span>
          <select
            aria-label="Word separator"
            value={separator}
            onChange={(e) => setSeparator(e.target.value)}
            className="jk-select py-1 text-xs"
          >
            <option value="-">Hyphen (-)</option>
            <option value=" ">Space ( )</option>
            <option value=".">Dot (.)</option>
            <option value="_">Underscore (_)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Case:</span>
          <select
            aria-label="Word casing"
            value={casing}
            onChange={(e) => setCasing(e.target.value as PassphraseCase)}
            className="jk-select py-1 text-xs"
          >
            <option value="lower">lowercase</option>
            <option value="title">Title Case</option>
            <option value="upper">UPPERCASE</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={includeNumber}
            onChange={(e) => setIncludeNumber(e.target.checked)}
          />
          <span>Add Number</span>
        </label>
        <ActionBtn onClick={() => setNonce((n) => n + 1)} bg="bg-[var(--accent-primary)]">
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </ActionBtn>
      </div>

      <GeneratedListPanel
        items={result.items}
        entropy={result.entropy}
        filename="passphrases.txt"
        testId="passphrase-output"
      />
    </div>
  );
}

export function PinGeneratorView() {
  const { setStatusText } = useToolShell();
  const [length, setLength] = useState(6);
  const [count, setCount] = useState(5);
  const [avoidRepeats, setAvoidRepeats] = useState(true);
  const [avoidSequential, setAvoidSequential] = useState(true);
  const [nonce, setNonce] = useState(0);

  const result = generatePins({ length, count, avoidRepeats, avoidSequential });

  useEffect(() => {
    setStatusText(`Generated ${result.items.length} ${length}-digit PINs`);
  }, [length, count, avoidRepeats, avoidSequential, nonce, result.items.length, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Digits:</span>
          <input
            type="number"
            min={4}
            max={16}
            aria-label="PIN length"
            value={length}
            onChange={(e) => setLength(Math.max(4, Math.min(16, Number(e.target.value) || 6)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Count:</span>
          <input
            type="number"
            min={1}
            max={50}
            aria-label="PIN count"
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={avoidRepeats} onChange={(e) => setAvoidRepeats(e.target.checked)} />
          <span>Avoid Uniform Repeats</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={avoidSequential}
            onChange={(e) => setAvoidSequential(e.target.checked)}
          />
          <span>Avoid Sequences (1234)</span>
        </label>
        <ActionBtn onClick={() => setNonce((n) => n + 1)} bg="bg-[var(--accent-primary)]">
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </ActionBtn>
      </div>

      <GeneratedListPanel items={result.items} entropy={result.entropy} filename="pins.txt" testId="pin-output" />
    </div>
  );
}
