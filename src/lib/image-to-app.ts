/**
 * Image-to-App: user attaches a screenshot/photo of an app or website and
 * asks for a similar working app/website ("is image jaisi app banao").
 *
 * Before this, such a request fell into pickProjectAsset: the screenshot was
 * treated as a project picture, stripped from the model messages (so the
 * model never saw it) and embedded as an <img> in the generated page.
 * Now the screenshot stays in the model messages on a vision-capable free
 * chain, the model recreates the layout/functionality with original code
 * and content (never another brand's logo/trademark/copyrighted text or
 * images), and the generated HTML must pass validateGeneratedHtml before
 * it is saved — failures go back to the model to fix and resend.
 */

export const IMAGE_TO_APP_MARKER = "[IMAGE_TO_APP]";

/** True when the user wants an app/website recreated from the attached image. */
export function isImageToAppRequest(text: string): boolean {
  if (!text) return false;
  if (text.includes(IMAGE_TO_APP_MARKER)) return true;
  const image = /\b(image|screenshot|screen\s?shot|photo|picture|pic|design|layout)\b|تصویر|اسکرین\s?شاٹ/i.test(text);
  const target = /\b(app|web\s?site|web\s?page|webpage|site|page|landing)\b|ایپ|ویب\s?سائٹ|پیج/i.test(text);
  const similar = /\b(jaisi|jaisa|jaisay|waisi|waisa|same|similar|like this|recreate|rebuild|convert|badal|badlo)\b|جیسی|جیسا|ویسی|ویسا/i.test(text);
  const action = /\b(bana|bna|banao|build|create|make|develop)\b|بناؤ|بنا\s?دو/i.test(text);
  // "screenshot se app banao" / "is photo ko website mein badlo"
  const fromImage = /\b(screenshot|image|photo|picture)\b[^.]{0,30}\b(se|ko|from|into|mein|main)\b/i.test(text);
  return image && target && action && (similar || fromImage);
}

/**
 * Prompt with the user's SELECTED app language baked in: button labels and
 * generated-app text follow that selection, never the screenshot's language
 * (owner requirement 2026-12-27: "language user select kare wahi ho").
 */
export function imageToAppPrompt(languageName: string): string {
  return `
IMAGE-TO-APP MODE (the user attached a screenshot/photo of an app or website and wants a similar working one):
0. LANGUAGE (highest priority): the user selected ${languageName} in NO QUIT AI. Write ALL visible text of the generated app/website in ${languageName} — headings, navigation, buttons, labels, placeholders, sample data, success/error messages and delete options — and write your chat reply in ${languageName} too. Even if the screenshot is in another language, translate its labels into ${languageName}; never copy the screenshot's language. Only exceptions: a proper name/number the user gave, or the user explicitly asks in this request for the generated app in a different language. Set <html lang> to match, and dir="rtl" for Arabic/Urdu script (Roman Urdu and English stay dir="ltr").
1. STUDY the attached image first: layout, sections top-to-bottom, navigation/bottom tabs, colours, cards, buttons, forms, lists and what each control should DO. Recreate that layout and functionality as closely as you can in ONE complete single-file HTML (inline <style> and <script>, no external files, no CDN scripts).
2. ORIGINAL CONTENT ONLY: do NOT copy the other brand's logo, trademark, brand name, copyrighted text, photos or icons from the screenshot. Keep the layout/function idea, but use the user's own name if they gave one, otherwise a neutral name in the selected language (the "My App" / "My Shop" equivalent), your own short labels/sample data, and simple inline SVG/CSS icons you draw yourself. Never embed the attached screenshot itself in the page.
3. EVERYTHING MUST WORK, no dead UI: every button/tab/menu item does something visible (switch page/tab, open/close panel, add/edit/delete item, search/filter, quantity +/-, etc.). No href="#" or empty links. Wire every form exactly like this pattern (a form id alone does nothing): <form id="entryForm">…<button type="submit">Save</button></form> plus document.getElementById("entryForm").addEventListener("submit",function(e){e.preventDefault();/* read inputs, save, render, show success, e.target.reset() */}). A type="button" Save button MUST have its own click handler that does the saving. Save with localStorage.setItem and restore on load with localStorage.getItem, wrapped in try/catch so a blocked storage never crashes the page; saved entries are shown again on load and can be deleted. Every form validates input and shows a success message. If the screenshot shows a list/cart/hisab, seed 3-4 sample items and make add/remove/total actually compute.
4. PHONE-FIRST, BUG-FREE: <meta name="viewport" content="width=device-width, initial-scale=1">, all CSS inside <style> in <head>, full-width sections on mobile, no horizontal scroll, tap targets at least 40px, readable text (never white text on white). The first screen must show real content immediately — never a blank body, never content hidden behind a script that might fail.
5. IMAGES: do not hotlink or invent image URLs and do not use emoji as pictures. Use CSS gradients, coloured blocks and inline SVG for visuals. Only use an <img> if it has a real working src.
6. Call build_website DIRECTLY with the complete HTML (parts if big). Do NOT call collect_project_images or website_start in this mode — the screenshot is your design reference. After saving, reply in the selected language above: what you made, which buttons/forms work, and that their saved data stays after refresh. Never claim it is an exact copy of the other app.
`.trim();
}

