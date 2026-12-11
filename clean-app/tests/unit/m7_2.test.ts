import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import m72Tools from '../../src/tools/social/batch-m7-2';
import m72I18n from '../../src/i18n/tools/m7_2.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM72Ui from '../../src/tools/social/batch-m7-2-ui';
import {
  analyzeSocialCharacterCounts,
  buildResizedZipBytes,
  computeImageFitRect,
  formatHashtags,
  formatLineBreaks,
  formatSocialCaption,
  generateOgMetaTags,
  getPresetForSlug,
  renderResizedPresetCanvas,
  renderSocialCanvas,
  splitIntoThread,
  toUnicodeBold,
  toUnicodeItalic
} from '../../src/engines/social-canvas';

const EXPECTED_SLUGS = [
  'caption-formatter',
  'hashtag-formatter',
  'instagram-post-image',
  'instagram-story-image',
  'line-break-formatter',
  'linkedin-banner-image',
  'linkedin-post-image',
  'og-image-maker',
  'profile-picture-maker',
  'social-character-counter',
  'social-image-maker',
  'social-image-resizer',
  'thread-splitter',
  'x-header-image',
  'x-post-image',
  'youtube-banner-image',
  'youtube-thumbnail-image'
] as const;

function createMockCanvas() {
  const calls = {
    fillText: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    arc: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn()
  };

  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: calls.fillRect,
    strokeRect: calls.strokeRect,
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    arc: calls.arc,
    fillText: calls.fillText,
    drawImage: calls.drawImage,
    setLineDash: calls.setLineDash,
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    measureText: vi.fn((txt: string) => ({ width: txt.length * 10 }))
  } as unknown as CanvasRenderingContext2D;

  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    toDataURL: vi.fn(() => 'data:image/png;base64,iVBORw0KGgo=')
  } as unknown as HTMLCanvasElement;

  return { canvas, calls };
}

describe('M7.2 catalog & i18n metadata', () => {
  it('registers all 17 M7.2 social slugs with complete English metadata', () => {
    const slugs = m72Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());
    expect(m72Tools).toHaveLength(17);

    for (const tool of m72Tools) {
      expect(tool.category).toBe('social');
      expect(tool.milestone).toBe('M7.2');
      expect(typeof tool.load).toBe('function');

      const meta = (m72I18n as Record<string, { name?: string; shortDesc?: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name?.trim().length).toBeGreaterThan(2);
      expect(meta.shortDesc?.trim().length).toBeGreaterThan(20);
    }
  });

  it('defines exact preset dimensions for every platform canvas tool', () => {
    expect(getPresetForSlug('instagram-post-image')).toMatchObject({ width: 1080, height: 1080 });
    expect(getPresetForSlug('instagram-story-image')).toMatchObject({ width: 1080, height: 1920 });
    expect(getPresetForSlug('linkedin-banner-image')).toMatchObject({ width: 1584, height: 396 });
    expect(getPresetForSlug('linkedin-post-image')).toMatchObject({ width: 1200, height: 627 });
    expect(getPresetForSlug('og-image-maker')).toMatchObject({ width: 1200, height: 630 });
    expect(getPresetForSlug('profile-picture-maker')).toMatchObject({ width: 800, height: 800 });
    expect(getPresetForSlug('x-header-image')).toMatchObject({ width: 1500, height: 500 });
    expect(getPresetForSlug('x-post-image')).toMatchObject({ width: 1200, height: 675 });
    expect(getPresetForSlug('youtube-banner-image')).toMatchObject({ width: 2560, height: 1440 });
    expect(getPresetForSlug('youtube-thumbnail-image')).toMatchObject({ width: 1280, height: 720 });
    expect(getPresetForSlug('youtube-banner-image').safeZones).toHaveLength(3);
  });
});

