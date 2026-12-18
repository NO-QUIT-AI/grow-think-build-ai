/** Browser-only invoice PNG renderer (manual canvas — no html-to-image dep).
 * PNG is what shopkeepers actually share on WhatsApp. Logo is drawn when it
 * loads with CORS; otherwise the invoice still renders without it. */
import { MENU_THEMES } from "./qr-menu";
import { formatMoney, invoiceTotals, type Invoice } from "./invoice";
import { parsePrice } from "./whatsapp-order";

const W = 1080;
const PAD = 72;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = trial;
    }
    lines.push(line);
  }
  return lines;
}

function loadLogo(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function renderInvoicePng(invoice: Invoice): Promise<Blob> {
  const theme = MENU_THEMES.find((t) => t.id === invoice.theme) ?? MENU_THEMES[0];
  const totals = invoiceTotals(invoice);
  const money = (n: number) => formatMoney(n, invoice.currency);
  const logo = await loadLogo(invoice.logoUrl);

  // Measure first on a scratch canvas so the real one is exactly tall enough.
  const scratch = document.createElement("canvas").getContext("2d")!;
  const itemLines = invoice.items.map((item) => {
    scratch.font = `600 34px ${FONT}`;
    return wrap(scratch, item.description, 470);
  });
  scratch.font = `400 30px ${FONT}`;
  const noteLines = invoice.notes ? wrap(scratch, invoice.notes, W - PAD * 2 - 40) : [];
  const summaryRows =
    2 + // subtotal + grand total
    (totals.discount > 0 ? 1 : 0) +
    (totals.vat > 0 ? 1 : 0) +
    (totals.delivery > 0 ? 1 : 0) +
    (totals.paid > 0 || totals.changeDue > 0 ? 2 : 0);
  const itemsHeight = itemLines.reduce((sum, l) => sum + Math.max(l.length, 1) * 44 + 26, 0);
  const billToHeight = invoice.customerName || invoice.customerPhone ? 130 : 0;
  const height =
    210 + // header
    110 + // meta
    billToHeight +
    70 + // table head
    itemsHeight +
    summaryRows * 52 +
    40 +
    (noteLines.length ? noteLines.length * 42 + 90 : 0) +
    90; // footer

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = theme.surface;
  ctx.fillRect(0, 0, W, height);

  // Header band
  ctx.fillStyle = theme.header;
  ctx.fillRect(0, 0, W, 210);
  let textX = PAD;
  if (logo) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(PAD, 53, 104, 104, 20);
    ctx.clip();
    ctx.drawImage(logo, PAD, 53, 104, 104);
    ctx.restore();
    textX = PAD + 132;
  }
  ctx.fillStyle = theme.headerText;
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(invoice.businessName || "Business", textX, 105, W - textX - PAD);
  ctx.font = `400 30px ${FONT}`;
  ctx.globalAlpha = 0.85;
  const contact = [invoice.businessPhone, invoice.address?.replaceAll("\n", ", ")]
    .filter(Boolean)
    .join("  ·  ");
  if (contact) ctx.fillText(contact, textX, 155, W - textX - PAD);
  ctx.globalAlpha = 1;

  let y = 210 + 64;
  ctx.font = `400 32px ${FONT}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText("Invoice", PAD, y);
  ctx.fillStyle = theme.accent;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(invoice.number, PAD + 130, y);
  ctx.textAlign = "right";
  ctx.fillStyle = theme.muted;
  ctx.font = `400 32px ${FONT}`;
  ctx.fillText(
    invoice.dueDate ? `${invoice.date}  ·  Due ${invoice.dueDate}` : invoice.date,
    W - PAD,
    y,
  );
  ctx.textAlign = "left";
  y += 46;

  if (billToHeight) {
    ctx.fillStyle = theme.muted;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText("BILL TO", PAD, y + 30);
    ctx.fillStyle = theme.text;
    ctx.font = `700 36px ${FONT}`;
    ctx.fillText(invoice.customerName ?? "", PAD, y + 78, W - PAD * 2);
    if (invoice.customerPhone) {
      ctx.fillStyle = theme.muted;
      ctx.font = `400 30px ${FONT}`;
      ctx.textAlign = "right";
      ctx.fillText(invoice.customerPhone, W - PAD, y + 78);
      ctx.textAlign = "left";
    }
    y += billToHeight;
  }

  // Table head
  y += 24;
  ctx.fillStyle = theme.muted;
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText("DESCRIPTION", PAD, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY", 640, y);
  ctx.fillText("RATE", 830, y);
  ctx.fillText("AMOUNT", W - PAD, y);
  ctx.textAlign = "left";
  y += 18;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(PAD, y, W - PAD * 2, 4);
  y += 52;

  invoice.items.forEach((item, i) => {
    const lines = itemLines[i] ?? [item.description];
    ctx.fillStyle = theme.text;
    ctx.font = `600 34px ${FONT}`;
    lines.forEach((line, li) => ctx.fillText(line, PAD, y + li * 44));
    ctx.textAlign = "right";
    ctx.font = `400 34px ${FONT}`;
    ctx.fillText(item.qty || "1", 640, y);
    ctx.fillText(money(parsePrice(item.rate) ?? 0), 830, y);
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(money(totals.lines[i] ?? 0), W - PAD, y);
    ctx.textAlign = "left";
    y += Math.max(lines.length, 1) * 44 + 26;
    ctx.strokeStyle = `${theme.muted}55`;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(PAD, y - 34);
    ctx.lineTo(W - PAD, y - 34);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  const summary: [string, string, boolean][] = [
    ["Subtotal", money(totals.subtotal), false],
    ...(totals.discount > 0
      ? [
          [
            invoice.discountType === "percent"
              ? `Discount (${invoice.discountValue}%)`
              : "Discount",
            `-${money(totals.discount)}`,
            false,
          ] as [string, string, boolean],
        ]
      : []),
    ...(totals.vat > 0
      ? [[`VAT (${invoice.vatPercent}%)`, money(totals.vat), false] as [string, string, boolean]]
      : []),
    ...(totals.delivery > 0
      ? [["Delivery", money(totals.delivery), false] as [string, string, boolean]]
      : []),
    ["Grand Total", money(totals.total), true],
    ...(totals.paid > 0 || totals.changeDue > 0
      ? [
          ["Paid", money(totals.paid + totals.changeDue), false] as [string, string, boolean],
          totals.changeDue > 0
            ? (["Change Due", money(totals.changeDue), true] as [string, string, boolean])
            : (["Balance Due", money(totals.balance), true] as [string, string, boolean]),
        ]
      : []),
  ];
  y += 6;
  for (const [label, value, strong] of summary) {
    if (label === "Grand Total") {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(PAD, y - 36, W - PAD * 2, 4);
    }
    ctx.font = strong ? `800 38px ${FONT}` : `400 32px ${FONT}`;
    ctx.fillStyle = strong ? theme.text : theme.muted;
    ctx.fillText(label, 470, y);
    ctx.textAlign = "right";
    ctx.fillStyle = label === "Grand Total" ? theme.accent : theme.text;
    ctx.font = strong ? `800 38px ${FONT}` : `600 32px ${FONT}`;
    ctx.fillText(value, W - PAD, y);
    ctx.textAlign = "left";
    y += 52;
  }

  if (noteLines.length) {
    y += 16;
    const boxHeight = noteLines.length * 42 + 74;
    ctx.fillStyle = theme.bg;
    ctx.beginPath();
    ctx.roundRect(PAD, y - 40, W - PAD * 2, boxHeight, 20);
    ctx.fill();
    ctx.fillStyle = theme.muted;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText("NOTES / PAYMENT", PAD + 24, y + 2);
    ctx.fillStyle = theme.text;
    ctx.font = `400 30px ${FONT}`;
    noteLines.forEach((line, i) => ctx.fillText(line, PAD + 24, y + 48 + i * 42));
    y += boxHeight;
  }

  ctx.fillStyle = theme.muted;
  ctx.font = `400 26px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("Invoice banaya gaya NO QUIT AI se", W / 2, height - 44);
  ctx.textAlign = "left";

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png failed"))), "image/png"),
  );
}
