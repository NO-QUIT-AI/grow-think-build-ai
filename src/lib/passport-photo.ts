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

export type Box = { x: number; y: number; width: number; height: number };

/**
 * Auto-fit crop (source pixels) so any photo — full body, half body,
 * person anywhere in frame — becomes a straight passport framing:
 * face centred, head height ~68% of frame, shoulders reaching
 * the bottom edge (crop never extends below the person, so no
 * floating head over empty background).
 * With a detected face box we anchor on it; without one we estimate
 * the head from the cut-out person bounds (shoulder width ~2.2 head
 * widths, head height ~1.35 head widths; full-body height/7.5 as a
 * cross-check, taking the smaller estimate so we never over-crop).
 */
export function autoFitCrop(
  image: { width: number; height: number },
  frame: { width: number; height: number },
  person: Box,
  face?: Box | null,
): Box {
  const aspect = frame.width / frame.height;
  let headHeight: number;
  let headTop: number;
  let centreX: number;
  if (face && face.width > 0 && face.height > 0) {
    headHeight = face.height * 1.35; // hair/forehead above + chin below the face box
    headTop = face.y - face.height * 0.28;
    centreX = face.x + face.width / 2;
  } else {
    const byShoulders = (person.width / 2.2) * 1.35;
    const byBody = person.height / 4.2; // half-body: head ~1/4.2 of visible height
    headHeight = Math.min(byShoulders, Math.max(byBody, person.height / 7.5));
    headTop = person.y;
    centreX = person.x + person.width / 2;
  }
  const personBottom = person.y + person.height;
  // Frame height must be filled by the person: crop bottom is either
  // the chest (full/half body, body continues below) or exactly the
  // cut-out bottom (headshot source). Never leave empty background
  // under the shoulders. Head top sits ~6% from the top.
  const visibleHeight = Math.max(personBottom - headTop, headHeight);
  let cropHeight = visibleHeight <= (headHeight / 0.68) * 1.25
    ? visibleHeight / 0.94 // headshot: whole visible person fills frame
    : headHeight / 0.68; // full/half body: crop to head+shoulders
  let cropWidth = cropHeight * aspect;
  const scale = Math.min(1, image.width / cropWidth, image.height / cropHeight);
  cropWidth *= scale;
  cropHeight *= scale;
  let y = headTop - cropHeight * 0.06;
  if (y < 0) y = 0;
  // Bottom-anchor: if crop would pass the person, end it exactly at
  // the person bottom and shrink (keeping aspect) instead of shifting
  // up, so shoulders/chest stay at the bottom edge.
  if (y + cropHeight > personBottom) {
    cropHeight = Math.max(personBottom - y, 1);
    cropWidth = cropHeight * aspect;
  }
  y = Math.min(y, Math.max(image.height - cropHeight, 0));
  const x = Math.min(Math.max(centreX - cropWidth / 2, 0), Math.max(image.width - cropWidth, 0));
  return { x, y, width: cropWidth, height: cropHeight };
}

/** Safe straighten angle (degrees) from eye landmarks; 0 if unsure. */
export function straightenAngle(
  leftEye?: { x: number; y: number } | null,
  rightEye?: { x: number; y: number } | null,
): number {
  if (!leftEye || !rightEye) return 0;
  const dx = rightEye.x - leftEye.x;
  if (Math.abs(dx) < 8) return 0;
  const deg = (Math.atan2(rightEye.y - leftEye.y, dx) * 180) / Math.PI;
  // Only correct a gentle tilt; a big angle means landmarks are wrong.
  return Math.abs(deg) >= 2 && Math.abs(deg) <= 20 ? -deg : 0;
}
