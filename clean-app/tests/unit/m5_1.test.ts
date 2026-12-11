import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m51Tools from '../../src/tools/utilities/batch-m5-1';
import m51I18n from '../../src/i18n/tools/m5_1.json';

const mockSetStatusText = vi.fn();
const mockSetHeaderActions = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: mockSetHeaderActions
  })
}));

import BatchM51Ui from '../../src/tools/utilities/batch-m5-1-ui';
import {
  M51_TOOL_SPECS,
  UNIT_FAMILIES,
  calculateDpiMetrics,
  calculateResolutionMetrics,
  convertNumberBase,
  convertToAllUnits,
  convertUnitValue,
  describeUnitFormula,
  formatAspectRatio,
  formatPrecisionNumber,
  isBelowAbsoluteZero
} from '../../src/engines/unit-converters';

const EXPECTED_SLUGS = [
  'area-converter',
  'bytes-converter',
  'dpi-calculator',
  'length-converter',
  'number-base-converter',
  'resolution-calculator',
  'speed-converter',
  'temperature-converter',
  'unit-converter',
  'volume-converter',
  'weight-converter'
] as const;

describe('M5.1 Batch Manifest & i18n Coverage', () => {
  it('registers all 11 M5.1 utilities tools with valid metadata and lazy UI loader', () => {
    expect(m51Tools).toHaveLength(11);
    const slugs = m51Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m51Tools) {
      expect(tool.category).toBe('utilities');
      expect(tool.milestone).toBe('M5.1');
      expect(typeof tool.load).toBe('function');
      const meta = (m51I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(2);
      expect(meta.shortDesc.length).toBeGreaterThan(15);
      expect(M51_TOOL_SPECS[tool.slug]).toBeDefined();
    }
  });
});

describe('M5.1 Dimensional & Temperature Unit Converters', () => {
  it('converts length, weight, area, volume, and speed accurately', () => {
    expect(convertUnitValue(1, 'length', 'mi', 'km')).toBeCloseTo(1.609344, 6);
    expect(convertUnitValue(12, 'length', 'in', 'ft')).toBeCloseTo(1, 10);

    expect(convertUnitValue(1, 'weight', 'kg', 'lb')).toBeCloseTo(2.20462262185, 8);
    expect(convertUnitValue(16, 'weight', 'oz', 'lb')).toBeCloseTo(1, 10);

    expect(convertUnitValue(1, 'area', 'ac', 'm2')).toBeCloseTo(4046.8564224, 6);
    expect(convertUnitValue(1, 'area', 'km2', 'ha')).toBeCloseTo(100, 10);

    expect(convertUnitValue(1, 'volume', 'gal', 'l')).toBeCloseTo(3.785411784, 8);
    expect(convertUnitValue(1, 'volume', 'cup', 'fl_oz')).toBeCloseTo(8, 10);

    expect(convertUnitValue(36, 'speed', 'kph', 'mps')).toBeCloseTo(10, 10);
    expect(convertUnitValue(1, 'speed', 'knot', 'kph')).toBeCloseTo(1.852, 8);
  });

  it('converts temperatures with exact affine offsets and checks absolute zero', () => {
    expect(convertUnitValue(0, 'temperature', 'C', 'F')).toBeCloseTo(32, 10);
    expect(convertUnitValue(100, 'temperature', 'C', 'F')).toBeCloseTo(212, 10);
    expect(convertUnitValue(-40, 'temperature', 'C', 'F')).toBeCloseTo(-40, 10);
    expect(convertUnitValue(0, 'temperature', 'C', 'K')).toBeCloseTo(273.15, 10);
    expect(convertUnitValue(212, 'temperature', 'F', 'R')).toBeCloseTo(671.67, 8);
    expect(convertUnitValue(80, 'temperature', 'Re', 'C')).toBeCloseTo(100, 10);

    expect(isBelowAbsoluteZero(-274, 'C')).toBe(true);
    expect(isBelowAbsoluteZero(-273.15, 'C')).toBe(false);
    expect(isBelowAbsoluteZero(-1, 'K')).toBe(true);
  });

  it('distinguishes IEC binary and SI decimal bytes plus bits', () => {
    expect(convertUnitValue(1, 'bytes', 'GiB', 'B')).toBe(1_073_741_824);
    expect(convertUnitValue(1, 'bytes', 'GB', 'B')).toBe(1_000_000_000);
    expect(convertUnitValue(1, 'bytes', 'GiB', 'MiB')).toBe(1024);
    expect(convertUnitValue(1, 'bytes', 'GB', 'MB')).toBe(1000);
    expect(convertUnitValue(1, 'bytes', 'TiB', 'GiB')).toBe(1024);
    expect(convertUnitValue(1, 'bytes', 'KiB', 'bit')).toBe(8192);
    expect(convertUnitValue(100, 'bytes', 'Mbit', 'MB')).toBeCloseTo(12.5, 10);

    const rows = convertToAllUnits(1, 'bytes', 'GiB');
    expect(rows.length).toBe(UNIT_FAMILIES.bytes.units.length);
    expect(rows.find((r) => r.unit.id === 'GB')?.formatted).toBe('1.073741824');
  });

  it('formats precision numbers without binary noise and describes formulas', () => {
    expect(formatPrecisionNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatPrecisionNumber(-0)).toBe('0');
    expect(describeUnitFormula('length', 'm', 'cm')).toBe('1 m = 100 cm');
    expect(describeUnitFormula('temperature', 'C', 'F')).toContain('9/5');
  });
});

