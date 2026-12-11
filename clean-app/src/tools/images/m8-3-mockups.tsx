import { useEffect, useRef, useState } from 'react';
import {
  renderMockupToCanvas,
  type MockupKind,
  type MockupOptions
} from '../../engines/image-studio';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  EmptyImageDropPrompt,
  exportCanvasDownload,
  ImageUploadBar,
  useImageInput
} from './m8-3-shared';

const GRADIENT_PRESETS = [
  { name: 'Jelly Sunset', start: '#ffd84d', end: '#ff5c8a', angle: 135 },
  { name: 'Mint Sky', start: '#6ee7b7', end: '#5b7cfa', angle: 120 },
  { name: 'Lavender Pop', start: '#c4b5fd', end: '#7fd8ff', angle: 145 },
  { name: 'Warm Coral', start: '#ffa94d', end: '#ff6b5e', angle: 135 },
  { name: 'Noir Studio', start: '#27272a', end: '#111111', angle: 160 }
] as const;

export function MockupStudioTool({
  defaultKind,
  initialFile,
  onClearInitialFile
}: {
  defaultKind: MockupKind;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const imgState = useImageInput(
    initialFile,
    onClearInitialFile,
    defaultKind === 'phone' ? 'portrait' : 'dashboard'
  );
  const [opts, setOpts] = useState<MockupOptions>({
    kind: defaultKind,
    padding: 48,
    borderRadius: 14,
    shadow: 24,
    gradientStart: '#ffd84d',
    gradientEnd: '#ff5c8a',
    gradientAngle: 135,
    theme: 'light',
    title: 'Jellykit Workspace',
    url: 'https://jellykitsite.github.io/'
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setOpts((prev) => ({ ...prev, kind: defaultKind }));
  }, [defaultKind]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgState.img) return;
    const rendered = renderMockupToCanvas(imgState.img, opts);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(rendered, 0, 0);
    setStatusText(`Mockup (${opts.kind}): ${rendered.width} × ${rendered.height}px ready`);
  }, [imgState.img, opts, setStatusText]);

  const handleDownload = async () => {
    if (!imgState.img) return;
    const rendered = renderMockupToCanvas(imgState.img, opts);
    await exportCanvasDownload(rendered, `${opts.kind}-mockup`, 'image/png');
  };

  return (
    <div className="space-y-4">
      <ImageUploadBar
        onPickFile={imgState.loadFromFile}
        onLoadSample={() => imgState.loadSample(opts.kind === 'phone' ? 'portrait' : 'dashboard')}
        sampleLabel="Load Sample Screenshot"
        hasImage={Boolean(imgState.img)}
        dimensionsLabel={imgState.img ? `${imgState.width}×${imgState.height}` : undefined}
        onDownload={handleDownload}
        downloadLabel="Download PNG"
      />

      {!imgState.img ? (
        <EmptyImageDropPrompt
          onPickFile={imgState.loadFromFile}
          onLoadSample={() => imgState.loadSample(opts.kind === 'phone' ? 'portrait' : 'dashboard')}
          title="Drop a screenshot or load a sample to frame it with device & window chrome"
          sampleLabel="Load Sample Screenshot"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
          <div className="p-4 bg-[var(--bg-subtle)] jk-surface flex items-center justify-center min-h-[360px]">
            <canvas
              ref={canvasRef}
              data-testid="mockup-canvas"
              className="max-w-full max-h-[560px] object-contain border-2 border-[#111111]"
            />
          </div>

          <aside className="p-4 bg-[var(--surface)] jk-surface space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-mono-jk font-bold uppercase">Frame Style</div>
              <select
                aria-label="Frame style"
                value={opts.kind}
                onChange={(e) => setOpts({ ...opts, kind: e.target.value as MockupKind })}
                className="jk-select w-full text-xs"
              >
                <option value="studio">Screenshot Studio</option>
                <option value="browser">Browser Window</option>
                <option value="macos">macOS Window</option>
                <option value="windows">Windows Window</option>
                <option value="laptop">Laptop Device</option>
                <option value="phone">Phone Device</option>
              </select>
            </div>

            {(opts.kind === 'browser' || opts.kind === 'macos' || opts.kind === 'windows') && (
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="font-bold">Window Title</span>
                  <input
                    aria-label="Window title"
                    type="text"
                    value={opts.title}
                    onChange={(e) => setOpts({ ...opts, title: e.target.value })}
                    className="jk-input text-xs"
                  />
                </label>
                {opts.kind === 'browser' && (
                  <label className="block space-y-1">
                    <span className="font-bold">Address Bar URL</span>
                    <input
                      aria-label="Address bar URL"
                      type="text"
                      value={opts.url}
                      onChange={(e) => setOpts({ ...opts, url: e.target.value })}
                      className="jk-input text-xs font-mono-jk"
                    />
                  </label>
                )}
                <div className="flex items-center justify-between">
                  <span className="font-bold">Chrome Theme</span>
                  <div className="flex gap-1.5">
                    {(['light', 'dark'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setOpts({ ...opts, theme: t })}
                        className={`px-2.5 py-1 font-bold uppercase cursor-pointer ${
                          opts.theme === t ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--bg-subtle)]'
                        }`}
                        style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-mono-jk font-bold uppercase">Backdrop Presets</div>
              <div className="flex flex-wrap gap-1.5">
                {GRADIENT_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    title={p.name}
                    onClick={() =>
                      setOpts({
                        ...opts,
                        gradientStart: p.start,
                        gradientEnd: p.end,
                        gradientAngle: p.angle
                      })
                    }
                    className="w-8 h-8 cursor-pointer jk-tactile-sm"
                    style={{
                      background: `linear-gradient(${p.angle}deg, ${p.start}, ${p.end})`,
                      borderRadius: 'var(--radius-sm)'
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between font-bold">
                <span>Color A</span>
                <input
                  type="color"
                  value={opts.gradientStart}
                  onChange={(e) => setOpts({ ...opts, gradientStart: e.target.value })}
                />
              </label>
              <label className="flex items-center justify-between font-bold">
                <span>Color B</span>
                <input
                  type="color"
                  value={opts.gradientEnd}
                  onChange={(e) => setOpts({ ...opts, gradientEnd: e.target.value })}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-bold">Padding ({opts.padding}px)</span>
              <input
                type="range"
                min={16}
                max={120}
                value={opts.padding}
                onChange={(e) => setOpts({ ...opts, padding: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-bold">Corner Radius ({opts.borderRadius}px)</span>
              <input
                type="range"
                min={0}
                max={36}
                value={opts.borderRadius}
                onChange={(e) => setOpts({ ...opts, borderRadius: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-bold">Shadow ({opts.shadow}px)</span>
              <input
                type="range"
                min={0}
                max={64}
                value={opts.shadow}
                onChange={(e) => setOpts({ ...opts, shadow: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </aside>
        </div>
      )}
    </div>
  );
}