export const IMAGE_TO_APP_PROMPT = imageToAppPrompt("the user's selected app language");

export type HtmlValidation = { ok: boolean; issues: string[] };

function visibleText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scriptBodies(html: string): string[] {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter((m) => !/\bsrc\s*=/i.test(m[1] ?? ""))
    .map((m) => m[2] ?? "");
}

/** Parse-check a script without running it; skip where Function is blocked (Workers). */
function scriptParses(code: string): boolean {
  try {
    // Capability probe: some runtimes ban the Function constructor entirely.
    new Function("return 1")();
  } catch {
    return true;
  }
  try {
    new Function(code);
    return true;
  } catch {
    return false;
  }
}

/**
 * Gate for generated single-file apps. Catches the bugs users actually hit:
 * blank body, dead buttons/links, forms that lose data, broken/placeholder
 * images, duplicate ids, JS syntax errors and desktop-width overflow.
 * Issues are written for the model to fix and resend the complete HTML.
 */
export function validateGeneratedHtml(html: string): HtmlValidation {
  const issues: string[] = [];
  const text = visibleText(html);
  if (text.length < 25) issues.push("Page body is almost empty/blank — include real visible heading, sections and content.");
  if (!/<(main|section|header|nav|article)\b/i.test(html)) issues.push("No main/section/header/nav structure — build a real page layout like the screenshot.");
  if (/PROJECT_IMG_\d|PROJECT_IMAGE_URL|PROJECT_LOGO_URL/.test(html)) issues.push("Unreplaced image placeholder left in the HTML — use CSS gradients/inline SVG instead of placeholder images.");
  if (/lorem ipsum/i.test(html)) issues.push("Lorem ipsum placeholder text — write real short labels and sample data.");
  if (/<a\b[^>]*href\s*=\s*["']\s*(#|javascript:void\(0\))\s*["']/i.test(html)) issues.push('Dead link href="#" found — every link/button must do something (switch tab/page or scroll to a real section id).');
  if (/<script\b[^>]*\bsrc\s*=/i.test(html)) issues.push("External <script src> dependency — inline all JavaScript in the file so it can never fail to load.");

  const ids = [...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  if (dupes.length) issues.push(`Duplicate element id(s): ${dupes.slice(0, 5).join(", ")} — ids must be unique or buttons/forms break.`);

  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = tag.match(/\bsrc\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
    if (!src || src === "#") issues.push("An <img> has an empty/broken src — remove it or use a CSS/SVG visual.");
    else if (/^https?:\/\//i.test(src)) issues.push("Hotlinked external image URL — it may break or be copyrighted; use CSS gradients/inline SVG instead.");
  }

  const scripts = scriptBodies(html).join("\n");
  for (const code of scriptBodies(html)) {
    if (code.trim() && !scriptParses(code)) {
      issues.push("JavaScript syntax error in an inline <script> — fix it so buttons and forms actually run.");
      break;
    }
  }
  // Inline handlers calling functions that are never defined = dead buttons.
  const defined = new Set<string>();
  for (const m of scripts.matchAll(/(?:function\s+|(?:const|let|var)\s+|window\.)([A-Za-z_$][\w$]*)\s*(?:=|\()/g)) defined.add(m[1]!);
  const builtins = new Set(["alert", "confirm", "prompt", "print", "event", "this", "return", "if", "void"]);
  const missing = new Set<string>();
  for (const m of html.matchAll(/\bon(?:click|submit|change|input|keyup|keydown)\s*=\s*["']\s*(?:return\s+)?([A-Za-z_$][\w$]*)\s*\(/gi)) {
    const fn = m[1]!;
    if (!defined.has(fn) && !builtins.has(fn)) missing.add(fn);
  }
  if (missing.size) issues.push(`Button/form handler(s) call undefined function(s): ${[...missing].slice(0, 5).join(", ")} — define them in the inline script.`);

  // Dead-save gate (live self-test 2026-12-27): a form id alone, a
  // type="button" Save with no click handler, or a handler that only
  // preventDefault()s all LOOK wired but save nothing. Require real wiring:
  // onsubmit attribute, or a submit listener on the form's id; a real
  // localStorage.setItem + getItem pair; and no dead buttons.
  const formSpans: { start: number; end: number; attrs: string }[] = [];
  for (const f of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form\s*>/gi)) {
    formSpans.push({ start: f.index ?? 0, end: (f.index ?? 0) + f[0].length, attrs: f[1] ?? "" });
  }
  const forms = formSpans.length ? formSpans : [...html.matchAll(/<form\b([^>]*)>/gi)].map((f) => ({ start: f.index ?? 0, end: (f.index ?? 0) + f[0].length, attrs: f[1] ?? "" }));
  for (const f of forms) {
    const id = f.attrs.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1];
    const idRef = id ? new RegExp(`(?:getElementById\\(\\s*["']${id}["']|querySelector\\(\\s*["']#${id}["']|\\b${id}\\s*\\.)`) : null;
    const wired = /\bonsubmit\s*=/i.test(f.attrs)
      || (idRef !== null && idRef.test(scripts) && /addEventListener\(\s*["']submit["']|\.onsubmit\s*=/.test(scripts));
    if (!wired) {
      issues.push(`Dead form${id ? ` #${id}` : ""}: it has no working submit handler (an id alone does nothing) — add document.getElementById("${id ?? "entryForm"}").addEventListener("submit",function(e){e.preventDefault();…save…}) so Save actually saves.`);
    }
  }
  if (forms.length) {
    if (!/localStorage\s*\.\s*setItem/.test(scripts)) {
      issues.push("Form data is never saved — call localStorage.setItem(...) in the submit handler so entries survive refresh, with a delete option.");
    }
    if (!/localStorage\s*\.\s*getItem/.test(scripts)) {
      issues.push("Saved data is never restored — read localStorage.getItem(...) on load and render the saved entries again.");
    }
    if (!/preventDefault\s*\(/.test(scripts) && !/onsubmit\s*=\s*["'][^"']*return\s+false/i.test(html)) {
      issues.push("Submit handler never calls e.preventDefault() — the page reloads and the user's entry is lost.");
    }
  }
  // Dead buttons: no onclick, not a submit inside a wired form, no id wired
  // to a click listener, and no data-* delegation.
  const delegated = /addEventListener\(\s*["']click["']/.test(scripts) && /closest\(|dataset\./.test(scripts);
  for (const b of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button\s*>/gi)) {
    const attrs = b[1] ?? "";
    if (/\bonclick\s*=/i.test(attrs)) continue;
    const type = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const at = b.index ?? 0;
    const inForm = formSpans.some((f) => at > f.start && at < f.end);
    if (inForm && (type === undefined || type === "submit")) continue;
    const id = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1];
    if (id && new RegExp(`(?:getElementById\\(\\s*["']${id}["']|querySelector\\(\\s*["']#${id}["'])`).test(scripts)
      && /addEventListener\(\s*["']click["']|\.onclick\s*=/.test(scripts)) continue;
    if (delegated && /\bdata-[\w-]+\s*=/.test(attrs)) continue;
    const label = (b[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 30);
    issues.push(`Dead button "${label || "button"}": it has no click handler and does not submit a form — wire it (onclick or addEventListener) so tapping it visibly works.`);
    break;
  }
  // Handler that exists but does nothing (only preventDefault/console/alert).
  for (const m of scripts.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{([^{}]*)\}/g)) {
    const body = m[2]!.replace(/\/\/[^\n]*/g, "").trim();
    const noop = body === "" || /^(?:[\w$]+\.preventDefault\(\);?\s*|console\.log\([^)]*\);?\s*|alert\([^)]*\);?\s*|return\s+(?:false|true);?\s*)+$/.test(body);
    if (noop && new RegExp(`\\bon(?:click|submit)\\s*=\\s*["'][^"']*\\b${m[1]}\\s*\\(`).test(html)) {
      issues.push(`Handler ${m[1]}() does nothing (empty/preventDefault only) — make it save the entry, update the list and show a success message.`);
    }
  }

  const interactive = (html.match(/<(button|input|select|textarea)\b/gi) ?? []).length;
  if (interactive === 0) issues.push("No buttons or inputs at all — recreate the screenshot's working controls, not just a static picture.");

  for (const m of html.matchAll(/(?:^|[;"'\s])(?:min-)?width\s*:\s*(\d{3,})px/gi)) {
    if (Number(m[1]) > 480) {
      issues.push(`Fixed width ${m[1]}px will overflow phone screens — use width:100%/max-width and responsive layout.`);
      break;
    }
  }

  return { ok: issues.length === 0, issues };
}
