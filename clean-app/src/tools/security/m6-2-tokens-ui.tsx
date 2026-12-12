import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  RANDOM_STRING_PRESETS,
  generateRandomBase64,
  generateRandomHex,
  generateRandomStrings,
  generateSecrets,
  type EntropyReport,
  type HexDelimiter,
  type RandomStringPreset,
  type SecretPreset
} from '../../engines/security-crypto';
import { ActionBtn, ErrorBanner } from './m6-2-shared';
import { GeneratedListPanel } from './m6-2-passwords-ui';

export function RandomBase64View() {
  const { setStatusText } = useToolShell();
  const [byteLength, setByteLength] = useState(32);
  const [count, setCount] = useState(5);
  const [urlSafe, setUrlSafe] = useState(false);
  const [noPadding, setNoPadding] = useState(false);
  const [nonce, setNonce] = useState(0);

  const result = generateRandomBase64({ byteLength, count, urlSafe, noPadding });

  useEffect(() => {
    setStatusText(`Generated ${result.items.length} × ${byteLength}-byte Base64 tokens`);
  }, [byteLength, count, urlSafe, noPadding, nonce, result.items.length, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Random Bytes:</span>
          <input
            type="number"
            min={4}
            max={512}
            aria-label="Random byte length"
            value={byteLength}
            onChange={(e) => setByteLength(Math.max(4, Math.min(512, Number(e.target.value) || 32)))}
            className="jk-input py-1 px-2 text-xs w-24 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Count:</span>
          <input
            type="number"
            min={1}
            max={50}
            aria-label="Token count"
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} />
          <span>URL-Safe (Base64URL)</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={noPadding} onChange={(e) => setNoPadding(e.target.checked)} />
          <span>Strip Padding (=)</span>
        </label>
        <ActionBtn onClick={() => setNonce((n) => n + 1)} bg="bg-[var(--accent-primary)]">
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </ActionBtn>
      </div>

      <GeneratedListPanel items={result.items} entropy={result.entropy} filename="random-base64.txt" testId="random-base64-output" />
    </div>
  );
}