describe('M7.2 social canvas engine, OG tags & fflate ZIP', () => {
  it('computes cover, contain, and fill image fit rectangles accurately', () => {
    const cover = computeImageFitRect(1600, 800, 1080, 1080, 'cover');
    expect(cover.width).toBe(2160);
    expect(cover.height).toBe(1080);
    expect(cover.x).toBe(-540);

    const contain = computeImageFitRect(1600, 800, 1080, 1080, 'contain');
    expect(contain.width).toBe(1080);
    expect(contain.height).toBe(540);
    expect(contain.y).toBe(270);

    const fill = computeImageFitRect(1600, 800, 1200, 630, 'fill');
    expect(fill).toEqual({ x: 0, y: 0, width: 1200, height: 630 });
  });

  it('renders standard, circular profile, and safe-zone canvas overlays', () => {
    const { canvas, calls } = createMockCanvas();
    const ytPreset = getPresetForSlug('youtube-banner-image');

    renderSocialCanvas(canvas, {
      width: ytPreset.width,
      height: ytPreset.height,
      backgroundMode: 'linear-gradient',
      colorA: '#ffd84d',
      colorB: '#ffa94d',
      gradientAngle: 135,
      patternDots: true,
      headline: 'Channel Title',
      subhead: 'Weekly episodes',
      badge: 'NEW',
      textColor: '#111111',
      accentColor: '#6ee7b7',
      textAlign: 'left',
      headlineSize: 64,
      subheadSize: 28,
      fontFamily: 'sans-serif',
      imageFit: 'cover',
      imageOpacity: 1,
      imageZoom: 1,
      imageOffsetX: 0,
      imageOffsetY: 0,
      scrimOpacity: 0,
      showSafeZones: true,
      safeZones: ytPreset.safeZones,
      borderFrame: true
    });

    expect(canvas.width).toBe(2560);
    expect(canvas.height).toBe(1440);
    expect(calls.fillText).toHaveBeenCalled();
    expect(calls.setLineDash).toHaveBeenCalledWith([12, 8]);

    // Circular profile picture with ring
    const { canvas: avatarCanvas, calls: avatarCalls } = createMockCanvas();
    renderSocialCanvas(avatarCanvas, {
      width: 800,
      height: 800,
      backgroundMode: 'solid',
      colorA: '#5b7cfa',
      colorB: '#5b7cfa',
      gradientAngle: 0,
      patternDots: false,
      headline: 'VA',
      subhead: '',
      badge: '',
      textColor: '#ffffff',
      accentColor: '#ffd84d',
      textAlign: 'center',
      headlineSize: 220,
      subheadSize: 24,
      fontFamily: 'sans-serif',
      imageFit: 'cover',
      imageOpacity: 1,
      imageZoom: 1,
      imageOffsetX: 0,
      imageOffsetY: 0,
      scrimOpacity: 0,
      circularMask: true,
      ringWidth: 20,
      ringColor: '#ffd84d',
      showSafeZones: false
    });
    expect(avatarCanvas.width).toBe(800);
    expect(avatarCanvas.height).toBe(800);
    expect(avatarCalls.arc).toHaveBeenCalled();

    // Resized preset canvas
    const { canvas: resizedCanvas } = createMockCanvas();
    renderResizedPresetCanvas(
      resizedCanvas,
      { width: 1200, height: 675, label: 'X Post' },
      null,
      0,
      0,
      'cover',
      '#111111'
    );
    expect(resizedCanvas.width).toBe(1200);
    expect(resizedCanvas.height).toBe(675);
  });

  it('escapes HTML attributes in OG meta tags and packages ZIP archives via fflate', () => {
    const tags = generateOgMetaTags({
      title: 'Hello "World" & <Friends>',
      description: 'Fast offline tools',
      url: 'https://jellykitsite.github.io/',
      imageUrl: 'https://jellykitsite.github.io/og.png',
      twitterHandle: 'arorabuilds',
      width: 1200,
      height: 630
    });
    expect(tags).toContain('content="Hello &quot;World&quot; &amp; &lt;Friends&gt;"');
    expect(tags).toContain('property="og:image:width" content="1200"');
    expect(tags).toContain('name="twitter:site" content="@arorabuilds"');

    const zipBytes = buildResizedZipBytes([
      { filename: 'instagram-post-1080x1080.png', bytes: new Uint8Array([1, 2, 3, 4]) },
      { filename: 'og-image-1200x630.png', bytes: new Uint8Array([5, 6, 7]) }
    ]);
    // Valid PKZIP header
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);
    const extracted = unzipSync(zipBytes);
    expect(Object.keys(extracted)).toEqual([
      'instagram-post-1080x1080.png',
      'og-image-1200x630.png'
    ]);
    expect(Array.from(extracted['instagram-post-1080x1080.png'])).toEqual([1, 2, 3, 4]);
  });
});

