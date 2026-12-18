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
export function printSheetLayout(
  photoWidth: number,
  photoHeight: number,
  gap = 24,
): PrintSheetLayout {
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

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Sanity-check a detected face against the cut-out person bounds.
 * Detectors occasionally fire on a speck, on background clutter
 * outside the person, or return a box wider than the person itself;
 * anchoring the crop on any of those ruins the framing, so such
 * boxes are ignored and the person-bounds fallback is used instead.
 */
export function isPlausibleFace(face: Box, person: Box): boolean {
  if (![face.x, face.y, face.width, face.height].every(Number.isFinite)) return false;
  if (face.width <= 0 || face.height <= 0 || person.width <= 0 || person.height <= 0) return false;
  // Wider/taller than the whole person cannot be their face.
  if (face.width > person.width || face.height > person.height) return false;
  // Tiny speck relative to the person (a real face is at least a few
  // percent of the visible person, even in a full-body photo).
  if (face.width < person.width * 0.06 || face.height < person.height * 0.025) return false;
  // Mostly outside the person bounds: centre must sit inside the
  // person (small margin for hair/edge boxes) and at least half the
  // face box must overlap the person.
  const cx = face.x + face.width / 2;
  const cy = face.y + face.height / 2;
  const mx = person.width * 0.1;
  const my = person.height * 0.1;
  if (cx < person.x - mx || cx > person.x + person.width + mx) return false;
  if (cy < person.y - my || cy > person.y + person.height + my) return false;
  const overlapW =
    Math.min(face.x + face.width, person.x + person.width) - Math.max(face.x, person.x);
  const overlapH =
    Math.min(face.y + face.height, person.y + person.height) - Math.max(face.y, person.y);
  if (overlapW <= 0 || overlapH <= 0) return false;
  return overlapW * overlapH >= face.width * face.height * 0.5;
}

/** Axis-aligned bounding box of `box` rotated by `angleDegrees`
 *  around `centre` (same rotation the canvas straighten applies),
 *  so a face box stays valid after the cut-out is straightened. */
export function rotateBox(box: Box, angleDegrees: number, centre: { x: number; y: number }): Box {
  const rad = (angleDegrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x, y: box.y + box.height },
    { x: box.x + box.width, y: box.y + box.height },
  ].map((p) => {
    const dx = p.x - centre.x;
    const dy = p.y - centre.y;
    return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
  });
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Fraction of the image covered by alpha bounds (0..1). A cut-out
 *  under ~1% is a speck (noise the model kept), not a person. */
export function boundsAreaFraction(bounds: {
  left: number;
  top: number;
  right: number;
  bottom: number;
}): number {
  return Math.max(0, bounds.right - bounds.left) * Math.max(0, bounds.bottom - bounds.top);
}

export function isSpeckBounds(bounds: {
  left: number;
  top: number;
  right: number;
  bottom: number;
}): boolean {
  return boundsAreaFraction(bounds) < 0.01;
}

/**
 * Drag offset limit (fraction of frame) scaled by zoom: at low zoom
 * the person is small and a big offset pushes them out of frame;
 * at high zoom a larger offset still keeps them covering it.
 */
export function clampOffsetForZoom(
  offset: { x: number; y: number },
  zoom: number,
): { x: number; y: number } {
  const limit = clamp(zoom * 0.35, 0.12, 0.6);
  return { x: clamp(offset.x, -limit, limit), y: clamp(offset.y, -limit, limit) };
}

/**
 * Auto-fit crop (source pixels) so any photo — full body, half body,
 * person anywhere in frame — becomes a straight passport framing:
 * face centred, head height ~68% of frame, shoulders reaching
 * the bottom edge (crop never extends below the person, so no
 * floating head over empty background).
 * With a plausible detected face box we anchor on it. Without one:
 * a headshot-shaped person (bounds aspect >= 0.72, or shoulders
 * truncated at the image edge in a close selfie) is already framed,
 * so the whole visible person fills 94% of the crop height with
 * shoulders at the bottom — estimating a head from shoulder width
 * there over-zooms into hair/forehead. Otherwise (half/full body)
 * head height is estimated as shoulder width / 2.8, clamped to
 * [personHeight/7.5, personHeight/1.35] so neither a distant
 * full-body nor a cropped torso estimate goes wild.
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
  let headshot = false;
  const plausibleFace = face && isPlausibleFace(face, person) ? face : null;
  if (plausibleFace) {
    headHeight = plausibleFace.height * 1.35; // hair/forehead above + chin below the face box
    headTop = plausibleFace.y - plausibleFace.height * 0.28;
    centreX = plausibleFace.x + plausibleFace.width / 2;
  } else {
    headTop = person.y;
    centreX = person.x + person.width / 2;
    const personAspect = person.height > 0 ? person.width / person.height : 0;
    // Shoulders running off the left/right edge mean a close selfie:
    // visible width understates shoulder width, so width-based head
    // estimates over-zoom. The aspect floor keeps a full-body photo
    // whose arm touches an edge out of the headshot regime.
    const edgeMargin = Math.max(2, image.width * 0.01);
    const shouldersTruncated =
      person.x <= edgeMargin || person.x + person.width >= image.width - edgeMargin;
    headshot = personAspect >= 0.72 || (shouldersTruncated && personAspect >= 0.45);
    headHeight = clamp(person.width / 2.8, person.height / 7.5, person.height / 1.35);
  }
  const personBottom = person.y + person.height;
  // Frame height must be filled by the person: crop bottom is either
  // the chest (full/half body, body continues below) or exactly the
  // cut-out bottom (headshot source). Never leave empty background
  // under the shoulders. Head top sits ~6% from the top.
  const visibleHeight = Math.max(personBottom - headTop, headHeight);
  let cropHeight =
    headshot || visibleHeight <= (headHeight / 0.68) * 1.25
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