export function RandomHexView() {
  const { setStatusText } = useToolShell();
  const [byteLength, setByteLength] = useState(32);
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(false);
  const [delimiter, setDelimiter] = useState<HexDelimiter>('none');
  const [prefix0x, setPrefix0x] = useState(false);
  const [nonce, setNonce] = useState(0);

  const result = generateRandomHex({ byteLength, count, uppercase, delimiter, prefix0x });

  useEffect(() => {
    setStatusText(`Generated ${result.items.length} × ${byteLength}-byte hex strings`);
  }, [byteLength, count, uppercase, delimiter, prefix0x, nonce, result.items.length, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Random Bytes:</span>
          <input
            type="number"
            min={2}
            max={512}
            aria-label="Hex byte length"
            value={byteLength}
            onChange={(e) => setByteLength(Math.max(2, Math.min(512, Number(e.target.value) || 32)))}
            className="jk-input py-1 px-2 text-xs w-24 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Count:</span>
          <input
            type="number"
            min={1}
            max={50}
            aria-label="Hex count"
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
            className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Delimiter:</span>
          <select
            aria-label="Hex delimiter"
            value={delimiter}
            onChange={(e) => setDelimiter(e.target.value as HexDelimiter)}
            className="jk-select py-1 text-xs"
          >
            <option value="none">None</option>
            <option value="colon">Colon (:)</option>
            <option value="space">Space ( )</option>
            <option value="dash">Dash (-)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
          <span>UPPERCASE</span>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={prefix0x} onChange={(e) => setPrefix0x(e.target.checked)} disabled={delimiter !== 'none'} />
          <span>0x Prefix</span>
        </label>
        <ActionBtn onClick={() => setNonce((n) => n + 1)} bg="bg-[var(--accent-primary)]">
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </ActionBtn>
      </div>

      <GeneratedListPanel items={result.items} entropy={result.entropy} filename="random-hex.txt" testId="random-hex-output" />
    </div>
  );
}

export function RandomStringView() {
  const { setStatusText } = useToolShell();
  const [length, setLength] = useState(24);
  const [count, setCount] = useState(5);
  const [preset, setPreset] = useState<RandomStringPreset>('alphanumeric');
  const [customCharset, setCustomCharset] = useState('ABCDEFGH23456789');
  const [nonce, setNonce] = useState(0);

  let result: ReturnType<typeof generateRandomStrings> | null = null;
  let error: string | null = null;
  try {
    result = generateRandomStrings({ length, count, preset, customCharset });
  } catch (err) {
    error = err instanceof Error ? err.message : 'Generation failed.';
  }

  useEffect(() => {
    if (result) {
      setStatusText(`Generated ${result.items.length} strings (${result.entropy.bits} bits entropy)`);
    }
  }, [length, count, preset, customCharset, nonce, result, setStatusText]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Length:</span>
            <input
              type="number"
              min={1}
              max={512}
              aria-label="String length"
              value={length}
              onChange={(e) => setLength(Math.max(1, Math.min(512, Number(e.target.value) || 24)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Count:</span>
            <input
              type="number"
              min={1}
              max={50}
              aria-label="String count"
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Charset:</span>
            <select
              aria-label="Character set preset"
              value={preset}
              onChange={(e) => setPreset(e.target.value as RandomStringPreset)}
              className="jk-select py-1 text-xs"
            >
              {Object.keys(RANDOM_STRING_PRESETS).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
              <option value="custom">custom</option>
            </select>
          </label>
          <ActionBtn onClick={() => setNonce((n) => n + 1)} bg="bg-[var(--accent-primary)]">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Regenerate</span>
          </ActionBtn>
        </div>

        {preset === 'custom' && (
          <label className="flex items-center gap-2 text-xs font-bold">
            <span>Custom Characters:</span>
            <input
              type="text"
              aria-label="Custom alphabet"
              value={customCharset}
              onChange={(e) => setCustomCharset(e.target.value)}
              className="jk-input py-1 font-mono-jk text-xs flex-1"
            />
          </label>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {result && <GeneratedListPanel items={result.items} entropy={result.entropy} filename="random-strings.txt" testId="random-string-output" />}
    </div>
  );
}

export function SecretGeneratorView() {
  const { setStatusText } = useToolShell();
  const [preset, setPreset] = useState<SecretPreset>('api-key');
  const [byteLength, setByteLength] = useState(32);
  const [count, setCount] = useState(3);
  const [prefix, setPrefix] = useState('sk_live_');
  const [items, setItems] = useState<string[]>([]);
  const [entropy, setEntropy] = useState<EntropyReport>({
    bits: 256,
    strength: 'Maximum',
    crackEstimate: 'Centuries+ (2^128+ offline)'
  });

  const regenerate = useCallback(() => {
    const res = generateSecrets({ preset, byteLength, count, prefix });
    setItems(res.items);
    setEntropy(res.entropy);
    setStatusText(`Generated ${preset} credentials (${res.entropy.bits} bits entropy)`);
  }, [preset, byteLength, count, prefix, setStatusText]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="p-3 sm:p-4 jk-surface flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <span>Secret Type:</span>
          <select
            aria-label="Secret preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as SecretPreset)}
            className="jk-select py-1 text-xs"
          >
            <option value="api-key">API Key (Prefixed)</option>
            <option value="jwt-secret">JWT HMAC Secret (Base64URL)</option>
            <option value="webhook-secret">Webhook Signing Secret (whsec_)</option>
            <option value="aes-256-key">AES-256 Key (64 Hex Chars)</option>
            <option value="session-secret">Session Secret (Hex)</option>
            <option value="env-bundle">.env Credential Bundle</option>
          </select>
        </label>

        {preset === 'api-key' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Prefix:</span>
            <input
              type="text"
              aria-label="API key prefix"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              className="jk-input py-1 px-2 text-xs w-28 font-mono-jk"
            />
          </label>
        )}

        {preset !== 'env-bundle' && preset !== 'aes-256-key' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Bytes:</span>
            <input
              type="number"
              min={16}
              max={128}
              aria-label="Secret byte length"
              value={byteLength}
              onChange={(e) => setByteLength(Math.max(16, Math.min(128, Number(e.target.value) || 32)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
        )}

        {preset !== 'env-bundle' && (
          <label className="inline-flex items-center gap-1.5 text-xs font-bold">
            <span>Count:</span>
            <input
              type="number"
              min={1}
              max={20}
              aria-label="Secret count"
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 3)))}
              className="jk-input py-1 px-2 text-xs w-20 font-mono-jk"
            />
          </label>
        )}

        <ActionBtn onClick={regenerate} bg="bg-[var(--accent-success)]">
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Regenerate</span>
        </ActionBtn>
      </div>

      <GeneratedListPanel items={items} entropy={entropy} filename="secrets.txt" testId="secret-output" />
    </div>
  );
}
