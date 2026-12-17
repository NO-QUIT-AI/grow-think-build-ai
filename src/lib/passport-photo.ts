// Passport Photo Maker helpers (pure, unit-tested).
// Sizes checked Dec 2026: Pakistan passport/CNIC/NICOP 35x45mm;
// UAE visa/Emirates ID commonly 35x45mm, UAE passport 40x60mm (4x6cm);
// US/India-style 2x2 inch. Offices change rules, so the UI tells users
// to confirm the size printed on their form.

export type PassportPreset = {
  id: "pakistan" | "uae-visa" | "uae-passport" | "two-by-two";
  widthMm: number;
  heightMm: number;
};

export const PASSPORT_PRESETS: PassportPreset[] = [
  { id: "pakistan", widthMm: 35, heightMm: 45 },
  { id: "uae-visa", widthMm: 35, heightMm: 45 },
  { id: "uae-passport", widthMm: 40, heightMm: 60 },
  { id: "two-by-two", widthMm: 50.8, heightMm: 50.8 },
];

export const PASSPORT_BACKGROUNDS = [
  { id: "white", hex: "#ffffff" },
  { id: "blue", hex: "#3b82c4" },
  { id: "light-blue", hex: "#dbeafe" },
  { id: "red", hex: "#dc2626" },
] as const;

export type PassportBackgroundId = (typeof PASSPORT_BACKGROUNDS)[number]["id"];

/** Pixels for a millimetre size at the given DPI (300 = print quality). */
export function mmToPx(mm: number, dpi = 300): number {
  return Math.round((mm / 25.4) * dpi);
}

export function presetPixels(preset: PassportPreset, dpi = 300): { width: number; height: number } {
  return { width: mmToPx(preset.widthMm, dpi), height: mmToPx(preset.heightMm, dpi) };
}

export type PrintSheetLayout = {
  sheetWidth: number;
  sheetHeight: number;
  cols: number;
  rows: number;
  copies: number;
  positions: { x: number; y: number }[];
};

/**
 * Lay copies of one photo on a 4x6 inch sheet at 300 DPI
 * (1800x1200 landscape, or 1200x1800 if that fits more copies).
 * Small gap between copies for cutting.
 */
export function printSheetLayout(photoWidth: number, photoHeight: number, gap = 24): PrintSheetLayout {
  // Shrink the cutting gap when it would cost a whole row/column
  // (e.g. 2x2 inch photos fit 2x3 on 4x6 only with a small gap).
  const options = [gap, 12, 4, 0].flatMap((g) =>
    [
      { sheetWidth: 1800, sheetHeight: 1200 },
      { sheetWidth: 1200, sheetHeight: 1800 },
    ].map((sheet) => {
      const cols = Math.max(1, Math.floor((sheet.sheetWidth + g) / (photoWidth + g)));
      const rows = Math.max(1, Math.floor((sheet.sheetHeight + g) / (photoHeight + g)));
      return { ...sheet, cols, rows, copies: cols * rows, gap: g };
    }),
  );
  const best = options.reduce((a, b) => (b.copies > a.copies ? b : a));
  gap = best.gap;
  const usedW = best.cols * photoWidth + (best.cols - 1) * gap;
  const usedH = best.rows * photoHeight + (best.rows - 1) * gap;
  const startX = Math.round((best.sheetWidth - usedW) / 2);
  const startY = Math.round((best.sheetHeight - usedH) / 2);
  const positions: { x: number; y: number }[] = [];
  for (let r = 0; r < best.rows; r++) {
    for (let c = 0; c < best.cols; c++) {
      positions.push({ x: startX + c * (photoWidth + gap), y: startY + r * (photoHeight + gap) });
    }
  }
  return { ...best, positions };
}

/**
 * Where to draw the cut-out person inside the passport frame.
 * Person height fills `fill` of the frame height (head near the top,
 * shoulders at the bottom), centred horizontally, plus user drag
 * offsets expressed as fractions of the frame size.
 */
export function personPlacement(
  frame: { width: number; height: number },
  personAspect: number,
  zoom: number,
  offset: { x: number; y: number },
): { x: number; y: number; width: number; height: number } {
  const height = frame.height * 0.94 * zoom;
  const width = height * personAspect;
  return {
    x: (frame.width - width) / 2 + offset.x * frame.width,
    y: frame.height - height + offset.y * frame.height,
    width,
    height,
  };
}
