/** Browser-only business-card PNG renderer (manual canvas, like invoice-png).
 * Standard card ratio 1.75:1 at 1050x600 — print-friendly and WhatsApp-sharp.
 * Logo/photo drawn when they load with CORS; the card still renders without. */
import {
  cardContactLines,
  cardDesign,
  cardTheme,
  displayPhone,
  type BusinessCard,
} from "./business-card";

const W = 1050;
const H = 600;
const PAD = 64;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function loadImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!url.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Set font, shrinking until the text fits maxWidth (min 20px). */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  maxWidth: number,
) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > 20 && ctx.measureText(text).width > maxWidth) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  r: number,
  ring: string,
) {
  if (!img) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();
  // cover-fit
  const scale = Math.max((r * 2) / img.width, (r * 2) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = ring;
  ctx.stroke();
}

type Palette = ReturnType<typeof cardTheme>;

function drawContacts(
  ctx: CanvasRenderingContext2D,
  card: BusinessCard,
  x: number,
  bottomY: number,
  maxWidth: number,
  color: string,
  align: CanvasTextAlign = "left",
) {
  const lines = cardContactLines(card).slice(0, 5);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  lines.forEach((line, i) => {
    fitFont(ctx, line, 500, 29, maxWidth);
    ctx.fillText(line, x, bottomY - (lines.length - 1 - i) * 40, maxWidth);
  });
  ctx.textAlign = "left";
}

function drawNameBlock(
  ctx: CanvasRenderingContext2D,
  card: BusinessCard,
  theme: Palette,
  x: number,
  y: number,
  maxWidth: number,
  nameColor: string,
  align: CanvasTextAlign = "left",
) {
  ctx.textAlign = align;
  ctx.fillStyle = nameColor;
  fitFont(ctx, card.name || "Aapka Naam", 800, 56, maxWidth);
  ctx.fillText(card.name || "Aapka Naam", x, y, maxWidth);
  let next = y;
  if (card.title) {
    next += 44;
    ctx.fillStyle = theme.accent;
    fitFont(ctx, card.title, 700, 32, maxWidth);
    ctx.fillText(card.title, x, next, maxWidth);
  }
  if (card.tagline) {
    next += 42;
    ctx.fillStyle = theme.muted;
    ctx.globalAlpha = 0.95;
    fitFont(ctx, card.tagline, 400, 27, maxWidth);
    ctx.fillText(card.tagline, x, next, maxWidth);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "left";
  return next;
}

export async function renderCardPng(
  card: BusinessCard,
  side: "front" | "back",
  qrDataUrl?: string | null,
): Promise<Blob> {
  const theme = cardTheme(card);
  const layout = cardDesign(card).layout;
  const [face, qr] = await Promise.all([
    loadImage(card.photoUrl ?? card.logoUrl),
    side === "back" ? loadImage(qrDataUrl) : Promise.resolve(null),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  if (side === "back") {
    ctx.fillStyle = theme.header;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, H - 18, W, 18);
    drawNameBlock(ctx, card, theme, PAD, 210, 560, theme.headerText);
    ctx.fillStyle = theme.headerText;
    ctx.globalAlpha = 0.9;
    ctx.font = `600 32px ${FONT}`;
    ctx.fillText("Scan karo,", PAD, 400);
    ctx.fillText("WhatsApp par baat karo", PAD, 446);
    ctx.globalAlpha = 1;
    if (card.phone) {
      ctx.font = `700 34px ${FONT}`;
      ctx.fillText(displayPhone(card), PAD, 516);
    }
    // Big QR in a white rounded box, right side.
    const box = 400;
    const bx = W - PAD - box;
    const by = (H - box) / 2;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(bx, by, box, box, 28);
    ctx.fill();
    if (qr) ctx.drawImage(qr, bx + 24, by + 24, box - 48, box - 48);
    else {
      ctx.fillStyle = theme.muted;
      ctx.font = `800 64px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("QR", bx + box / 2, by + box / 2 + 22);
      ctx.textAlign = "left";
    }
  } else if (layout === "left") {
    ctx.fillStyle = theme.surface;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 0, 72, H);
    const x = 72 + PAD;
    if (face) drawFace(ctx, face, x + 62, 150, 62, theme.accent);
    drawNameBlock(
      ctx,
      card,
      theme,
      face ? x + 156 : x,
      140,
      W - x - PAD - (face ? 156 : 0),
      theme.text,
    );
    drawContacts(ctx, card, x, H - 64, W - x - PAD, theme.text);
  } else if (layout === "split") {
    ctx.fillStyle = theme.surface;
    ctx.fillRect(0, 0, W, H);
    const splitW = 357;
    ctx.fillStyle = theme.header;
    ctx.fillRect(W - splitW, 0, splitW, H);
    if (face) drawFace(ctx, face, W - splitW / 2, H / 2, 118, theme.accent);
    else {
      ctx.fillStyle = theme.headerText;
      ctx.font = `800 72px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText((card.name || "N").slice(0, 1).toUpperCase(), W - splitW / 2, H / 2 + 26);
      ctx.textAlign = "left";
    }
    drawNameBlock(ctx, card, theme, PAD, 150, W - splitW - PAD * 2, theme.text);
    drawContacts(ctx, card, PAD, H - 64, W - splitW - PAD * 2, theme.text);
  } else if (layout === "band") {
    ctx.fillStyle = theme.surface;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = theme.header;
    ctx.fillRect(0, 0, W, 96);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 96, W, 8);
    if (face) drawFace(ctx, face, PAD + 62, 216, 62, theme.accent);
    drawNameBlock(
      ctx,
      card,
      theme,
      face ? PAD + 156 : PAD,
      206,
      W - PAD * 2 - (face ? 156 : 0),
      theme.text,
    );
    drawContacts(ctx, card, PAD, H - 64, W - PAD * 2, theme.text);
  } else if (layout === "center") {
    ctx.fillStyle = theme.surface;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 14, W, 14);
    if (face) drawFace(ctx, face, W / 2, 128, 64, theme.accent);
    drawNameBlock(ctx, card, theme, W / 2, face ? 256 : 170, W - PAD * 2, theme.text, "center");
    drawContacts(ctx, card, W / 2, H - 58, W - PAD * 2, theme.text, "center");
  } else if (layout === "dark") {
    ctx.fillStyle = theme.header;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, H - 18, W, 18);
    if (face) drawFace(ctx, face, PAD + 62, 150, 62, theme.accent);
    drawNameBlock(
      ctx,
      card,
      theme,
      face ? PAD + 156 : PAD,
      140,
      W - PAD * 2 - (face ? 156 : 0),
      theme.headerText,
    );
    drawContacts(ctx, card, PAD, H - 64, W - PAD * 2, theme.headerText);
  } else {
    // minimal
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    if (face) drawFace(ctx, face, W - PAD - 70, 140, 70, theme.accent);
    const maxW = W - PAD * 2 - (face ? 180 : 0);
    const y = drawNameBlock(ctx, card, theme, PAD, 150, maxW, theme.text);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(PAD, y + 30, 96, 7);
    drawContacts(ctx, card, PAD, H - 64, W - PAD * 2, theme.text);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png failed"))), "image/png"),
  );
}