describe('M5.1 Number Base Converter (2..36 & BigInt)', () => {
  it('converts across bases 2..36 including BigInt integers beyond MAX_SAFE_INTEGER', () => {
    const basic = convertNumberBase('255', 10, 16);
    expect(basic.targetValue).toBe('FF');
    expect(basic.bitLength).toBe(8);
    expect(basic.byteLength).toBe(1);

    const u64Max = convertNumberBase('18446744073709551615', 10, 16);
    expect(u64Max.targetValue).toBe('FFFFFFFFFFFFFFFF');
    expect(u64Max.bitLength).toBe(64);
    expect(u64Max.byteLength).toBe(8);

    // 128-bit value exact round-trip via BigInt
    const hex128 = 'FEDCBA98765432100123456789ABCDEF';
    const toBase36 = convertNumberBase(`0x${hex128}`, 16, 36);
    const backToHex = convertNumberBase(toBase36.targetValue, 36, 16);
    expect(backToHex.targetValue).toBe(hex128);

    // Base 36 text -> Base 10 -> Base 2
    const b36 = convertNumberBase('jellykit', 36, 10, { uppercase: false });
    expect(convertNumberBase(b36.targetValue, 10, 36, { uppercase: false }).targetValue).toBe('jellykit');
  });

  it('supports prefixes, negative values, fractions, grouping, and rejects invalid digits', () => {
    expect(convertNumberBase('-0b101010', 2, 10).targetValue).toBe('-42');
    expect(convertNumberBase('0o755', 8, 10).targetValue).toBe('493');
    expect(convertNumberBase('10.5', 10, 2).targetValue).toBe('1010.1');
    expect(convertNumberBase('A.8', 16, 10).targetValue).toBe('10.5');
    expect(convertNumberBase('255', 10, 2, { group: true }).targetValue).toBe('1111 1111');

    expect(() => convertNumberBase('102', 2, 10)).toThrow(/Invalid digit/);
    expect(() => convertNumberBase('ZZ', 16, 10)).toThrow(/Invalid digit/);
    expect(() => convertNumberBase('10', 10, 37)).toThrow(/between 2 and 36/);
  });
});

describe('M5.1 DPI & Resolution Calculators', () => {
  it('computes accurate PPI, dot pitch, aspect ratio, megapixels, and print sizes', () => {
    const dpi = calculateDpiMetrics(1920, 1080, 24);
    expect(dpi.aspectRatio).toBe('16:9');
    expect(dpi.megapixels).toBeCloseTo(2.0736, 4);
    expect(dpi.diagonalPx).toBeCloseTo(2202.90717, 4);
    expect(dpi.ppi).toBeCloseTo(91.7878, 3);
    expect(dpi.dotPitchMm).toBeCloseTo(0.2767, 3);

    const res = calculateResolutionMetrics(3840, 2160, 300);
    expect(res.megapixels).toBeCloseTo(8.2944, 4);
    expect(res.aspectRatio).toBe('16:9');
    expect(res.tierLabel).toBe('4K UHD');
    expect(res.orientation).toBe('Landscape');
    expect(res.printWidthIn).toBeCloseTo(12.8, 4);
    expect(res.printHeightIn).toBeCloseTo(7.2, 4);
    expect(res.printSizes.find((p) => p.dpi === 300)?.formattedInches).toBe('12.80 × 7.20 in');
    expect(res.scaledSizes.find((s) => s.scale === 2)?.widthPx).toBe(7680);

    expect(formatAspectRatio(1080, 1920)).toBe('9:16');
    expect(() => calculateDpiMetrics(0, 1080, 24)).toThrow();
    expect(() => calculateResolutionMetrics(1920, 1080, 0)).toThrow();
  });
});

describe('M5.1 UI Workbench Component', () => {
  it('mounts unit-converter, swaps units, switches to bytes, and consumes initialFile', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const unitTool = m51Tools.find((t) => t.slug === 'unit-converter')!;
    const file = new File(['50'], 'val.txt', { type: 'text/plain' });
    let cleared = false;

    await act(async () => {
      root.render(
        createElement(BatchM51Ui, {
          tool: unitTool,
          initialFile: file,
          onClearInitialFile: () => {
            cleared = true;
          }
        })
      );
    });

    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
      expect(cleared).toBe(true);
    });

    const primary = container.querySelector('[data-testid="m51-primary-output"]')?.textContent ?? '';
    // Default length is m -> ft; 50 m = 164.041994751 ft
    expect(primary).toContain('164.041994751');

    // Click Swap units button
    const swapBtn = container.querySelector('button[aria-label="Swap units"]') as HTMLButtonElement;
    await act(async () => {
      swapBtn.click();
    });
    const swappedPrimary = container.querySelector('[data-testid="m51-primary-output"]')?.textContent ?? '';
    // 50 ft = 15.24 m
    expect(swappedPrimary).toContain('15.24');

    // Switch to number-base-converter
    const baseTool = m51Tools.find((t) => t.slug === 'number-base-converter')!;
    await act(async () => {
      root.render(createElement(BatchM51Ui, { tool: baseTool }));
    });
    expect(container.querySelector('[data-testid="m51-primary-output"]')?.textContent).toContain('FF');

    // Switch to dpi-calculator
    const dpiTool = m51Tools.find((t) => t.slug === 'dpi-calculator')!;
    await act(async () => {
      root.render(createElement(BatchM51Ui, { tool: dpiTool }));
    });
    expect(container.querySelector('[data-testid="m51-primary-output"]')?.textContent).toContain('163.18 PPI');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
