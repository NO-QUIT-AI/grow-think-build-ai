/**
 * Sanitize model-generated single-file project HTML before saving.
 *
 * Fixes seen live (AuraBistro, 2026-12-20): the model emitted a chunk of
 * minified CSS as visible body text (no <style> around it) and the layout
 * rendered at half width on phones. This pass:
 *  - moves leaked CSS text back into a real <style> in <head>,
 *  - unescapes &lt;style&gt;...&lt;/style&gt; blocks,
 *  - forces a correct mobile viewport meta,
 *  - injects a small responsive guard so sections use the full width.
 * Legit text and <script> contents are left untouched.
 */

const GUARD_ID = "noquit-responsive-guard";
const GUARD_CSS = [
  // overflow-x:hidden on html/body makes overflow-y compute to auto,
  // trapping document scroll on phones (Rider Hisab, 2026-12-21: hard
  // scrolling, page would not go down). clip prevents sideways overflow
  // without creating a scroll container; overscroll contain/none from
  // generated CSS is overridden so pull/scroll reaches the document.
  "html,body{width:100%;max-width:100%;overflow-x:clip!important;overscroll-behavior-y:auto!important}",
  "body{margin:0;-webkit-overflow-scrolling:touch}",
  "*,*::before,*::after{box-sizing:border-box}",
  "img,video,iframe,canvas,svg{max-width:100%}",
  "img,video{height:auto}",
  "table{max-width:100%}",
  "@media (max-width:720px){",
  "body{display:block!important}",
  "main,section,header,footer,nav,article,aside,form{width:100%!important;max-width:100%!important;float:none!important}",
  ".container,.wrap,.wrapper,.inner,.content{width:100%!important;max-width:100%!important}",
  '[class*="grid"]{grid-template-columns:1fr!important}',
  "h1{font-size:clamp(28px,9vw,44px)!important}",
  "}",
  // Reveal-on-scroll sections start opacity:0 and only appear when the
  // page script runs; if that script breaks the whole body stays blank
  // (Aura Bistro live, 2026-12-20). Force them visible.
  ".reveal,.fade-in,.fade-up,.scroll-reveal,[data-aos],[data-reveal]{opacity:1!important;visibility:visible!important;transform:none!important}",
].join("");

const RESCUE_ID = "noquit-visibility-rescue";
// Tab/page apps hide every .page until JS activates one; a dead script
// leaves header-only blank body. This separate script only acts when no
// main/section content is visible, then shows the first page.
const RESCUE_SCRIPT =
  `<script id="${RESCUE_ID}">(function(){function vis(el){var r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.height>40&&s.display!=="none"&&s.visibility!=="hidden"&&parseFloat(s.opacity)>0.05&&(el.innerText||"").trim().length>20}function rescue(){try{var secs=[].slice.call(document.querySelectorAll("main,section,article"));if(secs.some(vis))return;document.querySelectorAll(".reveal,.fade-in,.fade-up,[data-aos],[data-reveal]").forEach(function(el){el.classList.add("visible","show","active");el.style.opacity="1";el.style.visibility="visible"});var pages=[].slice.call(document.querySelectorAll(".page,.tab-page,.view,[data-page],main>div,main>section"));var first=pages.filter(function(el){return (el.innerText||"").trim().length>20})[0];if(first){first.classList.add("active","show","visible");first.style.display="block";first.style.opacity="1";first.style.visibility="visible"}}catch(e){}}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){setTimeout(rescue,600)});else setTimeout(rescue,600)})();</` + `script>`;

const STORAGE_ID = "noquit-storage-shim";
// Published /s/ pages run sandboxed with an opaque origin (deliberately:
// generated scripts must never read the logged-in user's app token), so
// real localStorage throws and generated apps silently lost all data on
// refresh (Rider Hisab, 2026-12-21). This shim, injected first in <head>,
// only activates when real storage is unavailable: localStorage becomes
// an in-memory store persisted into the URL hash (#nqstore=...), so data
// survives scroll/pull-refresh/reload and travels with a copied link.
// Limits: ~120k encoded chars, data visible to anyone holding the link,
// and hash-router apps that overwrite location.hash can wipe it. A real
// per-site backend KV remains the long-term fix; allow-same-origin must
// NOT be added instead (token theft).
const STORAGE_SCRIPT =
  `<script id="${STORAGE_ID}">(function(){try{localStorage.setItem("__nq_t__","1");localStorage.removeItem("__nq_t__");return}catch(e){}` +
  `var K="nqstore=",data={};function load(){try{var p=location.hash.slice(1).split("&");for(var i=0;i<p.length;i++){if(p[i].indexOf(K)===0){var v=JSON.parse(decodeURIComponent(p[i].slice(K.length)));if(v&&typeof v==="object")data=v}}}catch(e){}}` +
  `function save(){try{var enc=encodeURIComponent(JSON.stringify(data));if(enc.length>120000)return;var p=location.hash.slice(1).split("&").filter(function(x){return x&&x.indexOf(K)!==0});p.push(K+enc);var u="#"+p.join("&");try{history.replaceState(null,"",u)}catch(e){location.hash=u}}catch(e){}}` +
  `load();window.addEventListener("hashchange",load);` +
  `function make(store,persist){return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(store,k)?store[k]:null},setItem:function(k,v){store[String(k)]=String(v);if(persist)save()},removeItem:function(k){delete store[String(k)];if(persist)save()},clear:function(){for(var k in store)delete store[k];if(persist)save()},key:function(i){return Object.keys(store)[i]||null},get length(){return Object.keys(store).length}}}` +
  `try{Object.defineProperty(window,"localStorage",{value:make(data,true),configurable:true})}catch(e){}` +
  `try{Object.defineProperty(window,"sessionStorage",{value:make({},false),configurable:true})}catch(e){}})();</` +
  `script>`;

