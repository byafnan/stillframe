import { describe, expect, it } from 'vitest';
import { computeSheetLayout, type SheetOptions } from '../src/core/contactSheet';

const baseOptions: SheetOptions = {
  cols: 3,
  rows: 3,
  width: 1200,
  padding: 20,
  gap: 10,
  showTimestamps: true,
  showHeader: true,
  theme: 'light',
};

describe('computeSheetLayout', () => {
  it('lays out landscape 16:9 cells without overlap', () => {
    const layout = computeSheetLayout(1920, 1080, baseOptions);
    expect(layout.cells).toHaveLength(9);
    expect(layout.headerHeight).toBeGreaterThan(0);

    const first = layout.cells[0];
    const second = layout.cells[1];
    const secondRow = layout.cells[3];

    expect(second.x).toBeGreaterThanOrEqual(first.x + first.width + baseOptions.gap);
    expect(secondRow.y).toBeGreaterThan(first.labelY);
    expect(layout.canvasWidth).toBe(1200);
    expect(layout.canvasHeight).toBeGreaterThan(first.y + first.height);
  });

  it('keeps portrait aspect ratio taller than width', () => {
    const layout = computeSheetLayout(1080, 1920, { ...baseOptions, cols: 2, rows: 2 });
    expect(layout.cells).toHaveLength(4);
    expect(layout.cells[0].height).toBeGreaterThan(layout.cells[0].width);
  });

  it('handles square videos and disabled header/timestamps', () => {
    const layout = computeSheetLayout(1000, 1000, {
      ...baseOptions,
      cols: 4,
      rows: 4,
      showHeader: false,
      showTimestamps: false,
    });
    expect(layout.cells).toHaveLength(16);
    expect(layout.headerHeight).toBe(0);
    expect(layout.cells[0].width).toBe(layout.cells[0].height);
    expect(layout.cells[0].y).toBe(baseOptions.padding);
  });

  it('clamps invalid dimensions and degenerate padding/gap values', () => {
    const fallback = computeSheetLayout(0, Number.NaN, {
      ...baseOptions,
      cols: 0,
      rows: -2,
      width: 100,
      padding: -10,
      gap: -5,
    });
    expect(fallback.canvasWidth).toBe(320);
    expect(fallback.cells).toHaveLength(1);
    expect(fallback.cells[0].width).toBeGreaterThan(0);
    expect(fallback.cells[0].height).toBeGreaterThan(0);

    const cramped = computeSheetLayout(1920, 1080, {
      ...baseOptions,
      width: 320,
      padding: 200,
      cols: 4,
      rows: 1,
    });
    expect(cramped.cells.every((c) => c.width >= 1 && c.height >= 1)).toBe(true);
  });

  it('keeps all cells within canvas bounds with zero gap', () => {
    const layout = computeSheetLayout(1280, 720, {
      ...baseOptions,
      gap: 0,
      showHeader: false,
      showTimestamps: true,
    });
    for (const cell of layout.cells) {
      expect(cell.x).toBeGreaterThanOrEqual(baseOptions.padding);
      expect(cell.x + cell.width).toBeLessThanOrEqual(layout.canvasWidth - baseOptions.padding);
      expect(cell.y + cell.height).toBeLessThanOrEqual(layout.canvasHeight - baseOptions.padding);
    }
  });
});