describe('M7.2 social copy formatters & counters', () => {
  it('formats captions with Unicode bold/italic, bullets, CTA, and spacing', () => {
    expect(toUnicodeBold('Hello 123')).not.toBe('Hello 123');
    expect(toUnicodeItalic('Italic')).not.toBe('Italic');

    const res = formatSocialCaption('**Hook Title**\n\n- Point A\n- Point B', {
      bulletStyle: 'arrow',
      preserveSpacing: true,
      boldFirstLine: false,
      convertMarkdownInline: true,
      ctaLine: 'Follow us!',
      hashtagsLine: '#webdev'
    });
    expect(res.formatted).toContain(toUnicodeBold('Hook Title'));
    expect(res.formatted).toContain('→ Point A');
    expect(res.formatted).toContain('\u2063');
    expect(res.formatted).toContain('Follow us!');
    expect(res.formatted).toContain('#webdev');
  });

  it('normalizes, deduplicates, sorts, and limits hashtags', () => {
    const res = formatHashtags('web_dev, #JavaScript, webdev, react-tips, #OpenSource', {
      caseStyle: 'pascal',
      includeHash: true,
      deduplicate: true,
      sortAlphabetical: true,
      separator: 'space'
    });
    expect(res.duplicatesRemoved).toBe(1);
    expect(res.tags).toEqual(['#JavaScript', '#OpenSource', '#ReactTips', '#WebDev']);
    expect(res.formatted).toBe('#JavaScript #OpenSource #ReactTips #WebDev');

    const limited = formatHashtags('a b c d e', {
      caseStyle: 'lower',
      includeHash: false,
      deduplicate: true,
      sortAlphabetical: false,
      separator: 'newline',
      maxCount: 3
    });
    expect(limited.tags).toEqual(['a', 'b', 'c']);
    expect(limited.formatted).toBe('a\nb\nc');
  });

  it('preserves blank lines for Instagram/LinkedIn and analyzes platform limits', () => {
    const lb = formatLineBreaks('Line 1   \n\n\n\nLine 2', {
      spacerMode: 'invisible',
      trimTrailingSpaces: true,
      collapseExcessiveBlanks: true
    });
    expect(lb.blankLinesPreserved).toBe(2);
    expect(lb.formatted).toBe('Line 1\n\u2063\n\u2063\nLine 2');

    const counts = analyzeSocialCharacterCounts(
      'Check https://jellykitsite.github.io/tools/og-image-maker/ #webdev @arorabuilds'
    );
    expect(counts.urls).toBe(1);
    expect(counts.hashtags).toBe(1);
    expect(counts.mentions).toBe(1);
    expect(counts.xWeightedChars).toBeLessThan(counts.chars);
    const xStandard = counts.platforms.find((p) => p.id === 'x-post')!;
    expect(xStandard.limit).toBe(280);
    expect(xStandard.overLimit).toBe(false);
  });

  it('splits threads at word boundaries with 1/N, (1), 1., and none styles strictly within maxLength', () => {
    const sample = Array.from({ length: 45 }, (_, i) => `word${i}`).join(' ');
    for (const style of ['1/N', '(1)', '1.', 'none'] as const) {
      const posts = splitIntoThread(sample, {
        maxLength: 100,
        numberingStyle: style,
        numberPosition: 'end',
        respectManualBreaks: true
      });
      expect(posts.length).toBeGreaterThan(2);
      for (const p of posts) {
        expect(p.charCount).toBeLessThanOrEqual(100);
      }
      if (style === '1/N') {
        expect(posts[0].text.endsWith(`1/${posts.length}`)).toBe(true);
      } else if (style === '(1)') {
        expect(posts[0].text.endsWith('(1)')).toBe(true);
      } else if (style === '1.') {
        expect(posts[0].text.endsWith('1.')).toBe(true);
      }
    }

    const manual = splitIntoThread('First part\n---\nSecond part', {
      maxLength: 280,
      numberingStyle: '1/N',
      numberPosition: 'start',
      respectManualBreaks: true
    });
    expect(manual).toHaveLength(2);
    expect(manual[0].text).toBe('1/2 First part');
    expect(manual[1].text).toBe('2/2 Second part');
  });
});

describe('M7.2 React UI smoke across all 17 tools', () => {
  it('renders every M7.2 tool UI cleanly in jsdom', async () => {
    const getCtxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      for (const tool of m72Tools) {
        await act(async () => {
          root.render(createElement(BatchM72Ui, { tool }));
        });
        expect(container.textContent?.trim().length).toBeGreaterThan(20);
      }
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      getCtxSpy.mockRestore();
    }
  });
});