const RULE_RE = /[^{}]+\{[^{}]*:[^{}]*\}/g;
const SELECTOR_START =
  /(?:@(?:media|supports|keyframes)[^{]*|[.#:*][\w\-:.#\s,>+~[\]="'()]*|[a-z][\w-]*(?:\s*[.#:][\w-]+)*(?:\s*,\s*[.#a-z:*][\w\-:.#\s,>+~[\]="'()]*)*)\s*\{/;

/** Split a text node into [keptText, leakedCss] when it looks like CSS rules. */
function extractLeakedCss(text: string): [string, string] {
  const rules = text.match(RULE_RE) ?? [];
  if (rules.length < 2) return [text, ""];
  // CSS-ish density: most of the node should be braces/declarations, not prose.
  const braces = (text.match(/[{}]/g) ?? []).length;
  const decls = (text.match(/[a-z-]+\s*:[^;{}]+;/g) ?? []).length;
  if (braces < 4 || decls < 3) return [text, ""];
  const startMatch = SELECTOR_START.exec(text);
  const lastBrace = text.lastIndexOf("}");
  if (!startMatch || lastBrace < startMatch.index) return [text, ""];
  const css = text.slice(startMatch.index, lastBrace + 1).trim();
  const kept = (text.slice(0, startMatch.index) + text.slice(lastBrace + 1)).trim();
  // Only treat as leaked CSS if the extracted part really is rule-shaped.
  if ((css.match(RULE_RE) ?? []).length < 2) return [text, ""];
  return [kept, css];
}

export function sanitizeProjectHtml(raw: string): string {
  let html = raw.trim();
  // Strip markdown fences the model sometimes wraps HTML in.
  html = html.replace(/^```(?:html)?\s*/i, "").replace(/\s*```$/, "");
  // Unescape escaped style blocks so the CSS actually applies.
  html = html.replace(
    /&lt;style\b[^&]*?&gt;([\s\S]*?)&lt;\/style\s*&gt;/gi,
    (_m, css: string) =>
      `<style>${css.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")}</style>`,
  );

  // An unclosed <script>/<style> (truncated generation) would leave its
  // JS/CSS as a plain text token, where leaked-CSS extraction can eat it
  // and kill the page. Close them before walking tokens.
  for (const tag of ["script", "style"]) {
    const opens = (html.match(new RegExp(`<${tag}\\b`, "gi")) ?? []).length;
    const closes = (html.match(new RegExp(`</${tag}\\s*>`, "gi")) ?? []).length;
    if (opens > closes) html += `</${tag}>`.repeat(opens - closes);
  }

  // Walk tokens; style/script/pre/code/textarea contents are protected,
  // other text is checked for leaked CSS. Stray unmatched closers are
  // dropped, and a lone "<" in text is kept instead of swallowing a tag.
  const tokenRe =
    /(<style\b[^>]*>[\s\S]*?<\/style\s*>|<script\b[^>]*>[\s\S]*?<\/script\s*>|<(pre|code|textarea)\b[^>]*>[\s\S]*?<\/\2\s*>|<\/?[a-zA-Z][^>]*>|<![^>]*>|[^<]+|<)/gi;
  const leaked: string[] = [];
  let out = "";
  for (const token of html.match(tokenRe) ?? [html]) {
    if (/^<\/(style|script)\s*>$/i.test(token)) continue; // stray closer
    if (token.startsWith("<")) {
      out += token;
    } else {
      const [kept, css] = extractLeakedCss(token);
      if (css) leaked.push(css);
      out += kept;
    }
  }
  html = out;

  // Ensure document structure.
  if (!/<html[\s>]/i.test(html)) {
    html = `<!doctype html><html lang="en"><head></head><body>${html}</body></html>`;
  } else if (!/<!doctype/i.test(html)) {
    html = `<!doctype html>${html}`;
  }
  if (!/<head[\s>]/i.test(html)) {
    html = html.replace(/<html([^>]*)>/i, "<html$1><head></head>");
  }
  if (!/<body[\s>]/i.test(html)) {
    html = html.replace(/<\/head\s*>/i, "</head><body>") + "</body>";
  }

  // Correct viewport (a fixed/desktop width makes phones render half-width).
  const viewport = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  if (/<meta[^>]+name=["']viewport["'][^>]*>/i.test(html)) {
    html = html.replace(/<meta[^>]+name=["']viewport["'][^>]*>/i, viewport);
  } else {
    html = html.replace(/<head([^>]*)>/i, `<head$1>${viewport}`);
  }
  if (!/<meta[^>]+charset/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1><meta charset="utf-8">');
  }

  // Leaked CSS goes into head; guard goes last so it wins on mobile.
  const additions =
    (leaked.length ? `<style data-noquit-recovered-css>${leaked.join("\n")}</style>` : "") +
    (html.includes(GUARD_ID) ? "" : `<style id="${GUARD_ID}">${GUARD_CSS}</style>`);
  if (additions) html = html.replace(/<\/head\s*>/i, `${additions}</head>`);
  // Storage shim first in head so it runs before any generated script
  // touches localStorage. Serve-time sanitizing heals old published
  // projects on next publish without a rebuild.
  if (!html.includes(STORAGE_ID)) {
    html = html.replace(/<head([^>]*)>/i, `<head$1>${STORAGE_SCRIPT}`);
  }
  if (!html.includes(RESCUE_ID)) {
    html = /<\/body\s*>/i.test(html)
      ? html.replace(/<\/body\s*>/i, `${RESCUE_SCRIPT}</body>`)
      : html + RESCUE_SCRIPT;
  }
  return html;
}
